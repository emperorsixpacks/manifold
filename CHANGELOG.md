# Changelog

All notable changes to the Manifold (BlockSeer) project are documented here.

---

## [Fix] - Governance Page Navigation Broken - 2026-04-08

### Summary
Clicking "Markets" or "Portfolio" in the navbar while on the Governance page did nothing — `onTabChange` was set to an empty function `() => {}`. Also missing `onLogoClick` handler, so the logo was unresponsive too.

### What Changed
- `onTabChange` now routes to `/` or `/?tab=portfolio` (matching leaderboard/create pages)
- Added `onLogoClick={() => router.push('/')}` for logo navigation
- Added `useRouter` import from `next/navigation`

### Files Modified (1)
- `Frontend/app/govern/page.tsx`
- `CHANGELOG.md`

### Verification
- `cd Frontend && npm run build` — PASS

---

## [UI] - Governance Page Design System Alignment - 2026-04-08

### Summary
Aligned governance page to use the same design tokens as Markets, Leaderboard, and Create pages. Previously governance used different colors (#050507 bg, #0b0b0f cards, #18181c borders, rounded-2xl) creating visual inconsistency across the app.

### What Changed
- **Background**: `#050507` → `#030303` (matches all other pages)
- **Card surfaces**: `#0b0b0f` → `#111113` (matches market cards)
- **Inner surfaces**: → `#0f1114` (matches existing card interiors)
- **Borders**: `#18181c` → `#1a1a1e` (matches system-wide border color)
- **Border radius**: `rounded-2xl` → `rounded-xl` (matches cards elsewhere)
- **Heading**: Giant 48px → `text-lg font-bold` (matches other pages)
- **Body text**: → `text-[13px]` (matches system standard)
- **Container**: → `max-w-[1400px] mx-auto px-4 sm:px-6` (matches home)
- **Removed** duplicate Connect Wallet button from hero (navbar handles it)
- **CTA button**: Teal `#0891b2 rounded-full` matching navbar style

### Files Modified (1)
- `Frontend/app/govern/page.tsx` — design system alignment
- `CHANGELOG.md`

### Verification
- `cd Frontend && npm run build` — PASS

---

## [Governance] - Live On-Chain Governance Page - 2026-04-08

### Summary
Wired up the governance page to read live on-chain data from Aleo mappings. Protocol controls (fee, dispute window, min bond, paused state, resolver count) now display real values fetched from `protocol_params`, `paused`, `resolver_count`, and `gov_token_bal` mappings. Create Proposal button opens a functional modal that calls `create_gov_prop` transition via wallet.

### What Changed
- **Exported** `getMappingValue`, `parseU64`, `parseU8`, `parseField` from `aleo-client.ts` — enables any component to read on-chain mappings
- **Created** `hooks/use-governance.ts` — `useGovernance()` hook reads 6 mappings in parallel: `protocol_params[1-3]`, `paused[0]`, `resolver_count[0]`, `gov_token_bal[address]`
- **Created** `useCreateProposal()` hook — fetches credits record, builds `create_gov_prop` inputs, submits via `executeTransaction`, polls for confirmation
- **Created** `useVoteProposal()` hook — calls `vote_gov_prop(proposal_id, support)` via wallet
- **Rewrote** `app/govern/page.tsx` — all protocol params display live values with loading states and refresh button; Create Proposal modal with parameter selection, value input, voting period, bond amount, fee warning, progress/error/success states

### On-Chain Mappings Read
| Mapping | Key | Data |
|---------|-----|------|
| `protocol_params` | `1u8` | Fee BPS (default 200 = 2%) |
| `protocol_params` | `2u8` | Dispute window (default 2880 blocks) |
| `protocol_params` | `3u8` | Min bond (default 10M microcredits) |
| `paused` | `0u8` | Emergency pause flag |
| `resolver_count` | `0u8` | Number of registered resolvers |
| `gov_token_bal` | `{address}` | User's governance token balance |

### Files Modified (3) + Created (1)
- `Frontend/lib/aleo-client.ts` — exported parse helpers + getMappingValue
- `Frontend/hooks/use-governance.ts` — NEW: governance data + proposal creation hooks
- `Frontend/app/govern/page.tsx` — rewired with live data and functional Create Proposal
- `CHANGELOG.md`

### Verification
- `cd Frontend && npm run build` — PASS

---

## [UI] - Clean Binary Market Layout (Yes/No Toggle) - 2026-04-07

### Summary
Binary markets ("Bitcoin above $100k?") now show a clean two-button Yes/No toggle instead of redundant Yes/No sub-buttons on each outcome row. Multi-outcome markets (3-4 options) keep the per-option Yes/No sub-buttons.

### Problem
Binary markets showed 4 buttons: `[YES] [Yes 66¢] [No 34¢]` and `[NO] [Yes 34¢] [No 66¢]`. This was confusing — "Yes on NO" and "No on YES" are the same thing. The Yes/No sub-button pattern only makes sense on multi-outcome markets where each option is independent.

### Fix
- Binary (2 options): Two large side-by-side buttons — green **Yes 66¢** and red **No 34¢**
- Multi-outcome (3-4 options): Unchanged — each outcome row has Yes/No sub-buttons with cent prices

### Files Modified (2)
`Frontend/components/market/trading-panel.tsx`, `CHANGELOG.md`

### Verification
- `cd Frontend && npm run build` — PASS

---

## [Tests] - Comprehensive Pari-Mutuel Math Test Suite - 2026-04-07

### Summary
Replaced 5 stub tests with 20 real pari-mutuel tests across 9 categories. Tests validate binary/3-outcome/4-outcome markets, fee precision, edge cases, No-bet proportional split math, conservation law, and full lifecycle. Addresses hackathon review feedback about test coverage depth.

### Test Categories
1. **Binary markets** — even split, underdog, favorite scenarios
2. **3-outcome markets** — even and uneven stake distributions
3. **4-outcome markets** — even, one-dominant, and spread scenarios
4. **Option routing** — correct `get_winning_stakes` for options 1-4
5. **Protocol fees** — 2% BPS at small, medium, large, and max-precision scales
6. **Edge cases** — zero stakes, sole winner, all-on-winner
7. **No-bet split verification** — proportional allocation produces equal payouts regardless of which alternative wins
8. **Full lifecycle** — stake → calculate winnings → deduct fee → verify profit
9. **Conservation law** — payouts + fees = total pool (no value leakage)

### Changes

**`prediction/tests/test_math.leo`**
- Removed 5 placeholder stub tests
- Added 20 real inline functions + test transitions covering all categories above
- Verified with `leo build` (1094 constraints, 0 errors)

### Files Modified (2)
`prediction/tests/test_math.leo`, `CHANGELOG.md`

---

## [Feature] - Multi-Outcome Yes/No Buttons with Proportional No Bets - 2026-04-07

### Summary
Enabled clickable Yes/No buttons on ALL markets, including multi-outcome (3-4 options). Every outcome row now has functional Yes and No buttons. For multi-outcome markets, a "No" bet is split proportionally across all other options using sequential on-chain transactions.

### How Multi-Outcome No Works
"No on Anthropic" in a 4-option market = bet proportionally on Google + OpenAI + xAi:
- Stakes are split by existing on-chain stake ratios (equal split if no stakes yet)
- Executes N-1 sequential `predict()` calls (e.g., 3 txs for 4-option market)
- Progress shown: "Placing No bet (1/3): X ALEO on Google..."
- If a sub-transaction fails, partial status is reported with count of successful bets
- Fee warning shown upfront: "3 transactions, total fee: ~4.5 ALEO"

### Changes

**`Frontend/components/market/trading-panel.tsx`**
- Removed `setBetDirection` guard that blocked No on multi-outcome markets
- Removed `effectiveDirection` override that forced 'yes' for multi-outcome
- Made all No buttons clickable `<button>` elements (was `<span>` for multi-outcome)
- `handleTrade()` now handles 3 cases:
  1. Yes bet (any market) → single `makePrediction()` call
  2. Binary No bet → single `makePrediction()` with opposite option
  3. Multi-outcome No bet → N-1 sequential `makePrediction()` calls with proportional split
- Added amber fee warning box for multi-outcome No bets showing transaction count and total fee
- CTA button shows "(3 txs)" suffix for multi-outcome No bets

### Files Modified (2)
`Frontend/components/market/trading-panel.tsx`, `CHANGELOG.md`

---

## [Docs] - README Visual Diagrams + Roadmap Update - 2026-04-07

### Summary
Updated README.md with Mermaid diagrams (GitHub-rendered) replacing ASCII art, corrected outdated roadmap (most "future" items were already built), and updated agent memory to reflect current state.

### Changes

**`README.md`**
- Replaced ASCII architecture diagram with Mermaid `graph LR` showing all components (Frontend, Oracle, Aleo blockchain, wallet) with labeled connections
- Fixed architecture diagram referencing `v6` → now correctly shows `manifoldpredictionv9.aleo`
- Replaced ASCII pool lifecycle diagram with Mermaid `stateDiagram-v2` showing: BlindBetting → RevealWindow → Resolution → DisputeWindow → Claimable/Cancelled
- Updated Roadmap: moved 11 completed features to "Completed" section (websocket, notifications, leaderboard, comments, governance, Yes/No pricing, multi-outcome, permissionless creation, etc.)
- Added "Next" section with actual remaining work (contract-level No, mobile audit, mainnet, analytics)
- Updated Yes/No feature description to reflect binary No bets + multi-outcome informational pricing

### Files Modified (2)
`README.md`, `CHANGELOG.md`

---

## [Bugfix] - Multi-Outcome Type Restriction + Token Oracle Reporting - 2026-04-07

### Summary
Audit of "DO NOT TOUCH" hooks revealed real bugs blocking multi-outcome markets from working on options 3/4. Also found that token predictions never reported stakes to the Oracle, causing stale odds on token markets. User authorized overriding DO NOT TOUCH restrictions for justified improvements.

### Bugs Fixed

**`Frontend/hooks/use-prediction.ts` (line 122)** — `option: 1 | 2` type restriction in `PredictionParams` blocked options 3 and 4. The on-chain contract (`predict()`) accepts `1u64` through `4u64` via `assert(option >= 1u64 && option <= 4u64)`. Changed to `option: 1 | 2 | 3 | 4`.

**`Frontend/hooks/use-predict-token.ts` (line 26)** — Same `option: 1 | 2` restriction in `PredictTokenParams`. Changed to `option: 1 | 2 | 3 | 4`.

**`Frontend/hooks/use-predict-token.ts`** — Missing Oracle stake reporting. The ALEO prediction hook (`use-prediction.ts`) calls `reportToOracle()` after successful predictions to update the Oracle DB with stake amounts (used for odds display). The token hook had no such reporting, meaning token market stakes appeared stale until the next on-chain sync cycle. Added `reportToOracle()` import and call after successful token predictions.

**`Frontend/components/market/trading-panel.tsx` (line 218)** — Unsafe `option as 1 | 2` cast. Changed to `option as 1 | 2 | 3 | 4` to match widened hook types.

**`Frontend/hooks/use-prediction.ts`** — Exported `reportToOracle()` function (was private) so the token hook can reuse the same retry/queue mechanism instead of duplicating ~40 lines of retry logic.

### Impact
- Multi-outcome markets (3-4 options) can now accept bets on options C and D through the frontend
- Token market odds will update in real-time after predictions (same as ALEO markets)
- No behavioral change for existing binary markets

### Files Modified (3)
`Frontend/hooks/use-prediction.ts`, `Frontend/hooks/use-predict-token.ts`, `Frontend/components/market/trading-panel.tsx`

---

## [Feature] - Yes/No Prices + Binary No Bets (Polymarket-Inspired) - 2026-04-07

### Summary
Added Yes/No price display on all markets and functional No betting on binary markets. After researching Polymarket's architecture (Gnosis Conditional Tokens + CLOB order book), Augur, and academic pari-mutuel literature, we determined that "No" bets are only safe in binary markets under our pari-mutuel model. Multi-outcome markets show No prices as informational only.

### Technical Decision & Rationale

**Research conducted:** Analyzed Polymarket's GitHub (CTF contracts, NegRiskAdapter, CTFExchange), Augur/Gnosis models, Robin Hanson's LMSR papers, and traditional pari-mutuel systems.

**Key finding:** Polymarket's "No" is a **native ERC-1155 token** (Yes + No = $1 USDC invariant), not a bet split. Every major prediction market with No bets uses conditional tokens or order books — none use pari-mutuel. Pure pari-mutuel systems (horse racing) don't offer "against" bets at all.

**Why multi-outcome No bets were removed:**
1. A "No" bet on a 4-option market would require **3 txs to bet + 3 reveals + 3 claims = 9 transactions, 13.5 ALEO in fees** — unacceptable UX
2. Partial failure: if tx 2/3 fails, user has a broken split position with no clean recovery
3. Rounding: integer division drops microcredits on each split
4. Liquidity distortion: split bets inflate apparent stakes on non-target pools
5. No production pari-mutuel system implements this pattern

**What we kept:**
- **Binary No bets** — "No on A" = "Yes on B", 1 transaction, mathematically perfect
- **No prices everywhere** — All markets show complement probabilities (informational)
- **Future path** — Contract-level No via option-field overloading (option=10+X in `predict()`, modify `fin_reveal`/`fin_collect`) is feasible without a new transition (stays at 31), deferred to post-hackathon v10

### Changes

**`Frontend/types/index.ts`** — Added `noPrices: number[]` and `noOdds_arr: number[]` to `OddsInfo` interface for complement probability display.

**`Frontend/lib/utils.ts`**
- `calculateOdds()` returns `noPrices` (100 - price per option) and `noOdds_arr` (total / (total - stakes_i) per option)
- `calculateOrderSummary()` accepts optional `betDirection: 'yes' | 'no'` (defaults to `'yes'`), uses no-side values when appropriate

**`Frontend/components/market/trading-panel.tsx`**
- New `betDirection` state (`'yes'`/`'no'`), guarded: `setBetDirection('no')` is no-op on multi-outcome markets
- Each outcome row: `[dot] [label] [Yes X¢] [No X¢]` — Yes is always clickable, No is clickable only on binary markets (informational `<span>` on multi-outcome)
- CTA: green "Buy Yes" / red "Buy No" with matching color
- `handleTrade()`: Yes = direct bet; binary No = bet on opposite option (single tx); multi-outcome No = impossible (guarded)
- On-chain stakes now pass all 4 options to `calculateOdds` (was only A/B)

**`Frontend/components/market/market-card.tsx`** — Each option row shows green "Yes X¢" + red "No X¢" mini badges (informational, both market types).

**`Frontend/components/market/event-detail.tsx`** — Outcome pills show "Yes XX% · No XX%" in green/red below each label.

### Files Modified (6)
`Frontend/types/index.ts`, `Frontend/lib/utils.ts`, `Frontend/components/market/trading-panel.tsx`, `Frontend/components/market/market-card.tsx`, `Frontend/components/market/event-detail.tsx`, `CHANGELOG.md`

### Not Modified
- `hooks/use-prediction.ts` — No internal changes needed, called as-is
- `prediction/src/main.leo` — No contract changes; v10 option-overload approach documented for future
- `Oracle/` — No backend changes needed

### Verification
- `cd Frontend && npm run build` — PASS

---

## [v9 Upgrade] - Governance, Multi-Resolver, Bonded Disputes, Emergency Pause - 2026-04-07

### Summary
Major contract upgrade from v8 to v9. Added 14 new transitions (31 total, at snarkVM max), 12 new mappings (21 total), governance with real on-chain execution, multi-resolver quorum system, bonded dispute escalation, emergency pause mechanism, and Leo test suite. All three codebases (contract, oracle, frontend) synced to v9.

### Contract Changes (`prediction/src/main.leo`)

**Program ID:** `manifoldpredictionv8.aleo` → `manifoldpredictionv9.aleo`

**New Struct:** `GovProposal` — id, proposer, param_type, new_value, votes_for, votes_against, status (0=active/1=passed/2=rejected/3=executed), deadline, bond

**New Composite Key Structs:** `GovVoteKey`, `ResVoteKey`, `ResTallyKey`, `DispBondKey` — used with `BHP256::hash_to_field()` for mapping keys

**12 New Mappings:**
- Governance: `gov_proposals`, `gov_votes`, `gov_token_bal`, `gov_total_supply`
- Multi-Resolver: `resolvers`, `resolver_count`, `res_votes`, `res_tally`
- Dispute Escalation: `dispute_bonds`, `dispute_addr`, `appeal_count`
- Emergency: `paused`

**14 New Transitions (17→31):**
- Governance (6): `mint_gov_token`, `create_gov_prop`, `vote_gov_prop`, `end_gov_prop`, `exec_gov_prop` (writes to `protocol_params`), `claim_prop_bond`
- Multi-Resolver (4): `register_resolver`, `remove_resolver`, `submit_res_vote`, `finalize_res` (>50% quorum check)
- Dispute Escalation (3): `dispute_bonded` (ALEO bond), `appeal_dispute` (2x bond), `reward_disputer`
- Emergency (1): `set_paused` (merged pause/unpause into single transition)

**Removed Transitions (to stay within 31 limit):**
- `init_params` — replaced by individual `update_param` calls
- `dispute_pool` — replaced by superior `dispute_bonded` (requires bond)

**Pause Enforcement:** Added pause checks to `finalize_create_pool`, `fin_create_public`, `finalize_predict`, `fin_predict_token`. Claims/reveals/refunds remain functional during pause.

**Helper Changes:** `calculate_winnings` and `get_winning_stakes` changed from `function` to `inline` for test compatibility.

### Tests (`prediction/tests/test_math.leo`)
New test program `manifoldpredictionv9_test.aleo` with 5 test transitions:
- `test_calc_winnings` — pari-mutuel math (100*1000/500=200)
- `test_calc_zero` — zero edge case
- `test_winning_stakes` — option routing 1-4
- `test_fee_calc` — 2% BPS (1000→980)
- `test_fee_large` — large amount precision (1B→980M)

### Oracle Sync
- `Oracle/src/config.ts` — `PROGRAM_ID` updated to `manifoldpredictionv9.aleo`

### Frontend Sync (12 files)
All `manifoldpredictionv8` → `manifoldpredictionv9` across:
`lib/aleo-client.ts`, `components/providers.tsx`, `hooks/use-prediction.ts`, `hooks/use-predict-token.ts`, `hooks/use-reveal-prediction.ts`, `hooks/use-collect-winnings.ts`, `hooks/use-dispute.ts`, `hooks/use-refund.ts`, `hooks/use-user-predictions.ts`, `hooks/use-create-market.ts`, `app/admin/page.tsx`, `components/market/trading-panel.tsx`

### Documentation
- `README.md` — Updated program ID, transition table (31), version history
- `CLAUDE.md` — Updated program ID to v9
- `.claude/rules/contract.md` — Comprehensive rewrite with all 31 transitions, 21 mappings, pause enforcement, test info, snarkVM limit notes
- `.claude/rules/oracle.md` — Updated program ID to v9

### Verification
- `cd prediction && leo build` — PASS (1094 statements)
- `cd Oracle && npx tsc --noEmit` — PASS
- `cd Frontend && npm run build` — PASS

---

## [UI] - Move Comments to Sidebar - 2026-03-25

### Summary
Moved the comments section from below the market detail (full-width, main content area) into the right sidebar below the trading panel. Comments now render in a compact card with smaller avatars, single-line input, and a "Show all" button when there are more than 3 comments.

### Changes
- **`market/[id]/page.tsx`** — Removed `<Comments>` from main content area, removed unused import
- **`event-detail.tsx`** — Added `<Comments marketId={market.id} compact />` below `<TradingPanel>` in the right sidebar column
- **`comments.tsx`** — Added `compact` prop. When true: wraps in a bordered card, uses single-line input instead of textarea, smaller avatars (24px vs 32px), tighter spacing, shows max 3 comments with "Show all N comments" expand button

### Files Modified (3)
`Frontend/app/market/[id]/page.tsx`, `Frontend/components/market/event-detail.tsx`, `Frontend/components/market/comments.tsx`

### Verification
- `npm run build` — PASS

---

## [UI] - Remove Profile Page + Improve Portfolio UI - 2026-03-25

### Summary
Removed the public profile page (`/profile/[address]`) which contradicted BlockSeer's privacy-first ZK model by exposing win rates and prediction counts. Upgraded the portfolio page from a cramped 6-card stat grid + basic table to a polished 3-card paired-metric layout with card-based position list.

### Part 1: Profile Page Removal
- **Deleted** `Frontend/app/profile/[address]/page.tsx` — public stats page gone
- **Deleted** `Frontend/hooks/use-user-stats.ts` — only used by profile page
- **`navbar.tsx`** — Removed "View Profile" link from account dropdown, removed unused `User` icon import
- **`leaderboard/page.tsx`** — Changed clickable profile links to non-navigating `<div>` rows, removed unused `Link` import

### Part 2: Portfolio UI Upgrade
- **Stats section** — Consolidated 6 cramped cards into 3 wider cards with paired metrics:
  - Card 1: Total Staked (primary) + Volume Traded (secondary)
  - Card 2: Net P&L with % change (primary) + Biggest Win (secondary)
  - Card 3: Active Positions (primary) + Total Trades (secondary)
- **Positions section** — Replaced table with card-based list:
  - Each position is a horizontal card with left accent border
  - Left: Market title (clickable) + outcome badge
  - Center: Staked amount
  - Right: P&L with arrow icon + result badge (closed positions)
  - Accent colors: green (winning/active), red (losing), teal (refundable), pulsing green (claimable)
- **Kept unchanged:** All data logic (hooks, stats calculations, position conversion), empty states, tabs, search, privacy toggle

### Files Deleted (2)
`Frontend/app/profile/[address]/page.tsx`, `Frontend/hooks/use-user-stats.ts`

### Files Modified (3)
`Frontend/components/navbar.tsx`, `Frontend/app/leaderboard/page.tsx`, `Frontend/components/portfolio.tsx`

### Verification
- `npm run build` — PASS (profile route no longer in build output)

---

## [Fix] - Multi-Outcome Probability Chart - 2026-03-24

### Summary
Replaced the flat single-line price chart with a multi-outcome probability chart. Each outcome (2-4 options) now has its own colored line matching the option colors. Simulated historical data converges to current probabilities so the chart is never empty/flat.

### Changes
- **`Frontend/components/market/event-detail.tsx`** — Replaced `PriceChart` (single `history` array) with `OutcomeChart` (per-option lines using `optionPrices` and `optionLabels`). Added `generateHistory()` for deterministic simulated data. Legend shows all outcomes with their colors and current percentages.

---

## [Feature] - AI Sentiment Analysis Tab (xAI/Grok) - 2026-03-24

### Summary
Added a "Sentiment" tab on market detail pages powered by xAI's Grok API. Provides AI-driven sentiment analysis (Bullish/Bearish/Neutral), confidence score, summary, and key signals for each market.

### Changes
- **`Frontend/app/api/sentiment/route.ts`** — NEW: Server-side POST endpoint calling xAI `grok-3-mini` model. In-memory cache with 30-min TTL keyed by normalized market title. Graceful 503 when API key missing.
- **`Frontend/components/market/event-detail.tsx`** — Added "Sentiment" tab alongside Chart/Rules. New `SentimentPanel` component with loading skeleton, sentiment badge, confidence bar, summary, key signals list, and refresh button. Lazy-loads on first tab click.
- **`Frontend/.env.local.example`** — Added `XAI_API_KEY` placeholder.

---

## [Security] - Audit Round 3: Functionality & Privacy Fixes - 2026-03-24

### Summary
Addressed remaining audit findings: token ID verification, activity feed privacy, and navbar balance masking.

### Issues Fixed

**1. Token ID verification in `use-predict-token.ts` (High Priority)**
- **Problem:** When selecting a wallet token record for prediction, only checked `amount >= required` without verifying the record's `token_id` matches the market's expected token. Using wrong token = wasted TX fees on guaranteed-to-fail TX.
- **Fix:** Added optional `tokenId` param. When provided, filters records by matching `token_id` field before checking amount. Better error message when no matching token found.

**2. Activity feed leaks exact amounts (Medium Priority)**
- **Problem:** `use-activity-feed.ts` displayed exact ALEO amounts (e.g., "2.50 ALEO") and prediction IDs (first 8 chars) in the live activity feed via WebSocket events — privacy leak for a ZK platform.
- **Fix:** Amounts bucketed into ranges ("<1 ALEO", "1-5 ALEO", "5-25 ALEO", "25-100 ALEO", "100+ ALEO"). User identifiers replaced with anonymous "Trader" label.

**3. Navbar balance visible when privacy mode on (Medium Priority)**
- **Problem:** Portfolio privacy toggle (eye icon) hid amounts in the portfolio component, but the navbar still displayed wallet balance in plain text.
- **Fix:** Navbar now reads `portfolio_privacy` from localStorage on mount and listens for same-tab `privacy-toggle` CustomEvent + cross-tab `StorageEvent`. Balance masked with "•••" / "•••••" when privacy mode is active.

**4. Hook-level pre-flight validation for reveal/claim/refund (Defense-in-Depth)**
- **Problem:** Hooks submitted on-chain TXs without validating market state. UI gates actions correctly (trading-panel.tsx checks `isInRevealWindow`, `isClaimable`, `isCancelled`), but if state changes between render and click, users waste 1.5 ALEO TX fee on guaranteed-to-fail TXs.
- **Fix (use-collect-winnings.ts):** Validates `winningOption` is 1-4, `totalStaked > 0`, and winning option's stakes > 0 before submitting TX.
- **Fix (use-reveal-prediction.ts):** Added optional `marketStatus` param. If provided and pool isn't locked (status 1), rejects with descriptive error.
- **Fix (use-refund.ts):** Added optional `isCancelled` param. If provided and market isn't cancelled, rejects with clear error.
- All params are optional — existing callers unaffected, backward compatible.

### Files Changed
- `Frontend/hooks/use-predict-token.ts` — Added `tokenId` param, token_id filtering on record selection
- `Frontend/hooks/use-activity-feed.ts` — Bucketed amounts, anonymized user labels
- `Frontend/components/navbar.tsx` — Privacy mode state, masked balance display
- `Frontend/components/portfolio.tsx` — Dispatch CustomEvent on privacy toggle
- `Frontend/hooks/use-collect-winnings.ts` — Pre-flight validation on winningOption, totalStaked, winningStakes
- `Frontend/hooks/use-reveal-prediction.ts` — Optional marketStatus pre-flight check
- `Frontend/hooks/use-refund.ts` — Optional isCancelled pre-flight check

### Verification
- `npm run build` — PASS

---

## [Markets] - Fix Category Filtering on Market Page - 2026-03-24

### Summary
Clicking a category like "Tech" or "AI" on the markets page showed no results because all existing markets had `category: 'Crypto'` (the Oracle default). Fixed by expanding `inferCategory` keyword matching to all 12 categories and using it as fallback when Oracle returns the default.

### Root Cause
- Oracle DB `category` column defaults to `'Crypto'` for all markets created before the column existed
- `inferCategory()` only had keywords for 4 categories (Crypto, DeFi, AI, Tech)
- The category was never inferred because `market.category` was always truthy (`'Crypto'`)

### Changes
- **category-map.ts:** Expanded keyword patterns from 4 to 12 categories (added Iran, Oil, Climate, Politics, Sports, Finance, Culture, Science)
- **use-aleo-pools.ts:** Use `inferCategory` when Oracle returns default `'Crypto'` instead of treating it as an explicit user choice
- **market-sidebar.tsx:** Added missing categories (Finance, Iran, Oil, Climate) to the category bar
- **page.tsx:** Category counts already had all categories (minor reformat)

---

## [Market Detail] - Show Cover Image on Market Detail Page - 2026-03-24

### Summary
Market images were visible on cards but missing from the individual market detail view. Added cover image with gradient fade at the top of the market header card.

### Changes
- **event-detail.tsx:** Render `market.imageUrl` as a cover image above the market title with a bottom gradient fade into the card background

---

## [Resilience] - Robust Market Loading with Multi-Layer Caching - 2026-03-24

### Summary
Fixed production market loading failures caused by Render cold starts and transient DNS errors. Added multi-layer caching (server-side stale-on-error, client-side localStorage fallback), increased timeouts for Render wake-up, and optimized Phase 2 on-chain enrichment.

### Root Causes Fixed
1. **Vercel serverless cold starts** reset in-memory cache — now serves stale data for up to 5 min during backend outages
2. **Render free-tier cold starts** (30-60s) exceeded 15s timeout — increased to 20-30s with exponential backoff
3. **Phase 2 double-fetch** — enrichment no longer skips pending markets (on-chain data is 0 during blind betting)
4. **No client fallback** — added localStorage cache (10 min TTL) as last-resort when both proxy and backend fail
5. **Aleo explorer hanging** — added 10s timeouts to all on-chain mapping reads

### Changes
- **api/markets/route.ts:** Stale-on-error (5 min), increased timeouts (20-30s), exponential retry backoff, longer stale-while-revalidate (120s)
- **lib/api-client.ts:** localStorage market cache as fallback when proxy returns error
- **hooks/use-aleo-pools.ts:** React Query retry (3 attempts, exponential backoff), skip on-chain enrichment for pending markets
- **lib/aleo-client.ts:** 10s AbortSignal timeout on all Aleo REST API calls

---

## [Portfolio] - Oracle Fallback for Wallet Predictions - 2026-03-24

### Summary
Shield wallet's `requestRecords()` can return 0 records (sync/decrypt issues). Added Oracle-based prediction tracking as a fallback so the profile page shows predictions even when the wallet doesn't return records.

### Changes
- **Oracle:** New `GET /predictions/wallet/:address` endpoint to fetch predictions by wallet address
- **Oracle:** New `PATCH /predictions/wallet/:address` endpoint to backfill wallet_address on existing predictions
- **Oracle DB:** New `getPredictionsByWallet()` and `backfillWalletAddress()` functions
- **Frontend proxy:** New `/api/predictions/wallet/[address]` route (GET + PATCH)
- **use-user-predictions.ts:** Multi-version program ID support (v5-v8), Oracle fallback when wallet returns 0 records
- **trading-panel.tsx:** After successful prediction, PATCHes wallet_address to Oracle for portfolio tracking
- **Self-healing:** Wallet prediction re-reports now include `wallet_address`

### Note
Existing predictions placed before this change won't have wallet_address in the Oracle DB. Future predictions will auto-track. Admin can manually backfill old predictions.

---

## [Admin] - Add/Update Images on Existing Markets - 2026-03-24

### Summary
Added ability to add or update cover images on existing markets from the admin dashboard. New Oracle endpoint `POST /markets/:id/update-image` + admin dashboard inline image upload per market row.

### Changes
- **Oracle:** New `POST /markets/:id/update-image` endpoint, increased body limit to 5MB for base64
- **Frontend proxy:** Added `update-image` to allowed admin actions
- **Admin dashboard:** Each market row shows an image badge — click to upload, hover to remove
- **Inline upload:** File picker converts to base64, sends to Oracle, updates in-place without page refresh

---

## [Create Market] - Drag & Drop Image Upload - 2026-03-24

### Summary
Replaced the hidden URL-only image input with a proper drag-and-drop image upload zone. Images are converted to base64 data URLs, so they work without external domain whitelisting. The upload section is now visible by default (not hidden in Advanced Settings).

### Changes
- **Drag & drop zone:** Drop or click-to-browse for PNG/JPG/GIF/WebP up to 2MB
- **Upload / URL toggle:** Switch between file upload and URL paste modes
- **Image preview:** Full-width preview with delete button when image is set
- **Moved out of Advanced Settings:** Image upload is now a top-level form field
- **Base64 storage:** Images are stored as data URLs in the Oracle DB, no external service needed

---

## [UI] - Accent Color Change: Blue → Cyan - 2026-03-24

### Summary
Replaced the primary accent color from `#4b8cff` (blue) to `#22d3ee` (cyan) across the entire frontend. The new cyan accent is vibrant, modern, and distinct from all other UI colors (green/red buttons, amber warnings, violet reveal indicators).

### Changes
- **20 files updated:** All hardcoded `#4b8cff` references replaced with `#22d3ee`
- **globals.css:** Updated `--primary` and `--ring` CSS variables to cyan HSL values
- **market-constants.ts:** Option color 3 and category icon colors (DeFi, Finance) updated
- **Design system docs:** `.claude/rules/frontend.md` updated to reflect new accent color

---

## [Market Detail] - Cleaner Card-Based Layout - 2026-03-24

### Summary
Restructured the market detail header from floating unseparated elements into distinct card sections with visible `#2a2a2e` borders. Each section is now its own card: Market Header (badges, title, stats), Outcome Options (grid of option pills with color dots), and Chart/Rules (tabbed card). Stats are now individual bordered pills instead of inline text.

### Changes
- **Market Header card:** Title, badges, status banner, and stats row all inside one `#111113` card with `#2a2a2e` border
- **Stats row:** Individual bordered pill badges (date, traders, volume) with icons, separated by a top border line
- **Outcome Options card:** Separate card with 2x2/4-col grid, each option in a bordered pill (color dot + label + bold percentage)
- **Chart/Rules card:** Tabs moved into the card header as a bordered tab bar, content inside the card body
- **Final Stakes card:** Own bordered card container for resolved markets
- **Borders:** All sections use `#2a2a2e` (visible white-ish) instead of `#1a1a1e`
- **Chart:** Slightly taller (h-44), chart lives inside the card without double-border

### Files Modified (1)
event-detail.tsx

---

## [Admin] - Delete Market Endpoint + Dashboard Button - 2026-03-24

### Summary
Added admin-only delete market functionality end-to-end. Deletes the market, its predictions, and its comments from the database. Protected against deleting resolved markets with claims. Delete button with confirmation dialog added to Pending markets section in admin dashboard.

### Changes
- **Oracle DB:** `deleteMarket()` function — deletes predictions, comments, then market row
- **Oracle API:** `POST /markets/:id/delete` — validates market exists, blocks resolved markets with claims
- **Frontend proxy:** Added `'delete'` to allowed actions in admin API route
- **Admin dashboard:** Red "Delete" button on pending markets with `confirm()` dialog

### Files Modified (4)
Oracle/src/db.ts, Oracle/src/api.ts, Frontend/app/api/admin/markets/[marketId]/[action]/route.ts, Frontend/app/admin/dashboard/page.tsx

---

## [Bug Fix] - Rejected markets still appearing in market list - 2026-03-24

### Summary
Fixed bug where markets created with a wallet rejection still appeared in the market list. The issue was that the Oracle registration could proceed even after the on-chain transaction was rejected. Added explicit wallet rejection detection (catches "reject", "cancel", "denied" error messages) and guard to only register with Oracle when the transaction is confirmed or at least not explicitly rejected.

### Changes
- **Wallet rejection handling:** Wrapped `executeTransaction` in try/catch with explicit rejection message detection
- **Oracle registration guard:** Only calls `/api/markets/public` if `result.confirmed || !result.error`
- **Better error messages:** "Transaction rejected by wallet. Market was not created."

### Files Modified (1)
use-create-market.ts

---

## [Comments] - Compact Opinion Trade Style - 2026-03-24

### Summary
Streamlined comment section to match Opinion Trade layout. Compact textarea, rounded-full Post button, comment rows with avatar + name on left / time on right, reply + heart action buttons with counts, cleaner dividers between comments.

### Files Modified (1)
comments.tsx

---

## [Category Bar] - Redesigned Market Filters - 2026-03-24

### Summary
Redesigned the category filter bar from a flat clustered text row into a two-row layout with styled pill buttons. Categories now have their own icon and color tint on active state, with count badges. Sort options moved to a second row with white active pill and a sort icon. "Create Market" is now a distinct blue pill button with a plus icon.

### Changes
- **Category pills:** Rounded-full with icon + label, color-tinted bg/border on active (each category uses its own color)
- **Icons:** Flame for Trending, LayoutGrid for All, plus category-specific icons from market-constants
- **Active count badge:** Shows market count in a tinted pill when category is selected
- **Sort row:** Separated below categories with ArrowDownUp icon, white active pill
- **Create Market:** Blue pill button with Plus icon, right-aligned on sort row

### Files Modified (1)
market-sidebar.tsx

---

## [Market Cards] - Scrollable Multi-Outcome Options - 2026-03-24

### Summary
Multi-outcome market cards (3-4 options) now have a scrollable options area with max-height 132px. Users can scroll within the card to see all outcomes without clicking into the detail page. Binary cards (2 options) remain unchanged. Added `scrollbar-thin` utility class for subtle 3px scrollbar.

### Files Modified (2)
market-card.tsx, globals.css

---

## [Profile Page] - Portfolio Integration + Polish - 2026-03-24

### Summary
Rebuilt profile page with visible `#2a2a2e` borders, removed dummy data (followers/following, category distribution, withdraw/deposit), integrated real portfolio data from `useUserPredictions`. The profile page now serves as the full portfolio view with positions table, Active/Closed sub-tabs, search, P&L display, and privacy toggle.

### Changes
- **Borders:** All card/section borders use `#2a2a2e` (lighter, more visible)
- **User card:** Real stats grid (Predictions, Win Rate, Created, Wins) instead of followers/following
- **Net Worth:** Shows real volume, win rate, trades; P&L summary bar for own profile
- **Balance:** Simplified to ALEO balance + Sync Wallet button (removed fake withdraw/deposit)
- **Removed:** Category Distribution card, followers/following, withdraw/deposit buttons
- **Trades table:** Full positions table with Market, Outcome, Staked, Value, P&L columns
- **Sub-tabs:** Active/Closed pills with white active state and count badges
- **Privacy mode:** Eye toggle to mask financial values
- **Search:** Filter positions by market name or outcome
- **Claimable/Refundable badges:** Shown inline on position rows

### Files Modified (1)
profile/[address]/page.tsx

---

## [Profile Page] - Opinion Trade Style Redesign - 2026-03-24

### Summary
Rebuilt profile page to match Opinion Trade's 3-column layout: User Card (avatar, address, followers/following), Net Worth (volume/profit stats, time period pills, chart area), and Balance Spot (token row, withdraw/deposit buttons). Added Category Distribution donut card, Trades/Watchlist tabs with sub-tabs (Position, Open Orders, Closed Orders, Transactions, Resolution), and a positions table with column headers.

### Files Modified (1)
profile/[address]/page.tsx

---

## [Create Page] - Creative Redesign - 2026-03-24

### Summary
Complete creative overhaul of the Create Market page. Two-column layout with live preview sidebar, hero question input, collapsible advanced settings, and visual how-it-works guide.

### Key Changes
- **Two-column layout:** Form (3 cols) + live preview sidebar (2 cols) on desktop, stacks on mobile
- **Hero question input:** Large, borderless input as the focal point of the page
- **Category pills:** Rounded-full with color-tinted backgrounds on active state
- **Outcomes:** Colored left border bars (green/red/blue/amber), rounded-full count selector
- **Deadline:** Equal-width pill buttons with white active state
- **Advanced Settings:** Collapsible section for token, bond, and image fields (reduces noise)
- **Live preview:** Sticky sidebar showing real-time market card preview as user fills the form
- **How it works:** 3-step numbered guide (Create → Fund → Trade)
- **Bond summary:** Card showing bond amount, token, and category at a glance

### Files Modified (1)
create/page.tsx

---

## [UI Cleanup] - Deep Visual Polish Pass - 2026-03-24

### Summary
Comprehensive UI cleanup across all 12 frontend files. Darker, more minimal color palette (#090909 bg, #111113 cards, #1a1a1e borders). Smaller, tighter typography (13px base). Reduced visual noise — lighter borders, no unnecessary icons, subtler hover states. Consistent spacing rhythm across all components.

### Key Changes
- **Color palette:** Deeper blacks (#090909 bg, #111113 surfaces, #1a1a1e borders, #3a3a3e muted text)
- **Navbar:** Plain text nav links (bold white active, no pill bg), rounded-full search/connect, "Portfolio $X / Balance X" labels, clean circular avatar
- **Category bar:** Rounded-md pills for active state instead of underline, sort chips match style, compact "+ Create" link
- **Market cards:** Tighter spacing, subtler borders (border-[#1a1a1e]/50 dividers), smaller footer, no BarChart3 icon
- **Sidebar:** Narrower (280px), compact mini market items, smaller text
- **Event detail:** Reduced heading sizes (xl/2xl), compact stats row, shorter chart, cleaner rules section
- **Trading panel:** "Place Order" header, tighter spacing (p-4, space-y-3), smaller buttons/inputs, more subdued backgrounds (#0a0a0a wells)
- **Leaderboard:** Compact table (3xl max-width), smaller columns, subtle row borders
- **Profile:** Smaller avatar (44px), compact stat cards, tighter layout
- **Create:** Compact form sections (p-3.5), shorter deadline labels (1D/3D/1W/2W/1M), smaller category pills
- **Footer:** Minimal — "Manifold v8 · Aleo" almost invisible, compact stats
- **globals.css:** Thinner scrollbar (4px), transparent track, fade-in animation, deeper background

### Files Modified (12)
globals.css, navbar.tsx, market-sidebar.tsx, market-card.tsx, featured-market.tsx, page.tsx, event-detail.tsx, trading-panel.tsx, leaderboard/page.tsx, profile/[address]/page.tsx, create/page.tsx, footer-stats.tsx

---

## [UI Revamp] - Opinion Trade Style Overhaul - 2026-03-24

### Summary
Complete frontend UI revamp inspired by Opinion Trade (app.opinion.trade). Cleaner layout, better information hierarchy, inline YES/NO pill buttons on market cards, horizontal text-only category bar, right sidebar with New/Live markets, and consistent dark theme. All business logic, privacy features, and transaction flows unchanged. Blue accent (#4b8cff) retained.

### Visual Changes
- **Color theme:** Page bg → #0d0d0d, cards → #141416, borders → #1e1e21, Yes → #22c55e, No → #ef4444
- **Navbar:** Text-only nav tabs with pill background on active, "/" shortcut hint in search, gradient avatar, cleaner balance chip
- **Category bar:** Text-only horizontal links with underline active state, sort + "Create" button on right
- **Market cards:** Each option as a row with label + percentage + YES/NO pill buttons (green/red), compact layout
- **Home page:** Removed carousel, added right sidebar (New Markets + Live Markets), 3-col grid flows immediately under category bar
- **Featured market:** Carousel removed entirely (returns null)
- **Event detail:** Cleaner header with inline stats, option dots with percentages, Rules tab, chart in card container
- **Trading panel:** +/- amount buttons, compact on-chain stats, cleaner outcome selection, "To Win" in green
- **Leaderboard:** Tab-style sort (Volume Whales / P&L Winners / Win Rate), time period chips (All/30d/7d/24h), emoji medals for top 3
- **Profile:** Horizontal stat cards alongside avatar, compact layout
- **Create:** Rounded-lg inputs (not xl), consistent bg-[#0d0d0d] wells
- **Footer:** Stats row + minimal links footer with version indicator

### Files Modified (12)
globals.css, navbar.tsx, market-sidebar.tsx, market-card.tsx, featured-market.tsx, page.tsx (home), event-detail.tsx, trading-panel.tsx, leaderboard/page.tsx, profile/[address]/page.tsx, create/page.tsx, footer-stats.tsx

### Constraints Respected
- No hooks modified (DO NOT TOUCH list)
- No providers.tsx changes
- No business logic changes
- No per-user betting data exposed
- No glassmorphism reintroduced

---

## [UI Refactoring] - True Black Color Palette + Live Markets Section - 2026-03-24

### Summary
Comprehensive color palette shift to true black (#030303) inspired by Opinion.trade. Updated all 16 frontend files with darker backgrounds, softer borders, and subtler hover states. Added new "Live Markets" horizontal scroll section on homepage. Zero business logic changes.

### Color Palette Changes
| Token | Old | New |
|-------|-----|-----|
| Page background | #0d0f13 | #030303 |
| Card surface | #161820 | #0f1114 |
| Card hover | #1c1f2a | #151820 |
| Borders | #23262f | #1a1d24 |
| Input wells | #0d0f13 | #080a0e (create page) |
| Hover borders | #2f3340 | #252830 |

### New Feature
- **Live Markets section** — Horizontal scrollable row of active/live markets between the filter bar and market grid on homepage. Shows market title, lead option %, volume, and animated green live dot. Only appears when there are live markets.

### Files Modified (16)
globals.css, navbar.tsx, market-sidebar.tsx, market-card.tsx, featured-market.tsx, page.tsx (home), event-detail.tsx, trading-panel.tsx, comments.tsx, activity-feed.tsx, create/page.tsx, leaderboard/page.tsx, profile/[address]/page.tsx, portfolio.tsx, footer-stats.tsx, CHANGELOG.md

---

## [UI Refactoring] - Opinion.trade-Inspired Visual Overhaul - 2026-03-23

### Summary
Major frontend visual refactoring inspired by Opinion.trade's clean, organized UI patterns. Zero business logic changes — purely layout, styling, typography, and information hierarchy improvements. All hooks, wallet integrations, and transaction flows remain untouched.

### Changes

1. **Navbar redesign** — Reduced height from 64px to 56px. Replaced background-pill active state with underline indicator (`border-b-2 border-[#4b8cff]`). Cleaner, more minimal navigation.

2. **Filter bar overhaul** — Replaced sort dropdown menu with inline horizontal chip buttons on the same row as category filters. Active chips use `bg-[#4b8cff]/10` accent style. Added scroll-fade CSS mask on horizontal overflow. Category counts hidden on mobile for cleaner look.

3. **Market card redesign** — Binary markets now display options side-by-side (Yes | No columns with probability + Buy button). Removed generic category icons (only show custom market images when available). Volume display made prominent in footer (`text-sm font-semibold`). Subtler card borders (`#1e2028`). Updated skeleton loader to match.

4. **Featured carousel simplification** — Reduced padding and min-height (380px → 260px). Removed circular SVG timer ring. Outcomes displayed as horizontal inline row instead of vertical stack. Tighter title sizing and footer metrics.

5. **Home page 3-column grid** — Changed from 4-column to 3-column layout (`xl:grid-cols-3`) for larger, more readable cards. Added "All Markets" section header with market count. Reduced skeleton count from 8 to 6.

6. **Market detail polish** — Replaced animated sliding tab indicator with simple `border-b-2` active state. Stats wrapped in chip-style pill elements for cleaner hierarchy. Tighter spacing throughout.

7. **Trading panel refinement** — Tighter section spacing (`mb-6` → `mb-4`). Larger touch targets on outcome rows. Section header slightly smaller (`text-base`). All transaction logic untouched.

8. **Create market page** — Added 3 clear section headers (Market Details, Outcomes & Deadline, Token & Bond) with uppercase tracking-wider styling and increased spacing between groups.

9. **Leaderboard** — Changed #1 rank color from blue to gold (#FFD700) for proper visual hierarchy.

10. **Profile page** — Wrapped stat cards in card containers with `bg-[#161820] rounded-xl border` for better visual grouping.

11. **Portfolio** — Added subtle card backgrounds to stat grid items.

12. **Footer stats** — Reduced font sizes for subtlety. Added `font-mono tabular-nums` to values.

13. **Global CSS** — Added `scroll-fade` utility class for horizontal scrollable bars with edge gradient masks.

### Design Principles Applied
- Opinion.trade visual reference (layout, hierarchy, spacing)
- Horizontal chip-based navigation (no dropdowns for filters/sort)
- Side-by-side binary option display on market cards
- Prominent volume metrics
- Subtler borders, tighter spacing
- Section headers for content organization

### Files Changed
- `app/globals.css` — scroll-fade utility
- `app/page.tsx` — 3-column grid, section header, reduced padding
- `components/navbar.tsx` — height, underline tabs
- `components/market/market-sidebar.tsx` — inline sort chips, scroll-fade
- `components/market/market-card.tsx` — binary side-by-side, icons, volume, borders
- `components/market/featured-market.tsx` — compact carousel, horizontal outcomes
- `components/market/event-detail.tsx` — simplified tabs, chip stats
- `components/market/trading-panel.tsx` — tighter spacing
- `app/create/page.tsx` — section headers
- `app/leaderboard/page.tsx` — gold rank color
- `app/profile/[address]/page.tsx` — stat card containers
- `components/portfolio.tsx` — stat card backgrounds
- `components/footer-stats.tsx` — subtler sizing

### NOT Changed (Preserved)
- All hooks (use-prediction, use-predict-token, use-reveal-prediction, use-collect-winnings, use-dispute, use-refund, use-wallet-balance)
- components/providers.tsx (wallet setup)
- All @provablehq imports
- All transaction flows and business logic
- Oracle and contract directories

---

## [Security Audit Round 2] - Privacy, Admin Controls, Auth Hardening - 2026-03-23

### Changes

1. **Removed console.logs leaking data** — Stripped all debug `console.log` statements from `hooks/use-on-chain-pool.ts` (6 lines: pool data, fetch status) and `hooks/use-user-predictions.ts` (6 lines: raw wallet records, parsed results, portfolio debug, enrichment debug). These were leaking on-chain data and wallet record contents to browser DevTools.

2. **Admin Lock/Resolve Market UI** — Added "Lock Market" and "Resolve Market" sections to `app/admin/page.tsx`. Lock section shows dropdown of pending markets, calls `lock_pool` on-chain transition. Resolve section shows dropdown of locked markets with winning option selector (colored buttons matching Option A/B labels), calls `resolve_pool` transition. Both use same `executeTransaction` pattern as existing hooks.

3. **API auth hardening (Bearer token)** — Added `ADMIN_API_SECRET` check to `app/api/markets/route.ts` POST handler. If env var is set, requires `Authorization: Bearer <secret>` header. Admin page sends this header automatically via `NEXT_PUBLIC_ADMIN_API_SECRET`. On-chain admin check (`assert_eq(self.caller, ADMIN)`) remains the true security boundary.

4. **Portfolio privacy toggle** — Added Eye/EyeOff toggle button next to Portfolio header in `components/portfolio.tsx`. When active, replaces all monetary values (Total Staked, Net P&L, Biggest Win, Volume Traded, position Value, position P/L) with `•••••`. Preference persisted in localStorage (`portfolio_privacy`). Default: visible. Protects against screen-sharing/shoulder-surfing.

5. **Created `.env.local.example`** — Added template with real on-chain admin address (`aleo12zz8gk...`), `ADMIN_API_SECRET`, `NEXT_PUBLIC_ADMIN_API_SECRET`, and `NEXT_PUBLIC_DEV_MODE`.

### Items already resolved in BlockSeer (skipped)
- Claim Winnings UI: already exists in `hooks/use-collect-winnings.ts` and `components/market/trading-panel.tsx`
- Hardcoded $1.50/ALEO: not present — uses `formatTokenAmount()` from `lib/tokens.ts`

### Files Changed
- `hooks/use-on-chain-pool.ts` — removed 6 console.logs
- `hooks/use-user-predictions.ts` — removed 6 console.logs
- `app/admin/page.tsx` — added Lock/Resolve sections, auth header on create
- `app/api/markets/route.ts` — added Bearer token auth on POST
- `components/portfolio.tsx` — added privacy toggle
- `.env.local.example` — NEW: env var template

### Verification
- `npm run build` passes with no errors

---

## [UI Polish] - Borderless layout + Comment system upgrade - 2026-03-23

### Changes

1. **Borderless left-column cards** — Removed `border border-[#23262f]` from Hero Card, Price Chart, About Section, Social Proof Bar, and On-Chain Pool Stats. Only the Place Order panel (right column) retains borders. Matches Polymarket/Kalshi visual style.

2. **Comment sentiment** — Users can tag comments as Bullish or Bearish via toggle buttons. Sentiment displays as a colored badge on each comment.

3. **Single-level reply threading** — Top-level comments have a Reply button. Replies render indented with a left border under their parent. Replies cannot be replied to (single level only). Parent validation ensures replies point to existing top-level comments.

### DB Migration
- Added `sentiment TEXT` and `parent_id INTEGER REFERENCES comments(id)` columns to comments table (idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`)

### Files Changed
- `Frontend/components/market/event-detail.tsx` — border removal
- `Frontend/components/market/comments.tsx` — sentiment toggle, reply UI, threaded rendering, borderless
- `Frontend/hooks/use-comments.ts` — updated Comment type + postComment with sentiment/parentId
- `Frontend/app/api/comments/route.ts` — proxy forwards sentiment + parent_id
- `Oracle/src/api.ts` — POST endpoint accepts/validates sentiment + parent_id
- `Oracle/src/db.ts` — schema migration + updated addComment()
- `Oracle/src/types.ts` — CommentRow type updated

---

## [Privacy Fix] - Hide per-option stakes until resolution - 2026-03-23

### Problem
The "On-Chain Pool Stats" section on the market detail page showed per-option stake breakdowns (e.g., "Anthropic Stakes: 50.00 ALEO") in real time. This contradicts BlockSeer's commit-reveal privacy model — during the reveal window, users who haven't revealed yet could see the pool distribution before revealing.

### Root Cause
The component rendered `market.optionStakes[i]` unconditionally regardless of market status.

### Fix
Per-option breakdown now only renders when `market.status === 'resolved'`. Before resolution, a "Revealed after resolution" message with a shield icon is shown instead. Total Pool and Predictions count remain visible at all times (aggregate data, no privacy leak).

### Files Changed
- `Frontend/components/market/event-detail.tsx` — conditional rendering of per-option stakes

---

## [v8 Upgrade] - Governance-Ready Prediction Contract - 2026-03-20

### Contract Changes (`prediction/src/main.leo`)
- **Program ID:** `manifoldpredictionv7.aleo` → `manifoldpredictionv8.aleo`
- **New mapping:** `protocol_params: u8 => u64` — stores fee_bps (1), dispute_window (2), min_bond (3)
- **New transitions:** `init_params()` (sets defaults), `update_param(param_type, new_value)` (admin applies governance)
- **`collect_winnings`:** Added `fee_bps: u64` parameter, verified against `protocol_params` in finalize
- **`collect_win_token`:** Added `fee_bps: u64` parameter, verified against `protocol_params` in finalize
- **`create_pool_public`:** MIN_BOND check moved to finalize, reads from `protocol_params` mapping
- **`claim_bond` / `dispute_pool` / `fin_collect` / `fin_collect_token`:** Dispute window read from `protocol_params` mapping
- **Constants renamed:** `PROTOCOL_FEE_BPS` → `DEFAULT_FEE_BPS`, `DISPUTE_WINDOW_BLOCKS` → `DEFAULT_DISPUTE_WIN`, `MIN_BOND` → `DEFAULT_MIN_BOND` (used as fallbacks via `Mapping::get_or_use`)
- **Deployed:** tx `at1e7q993a9t06zsetqjxmfsw2jerppdwl8wu6fda87jn2j96pftgpq5kp90f` (30.53 ALEO)
- **Initialized:** `init_params` called, tx `at1lyw7838sv6kp3jtf6ujwahr5a8krumurexd7ksnaue20k6zulups7rw706`

### Frontend Sync (10 files)
- All `manifoldpredictionv7` → `manifoldpredictionv8` across: `aleo-client.ts`, `providers.tsx`, all 6 hooks, `trading-panel.tsx`, `use-user-predictions.ts`
- `use-collect-winnings.ts`: Added `'200u64'` fee_bps input at index 6, updated `recordIndices` from `[6]` to `[7]`

### Oracle Sync
- `config.ts`: PROGRAM_ID and PROGRAM_SOURCE updated to v8, added `protocol_params` mapping to embedded source

### Governance Bridge
- `manifold_gov.aleo` (deployed separately) → votes pass → admin calls `update_param()` on `manifoldpredictionv8.aleo` → live parameter change
- All three governable params: fee_bps, dispute_window, min_bond

### Verification
- `leo build` ✓, `npm run build` ✓, `npx tsc --noEmit` ✓

---

## [Phase 3] - Privacy Moat + UI Polish - 2026-03-20

### Task 3.1: Privacy UI — Surface ZK Features
- **Market cards:** Added violet "ZK-Protected" shield badge on sealed-phase markets (`market-card.tsx`)
- **Event detail:** Contextual privacy banner — violet (sealed), blue (reveal window), green (resolved) with Shield/Unlock/Check icons (`event-detail.tsx`)
- **Trading panel:** Collapsible "Why is this private?" section with 3 ZK privacy bullet points, collapsed by default (`trading-panel.tsx`)
- **Homepage:** Hero text changed to "Predict Without Being Watched" with ZK subtext (`app/page.tsx`)

### Task 3.2: Governance Token Skeleton — Deployed
- **New project:** `governance/` directory with `manifold_gov.aleo` program
- **GovToken record:** Private governance token with `owner` and `amount`
- **Proposal struct:** `id`, `proposer`, `param_type` (fee/dispute_window/min_bond), `new_value`, vote tallies, status, deadline
- **6 transitions:** `initialize`, `mint_gov`, `transfer_gov`, `create_proposal`, `vote`, `end_proposal`
- **Governable params:** protocol fee (200 BPS), dispute window (2880 blocks), min bond (10M microcredits)
- **Anti-abuse:** Double-vote prevention via `voter_record` mapping, quorum requirement (1000 tokens)
- **Verification:** `leo build` passes cleanly (158 statements)
- **Deployed:** `manifold_gov.aleo` live on testnet (tx: `at1um54tjqgx42nsqgauxed83pqdlgva2xf0ag7gx4n4ce6cu20ug8qr4phm4`)
- **Initialized:** Default params set — fee=200, dispute_window=2880, min_bond=10000000 (tx: `at1m93lt4er60j4s8yusjcpqnnwm0tl4tk2q6m92mrm2dmdar4r45yswsv308`)
- **Cost:** 9.7 ALEO (deployment) + 0.003 ALEO (initialize)

### Task 3.4: UI Polish Pass
- **Micro-interactions:** Success checkmark animation (animate-check-fade), submit button hover scale/press effect (`trading-panel.tsx`, `tailwind.config.ts`)
- **Error states:** XCircle icon + "Dismiss and try again" button for transaction errors (`trading-panel.tsx`)
- **Tab transitions:** Slide+fade animation on Chart/About tab switching (`event-detail.tsx`)
- **Empty states:** Redesigned with context-aware icons, descriptive text, "Browse Markets" CTA link (`portfolio.tsx`, `leaderboard/page.tsx`)
- **Responsive fixes:**
  - Portfolio stat cards: `grid-cols-2 sm:grid-cols-3 md:grid-cols-6` for mobile wrapping
  - Leaderboard table: `overflow-x-auto` with `min-w-[520px]` for mobile scroll
  - Market detail: `px-4 sm:px-6 py-6 sm:py-10` padding
  - Create page: deadline/token grid stacks on mobile (`grid-cols-1 sm:grid-cols-2`)
  - Event detail: `flex-wrap` on header badges

### Verification
- `npm run build` passes cleanly

---

## [Pre-Deploy] - Smart Contract Security Audit & Fixes - 2026-03-20

### Security Audit Findings (6 fixes applied)

**Fix #1 — `create_pool` duplicate check (HIGH)**
- **Bug:** Admin `create_pool` could overwrite an existing pool, destroying all stakes
- **Root cause:** `finalize_create_pool` had no `Mapping::contains` check (but `create_pool_public` did)
- **Fix:** Added `assert(!exists)` check to `finalize_create_pool`
- **File:** `prediction/src/main.leo`

**Fix #2 — `lock_pool` status check (HIGH)**
- **Bug:** Any pool (resolved, cancelled, disputed) could be re-locked by admin
- **Root cause:** `finalize_lock_pool` had no status assertion
- **Fix:** Added `assert_eq(pool.status, 0u8)` — only open pools can be locked
- **File:** `prediction/src/main.leo`

**Fix #3 — `resolve_pool` status check (HIGH)**
- **Bug:** Any pool could be "resolved" regardless of status, allowing re-resolution with different winning_option
- **Root cause:** `finalize_resolve_pool` had no status assertion
- **Fix:** Added `assert_eq(pool.status, 1u8)` — only locked pools can be resolved
- **File:** `prediction/src/main.leo`

**Fix #17 — `withdraw_fees` transition (MEDIUM)**
- **Bug:** 2% protocol fees deducted from payouts were locked in program balance forever
- **Root cause:** No transition existed to withdraw accumulated fees
- **Fix:** Added `withdraw_fees(amount)` admin-only transition using `transfer_public_to_private`
- **File:** `prediction/src/main.leo`

**Fix #5 — `cancel_pool` expanded status support (LOW)**
- **Bug:** Only disputed (status 3) pools could be cancelled — admin couldn't cancel bad open/locked markets
- **Root cause:** `assert(pool.status == 3u8)` was too restrictive
- **Fix:** Now accepts open (0), locked (1), or disputed (3) pools
- **File:** `prediction/src/main.leo`

**Fix #15 — `slash_bond` transition (MEDIUM)**
- **Bug:** No mechanism to penalize bad market creators — bonds on cancelled pools were stuck forever
- **Root cause:** Missing transition (listed in contract rules but never implemented)
- **Fix:** Added `slash_bond(pool_id, bond_amount)` admin-only transition — sends bond to admin on cancelled pools
- **File:** `prediction/src/main.leo`

### Verification
- `leo build` passes with no errors (2 pre-existing warnings about `self.caller` as record owner)

---

## [Phase 2] - Production Features: WebSockets, Comments, Leaderboard, Notifications, Profiles - 2026-03-20

### Added — WebSocket Server (Oracle)
- **New file: `Oracle/src/websocket.ts`** — Socket.IO server with event broadcasting
- **Modified `Oracle/src/index.ts`** — HTTP server wraps Express app, WebSocket attached via `createServer()`
- **Modified `Oracle/src/worker.ts`** — Emits `market_locked`, `market_resolved`, `market_disputed` events on state transitions
- **Modified `Oracle/src/api.ts`** — Emits `prediction_placed` and `market_created` events on POST endpoints
- **Event schema:** `{ type, marketId, data, timestamp }` broadcast on `market_event` channel
- **Dependency:** `socket.io` added to Oracle

### Added — Comments System
- **Oracle:** `comments` table (id, market_id, wallet_address, content, created_at) with index
- **Oracle:** `CommentRow` type in `types.ts`, `getComments()`/`addComment()` in `db.ts`
- **Oracle:** `GET /markets/:id/comments` and `POST /markets/:id/comments` routes with 30s per-wallet rate limiting
- **Frontend:** `hooks/use-comments.ts` — React Query hook for fetch/post with 30s refresh
- **Frontend:** `app/api/comments/route.ts` — Next.js proxy to Oracle
- **Frontend:** `components/market/comments.tsx` — Comment list with gradient avatars, post form, character counter
- **Frontend:** `app/market/[id]/page.tsx` — Comments section added below EventDetail

### Added — Leaderboard
- **Oracle:** `getLeaderboard(sort, limit)` and `getUserStats(address)` in `db.ts` — aggregates predictions + markets
- **Oracle:** `LeaderboardEntry` and `UserStats` types in `types.ts`
- **Oracle:** `GET /leaderboard?sort=volume|winrate|pnl&limit=20` and `GET /users/:address/stats` routes
- **Oracle:** `wallet_address` column added to predictions table (migration), indexes added
- **Oracle:** `addPrediction()` updated to accept optional `wallet_address` parameter
- **Frontend:** `hooks/use-leaderboard.ts` — React Query hook
- **Frontend:** `app/api/leaderboard/route.ts` — Next.js proxy
- **Frontend:** `app/leaderboard/page.tsx` — Sortable table (P&L, Volume, Win Rate) with rank colors, gradient avatars
- **Frontend:** Navbar updated — "Leaderboard" link with Trophy icon in desktop + mobile nav

### Added — Notifications
- **Frontend:** `lib/notification-store.ts` — LocalStorage-backed notification persistence (max 50, deduplication)
- **Frontend:** `hooks/use-notifications.ts` — Detects market state changes (reveal open/closing, resolved, claimable, disputed)
- **Frontend:** `components/notification-bell.tsx` — Bell icon with unread badge + dropdown panel
- **Frontend:** Navbar updated — NotificationBell inserted between balance display and account button
- **Notification types:** reveal_opening, reveal_closing_soon, market_resolved, winnings_claimable, dispute_filed
- **Zero dependencies** — Pure React + LocalStorage

### Added — WebSocket Activity Feed (Frontend)
- **Frontend:** `lib/websocket-client.ts` — Singleton Socket.IO client with reconnection
- **Frontend:** `hooks/use-activity-feed.ts` — WebSocket event subscription with 50-event buffer
- **Frontend:** `components/market/activity-feed.tsx` — Updated to optionally use WebSocket hook, shows Live/Paused indicator
- **Dependency:** `socket.io-client` added to Frontend
- **Backward compatible** — Still accepts `activities` prop for static data

### Added — User Profiles
- **Frontend:** `hooks/use-user-stats.ts` — React Query hook for `/api/users/:address/stats`
- **Frontend:** `app/api/users/[address]/stats/route.ts` — Next.js proxy
- **Frontend:** `app/profile/[address]/page.tsx` — Profile page with stat cards (volume, win rate, predictions, markets created)
- **Frontend:** Navbar account dropdown — "View Profile" link added

### Files Changed (Phase 2)
**Oracle (modified):** `index.ts`, `api.ts`, `db.ts`, `worker.ts`, `types.ts`, `package.json`
**Oracle (new):** `websocket.ts`
**Frontend (modified):** `navbar.tsx`, `activity-feed.tsx`, `market/[id]/page.tsx`, `package.json`
**Frontend (new):** `websocket-client.ts`, `notification-store.ts`, `use-activity-feed.ts`, `use-notifications.ts`, `use-comments.ts`, `use-leaderboard.ts`, `use-user-stats.ts`, `notification-bell.tsx`, `comments.tsx`, `leaderboard/page.tsx`, `profile/[address]/page.tsx`, `api/comments/route.ts`, `api/leaderboard/route.ts`, `api/users/[address]/stats/route.ts`

### Verification
- `cd Oracle && npx tsc --noEmit` — PASS
- `cd Frontend && npm run build` — PASS (13 routes, all compiled)

---

## [Unreleased] - v6→v7 Migration: All References Updated - 2026-03-19

### Fixed — v6→v7 Program ID Migration
- **All frontend hooks updated to v7** — `use-prediction.ts`, `use-predict-token.ts`, `use-reveal-prediction.ts`, `use-collect-winnings.ts`, `use-dispute.ts`, `use-refund.ts`, `use-user-predictions.ts` all now reference `manifoldpredictionv7.aleo`
- **providers.tsx updated** — Wallet adapter programs array now uses v7 program ID
- **aleo-client.ts AleoPool interface updated** — Added `option_c_stakes`, `option_d_stakes`, `total_stakes_opt_c`, `total_stakes_opt_d`, `num_options` fields; options array expanded to 4 elements; `parsePoolStruct()` updated for new field names
- **use-collect-winnings.ts v7 signature** — `CollectParams` now includes `optionCStakes`/`optionDStakes`; inputs array passes 6 pool-data params; `recordIndices` updated from `[4]` to `[6]`
- **trading-panel.tsx collect call** — Passes `optionCStakes`/`optionDStakes` to `collectWinnings()`
- **use-user-predictions.ts multi-outcome P&L** — `computePnL()` now handles options 1-4 via switch on `winningOption`
- **deploy.sh updated** — All references changed from v6 to v7
- **Documentation updated** — CLAUDE.md, README.md, AGENTS.md, `.claude/rules/contract.md`, `.claude/rules/oracle.md` all reference v7 with correct transition count (15)
- **Root cause**: Phase 1 agents correctly followed "DO NOT TOUCH" rules on hooks, but no integration task was created to update PROGRAM_ID constants inside those protected files

### Files Changed
`Frontend/lib/aleo-client.ts`, `Frontend/hooks/use-prediction.ts`, `Frontend/hooks/use-predict-token.ts`, `Frontend/hooks/use-reveal-prediction.ts`, `Frontend/hooks/use-collect-winnings.ts`, `Frontend/hooks/use-dispute.ts`, `Frontend/hooks/use-refund.ts`, `Frontend/hooks/use-user-predictions.ts`, `Frontend/components/providers.tsx`, `Frontend/components/market/trading-panel.tsx`, `prediction/deploy.sh`, `CLAUDE.md`, `README.md`, `AGENTS.md`, `.claude/rules/contract.md`, `.claude/rules/oracle.md`

---

## [Unreleased] - Phase 1 Complete: Multi-Outcome, Permissionless, Stablecoins, On-Chain Odds - 2026-03-19

### Added — Smart Contract (v7)
- **Multi-outcome markets (2-4 options)** — Pool struct extended with `option_c_stakes`, `option_d_stakes`, `num_options`, `total_stakes_opt_c`, `total_stakes_opt_d`. All transitions validate option against `num_options`. Payout calculation via `get_winning_stakes()` helper. (Task 1.3)
- **Permissionless market creation** — New `create_pool_public` transition: anyone can create a pool by posting a bond (minimum 10 ALEO). Bond tracked in `pool_bonds`/`pool_creators` mappings. New `claim_bond` transition for creator to reclaim after clean resolution. (Task 1.6)
- **Program upgraded to `manifoldpredictionv7.aleo`** — Identifiers shortened for 31-byte Leo limit (`fin_predict_token`, `fin_reveal`, `fin_collect`, `collect_win_token`, etc.)

### Added — Oracle
- **`--token-id` CLI option** — `create-market` command now accepts `--token-id <id>` (default '0'). Passes through to on-chain `create_pool` and DB. (Task 1.2)
- **Multi-outcome DB + API** — New columns: `option_c_label`, `option_d_label`, `option_c_stakes`, `option_d_stakes`, `num_options`. Predictions table CHECK constraint expanded to allow options 1-4. `POST /markets` accepts `num_options`, `option_c_label`, `option_d_label`. All API responses enriched with new fields. Worker updated for v7 `create_pool` signature with 4-element options array. (Task 1.4)
- **Permissionless market endpoint** — New `POST /markets/public` for user-created markets. New `creator_address`/`bond_amount` columns. `GET /markets?creator=public` filter. (Task 1.7)
- **Config updated to v7** — `PROGRAM_ID` → `manifoldpredictionv7.aleo`, `PROGRAM_SOURCE` updated with v7 IR including new Pool struct, mappings, and transitions.

### Added — Frontend
- **Stablecoin token mapping** — `tokens.ts` now has USDCx (`3443843282313283355522573239085696902919850365217539366784739393210722344986`) and USAD (`1720656054148968416707556309956890880948256853809961073853568298182367621055`) with correct symbols, names, and 6 decimal places. (Task 1.1)
- **Real pari-mutuel odds** — `calculateOrderSummary` replaced placeholder with real math: `odds = totalStaked / optionStakes`, `potentialReturn = amount * odds`, 2% fee deducted. Trading panel shows implied probability from on-chain data. Event detail shows On-Chain Pool Stats card. (Task 1.8)
- **Multi-outcome UI** — Dynamic 2-4 option buttons in trading panel and market cards. Color scheme: green/red/blue/amber. `Market` type extended with `numOptions`, `optionLabels[]`, `optionPrices[]`, `optionStakes[]`. `OutcomeType` updated. `apiMarketToMarket()` parses all new Oracle fields. (Task 1.5)
- **Create Market page** — New `/create` page for permissionless market creation. Form: title, description, 2-4 option labels, deadline, bond amount, token denomination. Calls `create_pool_public` via wallet. Design system compliant. (Task 1.7)
- **Navigation** — "Create" link added to navbar (desktop + mobile) with Plus icon.
- **API proxy** — `app/api/markets/public/route.ts` proxies to Oracle's `/markets/public`.

### Files Created
`Frontend/app/create/page.tsx`, `Frontend/app/api/markets/public/route.ts`

### Files Modified
`prediction/src/main.leo`, `prediction/program.json`, `Oracle/src/config.ts`, `Oracle/src/types.ts`, `Oracle/src/db.ts`, `Oracle/src/api.ts`, `Oracle/src/worker.ts`, `Oracle/src/cli.ts`, `Frontend/lib/tokens.ts`, `Frontend/lib/utils.ts`, `Frontend/lib/api-client.ts`, `Frontend/types/index.ts`, `Frontend/hooks/use-aleo-pools.ts`, `Frontend/hooks/use-on-chain-pool.ts`, `Frontend/components/market/trading-panel.tsx`, `Frontend/components/market/event-detail.tsx`, `Frontend/components/market/market-card.tsx`, `Frontend/components/navbar.tsx`

### Verification
- `cd prediction && leo build` — PASSES
- `cd Oracle && npx tsc --noEmit` — PASSES
- `cd Frontend && npm run build` — PASSES

---

## [Unreleased] - Documentation & Agent Guardrails Overhaul - 2026-03-19

### Added — Agent Coordination Infrastructure
- **Created `.claude/rules/` directory** with modular, path-scoped rule files:
  - `frontend.md` — design system colors, wallet adapter patterns, transaction execution details, DO NOT TOUCH list, common mistakes
  - `contract.md` — Leo language constraints, all 12 transition signatures, mapping details, constants
  - `oracle.md` — API endpoint list with full response TypeScript interface, worker lifecycle, backward compatibility rules
- **Created `AGENTS.md`** — Team coordination protocol with file ownership boundaries, task discipline rules, cross-agent dependency protocol, communication format, and anti-hallucination rules
- **Created `ROADMAP.md`** — 3-phase build plan (17 tasks) with acceptance criteria, dependencies, and execution order

### Changed — CLAUDE.md
- **Rewritten for conciseness** — Reduced from ~198 lines to ~120 lines by moving domain-specific rules to `.claude/rules/`
- Added reference to modular rules files
- Added agent team model table with verification commands
- Consolidated DO NOT TOUCH and DO NOT REDO lists

### Changed — README.md
- **Added "Technical Innovation" section** — Three novel capabilities (trustless blind betting, MEV resistance, privacy-preserving disputes)
- **Added "Sponsor Integrations" section** — Detailed Aleo blockchain usage (Leo, credits.aleo, token_registry.aleo, provablehq SDK)
- **Added "Roadmap" section** — Three timeframes (Immediate, 3 Months, 6 Months) with specific milestones
- **Added "Version History" table** — All 6 deployed program versions with key changes

### Changed — MEMORY.md
- Restructured with hackathon judging criteria (ZK Proof Usage is #1)
- Added competitive moat analysis and strategic positioning
- Added reference to modular rules files

### Why
Judge feedback demanded differentiation. Research showed winning Aleo hackathon projects have: Technical Innovation sections, sponsor integration callouts, architecture diagrams, and clean documentation. Modular `.claude/rules/` files prevent agent hallucination by providing exact type signatures and constants scoped to each domain.

### Files Created
`.claude/rules/frontend.md`, `.claude/rules/contract.md`, `.claude/rules/oracle.md`, `AGENTS.md`, `ROADMAP.md`

### Files Modified
`CLAUDE.md`, `README.md`, `CHANGELOG.md`, `MEMORY.md`

---

## [Unreleased] - README Overhaul - 2026-03-11

### Changed
- **Complete README rewrite** — Replaced outdated README (referenced old program ID `predictionprivacyhackviii.aleo`, missing features) with comprehensive documentation covering: architecture diagrams, all 12 smart contract transitions, privacy model overview, trust model comparison, full setup instructions, project structure, security considerations, and tech stack

---

## [Unreleased] - Combined Oracle Process (API + Worker) - 2026-03-09

### Changed — Oracle
- **Combined API + Worker into single process** — Created `src/index.ts` that starts both the Express API server and the background worker loop in one process. Render (or any host) now only needs one service with `npm start` instead of running `npm run api` and `npm run worker` separately
- **Refactored `api.ts` to export Express app** — `app` and `PORT` are now exported; the server only auto-listens when `api.ts` is run directly (preserving backward compatibility)
- **Added `start` script to `package.json`** — `npm start` runs the combined entry point

### Why
All 7 production markets were stuck at "pending" because the Oracle worker was never running on Render — only the API was deployed. Without the worker, no market can progress through its lifecycle (create on-chain → lock at deadline → resolve with metric data → dispute detection). This fix ensures both processes run together.

### Files Modified
`Oracle/src/index.ts` (new), `Oracle/src/api.ts`, `Oracle/package.json`

---

## [Unreleased] - Performance & Data Freshness Fixes - 2026-03-07

### Fixed — Frontend
- **Reduced API cache TTL from 60s to 15s** — Markets now refresh 4x faster; stale data window reduced from up to 2 minutes to ~15 seconds
- **Added auto-polling on market list** — Markets refetch every 20s automatically via `refetchInterval`, and refresh on window focus
- **Added auto-polling on pool detail** — On-chain pool data refetches every 20s on market detail pages
- **Cache invalidation after placing bet** — Trading panel now invalidates both `markets` and `onChainPool` React Query caches after successful prediction, so data refreshes immediately
- **Server-side cache invalidation on prediction** — Predictions API route invalidates the market proxy cache so subsequent fetches get fresh Oracle data
- **Auto-refresh portfolio predictions** — `useUserPredictions` now auto-refetches wallet records every 30s while connected, so new bets appear without manual "Sync Wallet" click
- **Fixed broken dependency in enrichment effect** — `use-aleo-pools.ts` had `[pools.length > 0 && !isLoading]` (evaluates to boolean, causing incorrect re-runs); fixed to `[pools.length, isLoading]`

### Fixed — Prediction Reporting Resilience
- **Oracle report with retry + localStorage queue** — `use-prediction.ts` now retries the Oracle POST up to 3 times with escalating delays (2s, 5s, 15s). If all retries fail, the report is saved to `localStorage` and flushed automatically on the next page load. Reports older than 24h are pruned. This ensures predictions always get reported even if the network drops momentarily
- **409 (duplicate) treated as success** — If the Oracle already has the prediction, the retry doesn't loop forever

### Fixed — Oracle
- **Prediction stakes now update immediately** — `POST /predictions` now calls `getMarketAggregateStakes()` + `updateMarketStats()` after inserting, so market volume reflects the bet on the next fetch instead of waiting for the worker sync cycle
- **Added `POST /markets/sync-stakes`** — Admin utility to manually sync aggregate stakes for all pending markets
- **Added `GET /predictions/:market_id`** — Debug endpoint to check aggregate stakes for a specific market

### Files Modified
`app/api/markets/route.ts`, `app/api/predictions/route.ts`, `lib/market-cache.ts` (new), `hooks/use-aleo-pools.ts`, `hooks/use-on-chain-pool.ts`, `hooks/use-user-predictions.ts`, `components/market/trading-panel.tsx`, `Oracle/src/api.ts`

---

## [Unreleased] - Kalshi-Inspired UI Redesign - 2026-03-07

### Changed — Frontend
- **Killed glassmorphism** — Removed all `backdrop-blur-*`, translucent `bg-white/[0.04]`/`bg-white/[0.06]` backgrounds, and `border-white/[0.06]` borders across every component. Replaced with solid dark colors for a clean, professional look
- **New solid color palette** — Page bg `#0d0f13`, card surfaces `#161820`, hover `#1c1f2a`, borders `#23262f`, text primary `#e8e9ed`, secondary `#8b8d97`, tertiary `#5a5c66`
- **Yes/No colors** — Replaced blue Yes / neutral No with Kalshi-style teal-green `#00c278` (Yes/Buy) and clean red `#ff4d4d` (No/Sell) across market cards, trading panel, portfolio outcomes, and featured market
- **Accent color** — Primary accent changed from gradient blue-violet to solid muted blue `#4b8cff` for links, active states, search focus, tab indicators
- **Removed gradient text** — Deleted `.gradient-text` CSS class; "Manifold" logo and "Prediction Markets" header now use solid white text
- **Removed background gradients** — Deleted the 3 radial gradient overlay divs from `layout.tsx`; page background is now flat `#0d0f13`
- **Removed decorative accent lines** — Removed `bg-gradient-to-r from-transparent via-blue-500/30 to-transparent` accent lines from trading panel and event detail hero
- **Reduced border radius** — Cards changed from `rounded-2xl` to `rounded-xl`; outcome buttons from `rounded-full` to `rounded-lg`; CSS `--radius` from `0.75rem` to `0.5rem`
- **Solid navbar** — Removed `backdrop-blur-xl` and translucent background; now solid `#0d0f13` with `#23262f` border
- **Solid mobile tab bar** — Removed `backdrop-blur-xl`; solid background, portfolio tab now uses `#4b8cff` instead of violet
- **Clean buttons** — Default button variant changed from gradient blue-violet to solid `#4b8cff`; trading submit buttons use solid `#00c278`/`#ff4d4d`
- **Clean badges** — All badge variants updated to solid backgrounds with new palette colors and `rounded-lg`
- **Trading panel** — Buy Yes/No buttons use solid green/red when selected; privacy notice uses solid blue; all status sections use solid backgrounds
- **Market sidebar** — Removed privacy status gradient glows; all sections use solid `#161820` backgrounds with `#23262f` borders
- **Portfolio** — Stat cards, position table, tab switcher all use solid backgrounds; outcome badges use green/red instead of blue/neutral
- **Skeleton loading** — Updated to solid colors (`#161820` / `#1c1f2a`) instead of HSL translucent values
- **Scrollbar** — Updated to solid `#0d0f13` track and `#23262f` thumb
- **Chart colors** — Price chart line uses `#00c278`/`#ff4d4d`; grid lines use `#23262f`; accent bar uses solid `#4b8cff`

### Files Modified
`globals.css`, `tailwind.config.ts`, `layout.tsx`, `navbar.tsx`, `market-card.tsx`, `featured-market.tsx`, `market-sidebar.tsx`, `trading-panel.tsx`, `event-detail.tsx`, `portfolio.tsx`, `button.tsx`, `badge.tsx`, `page.tsx`

---

## [Deployed] - v5 Stablecoin, Fees, Disputes, Claim Winnings - 2026-03-05

### Deployed
- **Testnet deployment** — `manifoldpredictionv5.aleo` deployed to Aleo testnet
- **Transaction ID:** `at1wy7utdnrlcgdruj7zcm2dvdj0aanz2xaq6k69fc6uauqvucfev9srs2nja`
- **Deployer:** `aleo12zz8gkxwgnqfhyaryyauvvsyvw0mnfzs2eu6scrt5jsv2f9klqxqcsa9sd`

### Added — Smart Contract (manifoldpredictionv5.aleo)
- **Stablecoin support** via `token_registry.aleo` — pools can now be denominated in USDCx, USAD, or any ARC-21 token (addresses judge feedback: "doesn't integrate stablecoin programs")
- **`credits.aleo` integration** — `predict()` uses `transfer_private_to_public` (deposits to program balance), `collect_winnings()` uses `transfer_public_to_private` (trustless self-claim from program balance)
- **Protocol fee** — 2% (200 BPS) deducted from winnings in `collect_winnings()` and `collect_winnings_token()`
- **Dispute mechanism** — `dispute_pool()` transition allows any user to dispute a resolved pool within 2880 blocks (~24h). Status flow: resolved(2) → disputed(3). `cancel_pool()` admin transition cancels disputed pools (status 3→4)
- **User self-claim** — `collect_winnings()` lets winners claim directly from program's public balance without admin involvement. Verifies: correct winning option, dispute window passed, not double-claimed
- **Token predictions** — `predict_with_token()` accepts `token_registry.aleo/Token` records for stablecoin-denominated pools
- **Token claims** — `collect_winnings_token()` for token-denominated pool payouts (admin relay)
- **Refunds** — `refund_prediction()` self-refund from cancelled pools (ALEO), `refund_pred_token()` for token refunds
- **New mappings** — `claims` (double-claim prevention), `dispute_count`, `pool_balance` (accounting)
- **Pool struct** gains `token_id: field` and `resolved_at: u64`
- **Prediction record** gains `token_id: field`
- 12 transitions total (was 7 in v4)

### Added — Oracle Backend
- `POST /markets/:id/cancel` — admin cancels disputed markets on-chain
- `GET /markets/disputed` — list disputed markets
- Dispute detection phase in worker — scans on-chain pool status for `3u8` (disputed), syncs to DB
- `token_id` parameter in `POST /markets` and market creation flow
- `dispute_window_end`, `winning_option`, `cancelled` fields in market API responses
- DB schema migrations: `token_id`, `dispute_window_end`, `winning_option`, `cancelled` columns

### Added — Frontend
- **Claim Winnings UI** — trading panel shows claim button when market resolved + dispute window passed + user has winning predictions. Calculates payout with 2% fee breakdown
- **Dispute UI** — dispute button with countdown timer shown during dispute window after resolution
- **Refund UI** — refund button for cancelled market predictions
- **Token denomination** — pools display their currency (ALEO/USDCx/USAD) throughout: market cards, featured carousel, trading panel, event detail, portfolio
- **Fee disclosure** — "2% protocol fee on winnings" shown in order summary and event detail stats
- **4 new hooks** — `use-collect-winnings`, `use-dispute`, `use-refund`, `use-predict-token`
- **Claims API route** — `app/api/claims/route.ts` proxies to Oracle for token claims
- **Token config** — `lib/tokens.ts` maps token_id → { symbol, name, decimals }
- Market cards show disputed/cancelled status badges
- Portfolio shows token symbols per position, claimable/refundable indicators

### Changed
- Program ID → `manifoldpredictionv5.aleo` across all hooks, components, and providers
- `program.json` — added `token_registry.aleo` dependency
- P&L calculation now accounts for 2% protocol fee on winnings
- Volume display uses pool's token denomination instead of hardcoded "ALEO"
- `Market` type gains: `tokenId`, `tokenSymbol`, `winningOption`, `disputeWindowEnd`, `isInDisputeWindow`, `isCancelled`, `isClaimable`
- `UserPrediction` gains: `tokenId`, `tokenSymbol`, `isCancelled`, `isClaimable`

---

## [Unreleased] - 2026-03-05

### Added
- **Real portfolio P&L** — Portfolio now shows actual profit/loss for each prediction by cross-referencing wallet records with Oracle API markets and on-chain pool data (`winning_option`, stake totals). Formula matches the smart contract's `calculate_winnings`: `winnings = (amount * total_staked) / winning_option_stakes`
- **Market titles in portfolio** — Predictions display human-readable market titles from the Oracle API instead of truncated pool IDs ("Pool 12345...")
- **Portfolio stats** — Stats cards (Net P&L, Biggest Win, Volume Traded) now compute from real enriched data instead of showing zeros
- **Privacy notice in trading panel** — Added blue gradient notice before the Place Bet button explaining that predictions are encrypted in wallet records, only commitment hashes go on-chain, and pool totals stay hidden until reveal window (prevents front-running)

### Changed
- **Redesigned trading panel** — Replaced small outcome cards with large, prominent "Buy Yes"/"Buy No" buttons inspired by Kalshi/Polymarket. Prices now display directly on buttons (e.g. "52¢"). Selected button shows checkmark indicator. Main action button changes color based on selected outcome (blue for Yes, red for No) and shows amount in label

### Security
- **Removed sensitive plaintext record logging** — `use-prediction.ts` was logging raw wallet records (microcredits, addresses) via `console.log`; replaced with safe `console.debug` that only logs non-sensitive metadata
- **Admin address externalized** — Hardcoded admin address in `navbar.tsx`, `trading-panel.tsx`, and `admin/page.tsx` now reads from `NEXT_PUBLIC_ADMIN_ADDRESS` env var (falls back to current address)

### Fixed
- **Oracle type safety** — Replaced 39 `any` types across `db.ts`, `api.ts`, `worker.ts`, and `config.ts` with proper `MarketRow`, `AggregateStakes`, and `DbPoolConfig` interfaces (new `Oracle/src/types.ts`)
- **API input validation** — `POST /markets` now validates title length (1-200 chars), deadline bounds (must be future, max 1 year), and threshold is numeric
- **React error boundary** — Added `ErrorBoundary` component wrapping the app layout to prevent white-screen crashes; shows retry button on error

### Removed
- **Dead wagmi hook** — Deleted `use-wallet.ts` (wagmi/EVM) which was unused; entire app uses `@provablehq/aleo-wallet-adaptor-react`
- **Excessive console.log** — Removed 30+ verbose debug logs from `aleo-client.ts` (blockchain fetch URLs, parsed pool data dumps, prediction counts) and cleaned up `use-prediction.ts` logging
- **Fake activity feed** — Removed mock `0x7a3...` Ethereum-style addresses from market detail pages; removed Activity tab entirely
- **Placeholder USD pricing** — Removed hardcoded `aleoPrice = 1.5` from portfolio; all values now display in native ALEO
- **Dead mock data** — `lib/data.ts` (9 fake markets, fake activities, fabricated platform stats) is no longer imported anywhere

### Added
- **Live wallet balance** — Navbar "Balance" chip reads actual ALEO balance from wallet via `requestRecords('credits.aleo')`
- **Vertical sidebar with categories, sort & privacy status** replacing horizontal filter bar
  - Categories section with count badges (All Markets, Crypto, DeFi, Tech, AI) — purple accent for active
  - Sort By section (Highest Volume, Ending Soon, Newest, Needs Resolution) — teal accent for active
  - Privacy Status section with purple glow border showing ZK proofs, encryption, MEV protection status
  - Mobile drawer: floating filter button opens slide-in sidebar overlay on screens < 1024px
- `MarketSort` type and `sortMarkets()` utility for flexible market ordering
- `volumeRaw` and `endTimestamp` fields on `Market` interface for sort support
- JetBrains Mono font via `next/font/google` with `--font-mono` CSS variable
- `slide-in` animation keyframe and `font-mono` Tailwind utility

### Changed
- Page layout restructured to sidebar + content flex layout with `max-w-[1400px]`
- Market grid reduced to `lg:grid-cols-2 xl:grid-cols-3` to accommodate sidebar
- Removed category sections / upcoming / resolved groupings in favor of unified sorted grid
- "Blind Betting Active" renamed to "Sealed Predictions" across featured market, market cards, and trading panel
- Portfolio values display in ALEO instead of fake USD conversion
- Market detail social proof bar shows "Total Predictions" (on-chain count) instead of fake "Recent Trades"

---

## [Unreleased] - 2026-03-04

### Added
- **Trustless On-Chain Commit-Reveal** — Replaced admin-controlled stake reveal with user-driven on-chain commit-reveal. Each user reveals their own prediction after the pool locks, eliminating Oracle trust for stake aggregation.
  - New `reveal_prediction()` user-callable transition — consumes a Prediction record to prove authenticity, accumulates stakes on-chain trustlessly
  - Reveal check in `collect_winnings()` — unrevealed predictions cannot claim winnings (`commitments[id] must == 0field`)
  - `reveal_window_end` column on markets table — tracks when users' reveal window expires
  - `setRevealWindowEnd()` / `getMarketsReadyForResolution()` DB functions for reveal window timing
  - New `use-reveal-prediction` React hook — fetches user's Prediction records, submits `reveal_prediction` transactions
  - Reveal Window UI in trading panel — countdown timer, reveal buttons for each prediction, transaction status
  - Reveal Window badges in market cards and featured market carousel (violet theme)
  - Three-state UI: Blind Betting → Reveal Window → Odds Revealed

### Changed
- Renamed program from `manifoldpredictionv3.aleo` to `manifoldpredictionv4.aleo`
- **Removed** `reveal_pool_stakes()` admin-only transition (centralized trust)
- **Removed** `revealPoolStakes()` from Oracle worker (no admin reveal step)
- **Removed** `REVEAL_POOL_FEE` config, `markStakesRevealed()`, `getLockedUnrevealedMarkets()`, `getLockedRevealedMarkets()` (all admin-reveal artifacts)
- Worker flow changed from `sync → create → lock → reveal → resolve` to `sync → create → lock (+ set reveal window) → resolve (after window ends)`
- `markets` table: replaced `stakes_revealed BOOLEAN` with `reveal_window_end BIGINT`
- Market conversion (`apiMarketToMarket`) now derives `oddsRevealed` and `isInRevealWindow` from `reveal_window_end` timestamp
- `Market` type gains `isInRevealWindow` and `revealWindowEnd` fields
- On-chain sync guard updated to use reveal window timing instead of `stakes_revealed` flag
- All PROGRAM_ID references updated to `manifoldpredictionv4.aleo` across frontend

### Documentation
- Updated `docs/PRIVACY_MODEL.md` — replaced admin-reveal architecture with trustless commit-reveal, added comparison table, updated pool lifecycle and security considerations

### Previous (v3): Blind Betting Foundation
- `commitments` mapping on-chain to prevent double-betting
- Oracle `predictions` table for off-chain prediction tracking
- `POST /predictions` API endpoint for frontend reporting
- Frontend shows "Blind Betting Active", hidden odds, and lock icons during betting phase
- `finalize_predict()` does not publish `amount`, `option`, or stake totals on-chain

---

## [1.0.0] - 2026-03-03

### Fixed
- **Transaction execution broken** - Transactions were showing "submitted" but never hitting the chain. Root causes:
  - Missing 5th input (`credits.aleo/credits` record) for the `predict` function — Aleo records are UTXOs that must be explicitly passed as inputs in the exact order the Leo function expects. Now fetched via `requestRecords('credits.aleo')`, validated for sufficient balance, and attached as the 5th input
  - `recordIndices: [4]` now passed in `TransactionOptions` to tell the wallet which input positions contain records
  - Fee too low (`0.1 ALEO`) for cross-program ZK proof execution; increased to `1.5 ALEO` (the `predict` function calls `credits.aleo/transfer_private` which requires expensive proof generation)
  - `privateFee: true` required two separate private records (one for stake, one for fee); switched to `privateFee: false` (public fee) so users only need one private record
  - Added proper record parsing that handles different wallet return formats (Leo, Puzzle, Shield, Galileo)
  - Added clear error message when user has insufficient private credits balance

### Improved
- **Market loading speed** - Markets now appear instantly from the API, with on-chain data (stakes, trader counts) enriched in the background instead of blocking the initial render
- **Loading UX** - Replaced the generic spinner with skeleton placeholder cards that match the real card layout

### Changed
- `Frontend/hooks/use-prediction.ts` - Complete rewrite of transaction submission with proper Aleo record handling per official documentation
- `Frontend/hooks/use-aleo-pools.ts` - Split into two-phase loading (API-first, then on-chain enrichment)
- `Frontend/components/market/market-card.tsx` - Added `MarketCardSkeleton` component
- `Frontend/app/page.tsx` - Uses skeleton cards during loading state

---

## [0.9.0] - 2026-02-20

### Fixed
- Failed buy transactions (`fix fail buys`)
- CLI failures for market operations

### Changed
- Upgraded frontend components and styling
- Updated project name references to BlockSeer
- Reworked codebase structure

---

## [0.8.0] - 2026-02-04

### Fixed
- API startup errors caused by incorrect CORS preflight handling
- Testing and stability improvements

### Added
- CORS configuration for backend API

---

## [0.7.0] - 2026-02-02

### Added
- Dev mode toggle for switching between local and production API URLs
- Real API data integration replacing dummy/mock markets
- CORS configuration and improved blockchain sync
- Blockchain sync for automatic market creation on-chain
- Admin panel with oracle metrics dashboard

### Fixed
- Winnings calculation in the Leo smart contract
- Slow loading of API calls with caching and retry logic

---

## [0.6.0] - 2026-01-30

### Added
- Batch market loader with CSV template support
- `fear_greed` and `stablecoin_peg` oracle metric types
- New metrics registry and CLI updates
- PostgreSQL database integration for market storage
- Oracle component with worker logic, metrics, and configuration
- `collect_winnings` function in the prediction contract
- `test_network.ts` for network testing
- Frontend README documentation

### Changed
- Converted Oracle project from Python to TypeScript
- Centralized configuration variables
- Restructured project directory layout
- Renamed product from BlockSeer to Manifold in various places
- Improved `collect_winnings` logic with proper reward calculation
- Updated stake details and pool tracking

### Fixed
- Market creation CLI options
- PostgreSQL security configuration
- Program source path in `config.ts`
- TypeScript conversion issues and `package.json` updates

---

## [0.5.0] - 2026-01-29

### Added
- Prediction smart contract (`manifoldpredictionv2.aleo`) with:
  - Pool creation, locking, and resolution
  - User predictions with ZK-private credit transfers
  - Winnings calculation and collection
  - Admin-controlled pool management
- Credits integration via `credits.aleo/transfer_private`
- Oracle core logic and database (`oracle.db`)
- Oracle metrics component for the frontend
- Market event detail page
- Improved frontend UI with modern design

### Changed
- Rebranded project to BlockSeer with updated market UI
- Removed old contract files in favor of new Leo program
- SSR configuration fixes

---

## [0.1.0] - 2026-01-29

### Added
- Initial project setup
- Frontend scaffold with Next.js
- Basic project README
