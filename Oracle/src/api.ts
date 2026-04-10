import "dotenv/config";
import express from "express";
import cors from "cors";
import * as db from "./db.js";
import type { MarketRow } from "./types.js";
import { broadcast } from "./websocket.js";

const app = express();
const PORT = process.env.PORT || 3001;

// Rate limiting for comments (1 per wallet per 30s)
const commentRateLimit = new Map<string, number>();

// Parse allowed origins from environment variable
const allowedOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map(origin => origin.trim())
    : ['http://localhost:3001', 'http://localhost:3002'];

// Enable CORS for specific origins
app.use(cors({
    origin: (origin, callback) => {
        // Allow requests with no origin (like mobile apps or curl)
        if (!origin) return callback(null, true);

        if (allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            console.warn(`CORS blocked origin: ${origin}`);
            callback(new Error('Not allowed by CORS'));
        }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin']
}));


app.use(express.json({ limit: '5mb' }));

// Get all markets (includes reveal_window_end for commit-reveal UX)
app.get("/markets", async (req, res) => {
    try {
        const markets = await db.getAllMarkets();
        // Ensure reveal_window_end is included as a number (or null)
        const enriched = markets.map((m: MarketRow) => ({
            ...m,
            reveal_window_end: m.reveal_window_end ? parseInt(m.reveal_window_end, 10) : null,
            dispute_window_end: m.dispute_window_end ? parseInt(m.dispute_window_end, 10) : null,
            token_id: m.token_id || '0',
            winning_option: m.winning_option ?? null,
            cancelled: m.cancelled ?? false,
            option_c_label: m.option_c_label || '',
            option_d_label: m.option_d_label || '',
            option_c_stakes: m.option_c_stakes || '0',
            option_d_stakes: m.option_d_stakes || '0',
            num_options: m.num_options || 2,
            creator_address: m.creator_address || null,
            bond_amount: m.bond_amount || null,
            prediction_count: m.prediction_count || 0,
            category: m.category || 'Crypto',
            image_url: m.image_url || '',
        }));

        // Filter by creator if ?creator=public
        const { creator } = req.query;
        if (creator === 'public') {
            return res.json(enriched.filter((em: any) => em.creator_address != null));
        }
        res.json(enriched);
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Get pending markets
app.get("/markets/pending", async (req, res) => {
    try {
        const markets = await db.getPendingMarkets();
        res.json(markets);
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Get locked markets
app.get("/markets/locked", async (req, res) => {
    try {
        const markets = await db.getLockedMarkets();
        res.json(markets);
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Get disputed markets (must be before :id route)
app.get("/markets/disputed", async (req, res) => {
    try {
        const markets = await db.getDisputedMarkets();
        res.json(markets);
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Get market by ID
app.get("/markets/:id", async (req, res) => {
    try {
        const market = await db.getMarketById(req.params.id);
        if (!market) {
            return res.status(404).json({ error: "Market not found" });
        }
        res.json(market);
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Create a new market
app.post("/markets", async (req, res) => {
    try {
        const {
            title,
            description,
            option_a_label,
            option_b_label,
            option_c_label,
            option_d_label,
            num_options,
            metric_type,
            threshold,
            deadline,
            token_id
        } = req.body;

        // Validate required fields
        if (!title || !deadline || !threshold) {
            return res.status(400).json({
                error: "Missing required fields: title, deadline, threshold"
            });
        }

        // Validate title length and content
        const trimmedTitle = String(title).trim();
        if (trimmedTitle.length === 0 || trimmedTitle.length > 200) {
            return res.status(400).json({
                error: "Title must be between 1 and 200 characters"
            });
        }

        // Validate deadline is a reasonable future timestamp
        const parsedDeadline = parseInt(deadline);
        const now = Math.floor(Date.now() / 1000);
        if (isNaN(parsedDeadline) || parsedDeadline <= now) {
            return res.status(400).json({
                error: "Deadline must be a future Unix timestamp"
            });
        }
        const maxDeadline = now + 365 * 24 * 3600; // 1 year max
        if (parsedDeadline > maxDeadline) {
            return res.status(400).json({
                error: "Deadline cannot be more than 1 year in the future"
            });
        }

        // Validate threshold is a number
        const parsedThreshold = parseFloat(threshold);
        if (isNaN(parsedThreshold)) {
            return res.status(400).json({
                error: "Threshold must be a valid number"
            });
        }

        // Generate market ID from title hash (similar to Leo program)
        const marketId = generateMarketId(trimmedTitle);

        const parsedNumOptions = num_options ? parseInt(num_options) : 2;
        if (parsedNumOptions < 2 || parsedNumOptions > 4) {
            return res.status(400).json({
                error: "num_options must be between 2 and 4"
            });
        }

        await db.addMarket(
            marketId,
            trimmedTitle,
            parsedDeadline,
            parsedThreshold,
            metric_type || 'generic',
            description || '',
            option_a_label || 'YES',
            option_b_label || 'NO',
            token_id || '0',
            option_c_label || '',
            option_d_label || '',
            parsedNumOptions
        );

        broadcast({ type: 'market_created', marketId, data: { title: trimmedTitle }, timestamp: Date.now() });

        res.status(201).json({
            success: true,
            market_id: marketId,
            message: "Market created successfully"
        });
    } catch (error) {
        console.error("Error creating market:", error);
        res.status(500).json({ error: (error as Error).message });
    }
});

// Create a public (permissionless) market — anyone with a bond can create
app.post("/markets/public", async (req, res) => {
    try {
        const {
            title,
            description,
            option_a_label,
            option_b_label,
            option_c_label,
            option_d_label,
            num_options,
            deadline,
            token_id,
            creator_address,
            bond_amount,
            tx_id,
            category,
            image_url
        } = req.body;

        // Validate required fields
        if (!title || !deadline || !creator_address || !bond_amount) {
            return res.status(400).json({
                error: "Missing required fields: title, deadline, creator_address, bond_amount"
            });
        }

        const trimmedTitle = String(title).trim();
        if (trimmedTitle.length === 0 || trimmedTitle.length > 200) {
            return res.status(400).json({ error: "Title must be between 1 and 200 characters" });
        }

        const parsedDeadline = parseInt(deadline);
        const now = Math.floor(Date.now() / 1000);
        if (isNaN(parsedDeadline) || parsedDeadline <= now) {
            return res.status(400).json({ error: "Deadline must be a future Unix timestamp" });
        }

        const parsedNumOptions = parseInt(num_options) || 2;
        if (parsedNumOptions < 2 || parsedNumOptions > 4) {
            return res.status(400).json({ error: "num_options must be 2, 3, or 4" });
        }

        const marketId = generateMarketId(trimmedTitle);

        await db.addMarket(
            marketId,
            trimmedTitle,
            parsedDeadline,
            0, // threshold (not applicable for user markets)
            'generic', // metric_type (manual resolution)
            description || '',
            option_a_label || 'YES',
            option_b_label || 'NO',
            token_id || '0',
            option_c_label || '',
            option_d_label || '',
            parsedNumOptions
        );

        // Mark as already on-chain (user submitted the transaction directly)
        await db.markOnChain(marketId);

        // Store creator info
        await db.setMarketCreator(marketId, creator_address, parseInt(bond_amount));

        // Store category and image
        if (category || image_url) {
            await db.updateMarketMeta(marketId, category || 'Crypto', image_url || '');
        }

        broadcast({ type: 'market_created', marketId, data: { title: trimmedTitle }, timestamp: Date.now() });

        res.status(201).json({
            success: true,
            market_id: marketId,
            message: "User-created market registered"
        });
    } catch (error) {
        console.error("Error creating public market:", error);
        res.status(500).json({ error: (error as Error).message });
    }
});

// Helper function to generate market ID
// Note: This won't match BHP256::hash_to_field exactly, but provides a deterministic ID
// The on-chain pool ID is generated by the Leo program using BHP256::hash_to_field(title_field)
function generateMarketId(title: string): string {
    // Convert title to a field-compatible format
    const buffer = Buffer.from(title, 'utf8');
    // Truncate to 31 bytes (max field element size)
    const truncated = buffer.length > 31 ? buffer.subarray(0, 31) : buffer;
    // Convert to hex then to bigint for deterministic ID
    const hex = truncated.toString('hex');
    const bigInt = BigInt('0x' + hex);
    // Use the bigint as the field value (deterministic, no timestamp)
    return `${bigInt}field`;
}

// Manually resolve a market (for generic/manual markets)
app.post("/markets/:id/resolve", async (req, res) => {
    try {
        const { id } = req.params;
        const { winning_option } = req.body;

        const market = await db.getMarketById(id);
        if (!market) {
            return res.status(404).json({ error: "Market not found" });
        }

        const marketNumOptions = market.num_options || 2;
        if (!winning_option || winning_option < 1 || winning_option > marketNumOptions) {
            return res.status(400).json({
                error: `winning_option must be between 1 and ${marketNumOptions}`
            });
        }

        if (market.status !== 'locked') {
            return res.status(400).json({
                error: `Market must be locked to resolve. Current status: ${market.status}`
            });
        }

        await db.markResolved(id);
        await db.setWinningOption(id, winning_option);

        const disputeEnd = Math.floor(Date.now() / 1000) + 24 * 60 * 60;
        await db.setDisputeWindowEnd(id, disputeEnd);

        broadcast({ type: 'market_resolved', marketId: id, data: { winning_option, dispute_window_end: disputeEnd }, timestamp: Date.now() });

        res.json({
            success: true,
            market_id: id,
            winning_option,
            message: `Market resolved with option ${winning_option}`
        });
    } catch (error) {
        console.error("Error resolving market:", error);
        res.status(500).json({ error: (error as Error).message });
    }
});

// Lock a market manually
app.post("/markets/:id/lock", async (req, res) => {
    try {
        const { id } = req.params;

        const market = await db.getMarketById(id);
        if (!market) {
            return res.status(404).json({ error: "Market not found" });
        }

        if (market.status !== 'pending') {
            return res.status(400).json({
                error: `Market must be pending to lock. Current status: ${market.status}`
            });
        }

        await db.markLocked(id);

        res.json({
            success: true,
            market_id: id,
            message: "Market locked successfully"
        });
    } catch (error) {
        console.error("Error locking market:", error);
        res.status(500).json({ error: (error as Error).message });
    }
});

// Report a prediction (blind betting — frontend reports predictions off-chain)
app.post("/predictions", async (req, res) => {
    try {
        const { prediction_id, market_id, option, amount, tx_id, wallet_address } = req.body;

        // Validate required fields
        if (!prediction_id || !market_id || !option || !amount) {
            return res.status(400).json({
                error: "Missing required fields: prediction_id, market_id, option, amount"
            });
        }

        if (option < 1 || option > 4) {
            return res.status(400).json({ error: "option must be between 1 and 4" });
        }

        if (typeof amount !== 'number' || amount <= 0) {
            return res.status(400).json({ error: "amount must be a positive number" });
        }

        // Validate market exists and is pending
        const market = await db.getMarketById(market_id);
        if (!market) {
            return res.status(404).json({ error: "Market not found" });
        }

        if (market.status !== 'pending') {
            return res.status(400).json({
                error: `Market is not accepting predictions. Current status: ${market.status}`
            });
        }

        // Check for duplicate prediction ID
        const exists = await db.predictionExists(prediction_id);
        if (exists) {
            return res.status(409).json({ error: "Prediction already reported" });
        }

        await db.addPrediction(prediction_id, market_id, option, amount, tx_id || null, wallet_address || null);

        // Update market stakes immediately so volume reflects on next fetch
        try {
            const aggregates = await db.getMarketAggregateStakes(market_id);
            await db.updateMarketStats(market_id, aggregates.total_staked, aggregates.option_a_stakes, aggregates.option_b_stakes, aggregates.option_c_stakes, aggregates.option_d_stakes);
        } catch (statsErr) {
            console.warn("Failed to update market stats after prediction (non-fatal):", (statsErr as Error).message);
        }

        broadcast({ type: 'prediction_placed', marketId: market_id, data: { prediction_id, option, amount }, timestamp: Date.now() });

        res.status(201).json({
            success: true,
            prediction_id,
            message: "Prediction recorded"
        });
    } catch (error) {
        console.error("Error recording prediction:", error);
        res.status(500).json({ error: (error as Error).message });
    }
});

// Update market image/category (admin)
app.post("/markets/:id/update-image", async (req, res) => {
    try {
        const { id } = req.params;
        const { image_url } = req.body;

        const market = await db.getMarketById(id);
        if (!market) {
            return res.status(404).json({ error: "Market not found" });
        }

        await db.updateMarketMeta(id, market.category || 'Crypto', image_url || '');
        res.json({ success: true, market_id: id });
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Cancel a disputed market
app.post("/markets/:id/cancel", async (req, res) => {
    try {
        const { id } = req.params;

        const market = await db.getMarketById(id);
        if (!market) {
            return res.status(404).json({ error: "Market not found" });
        }

        if (market.status !== 'disputed') {
            return res.status(400).json({
                error: `Market must be disputed to cancel. Current status: ${market.status}`
            });
        }

        await db.markCancelled(id);

        res.json({
            success: true,
            market_id: id,
            message: "Market cancelled successfully"
        });
    } catch (error) {
        console.error("Error cancelling market:", error);
        res.status(500).json({ error: (error as Error).message });
    }
});

// Delete a market (admin only — removes from DB entirely)
app.post("/markets/:id/delete", async (req, res) => {
    try {
        const { id } = req.params;

        const market = await db.getMarketById(id);
        if (!market) {
            return res.status(404).json({ error: "Market not found" });
        }

        // Only allow deleting pending/active markets (not resolved ones with claims)
        if (market.status === 'resolved' && market.winning_option) {
            return res.status(400).json({
                error: "Cannot delete a resolved market with a winning option. Users may have claims."
            });
        }

        const deleted = await db.deleteMarket(id);
        if (!deleted) {
            return res.status(404).json({ error: "Market not found or already deleted" });
        }

        res.json({
            success: true,
            market_id: id,
            message: "Market deleted successfully"
        });
    } catch (error) {
        console.error("Error deleting market:", error);
        res.status(500).json({ error: (error as Error).message });
    }
});

// Sync aggregate stakes for all pending markets (admin utility)
app.post("/markets/sync-stakes", async (req, res) => {
    try {
        const markets = await db.getAllMarkets();
        let updated = 0;
        for (const market of markets) {
            if (market.status === 'pending') {
                const aggregates = await db.getMarketAggregateStakes(market.market_id);
                await db.updateMarketStats(market.market_id, aggregates.total_staked, aggregates.option_a_stakes, aggregates.option_b_stakes, aggregates.option_c_stakes, aggregates.option_d_stakes);
                updated++;
            }
        }
        res.json({ success: true, updated, message: `Synced stakes for ${updated} pending markets` });
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Backfill wallet_address on predictions that don't have one
// Called from frontend when user views profile — associates their address with their predictions
app.patch("/predictions/wallet/:address", async (req, res) => {
    try {
        const { address } = req.params;
        const { prediction_ids } = req.body; // Array of prediction IDs to associate
        if (!address || !address.startsWith('aleo1')) {
            return res.status(400).json({ error: "Invalid Aleo address" });
        }
        if (!Array.isArray(prediction_ids) || prediction_ids.length === 0) {
            return res.status(400).json({ error: "prediction_ids array required" });
        }
        const updated = await db.backfillWalletAddress(address, prediction_ids);
        res.json({ updated });
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Get predictions by wallet address (for portfolio fallback)
app.get("/predictions/wallet/:address", async (req, res) => {
    try {
        const { address } = req.params;
        if (!address || !address.startsWith('aleo1')) {
            return res.status(400).json({ error: "Invalid Aleo address" });
        }
        const predictions = await db.getPredictionsByWallet(address);
        res.json({ predictions });
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Admin: assign all unlinked predictions to a wallet address
app.post("/predictions/claim-all", async (req, res) => {
    try {
        const { wallet_address } = req.body;
        if (!wallet_address || !wallet_address.startsWith('aleo1')) {
            return res.status(400).json({ error: "Invalid Aleo address" });
        }
        const result = await db.claimAllUnlinkedPredictions(wallet_address);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Admin: deduplicate prediction records (keep one per market_id+option+amount)
app.post("/predictions/deduplicate", async (req, res) => {
    try {
        const result = await db.deduplicatePredictions();
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Get predictions for a market (debug)
app.get("/predictions/:market_id", async (req, res) => {
    try {
        const aggregates = await db.getMarketAggregateStakes(req.params.market_id);
        res.json(aggregates);
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Get available metric types
app.get("/metrics", (req, res) => {
    res.json({
        metrics: [
            { name: "eth_price", description: "Ethereum price in USD" },
            { name: "btc_price", description: "Bitcoin price in USD" },
            { name: "eth_gas_price", description: "Ethereum gas price in gwei" },
            { name: "btc_dominance", description: "BTC #1 by market cap (1=yes, 0=no)" },
            { name: "eth_staking_rate", description: "Ethereum staking APR %" },
            { name: "fear_greed", description: "Crypto Fear & Greed Index (0-100)" },
            { name: "stablecoin_peg", description: "Stablecoin peg status" },
            { name: "generic", description: "Manual resolution by admin" },
        ]
    });
});

// Get comments for a market
app.get("/markets/:id/comments", async (req, res) => {
    try {
        const comments = await db.getComments(req.params.id);
        res.json(comments);
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Post a comment on a market
app.post("/markets/:id/comments", async (req, res) => {
    try {
        const { wallet_address, content, sentiment, parent_id } = req.body;

        if (!wallet_address || !content) {
            return res.status(400).json({ error: "Missing required fields: wallet_address, content" });
        }

        const trimmedContent = String(content).trim();
        if (trimmedContent.length === 0 || trimmedContent.length > 500) {
            return res.status(400).json({ error: "Content must be between 1 and 500 characters" });
        }

        // Validate sentiment if provided
        if (sentiment && !['bullish', 'bearish'].includes(sentiment)) {
            return res.status(400).json({ error: "Sentiment must be 'bullish' or 'bearish'" });
        }

        // Validate parent_id if provided (must be existing top-level comment in same market)
        if (parent_id != null) {
            const parentComments = await db.getComments(req.params.id);
            const parentExists = parentComments.some((c: any) => c.id === parent_id && c.parent_id === null);
            if (!parentExists) {
                return res.status(400).json({ error: "Parent comment not found or is itself a reply" });
            }
        }

        // Rate limit: 1 comment per wallet per 30s
        const now = Date.now();
        const lastComment = commentRateLimit.get(wallet_address);
        if (lastComment && now - lastComment < 30000) {
            const waitSeconds = Math.ceil((30000 - (now - lastComment)) / 1000);
            return res.status(429).json({ error: `Rate limited. Try again in ${waitSeconds}s` });
        }

        // Validate market exists
        const market = await db.getMarketById(req.params.id);
        if (!market) {
            return res.status(404).json({ error: "Market not found" });
        }

        const comment = await db.addComment(req.params.id, wallet_address, trimmedContent, sentiment || null, parent_id || null);
        commentRateLimit.set(wallet_address, now);

        res.status(201).json(comment);
    } catch (error) {
        console.error("Error posting comment:", error);
        res.status(500).json({ error: (error as Error).message });
    }
});

// Leaderboard
app.get("/leaderboard", async (req, res) => {
    try {
        const sort = (req.query.sort as string) || 'volume';
        const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
        const leaderboard = await db.getLeaderboard(sort, limit);
        res.json(leaderboard);
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// User stats (for profiles)
app.get("/users/:address/stats", async (req, res) => {
    try {
        const stats = await db.getUserStats(req.params.address);
        if (!stats) {
            return res.status(404).json({ error: "User not found" });
        }
        res.json(stats);
    } catch (error) {
        res.status(500).json({ error: (error as Error).message });
    }
});

// Export app for combined entry point
export { app, PORT };

// Auto-start only when run directly
import { fileURLToPath } from "url";
if (process.argv[1] === fileURLToPath(import.meta.url)) {
    app.listen(PORT, () => {
        console.log(`🚀 API Server running on http://localhost:${PORT}`);
        db.initDb();
    });
}
