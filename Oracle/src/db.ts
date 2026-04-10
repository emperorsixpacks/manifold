import pg from "pg";
const { Pool } = pg;
import { DB_CONFIG } from "./config.js";
import type { MarketRow, AggregateStakes, CommentRow } from "./types.js";

const pool = new Pool(DB_CONFIG);

export async function getAllMarkets(): Promise<MarketRow[]> {
    try {
        const query = `
            SELECT m.*, COALESCE(p.prediction_count, 0)::integer AS prediction_count
            FROM markets m
            LEFT JOIN (
                SELECT market_id, COUNT(*) AS prediction_count
                FROM predictions
                GROUP BY market_id
            ) p ON m.market_id = p.market_id
        `;
        const { rows } = await pool.query(query);
        return rows;
    } catch (err) {
        console.error("Error fetching all markets:", (err as Error).message);
        throw err;
    }
}

export async function initDb(): Promise<void> {
    const query = `
    CREATE TABLE IF NOT EXISTS markets (
        market_id TEXT PRIMARY KEY,
        title TEXT,
        deadline BIGINT,
        threshold DECIMAL,
        status TEXT DEFAULT 'pending',
        metric_type TEXT DEFAULT 'eth_staking_rate',
        description TEXT,
        option_a_label TEXT DEFAULT 'YES',
        option_b_label TEXT DEFAULT 'NO',
        total_staked BIGINT DEFAULT 0,
        option_a_stakes BIGINT DEFAULT 0,
        option_b_stakes BIGINT DEFAULT 0,
        option_c_label TEXT DEFAULT '',
        option_d_label TEXT DEFAULT '',
        option_c_stakes BIGINT DEFAULT 0,
        option_d_stakes BIGINT DEFAULT 0,
        num_options INTEGER DEFAULT 2,
        on_chain BOOLEAN DEFAULT FALSE
    )
    `;
    try {
        await pool.query(query);
        // Ensure columns exist for existing tables
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS title TEXT`);
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS option_a_label TEXT DEFAULT 'YES'`);
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS option_b_label TEXT DEFAULT 'NO'`);
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS on_chain BOOLEAN DEFAULT FALSE`);
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS reveal_window_end BIGINT`);
        // v7 columns for multi-outcome support
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS option_c_label TEXT DEFAULT ''`);
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS option_d_label TEXT DEFAULT ''`);
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS option_c_stakes BIGINT DEFAULT 0`);
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS option_d_stakes BIGINT DEFAULT 0`);
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS num_options INTEGER DEFAULT 2`);
        // v7 permissionless market creation columns
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS creator_address TEXT`);
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS bond_amount BIGINT DEFAULT 0`);
        // v5 columns
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS token_id TEXT DEFAULT '0'`);
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS dispute_window_end BIGINT`);
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS winning_option INTEGER`);
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS cancelled BOOLEAN DEFAULT FALSE`);
        // v8 columns for category and market image
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Crypto'`);
        await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS image_url TEXT DEFAULT ''`);

        // Predictions table for blind betting — tracks predictions off-chain
        await pool.query(`
            CREATE TABLE IF NOT EXISTS predictions (
                prediction_id TEXT PRIMARY KEY,
                market_id TEXT NOT NULL,
                option INTEGER NOT NULL,
                amount BIGINT NOT NULL,
                tx_id TEXT,
                reported_at TIMESTAMP DEFAULT NOW()
            )
        `);

        // v7: Update CHECK constraint to allow options 1-4 (multi-outcome)
        await pool.query(`ALTER TABLE predictions DROP CONSTRAINT IF EXISTS predictions_option_check`);
        await pool.query(`ALTER TABLE predictions ADD CONSTRAINT predictions_option_check CHECK (option IN (1, 2, 3, 4))`);

        // Add wallet_address to predictions for leaderboard tracking
        await pool.query(`ALTER TABLE predictions ADD COLUMN IF NOT EXISTS wallet_address TEXT`);

        // Index for leaderboard queries
        await pool.query(`CREATE INDEX IF NOT EXISTS idx_predictions_market_id ON predictions(market_id)`);
        await pool.query(`CREATE INDEX IF NOT EXISTS idx_predictions_wallet ON predictions(wallet_address)`);

        // Comments table
        await pool.query(`
            CREATE TABLE IF NOT EXISTS comments (
                id SERIAL PRIMARY KEY,
                market_id TEXT NOT NULL,
                wallet_address TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT NOW()
            )
        `);
        await pool.query(`CREATE INDEX IF NOT EXISTS idx_comments_market_id ON comments(market_id)`);
        await pool.query(`ALTER TABLE comments ADD COLUMN IF NOT EXISTS sentiment TEXT`);
        await pool.query(`ALTER TABLE comments ADD COLUMN IF NOT EXISTS parent_id INTEGER REFERENCES comments(id)`);
        await pool.query(`CREATE INDEX IF NOT EXISTS idx_comments_parent_id ON comments(parent_id)`);

        console.log("Database initialized successfully (PostgreSQL).");
    } catch (err) {
        console.error("Database initialization error:", (err as Error).message);
        throw err;
    }
}

export async function addMarket(
    marketId: string,
    title: string,
    deadline: number,
    threshold: number,
    metricType: string = "eth_staking_rate",
    description: string = "",
    optionALabel: string = "YES",
    optionBLabel: string = "NO",
    tokenId: string = "0",
    optionCLabel: string = "",
    optionDLabel: string = "",
    numOptions: number = 2
): Promise<void> {
    const query = `
    INSERT INTO markets (market_id, title, deadline, threshold, status, metric_type, description, option_a_label, option_b_label, token_id, option_c_label, option_d_label, num_options)
    VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7, $8, $9, $10, $11, $12)
    ON CONFLICT (market_id) DO UPDATE SET
        title = EXCLUDED.title,
        deadline = EXCLUDED.deadline,
        threshold = EXCLUDED.threshold,
        metric_type = EXCLUDED.metric_type,
        description = EXCLUDED.description,
        option_a_label = EXCLUDED.option_a_label,
        option_b_label = EXCLUDED.option_b_label,
        token_id = EXCLUDED.token_id,
        option_c_label = EXCLUDED.option_c_label,
        option_d_label = EXCLUDED.option_d_label,
        num_options = EXCLUDED.num_options
    `;
    try {
        await pool.query(query, [marketId, title, deadline, threshold, metricType, description, optionALabel, optionBLabel, tokenId, optionCLabel, optionDLabel, numOptions]);
        console.log(`Market ${marketId} added to DB (Metric: ${metricType}, Token: ${tokenId}, Options: ${numOptions}).`);
    } catch (err) {
        console.error(`Error adding market ${marketId}:`, (err as Error).message);
        throw err;
    }
}

export async function getPendingMarkets(): Promise<MarketRow[]> {
    try {
        const query = `SELECT * FROM markets WHERE status = 'pending'`;
        const { rows } = await pool.query(query);
        return rows;
    } catch (err) {
        console.error("Error fetching pending markets:", (err as Error).message);
        throw err;
    }
}

export async function getLockedMarkets(): Promise<MarketRow[]> {
    try {
        const query = `SELECT * FROM markets WHERE status = 'locked'`;
        const { rows } = await pool.query(query);
        return rows;
    } catch (err) {
        console.error("Error fetching locked markets:", (err as Error).message);
        throw err;
    }
}

export async function markLocked(marketId: string): Promise<void> {
    const query = `UPDATE markets SET status = 'locked' WHERE market_id = $1`;
    try {
        await pool.query(query, [marketId]);
        console.log(`Market ${marketId} marked as locked in DB.`);
    } catch (err) {
        console.error(`Error marking market ${marketId} as locked:`, (err as Error).message);
        throw err;
    }
}

export async function markResolved(marketId: string): Promise<void> {
    const query = `UPDATE markets SET status = 'resolved' WHERE market_id = $1`;
    try {
        await pool.query(query, [marketId]);
        console.log(`Market ${marketId} marked as resolved.`);
    } catch (err) {
        console.error(`Error marking market ${marketId} as resolved:`, (err as Error).message);
        throw err;
    }
}

export async function markDisputed(marketId: string): Promise<void> {
    const query = `UPDATE markets SET status = 'disputed' WHERE market_id = $1`;
    try {
        await pool.query(query, [marketId]);
        console.log(`Market ${marketId} marked as disputed.`);
    } catch (err) {
        console.error(`Error marking market ${marketId} as disputed:`, (err as Error).message);
        throw err;
    }
}

export async function markCancelled(marketId: string): Promise<void> {
    const query = `UPDATE markets SET status = 'cancelled', cancelled = TRUE WHERE market_id = $1`;
    try {
        await pool.query(query, [marketId]);
        console.log(`Market ${marketId} marked as cancelled.`);
    } catch (err) {
        console.error(`Error marking market ${marketId} as cancelled:`, (err as Error).message);
        throw err;
    }
}

export async function setWinningOption(marketId: string, winningOption: number): Promise<void> {
    const query = `UPDATE markets SET winning_option = $1 WHERE market_id = $2`;
    try {
        await pool.query(query, [winningOption, marketId]);
        console.log(`Market ${marketId} winning option set to ${winningOption}.`);
    } catch (err) {
        console.error(`Error setting winning option for ${marketId}:`, (err as Error).message);
        throw err;
    }
}

export async function setDisputeWindowEnd(marketId: string, timestamp: number): Promise<void> {
    const query = `UPDATE markets SET dispute_window_end = $1 WHERE market_id = $2`;
    try {
        await pool.query(query, [timestamp, marketId]);
        console.log(`Market ${marketId} dispute window ends at ${new Date(timestamp * 1000).toISOString()}.`);
    } catch (err) {
        console.error(`Error setting dispute window for ${marketId}:`, (err as Error).message);
        throw err;
    }
}

export async function getDisputedMarkets(): Promise<MarketRow[]> {
    try {
        const query = `SELECT * FROM markets WHERE status = 'disputed'`;
        const { rows } = await pool.query(query);
        return rows;
    } catch (err) {
        console.error("Error fetching disputed markets:", (err as Error).message);
        throw err;
    }
}

export async function updateMarketStats(
    marketId: string,
    totalStaked: number,
    optionAStakes: number,
    optionBStakes: number,
    optionCStakes: number = 0,
    optionDStakes: number = 0
): Promise<void> {
    const query = `
    UPDATE markets
    SET total_staked = $1, option_a_stakes = $2, option_b_stakes = $3, option_c_stakes = $4, option_d_stakes = $5
    WHERE market_id = $6
    `;
    try {
        await pool.query(query, [totalStaked, optionAStakes, optionBStakes, optionCStakes, optionDStakes, marketId]);
        console.log(`Updated on-chain stats for market ${marketId}.`);
    } catch (err) {
        console.error(`Error updating stats for market ${marketId}:`, (err as Error).message);
        throw err;
    }
}

export async function updateMarketMetadata(
    marketId: string,
    optionALabel: string,
    optionBLabel: string,
    optionCLabel: string = "",
    optionDLabel: string = ""
): Promise<void> {
    const query = `
    UPDATE markets
    SET option_a_label = $1, option_b_label = $2, option_c_label = $3, option_d_label = $4
    WHERE market_id = $5
    `;
    try {
        await pool.query(query, [optionALabel, optionBLabel, optionCLabel, optionDLabel, marketId]);
        console.log(`Updated labels for market ${marketId}.`);
    } catch (err) {
        console.error(`Error updating metadata for market ${marketId}:`, (err as Error).message);
        throw err;
    }
}

export async function getMarketById(marketId: string): Promise<MarketRow | null> {
    try {
        const query = `SELECT * FROM markets WHERE market_id = $1`;
        const { rows } = await pool.query(query, [marketId]);
        return rows.length > 0 ? rows[0] : null;
    } catch (err) {
        console.error(`Error fetching market ${marketId}:`, (err as Error).message);
        throw err;
    }
}

export async function getMarketsNotOnChain(): Promise<MarketRow[]> {
    try {
        const query = `SELECT * FROM markets WHERE (on_chain = FALSE OR on_chain IS NULL) AND status = 'pending'`;
        const { rows } = await pool.query(query);
        return rows;
    } catch (err) {
        console.error("Error fetching markets not on chain:", (err as Error).message);
        throw err;
    }
}

export async function markOnChain(marketId: string): Promise<void> {
    const query = `UPDATE markets SET on_chain = TRUE WHERE market_id = $1`;
    try {
        await pool.query(query, [marketId]);
        console.log(`Market ${marketId} marked as on-chain in DB.`);
    } catch (err) {
        console.error(`Error marking market ${marketId} as on-chain:`, (err as Error).message);
        throw err;
    }
}

// --- Blind Betting: Prediction tracking ---

export async function addPrediction(
    predictionId: string,
    marketId: string,
    option: number,
    amount: number,
    txId: string | null,
    walletAddress: string | null = null
): Promise<void> {
    const query = `
    INSERT INTO predictions (prediction_id, market_id, option, amount, tx_id, wallet_address)
    VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (prediction_id) DO NOTHING
    `;
    try {
        await pool.query(query, [predictionId, marketId, option, amount, txId, walletAddress]);
        console.log(`Prediction ${predictionId} recorded for market ${marketId}.`);
    } catch (err) {
        console.error(`Error adding prediction ${predictionId}:`, (err as Error).message);
        throw err;
    }
}

export async function getMarketAggregateStakes(marketId: string): Promise<AggregateStakes> {
    const query = `
    SELECT
        COALESCE(SUM(amount), 0) AS total_staked,
        COALESCE(SUM(CASE WHEN option = 1 THEN amount ELSE 0 END), 0) AS option_a_stakes,
        COALESCE(SUM(CASE WHEN option = 2 THEN amount ELSE 0 END), 0) AS option_b_stakes,
        COALESCE(SUM(CASE WHEN option = 3 THEN amount ELSE 0 END), 0) AS option_c_stakes,
        COALESCE(SUM(CASE WHEN option = 4 THEN amount ELSE 0 END), 0) AS option_d_stakes
    FROM predictions
    WHERE market_id = $1
    `;
    try {
        const { rows } = await pool.query(query, [marketId]);
        return {
            total_staked: parseInt(rows[0].total_staked, 10),
            option_a_stakes: parseInt(rows[0].option_a_stakes, 10),
            option_b_stakes: parseInt(rows[0].option_b_stakes, 10),
            option_c_stakes: parseInt(rows[0].option_c_stakes, 10),
            option_d_stakes: parseInt(rows[0].option_d_stakes, 10),
        };
    } catch (err) {
        console.error(`Error fetching aggregate stakes for ${marketId}:`, (err as Error).message);
        throw err;
    }
}

export async function setRevealWindowEnd(marketId: string, timestamp: number): Promise<void> {
    const query = `UPDATE markets SET reveal_window_end = $1 WHERE market_id = $2`;
    try {
        await pool.query(query, [timestamp, marketId]);
        console.log(`Market ${marketId} reveal window ends at ${new Date(timestamp * 1000).toISOString()}.`);
    } catch (err) {
        console.error(`Error setting reveal window for ${marketId}:`, (err as Error).message);
        throw err;
    }
}

export async function getMarketsReadyForResolution(): Promise<MarketRow[]> {
    try {
        const currentTime = Math.floor(Date.now() / 1000);
        const query = `SELECT * FROM markets WHERE status = 'locked' AND reveal_window_end IS NOT NULL AND reveal_window_end < $1`;
        const { rows } = await pool.query(query, [currentTime]);
        return rows;
    } catch (err) {
        console.error("Error fetching markets ready for resolution:", (err as Error).message);
        throw err;
    }
}

export async function backfillWalletAddress(walletAddress: string, predictionIds: string[]): Promise<number> {
    const query = `
    UPDATE predictions
    SET wallet_address = $1
    WHERE prediction_id = ANY($2::text[])
    AND wallet_address IS NULL
    `;
    try {
        const result = await pool.query(query, [walletAddress, predictionIds]);
        return result.rowCount || 0;
    } catch (err) {
        console.error(`Error backfilling wallet address:`, (err as Error).message);
        return 0;
    }
}

export async function getPredictionsByWallet(walletAddress: string): Promise<Array<{
    prediction_id: string;
    market_id: string;
    option: number;
    amount: number;
    tx_id: string | null;
    reported_at: string;
}>> {
    const query = `
    SELECT prediction_id, market_id, option, amount::bigint AS amount, tx_id, reported_at
    FROM predictions
    WHERE wallet_address = $1
    ORDER BY reported_at DESC
    `;
    try {
        const { rows } = await pool.query(query, [walletAddress]);
        return rows.map(r => ({
            ...r,
            amount: parseInt(r.amount, 10),
        }));
    } catch (err) {
        console.error(`Error fetching predictions for wallet ${walletAddress}:`, (err as Error).message);
        return [];
    }
}

export async function deduplicatePredictions(): Promise<{ deleted: number }> {
    // Keep one prediction per (market_id, option, amount) group, delete the rest
    const query = `
    DELETE FROM predictions
    WHERE prediction_id NOT IN (
        SELECT MIN(prediction_id)
        FROM predictions
        GROUP BY market_id, option, amount
    )
    `;
    try {
        const result = await pool.query(query);
        return { deleted: result.rowCount || 0 };
    } catch (err) {
        console.error('Error deduplicating predictions:', (err as Error).message);
        return { deleted: 0 };
    }
}

export async function claimAllUnlinkedPredictions(walletAddress: string): Promise<{
    updated: number;
    predictions: Array<{ prediction_id: string; market_id: string; option: number; amount: number }>;
}> {
    const query = `
    UPDATE predictions
    SET wallet_address = $1
    WHERE wallet_address IS NULL
    RETURNING prediction_id, market_id, option, amount::bigint AS amount
    `;
    try {
        const { rows, rowCount } = await pool.query(query, [walletAddress]);
        return {
            updated: rowCount || 0,
            predictions: rows.map(r => ({ ...r, amount: parseInt(r.amount, 10) })),
        };
    } catch (err) {
        console.error(`Error claiming unlinked predictions:`, (err as Error).message);
        return { updated: 0, predictions: [] };
    }
}

export async function predictionExists(predictionId: string): Promise<boolean> {
    try {
        const query = `SELECT 1 FROM predictions WHERE prediction_id = $1`;
        const { rows } = await pool.query(query, [predictionId]);
        return rows.length > 0;
    } catch (err) {
        console.error(`Error checking prediction ${predictionId}:`, (err as Error).message);
        throw err;
    }
}

export async function updateMarketMeta(marketId: string, category: string, imageUrl: string): Promise<void> {
    const query = `UPDATE markets SET category = $1, image_url = $2 WHERE market_id = $3`;
    try {
        await pool.query(query, [category, imageUrl, marketId]);
    } catch (err) {
        console.error(`Error updating market meta for ${marketId}:`, (err as Error).message);
    }
}

export async function deleteMarket(marketId: string): Promise<boolean> {
    try {
        // Delete related predictions first
        await pool.query(`DELETE FROM predictions WHERE market_id = $1`, [marketId]);
        // Delete related comments
        await pool.query(`DELETE FROM comments WHERE market_id = $1`, [marketId]);
        // Delete the market
        const result = await pool.query(`DELETE FROM markets WHERE market_id = $1`, [marketId]);
        console.log(`Market ${marketId} deleted (${result.rowCount} rows).`);
        return (result.rowCount ?? 0) > 0;
    } catch (err) {
        console.error(`Error deleting market ${marketId}:`, (err as Error).message);
        throw err;
    }
}

export async function setMarketCreator(marketId: string, creatorAddress: string, bondAmount: number): Promise<void> {
    // First ensure columns exist
    await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS creator_address TEXT`);
    await pool.query(`ALTER TABLE markets ADD COLUMN IF NOT EXISTS bond_amount BIGINT DEFAULT 0`);

    const query = `UPDATE markets SET creator_address = $1, bond_amount = $2 WHERE market_id = $3`;
    try {
        await pool.query(query, [creatorAddress, bondAmount, marketId]);
        console.log(`Market ${marketId} creator set to ${creatorAddress} with bond ${bondAmount}.`);
    } catch (err) {
        console.error(`Error setting creator for ${marketId}:`, (err as Error).message);
        throw err;
    }
}

export async function getComments(marketId: string): Promise<CommentRow[]> {
    try {
        const query = `SELECT * FROM comments WHERE market_id = $1 ORDER BY created_at DESC LIMIT 100`;
        const { rows } = await pool.query(query, [marketId]);
        return rows;
    } catch (err) {
        console.error(`Error fetching comments for ${marketId}:`, (err as Error).message);
        throw err;
    }
}

export async function addComment(
    marketId: string,
    walletAddress: string,
    content: string,
    sentiment: string | null = null,
    parentId: number | null = null
): Promise<CommentRow> {
    try {
        const query = `INSERT INTO comments (market_id, wallet_address, content, sentiment, parent_id) VALUES ($1, $2, $3, $4, $5) RETURNING *`;
        const { rows } = await pool.query(query, [marketId, walletAddress, content, sentiment, parentId]);
        return rows[0];
    } catch (err) {
        console.error(`Error adding comment to ${marketId}:`, (err as Error).message);
        throw err;
    }
}

export async function getLeaderboard(sort: string = 'volume', limit: number = 20): Promise<import("./types.js").LeaderboardEntry[]> {
    let orderBy: string;
    switch (sort) {
        case 'winrate':
            orderBy = 'win_rate DESC NULLS LAST';
            break;
        case 'pnl':
            orderBy = 'total_volume DESC';
            break;
        case 'volume':
        default:
            orderBy = 'total_volume DESC';
            break;
    }

    const query = `
    WITH prediction_stats AS (
        SELECT
            p.wallet_address,
            COUNT(*)::integer AS total_predictions,
            SUM(p.amount) AS total_volume,
            COUNT(CASE WHEN m.status = 'resolved' AND m.winning_option = p.option THEN 1 END)::integer AS win_count
        FROM predictions p
        JOIN markets m ON p.market_id = m.market_id
        WHERE p.wallet_address IS NOT NULL
        GROUP BY p.wallet_address
    ),
    creator_stats AS (
        SELECT
            creator_address AS wallet_address,
            COUNT(*)::integer AS markets_created
        FROM markets
        WHERE creator_address IS NOT NULL
        GROUP BY creator_address
    )
    SELECT
        ps.wallet_address,
        COALESCE(ps.total_volume, 0)::text AS total_volume,
        COALESCE(ps.win_count, 0) AS win_count,
        COALESCE(ps.total_predictions, 0) AS total_predictions,
        COALESCE(cs.markets_created, 0) AS markets_created,
        CASE WHEN ps.total_predictions > 0
            THEN ROUND((ps.win_count::numeric / ps.total_predictions) * 100, 1)
            ELSE 0
        END AS win_rate
    FROM prediction_stats ps
    LEFT JOIN creator_stats cs ON ps.wallet_address = cs.wallet_address
    ORDER BY ${orderBy}
    LIMIT $1
    `;
    try {
        const { rows } = await pool.query(query, [limit]);
        return rows;
    } catch (err) {
        console.error("Error fetching leaderboard:", (err as Error).message);
        throw err;
    }
}

export async function getUserStats(walletAddress: string): Promise<import("./types.js").UserStats | null> {
    const query = `
    WITH prediction_stats AS (
        SELECT
            COUNT(*)::integer AS total_predictions,
            SUM(amount) AS total_volume,
            COUNT(CASE WHEN m.status = 'resolved' AND m.winning_option = p.option THEN 1 END)::integer AS win_count
        FROM predictions p
        JOIN markets m ON p.market_id = m.market_id
        WHERE p.wallet_address = $1
    ),
    creator_stats AS (
        SELECT COUNT(*)::integer AS markets_created
        FROM markets
        WHERE creator_address = $1
    )
    SELECT
        $1 AS wallet_address,
        COALESCE(ps.total_volume, 0)::text AS total_volume,
        COALESCE(ps.win_count, 0) AS win_count,
        COALESCE(ps.total_predictions, 0) AS total_predictions,
        COALESCE(cs.markets_created, 0) AS markets_created,
        CASE WHEN ps.total_predictions > 0
            THEN ROUND((ps.win_count::numeric / ps.total_predictions) * 100, 1)
            ELSE 0
        END AS win_rate
    FROM prediction_stats ps, creator_stats cs
    `;
    try {
        const { rows } = await pool.query(query, [walletAddress]);
        return rows.length > 0 ? rows[0] : null;
    } catch (err) {
        console.error(`Error fetching stats for ${walletAddress}:`, (err as Error).message);
        throw err;
    }
}
