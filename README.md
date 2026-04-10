# BlockSeer (Manifold)

**Privacy-first prediction markets on Aleo, powered by zero-knowledge proofs.**

BlockSeer is the first prediction market where odds are hidden during the betting phase. Users stake ALEO credits or ARC-21 stablecoins (USDCx, USAD) on binary Yes/No outcomes with complete privacy — bet amounts, chosen options, and bettor identities remain sealed until a trustless on-chain reveal. This eliminates front-running, copy-trading, and whale manipulation that plague transparent prediction markets.

**Program ID:** `manifoldpredictionv9.aleo` (Aleo Testnet)

---

## Why BlockSeer?

Traditional prediction markets (Polymarket, Kalshi) expose all bets in real-time. This creates:

- **Front-running** — bots copy large bets before they move the odds
- **Whale manipulation** — large visible bets scare retail participants away
- **Information asymmetry** — early bettors see how the market is leaning and game their timing

BlockSeer solves this with **blind betting** powered by Aleo's zero-knowledge proof system. During the betting phase, the blockchain proves your prediction is valid without revealing what it is. After the deadline, users reveal their own predictions on-chain — no trusted third party needed.

---

## Architecture

Three independent components that communicate via REST API and on-chain state:

```
BlockSeer/
├── Frontend/       → Next.js 14 App Router, Aleo wallet integration
├── Oracle/         → Express API + background worker, PostgreSQL
└── prediction/     → Leo smart contract (ZK prediction market logic)
```

```mermaid
graph LR
    subgraph User
        W[Aleo Wallet<br/>Leo / Puzzle / Shield]
    end
    subgraph Frontend["Frontend (Next.js 14)"]
        UI[Market UI<br/>Portfolio / Leaderboard]
        TX[Transaction Hooks<br/>predict · reveal · claim]
    end
    subgraph Oracle["Oracle (Express + Worker)"]
        API[REST API<br/>Markets · Predictions]
        WK[Background Worker<br/>Sync · Lock · Resolve]
        DB[(PostgreSQL)]
    end
    subgraph Aleo["Aleo Blockchain"]
        SC[manifoldpredictionv9.aleo<br/>31 transitions · 21 mappings]
        CR[credits.aleo]
        TR[token_registry.aleo]
    end

    W -->|Wallet TX| TX
    UI <-->|React Query| API
    API <--> DB
    WK <--> DB
    WK -->|create_pool · lock · resolve| SC
    TX -->|predict · reveal · collect| SC
    SC --> CR
    SC --> TR
    WK -->|Read state| SC
```

**Data Flow:**
1. Oracle creates markets in PostgreSQL
2. Worker deploys pools on-chain via `create_pool()`
3. Users predict via Frontend wallet (ALEO or stablecoin) — private Prediction records
4. Pool locks at deadline, reveal window opens (1 hour)
5. Users reveal their own predictions on-chain (trustless)
6. Oracle resolves with real-world metric data
7. 24-hour dispute window
8. Winners self-claim payouts (2% protocol fee deducted)

---

## Smart Contract

**31 transitions** handling the full market lifecycle, governance, multi-resolver quorum, bonded disputes, and emergency controls:

| Category | Transition | Who | Description |
|----------|-----------|-----|-------------|
| **Core** | `create_pool` | Admin | Create a market with title, options, deadline, and token denomination |
| | `create_pool_public` | Anyone | Permissionless market creation with ALEO bond |
| | `lock_pool` | Admin | Lock betting at deadline |
| | `resolve_pool` | Admin | Set the winning option (admin fallback) |
| | `cancel_pool` | Admin | Cancel a disputed pool (enables refunds) |
| | `predict` | User | Stake ALEO credits on an outcome (private record) |
| | `predict_with_token` | User | Stake ARC-21 tokens (USDCx, USAD) |
| | `reveal_prediction` | User | Trustlessly reveal your own prediction after lock |
| | `collect_winnings` | User | Self-claim ALEO winnings from program balance |
| | `collect_win_token` | Admin | Relay token winnings to winner |
| | `refund_prediction` | User | Self-refund ALEO from cancelled pools |
| | `refund_pred_token` | Admin | Relay token refund from cancelled pools |
| | `claim_bond` | Creator | Reclaim bond after clean resolution |
| | `slash_bond` | Admin | Slash bond on cancelled pools |
| | `withdraw_fees` | Admin | Withdraw accumulated protocol fees |
| | `update_param` | Admin | Update governance parameters |
| **Governance** | `mint_gov_token` | Admin | Mint governance tokens to addresses |
| | `create_gov_prop` | Anyone | Propose parameter change with ALEO bond |
| | `vote_gov_prop` | Holder | Vote weighted by governance token balance |
| | `end_gov_prop` | Anyone | Tally votes after deadline |
| | `exec_gov_prop` | Anyone | **Execute passed proposal** — writes to `protocol_params` |
| | `claim_prop_bond` | Proposer | Reclaim bond after execution |
| **Multi-Resolver** | `register_resolver` | Admin | Register trusted resolver |
| | `remove_resolver` | Admin | Deregister resolver |
| | `submit_res_vote` | Resolver | Vote on pool outcome |
| | `finalize_res` | Anyone | Trigger resolution when >50% quorum reached |
| **Dispute** | `dispute_bonded` | User | Dispute with ALEO bond (skin in the game) |
| | `appeal_dispute` | User | Appeal with escalated bond |
| | `reward_disputer` | Admin | Reward correct disputer from slashed bonds |
| **Emergency** | `set_paused` | Admin | Toggle emergency pause (blocks new bets/pools) |

### Key On-Chain Mechanics

- **Pari-mutuel payouts:** `winnings = (your_stake * total_pool) / winning_side_total`
- **Protocol fee:** 2% (200 BPS) deducted from winnings
- **Commit-reveal privacy:** `predict()` stores a commitment hash; `reveal_prediction()` accumulates stakes after lock
- **Double-bet prevention:** `commitments` mapping blocks duplicate prediction IDs
- **Double-claim prevention:** `claims` mapping blocks duplicate claims
- **Dispute window:** 2880 blocks (~24 hours at 30s/block) after resolution

### Dependencies

- `credits.aleo` — native ALEO credit transfers (deposit via `transfer_private_to_public`, withdraw via `transfer_public_to_private`)
- `token_registry.aleo` — ARC-21 stablecoin support (USDCx, USAD)

---

## Privacy Model: Trustless Blind Betting

BlockSeer's core innovation is a **trustless commit-reveal** system where no party — not even the Oracle — can see or manipulate bets during the betting phase.

### Pool Lifecycle

```mermaid
stateDiagram-v2
    [*] --> BlindBetting: create_pool()
    BlindBetting --> RevealWindow: lock_pool() at deadline
    RevealWindow --> Resolution: Reveal window ends (1hr)
    Resolution --> DisputeWindow: resolve_pool()
    DisputeWindow --> Claimable: 24h passes, no disputes
    DisputeWindow --> Cancelled: Disputes exceed threshold
    Claimable --> [*]: Winners self-claim
    Cancelled --> [*]: Users self-refund

    state BlindBetting {
        [*] --> AcceptingBets
        AcceptingBets: predict() / predict_with_token()
        AcceptingBets: Stakes HIDDEN (ZK proof)
        AcceptingBets: Only commitment hash on-chain
    }

    state RevealWindow {
        [*] --> Revealing
        Revealing: reveal_prediction()
        Revealing: Stakes accumulate on-chain
        Revealing: Odds become visible
        Revealing: Unrevealed = forfeited
    }
```

### What's Private

- Bet amounts during blind betting phase
- Chosen option (Yes/No) during blind betting
- Bettor identity linked to specific predictions
- Pool odds/totals until reveal window completes

### What's Public

- That a `predict()` transaction occurred (existence, not content)
- Total prediction count per pool
- Revealed stakes after reveal window (intentional)
- Pool resolution outcome

### Trust Model

| Component | Trust Required |
|-----------|---------------|
| Stake aggregation | **None** — users reveal their own records on-chain |
| Pool creation/locking | Oracle (admin-controlled) |
| Resolution (winning option) | Oracle — mitigated by 24h dispute window |
| Prediction records | **None** — cryptographically owned by user's Aleo address |

See [`docs/PRIVACY_MODEL.md`](docs/PRIVACY_MODEL.md) for the full technical deep-dive.

---

## Frontend

Next.js 14 App Router with a Kalshi-inspired dark UI theme.

### Supported Wallets

- **Leo Wallet** — `LeoWalletAdapter`
- **Puzzle Wallet** — `PuzzleWalletAdapter`
- **Shield (Galileo)** — `ShieldWalletAdapter`
- **Prove Alpha** — `ProveAlphaWalletAdapter`

All via `@provablehq/aleo-wallet-adaptor-react` (v0.3.0-alpha).

### Features

- **Market grid** with category filtering (Crypto, DeFi, Tech, AI), sorting (volume, ending soon, newest), and search
- **Sealed predictions** — odds hidden during blind betting, visible after reveal
- **Buy Yes / Buy No** buttons with live pari-mutuel pricing (binary No = opposite option, multi-outcome No prices informational)
- **Reveal window UI** — countdown timer, per-prediction reveal buttons
- **Claim winnings** — self-claim with 2% fee breakdown
- **Dispute** — dispute button with countdown during 24h window
- **Refunds** — one-click refund for cancelled market predictions
- **Portfolio** — real P&L, position tracking, claimable/refundable indicators
- **Multi-currency** — displays ALEO, USDCx, or USAD per pool denomination
- **Live wallet balance** in navbar
- **Admin panel** (wallet-gated) for market creation
- **Two-phase loading** — markets render instantly from API, enriched with on-chain data in the background
- **Auto-polling** — markets refresh every 20s, portfolio every 30s
- **Error boundary** — prevents white-screen crashes

### Design System

Solid dark theme (no glassmorphism):
- Background: `#0d0f13`, Cards: `#161820`, Borders: `#23262f`
- Yes/Buy: `#00c278` (teal-green), No/Sell: `#ff4d4d` (red)
- Accent: `#4b8cff` (muted blue)
- Fonts: Inter (body) + JetBrains Mono (numeric values)

---

## Oracle

Combined Express API server + background worker in a single process. Manages market lifecycle, fetches real-world metric data for resolution, and syncs on-chain state.

### API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/markets` | List all markets |
| `GET` | `/markets/:id` | Get market details |
| `GET` | `/markets/disputed` | List disputed markets |
| `POST` | `/markets` | Create a new market (admin) |
| `POST` | `/markets/:id/cancel` | Cancel a disputed market (admin) |
| `POST` | `/markets/sync-stakes` | Manually sync aggregate stakes (admin) |
| `POST` | `/predictions` | Report a prediction from frontend |
| `GET` | `/predictions/:market_id` | Debug: check aggregate stakes |

### Worker Loop

Runs continuously alongside the API:

```
sync → create on-chain → lock at deadline (+set reveal window) → resolve (after reveal window ends) → detect disputes
```

### Supported Metrics

ETH price, BTC dominance, gas prices, stablecoin pegs, fear & greed index — extensible via metric registry.

### Database

PostgreSQL with tables for markets, predictions, and aggregate stakes. Key columns: `token_id`, `reveal_window_end`, `winning_option`, `dispute_window_end`, `cancelled`.

---

## Getting Started

### Prerequisites

- Node.js 18+
- PostgreSQL
- [Leo](https://developer.aleo.org/leo/) (for smart contract development)
- An Aleo wallet (Leo, Puzzle, Shield, or Prove Alpha)

### Frontend

```bash
cd Frontend
npm install
npm run dev       # Dev server at localhost:3000
```

Environment variables:
- `NEXT_PUBLIC_DEV_MODE` — `true` for localhost Oracle, `false` for production
- `NEXT_PUBLIC_ADMIN_ADDRESS` — Aleo address that can access admin panel

### Oracle

```bash
cd Oracle
npm install
npm start         # Combined API + Worker (single process)
```

Or run separately:
```bash
npm run api       # API only (port 3001)
npm run worker    # Worker only
```

Environment variables (`.env`):
- `ORACLE_PRIVATE_KEY` — Aleo private key for on-chain transactions
- `ALEO_NODE_URL` — Aleo testnet node URL
- `DATABASE_URL` or `PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE/PGSSL` — PostgreSQL connection
- `ETHERSCAN_API_KEY` — For gas price metrics

### CLI Tools

```bash
cd Oracle
npm run cli -- create-market "ETH > 3500" 3500 1738320000 --metric eth_price
npm run load-markets      # Batch load from markets.json
npm run load-markets-db   # Load to DB only (no on-chain deployment)
```

### Smart Contract

```bash
cd prediction
leo build
leo deploy        # Deploy to Aleo testnet
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Smart Contract | [Leo](https://developer.aleo.org/leo/) (Aleo ZK language) |
| Blockchain | Aleo Testnet |
| Frontend | Next.js 14, TypeScript, Tailwind CSS |
| State Management | React Query (TanStack) |
| Wallet | @provablehq/aleo-wallet-adaptor (v0.3.0-alpha) |
| Backend | Express 5, TypeScript |
| Database | PostgreSQL |
| Deployment | Aleo SDK (@provablehq/sdk) |

---

## Project Structure

```
BlockSeer/
├── Frontend/
│   ├── app/                  # Next.js App Router pages
│   │   ├── admin/            # Admin panel (wallet-gated)
│   │   ├── market/[id]/      # Market detail page
│   │   └── api/              # API proxy routes (markets, predictions, claims)
│   ├── components/
│   │   ├── market/           # MarketCard, TradingPanel, MarketSidebar, EventDetail
│   │   ├── ui/               # Button, Badge, skeleton components
│   │   └── portfolio.tsx     # Portfolio view with P&L
│   ├── hooks/                # All Aleo transaction hooks
│   │   ├── use-prediction.ts         # Place ALEO bet
│   │   ├── use-predict-token.ts      # Place token bet
│   │   ├── use-reveal-prediction.ts  # Reveal during window
│   │   ├── use-collect-winnings.ts   # Claim payouts
│   │   ├── use-dispute.ts            # Dispute resolution
│   │   └── use-refund.ts             # Refund cancelled
│   ├── lib/
│   │   ├── aleo-client.ts    # On-chain data reader
│   │   ├── api-client.ts     # Oracle API client
│   │   └── tokens.ts         # Token ID → symbol mapping
│   └── types/                # TypeScript interfaces
├── Oracle/
│   └── src/
│       ├── index.ts          # Combined API + Worker entry point
│       ├── api.ts            # Express REST API
│       ├── worker.ts         # Background sync/create/lock/resolve loop
│       ├── db.ts             # PostgreSQL queries
│       ├── config.ts         # Fees, timing, node URLs
│       ├── cli.ts            # Market management CLI
│       └── types.ts          # Shared TypeScript types
├── prediction/
│   └── src/
│       └── main.leo          # Smart contract (31 transitions)
├── docs/
│   └── PRIVACY_MODEL.md     # Full privacy architecture documentation
└── CHANGELOG.md              # Detailed development history
```

---

## Security

- **Zero-knowledge proofs** — Aleo's ZK system ensures prediction validity without revealing content
- **No admin access to funds** — ALEO stakes go to the program's public balance, not an admin wallet. Winners self-claim via `transfer_public_to_private`
- **Commit-reveal** prevents front-running, copy-trading, and oracle manipulation of bets
- **Dispute mechanism** — 24-hour window for any user to dispute a resolution before claims are allowed
- **Double-bet/double-claim prevention** — on-chain mappings enforce uniqueness
- **No sensitive logging** — wallet records are never logged in plaintext
- **Input validation** — Oracle validates title length, deadline bounds, and numeric thresholds
- **Error boundary** — Frontend catches crashes gracefully

---

## Technical Innovation

BlockSeer introduces three novel capabilities that do not exist in any other prediction market:

### 1. Trustless Blind Betting (Commit-Reveal on Aleo)
Unlike Polymarket and every other prediction market where all bets are visible in real-time, BlockSeer's `predict()` transition creates a **private Prediction record** using Aleo's zero-knowledge proof system. The blockchain verifies the bet is valid (sufficient funds, correct pool, valid option) without revealing the bet amount, chosen option, or bettor identity. After the deadline, users trustlessly reveal their own predictions on-chain — no oracle, no relayer, no trusted party needed. This is the first prediction market where **the odds are hidden during the betting phase**.

### 2. MEV-Resistant by Design
Transparent prediction markets suffer from front-running (bots copy large bets before they move odds), whale manipulation (visible large bets scare retail), and information asymmetry (early bettors game their timing). BlockSeer eliminates all three attack vectors because bet content is cryptographically sealed. There is nothing to front-run, nothing to copy, and no odds to observe until the reveal window.

### 3. Privacy-Preserving Dispute Mechanism
Most on-chain dispute systems require public evidence submission. BlockSeer's dispute mechanism operates within the ZK framework — any user can dispute a resolution within 24 hours (~2,880 blocks). If disputes exceed a threshold, the pool is cancelled and all users can trustlessly self-refund. No arbitration committee, no governance vote, no admin override.

---

## Sponsor Integrations

### Aleo Blockchain
- **Leo smart contract** (`prediction/src/main.leo`) — 31 transitions covering market lifecycle, governance execution, multi-resolver quorum, bonded disputes, and emergency controls
- **9 deployed program versions** (predictionprivacyhack → v2 → v4 → v5 → v6 → v7 → v8 → v9) showing strong iteration
- **`credits.aleo`** — native ALEO credit transfers for staking and payouts
- **`token_registry.aleo`** — ARC-21 stablecoin support (USDCx, USAD)
- **@provablehq/sdk** — On-chain deployment and state reads
- **@provablehq/aleo-wallet-adaptor-react** — Multi-wallet support (Leo, Puzzle, Shield/Galileo, Prove Alpha)
- **Testnet deployment** — Live at `manifoldpredictionv9.aleo`

---

## Roadmap

### Completed
- ~~USDCx/USAD frontend token configuration~~ — **DONE** (lib/tokens.ts)
- ~~Multi-outcome markets (3-4 options)~~ — **DONE** (contract + oracle + frontend)
- ~~Permissionless market creation with economic bond~~ — **DONE** (/create page)
- ~~Real-time on-chain odds display (pari-mutuel math)~~ — **DONE** (calculateOrderSummary)
- ~~Websocket-powered real-time activity feed~~ — **DONE** (Socket.IO)
- ~~In-app notification system~~ — **DONE** (reveal windows, claimable winnings, disputes)
- ~~Comments/discussion on market pages~~ — **DONE** (sidebar comments)
- ~~Top traders leaderboard~~ — **DONE** (/leaderboard, sortable by Volume/Win Rate/P&L)
- ~~Privacy-first UI~~ — **DONE** (shield icons, ZK badges, "Why Private?" explainer)
- ~~Governance with on-chain execution~~ — **DONE** (6 transitions in v9)
- ~~Yes/No pricing on all markets~~ — **DONE** (Polymarket-style, binary No bets functional)

### Next
- Contract-level No bets for multi-outcome markets (option-field overloading in v10)
- Mobile-responsive audit and micro-interaction polish
- Mainnet deployment
- Advanced analytics dashboard (volume trends, market correlation)
- Conditional token framework exploration (ERC-1155 equivalent on Aleo)

---

## Version History

| Version | Program ID | Key Changes |
|---------|-----------|-------------|
| v1 | `predictionprivacyhack.aleo` | Initial commit-reveal prototype |
| v2 | `predictionprivacyhackii.aleo` | Dispute mechanism |
| v4 | `predictionprivacyhackviii.aleo` | Trustless user-driven reveal |
| v5 | `manifoldpredictionv5.aleo` | ARC-21 token support, protocol fee |
| v6 | `manifoldpredictionv6.aleo` | Dispute window, refund transitions |
| v7 | `manifoldpredictionv7.aleo` | Multi-outcome (2-4 options), permissionless creation with bond |
| v8 | `manifoldpredictionv8.aleo` | Governance-ready protocol params, fee_bps in collect_winnings |
| v9 | `manifoldpredictionv9.aleo` | Integrated governance execution, multi-resolver quorum, bonded disputes, emergency pause (current) |

---

## License

MIT
