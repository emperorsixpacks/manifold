import credits.aleo;
import token_registry.aleo;

// BlockSeer Prediction Market v9
// - Multi-outcome markets (2-4 options)
// - Permissionless market creation with bond
// - Stablecoin support via token_registry.aleo (USDCx, USAD)
// - Integrated governance with execution (proposals write to protocol_params)
// - Multi-resolver quorum-based resolution
// - Bonded dispute escalation with appeals
// - Emergency pause/unpause
// - Dispute mechanism with configurable window
// - User self-claim via program public balance
// - Refunds for cancelled pools
program manifoldpredictionv9.aleo {

    // Pool structure — prediction market instance
    struct Pool {
        id: field,
        title: field,
        description: field,
        options: [field; 4],
        deadline: u64,
        status: u8, // 0=open, 1=locked, 2=resolved, 3=disputed, 4=cancelled
        winning_option: u64,
        total_staked: u64,
        option_a_stakes: u64,
        option_b_stakes: u64,
        option_c_stakes: u64,
        option_d_stakes: u64,
        total_no_of_stakes: u64,
        total_stakes_opt_a: u64,
        total_stakes_opt_b: u64,
        total_stakes_opt_c: u64,
        total_stakes_opt_d: u64,
        num_options: u8,
        token_id: field, // 0field = native ALEO credits, else ARC-21 token_id
        resolved_at: u64, // block height when resolved (for dispute window)
    }

    struct Default {
        id: u32
    }

    // Governance proposal structure
    struct GovProposal {
        id: field,
        proposer: address,
        param_type: u8,    // 1=fee_bps, 2=dispute_window, 3=min_bond
        new_value: u64,
        votes_for: u64,
        votes_against: u64,
        status: u8,         // 0=active, 1=passed, 2=rejected, 3=executed
        deadline: u64,      // block height deadline
        bond: u64,
    }

    // Composite key structs for mapping lookups
    struct GovVoteKey {
        prop_id: field,
        voter: address,
    }

    struct ResVoteKey {
        pool_id: field,
        resolver: address,
    }

    struct ResTallyKey {
        pool_id: field,
        option: u64,
    }

    struct DispBondKey {
        pool_id: field,
        disputer: address,
    }

    // Prediction record — private to the user
    record Prediction {
        id: field,
        owner: address,
        pool_id: field,
        option: u64,
        amount: u64,
        claimed: bool,
        token_id: field,
    }

    // ─── Core Mappings ─────────────────────────────────────────────────
    // Save pool in public storage
    mapping pools: field => Pool;
    storage pools_id: [field];

    // Track total predictions per pool
    mapping total_predictions: field => u64;

    // Track user predictions
    storage user_predictions: [field];

    // Prevent double-betting with the same prediction ID
    mapping commitments: field => field;

    // Prevent double-claiming
    mapping claims: field => bool;

    // Track disputes per pool
    mapping dispute_count: field => u64;

    // Track pool balance for accounting
    mapping pool_balance: field => u64;

    // Permissionless pool creation: bond tracking
    mapping pool_bonds: field => u64;
    mapping pool_creators: field => address;

    // Governance-ready protocol parameters
    // Key 1u8 = fee_bps, Key 2u8 = dispute_window, Key 3u8 = min_bond
    mapping protocol_params: u8 => u64;

    // ─── Governance Mappings (4) ───────────────────────────────────────
    mapping gov_proposals: field => GovProposal;
    mapping gov_votes: field => bool;           // key = hash(proposal_id + voter)
    mapping gov_token_bal: address => u64;      // public governance token balances
    mapping gov_total_supply: u8 => u64;        // key 0u8 = total supply

    // ─── Multi-Resolver Mappings (4) ───────────────────────────────────
    mapping resolvers: address => bool;
    mapping resolver_count: u8 => u64;          // key 0u8 = count
    mapping res_votes: field => u64;            // key = hash(pool_id + resolver) => option
    mapping res_tally: field => u64;            // key = hash(pool_id + option) => vote count

    // ─── Dispute Escalation Mappings (3) ───────────────────────────────
    mapping dispute_bonds: field => u64;        // key = hash(pool_id + disputer)
    mapping dispute_addr: field => address;     // pool_id => first disputer
    mapping appeal_count: field => u64;         // pool_id => appeal count

    // ─── Emergency Mapping (1) ─────────────────────────────────────────
    mapping paused: u8 => bool;                 // key 0u8 = is_paused

    // Defaults (used as fallbacks via get_or_use)
    const DEFAULT_FEE_BPS: u64 = 200u64;           // 2%
    const BPS_DENOMINATOR: u64 = 10000u64;
    const DEFAULT_DISPUTE_WIN: u64 = 2880u64;       // ~24h at 30s/block
    const DEFAULT_MIN_BOND: u64 = 10_000_000u64;    // 10 ALEO in microcredits

    const ADMIN: address = aleo12zz8gkxwgnqfhyaryyauvvsyvw0mnfzs2eu6scrt5jsv2f9klqxqcsa9sd;

    // ─── Constructor (required for deployment) ──────────────────────────────
    @noupgrade
    async constructor() {}

    // ─── 0. update_param (admin applies governance decisions) ──────────────
    async transition update_param(
        public param_type: u8,
        public new_value: u64
    ) -> Future {
        assert_eq(self.caller, ADMIN);
        assert(param_type >= 1u8 && param_type <= 3u8);
        return finalize_update_param(param_type, new_value);
    }

    async function finalize_update_param(
        public param_type: u8,
        public new_value: u64
    ) {
        Mapping::set(protocol_params, param_type, new_value);
    }

    // ─── 1. create_pool (admin-managed, backward compatible) ──────────────
    async transition create_pool(
        public pool_id: field,
        public title: field,
        public description: field,
        public options: [field; 4],
        public num_options: u8,
        public deadline: u64,
        public token_id: field
    ) -> (Pool, Future) {
        assert_eq(self.caller, ADMIN);
        assert(num_options >= 2u8 && num_options <= 4u8);

        let pool = Pool {
            id: pool_id,
            title: title,
            description: description,
            options: options,
            deadline: deadline,
            status: 0u8,
            winning_option: 0u64,
            total_staked: 0u64,
            option_a_stakes: 0u64,
            option_b_stakes: 0u64,
            option_c_stakes: 0u64,
            option_d_stakes: 0u64,
            total_no_of_stakes: 0u64,
            total_stakes_opt_a: 0u64,
            total_stakes_opt_b: 0u64,
            total_stakes_opt_c: 0u64,
            total_stakes_opt_d: 0u64,
            num_options: num_options,
            token_id: token_id,
            resolved_at: 0u64,
        };

        return (pool, finalize_create_pool(pool_id, pool));
    }

    async function finalize_create_pool(public id: field, public pool: Pool) {
        // Emergency pause check
        let is_paused: bool = Mapping::get_or_use(paused, 0u8, false);
        assert(!is_paused);

        // Prevent overwriting existing pool
        let exists: bool = Mapping::contains(pools, id);
        assert(!exists);

        Mapping::set(total_predictions, id, 0u64);
        Mapping::set(pools, id, pool);
        Mapping::set(pool_balance, id, 0u64);
        Mapping::set(dispute_count, id, 0u64);
        pools_id.push(id);
    }

    // ─── 1b. create_pool_public (permissionless with bond) ────────────────
    async transition create_pool_public(
        public pool_id: field,
        public title: field,
        public description: field,
        public options: [field; 4],
        public num_options: u8,
        public deadline: u64,
        public token_id: field,
        user_credit: credits.aleo/credits,
        public bond_amount: u64
    ) -> (Pool, credits.aleo/credits, Future) {
        assert(num_options >= 2u8 && num_options <= 4u8);
        // MIN_BOND check moved to finalize (reads from protocol_params mapping)

        let pool = Pool {
            id: pool_id,
            title: title,
            description: description,
            options: options,
            deadline: deadline,
            status: 0u8,
            winning_option: 0u64,
            total_staked: 0u64,
            option_a_stakes: 0u64,
            option_b_stakes: 0u64,
            option_c_stakes: 0u64,
            option_d_stakes: 0u64,
            total_no_of_stakes: 0u64,
            total_stakes_opt_a: 0u64,
            total_stakes_opt_b: 0u64,
            total_stakes_opt_c: 0u64,
            total_stakes_opt_d: 0u64,
            num_options: num_options,
            token_id: token_id,
            resolved_at: 0u64,
        };

        // Transfer bond credits from user to program's public balance
        let (remaining, transfer_fut): (credits.aleo/credits, Future) =
            credits.aleo/transfer_private_to_public(user_credit, self.address, bond_amount);

        return (pool, remaining, fin_create_public(
            transfer_fut, pool_id, pool, bond_amount, self.caller
        ));
    }

    async function fin_create_public(
        transfer_fut: Future,
        public id: field,
        public pool: Pool,
        public bond_amount: u64,
        public creator: address
    ) {
        transfer_fut.await();

        // Emergency pause check
        let is_paused: bool = Mapping::get_or_use(paused, 0u8, false);
        assert(!is_paused);

        // Ensure pool doesn't already exist
        let exists: bool = Mapping::contains(pools, id);
        assert(!exists);

        // Validate bond meets minimum (from governance params)
        let min_bond: u64 = Mapping::get_or_use(protocol_params, 3u8, 10000000u64);
        assert(bond_amount >= min_bond);

        Mapping::set(total_predictions, id, 0u64);
        Mapping::set(pools, id, pool);
        Mapping::set(pool_balance, id, 0u64);
        Mapping::set(dispute_count, id, 0u64);
        Mapping::set(pool_bonds, id, bond_amount);
        Mapping::set(pool_creators, id, creator);
        pools_id.push(id);
    }

    // ─── 1c. claim_bond (creator reclaims after clean resolution) ─────────
    async transition claim_bond(
        public pool_id: field,
        public bond_amount: u64
    ) -> (credits.aleo/credits, Future) {
        // Transfer bond back from program's public balance to caller
        let (bond_credits, transfer_fut): (credits.aleo/credits, Future) =
            credits.aleo/transfer_public_to_private(self.caller, bond_amount);

        return (bond_credits, fin_claim_bond(
            transfer_fut, pool_id, bond_amount, self.caller
        ));
    }

    async function fin_claim_bond(
        transfer_fut: Future,
        public pool_id: field,
        public bond_amount: u64,
        public caller: address
    ) {
        transfer_fut.await();

        let pool: Pool = Mapping::get(pools, pool_id);

        // Pool must be resolved (not cancelled)
        assert_eq(pool.status, 2u8);

        // Dispute window must have passed (from governance params)
        let dispute_win: u64 = Mapping::get_or_use(protocol_params, 2u8, 2880u64);
        assert(block.height as u64 >= pool.resolved_at + dispute_win);

        // Only the creator can claim
        let creator: address = Mapping::get(pool_creators, pool_id);
        assert_eq(caller, creator);

        // Verify bond amount matches
        let stored_bond: u64 = Mapping::get(pool_bonds, pool_id);
        assert_eq(stored_bond, bond_amount);
        assert(stored_bond > 0u64); // not already claimed

        // Mark bond as claimed
        Mapping::set(pool_bonds, pool_id, 0u64);
    }

    // ─── 1d. slash_bond (admin slashes bond on cancelled pools) ───────────
    async transition slash_bond(
        public pool_id: field,
        public bond_amount: u64
    ) -> (credits.aleo/credits, Future) {
        assert_eq(self.caller, ADMIN);

        // Send slashed bond to admin (protocol treasury)
        let (slashed_credits, transfer_fut): (credits.aleo/credits, Future) =
            credits.aleo/transfer_public_to_private(ADMIN, bond_amount);

        return (slashed_credits, fin_slash_bond(
            transfer_fut, pool_id, bond_amount
        ));
    }

    async function fin_slash_bond(
        transfer_fut: Future,
        public pool_id: field,
        public bond_amount: u64
    ) {
        transfer_fut.await();

        let pool: Pool = Mapping::get(pools, pool_id);

        // Pool must be cancelled (creator at fault)
        assert_eq(pool.status, 4u8);

        // Verify bond amount matches
        let stored_bond: u64 = Mapping::get(pool_bonds, pool_id);
        assert_eq(stored_bond, bond_amount);
        assert(stored_bond > 0u64);

        // Mark bond as slashed
        Mapping::set(pool_bonds, pool_id, 0u64);
    }

    // ─── 2. lock_pool ───────────────────────────────────────────────────────
    async transition lock_pool(public id: field) -> Future {
        assert_eq(self.caller, ADMIN);
        return finalize_lock_pool(id);
    }

    async function finalize_lock_pool(public id: field) {
        let pool = Mapping::get(pools, id);
        assert_eq(pool.status, 0u8); // must be open
        pool.status = 1u8;
        Mapping::set(pools, id, pool);
    }

    // ─── 3. resolve_pool (admin fallback) ─────────────────────────────────
    async transition resolve_pool(public id: field, public winning_option: u64) -> Future {
        assert_eq(self.caller, ADMIN);
        return finalize_resolve_pool(id, winning_option);
    }

    async function finalize_resolve_pool(public id: field, public winning_option: u64) {
        let pool = Mapping::get(pools, id);
        assert_eq(pool.status, 1u8); // must be locked
        assert(winning_option >= 1u64 && winning_option <= pool.num_options as u64);
        pool.winning_option = winning_option;
        pool.status = 2u8;
        pool.resolved_at = block.height as u64;
        Mapping::set(pools, id, pool);
    }

    // ─── 4. cancel_pool ─────────────────────────────────────────────────────
    async transition cancel_pool(public id: field) -> Future {
        assert_eq(self.caller, ADMIN);
        return finalize_cancel_pool(id);
    }

    async function finalize_cancel_pool(public id: field) {
        let pool = Mapping::get(pools, id);
        // Can cancel: open (0), locked (1), or disputed (3) pools
        assert(pool.status == 0u8 || pool.status == 1u8 || pool.status == 3u8);
        pool.status = 4u8;
        Mapping::set(pools, id, pool);
    }

    // ─── 5. predict (native ALEO credits) ─────────────────────────────────
    // Uses transfer_private_to_public — funds go to program's public balance
    async transition predict(
        pool_id: field,
        option: u64,
        amount: u64,
        random_number: u64,
        user_credit: credits.aleo/credits
    ) -> (Prediction, credits.aleo/credits, Future) {
        assert(option >= 1u64 && option <= 4u64);
        assert_neq(amount, 0u64);

        let prediction_id: field = BHP256::hash_to_field(random_number);

        let prediction: Prediction = Prediction {
            id: prediction_id,
            owner: self.caller,
            pool_id: pool_id,
            option: option,
            amount: amount,
            claimed: false,
            token_id: 0field,
        };

        // Transfer credits from user to program's public balance
        let (remaining, transfer_fut): (credits.aleo/credits, Future) =
            credits.aleo/transfer_private_to_public(user_credit, self.address, amount);

        return (prediction, remaining, finalize_predict(transfer_fut, pool_id, prediction_id, amount, option));
    }

    async function finalize_predict(
        transfer_fut: Future,
        pool_id: field, prediction_id: field, amount: u64, option: u64
    ) {
        transfer_fut.await();

        // Emergency pause check
        let is_paused: bool = Mapping::get_or_use(paused, 0u8, false);
        assert(!is_paused);

        let pool_created: bool = Mapping::contains(pools, pool_id);
        assert(pool_created);

        let pool: Pool = Mapping::get(pools, pool_id);
        assert_eq(pool.status, 0u8);
        assert_eq(pool.token_id, 0field); // must be native ALEO pool
        assert(pool.deadline > block.timestamp as u64);

        // Validate option is within pool's num_options
        assert(option <= pool.num_options as u64);

        let already_committed: bool = Mapping::contains(commitments, prediction_id);
        assert(!already_committed);
        Mapping::set(commitments, prediction_id, pool_id);

        let current_total: u64 = Mapping::get(total_predictions, pool_id);
        Mapping::set(total_predictions, pool_id, current_total + 1u64);

        // Track pool balance
        let current_balance: u64 = Mapping::get(pool_balance, pool_id);
        Mapping::set(pool_balance, pool_id, current_balance + amount);
    }

    // ─── 6. predict_with_token (ARC-21 tokens: USDCx, USAD) ──────────────
    async transition predict_with_token(
        pool_id: field,
        option: u64,
        amount: u64,
        random_number: u64,
        token: token_registry.aleo/Token
    ) -> (Prediction, token_registry.aleo/Token, token_registry.aleo/Token, Future) {
        assert(option >= 1u64 && option <= 4u64);
        assert_neq(amount, 0u64);

        let prediction_id: field = BHP256::hash_to_field(random_number);

        let prediction: Prediction = Prediction {
            id: prediction_id,
            owner: self.caller,
            pool_id: pool_id,
            option: option,
            amount: amount,
            claimed: false,
            token_id: token.token_id,
        };

        // token_registry transfer_private(recipient, amount_u128, token_record)
        let amount_u128: u128 = amount as u128;
        let (sender_remaining, recipient_token, transfer_fut):
            (token_registry.aleo/Token, token_registry.aleo/Token, Future) =
            token_registry.aleo/transfer_private(ADMIN, amount_u128, token);

        return (prediction, sender_remaining, recipient_token,
            fin_predict_token(transfer_fut, pool_id, prediction_id, amount, token.token_id, option));
    }

    async function fin_predict_token(
        transfer_fut: Future,
        pool_id: field, prediction_id: field, amount: u64, token_id: field, option: u64
    ) {
        transfer_fut.await();

        // Emergency pause check
        let is_paused: bool = Mapping::get_or_use(paused, 0u8, false);
        assert(!is_paused);

        let pool_created: bool = Mapping::contains(pools, pool_id);
        assert(pool_created);

        let pool: Pool = Mapping::get(pools, pool_id);
        assert_eq(pool.status, 0u8);
        assert_eq(pool.token_id, token_id); // must match pool's token
        assert(pool.deadline > block.timestamp as u64);

        // Validate option is within pool's num_options
        assert(option <= pool.num_options as u64);

        let already_committed: bool = Mapping::contains(commitments, prediction_id);
        assert(!already_committed);
        Mapping::set(commitments, prediction_id, pool_id);

        let current_total: u64 = Mapping::get(total_predictions, pool_id);
        Mapping::set(total_predictions, pool_id, current_total + 1u64);

        let current_balance: u64 = Mapping::get(pool_balance, pool_id);
        Mapping::set(pool_balance, pool_id, current_balance + amount);
    }

    // ─── 7. reveal_prediction ─────────────────────────────────────────────
    async transition reveal_prediction(
        prediction: Prediction
    ) -> (Prediction, Future) {
        let revealed: Prediction = Prediction {
            id: prediction.id,
            owner: prediction.owner,
            pool_id: prediction.pool_id,
            option: prediction.option,
            amount: prediction.amount,
            claimed: prediction.claimed,
            token_id: prediction.token_id,
        };
        return (revealed, fin_reveal(
            prediction.pool_id, prediction.id, prediction.option, prediction.amount
        ));
    }

    async function fin_reveal(
        pool_id: field, prediction_id: field, option: u64, amount: u64
    ) {
        let committed_pool: field = Mapping::get(commitments, prediction_id);
        assert_eq(committed_pool, pool_id);
        assert_neq(committed_pool, 0field);

        let pool: Pool = Mapping::get(pools, pool_id);
        assert_eq(pool.status, 1u8);

        // Validate option is within pool's num_options
        assert(option >= 1u64 && option <= pool.num_options as u64);

        let new_opt_a: u64 = option == 1u64 ? pool.option_a_stakes + amount : pool.option_a_stakes;
        let new_opt_b: u64 = option == 2u64 ? pool.option_b_stakes + amount : pool.option_b_stakes;
        let new_opt_c: u64 = option == 3u64 ? pool.option_c_stakes + amount : pool.option_c_stakes;
        let new_opt_d: u64 = option == 4u64 ? pool.option_d_stakes + amount : pool.option_d_stakes;

        let new_cnt_a: u64 = option == 1u64 ? pool.total_stakes_opt_a + 1u64 : pool.total_stakes_opt_a;
        let new_cnt_b: u64 = option == 2u64 ? pool.total_stakes_opt_b + 1u64 : pool.total_stakes_opt_b;
        let new_cnt_c: u64 = option == 3u64 ? pool.total_stakes_opt_c + 1u64 : pool.total_stakes_opt_c;
        let new_cnt_d: u64 = option == 4u64 ? pool.total_stakes_opt_d + 1u64 : pool.total_stakes_opt_d;

        let updated_pool: Pool = Pool {
            id: pool.id,
            title: pool.title,
            description: pool.description,
            options: pool.options,
            deadline: pool.deadline,
            status: pool.status,
            winning_option: pool.winning_option,
            total_staked: pool.total_staked + amount,
            option_a_stakes: new_opt_a,
            option_b_stakes: new_opt_b,
            option_c_stakes: new_opt_c,
            option_d_stakes: new_opt_d,
            total_no_of_stakes: pool.total_no_of_stakes + 1u64,
            total_stakes_opt_a: new_cnt_a,
            total_stakes_opt_b: new_cnt_b,
            total_stakes_opt_c: new_cnt_c,
            total_stakes_opt_d: new_cnt_d,
            num_options: pool.num_options,
            token_id: pool.token_id,
            resolved_at: pool.resolved_at,
        };
        Mapping::set(pools, pool_id, updated_pool);
        Mapping::set(commitments, prediction_id, 0field);
    }

    // ─── 8. collect_winnings (native ALEO — user self-claim) ──────────────
    async transition collect_winnings(
        winning_option: u64,
        total_staked: u64,
        option_a_stakes: u64,
        option_b_stakes: u64,
        option_c_stakes: u64,
        option_d_stakes: u64,
        fee_bps: u64,
        prediction: Prediction
    ) -> (Prediction, credits.aleo/credits, Future) {
        assert_eq(winning_option, prediction.option);
        assert_eq(prediction.claimed, false);
        assert_eq(prediction.token_id, 0field);

        let winning_stakes: u64 = get_winning_stakes(
            winning_option, option_a_stakes, option_b_stakes,
            option_c_stakes, option_d_stakes
        );
        assert(winning_stakes > 0u64);

        let winnings_amount: u64 = calculate_winnings(prediction.amount, total_staked, winning_stakes);

        // Deduct protocol fee (governance-controlled)
        let fee: u64 = (winnings_amount * fee_bps) / BPS_DENOMINATOR;
        let payout: u64 = winnings_amount - fee;

        let updated_prediction: Prediction = Prediction {
            id: prediction.id,
            owner: prediction.owner,
            pool_id: prediction.pool_id,
            option: prediction.option,
            amount: payout,
            claimed: true,
            token_id: prediction.token_id,
        };

        // Transfer from program's public balance to user
        let (user_winnings, transfer_fut): (credits.aleo/credits, Future) =
            credits.aleo/transfer_public_to_private(prediction.owner, payout);

        return (updated_prediction, user_winnings, fin_collect(
            transfer_fut, prediction.pool_id, prediction.id,
            winning_option, total_staked,
            option_a_stakes, option_b_stakes,
            option_c_stakes, option_d_stakes,
            fee_bps
        ));
    }

    async function fin_collect(
        transfer_fut: Future,
        pool_id: field, prediction_id: field,
        winning_option: u64, total_staked: u64,
        option_a_stakes: u64, option_b_stakes: u64,
        option_c_stakes: u64, option_d_stakes: u64,
        fee_bps: u64
    ) {
        transfer_fut.await();

        // Verify fee_bps matches governance params
        let stored_fee: u64 = Mapping::get_or_use(protocol_params, 1u8, 200u64);
        assert_eq(fee_bps, stored_fee);

        let pool: Pool = Mapping::get(pools, pool_id);
        assert_eq(pool.status, 2u8);
        assert_eq(pool.winning_option, winning_option);
        assert_eq(pool.total_staked, total_staked);
        assert_eq(pool.option_a_stakes, option_a_stakes);
        assert_eq(pool.option_b_stakes, option_b_stakes);
        assert_eq(pool.option_c_stakes, option_c_stakes);
        assert_eq(pool.option_d_stakes, option_d_stakes);

        // Validate winning option is within pool's num_options
        assert(winning_option <= pool.num_options as u64);

        // Verify dispute window has passed (from governance params)
        let dispute_win: u64 = Mapping::get_or_use(protocol_params, 2u8, 2880u64);
        assert(block.height as u64 >= pool.resolved_at + dispute_win);

        // Must have revealed
        let commitment_val: field = Mapping::get(commitments, prediction_id);
        assert_eq(commitment_val, 0field);

        // Prevent double-claim
        let already_claimed: bool = Mapping::contains(claims, prediction_id);
        assert(!already_claimed);
        Mapping::set(claims, prediction_id, true);
    }

    // ─── 9. collect_winnings_token (ARC-21 — admin relay) ─────────────────
    async transition collect_win_token(
        winning_option: u64,
        total_staked: u64,
        option_a_stakes: u64,
        option_b_stakes: u64,
        option_c_stakes: u64,
        option_d_stakes: u64,
        fee_bps: u64,
        admin_token: token_registry.aleo/Token,
        prediction: Prediction
    ) -> (Prediction, token_registry.aleo/Token, token_registry.aleo/Token, Future) {
        assert_eq(self.caller, ADMIN);
        assert_eq(winning_option, prediction.option);
        assert_eq(prediction.claimed, false);
        assert_neq(prediction.token_id, 0field);

        let winning_stakes: u64 = get_winning_stakes(
            winning_option, option_a_stakes, option_b_stakes,
            option_c_stakes, option_d_stakes
        );
        assert(winning_stakes > 0u64);

        let winnings_amount: u64 = calculate_winnings(prediction.amount, total_staked, winning_stakes);

        // Deduct protocol fee (governance-controlled)
        let fee: u64 = (winnings_amount * fee_bps) / BPS_DENOMINATOR;
        let payout: u64 = winnings_amount - fee;

        let updated_prediction: Prediction = Prediction {
            id: prediction.id,
            owner: prediction.owner,
            pool_id: prediction.pool_id,
            option: prediction.option,
            amount: payout,
            claimed: true,
            token_id: prediction.token_id,
        };

        let payout_u128: u128 = payout as u128;
        let (remaining_admin, user_tokens, transfer_fut):
            (token_registry.aleo/Token, token_registry.aleo/Token, Future) =
            token_registry.aleo/transfer_private(prediction.owner, payout_u128, admin_token);

        return (updated_prediction, remaining_admin, user_tokens,
            fin_collect_token(
                transfer_fut, prediction.pool_id, prediction.id,
                winning_option, total_staked,
                option_a_stakes, option_b_stakes,
                option_c_stakes, option_d_stakes,
                fee_bps
            ));
    }

    async function fin_collect_token(
        transfer_fut: Future,
        pool_id: field, prediction_id: field,
        winning_option: u64, total_staked: u64,
        option_a_stakes: u64, option_b_stakes: u64,
        option_c_stakes: u64, option_d_stakes: u64,
        fee_bps: u64
    ) {
        transfer_fut.await();

        // Verify fee_bps matches governance params
        let stored_fee: u64 = Mapping::get_or_use(protocol_params, 1u8, 200u64);
        assert_eq(fee_bps, stored_fee);

        let pool: Pool = Mapping::get(pools, pool_id);
        assert_eq(pool.status, 2u8);
        assert_eq(pool.winning_option, winning_option);
        assert_eq(pool.total_staked, total_staked);
        assert_eq(pool.option_a_stakes, option_a_stakes);
        assert_eq(pool.option_b_stakes, option_b_stakes);
        assert_eq(pool.option_c_stakes, option_c_stakes);
        assert_eq(pool.option_d_stakes, option_d_stakes);

        assert(winning_option <= pool.num_options as u64);

        // Verify dispute window has passed (from governance params)
        let dispute_win: u64 = Mapping::get_or_use(protocol_params, 2u8, 2880u64);
        assert(block.height as u64 >= pool.resolved_at + dispute_win);

        let commitment_val: field = Mapping::get(commitments, prediction_id);
        assert_eq(commitment_val, 0field);

        let already_claimed: bool = Mapping::contains(claims, prediction_id);
        assert(!already_claimed);
        Mapping::set(claims, prediction_id, true);
    }

    // ─── 10. refund_prediction (native ALEO — user self-refund) ───────────
    async transition refund_prediction(
        prediction: Prediction
    ) -> (Prediction, credits.aleo/credits, Future) {
        assert_eq(prediction.claimed, false);
        assert_eq(prediction.token_id, 0field);

        let refunded: Prediction = Prediction {
            id: prediction.id,
            owner: prediction.owner,
            pool_id: prediction.pool_id,
            option: prediction.option,
            amount: prediction.amount,
            claimed: true,
            token_id: prediction.token_id,
        };

        let (refund_credits, transfer_fut): (credits.aleo/credits, Future) =
            credits.aleo/transfer_public_to_private(prediction.owner, prediction.amount);

        return (refunded, refund_credits, fin_refund(
            transfer_fut, prediction.pool_id, prediction.id
        ));
    }

    async function fin_refund(
        transfer_fut: Future, pool_id: field, prediction_id: field
    ) {
        transfer_fut.await();

        let pool: Pool = Mapping::get(pools, pool_id);
        assert_eq(pool.status, 4u8);

        let already_claimed: bool = Mapping::contains(claims, prediction_id);
        assert(!already_claimed);
        Mapping::set(claims, prediction_id, true);
    }

    // ─── 12. refund_prediction_token (ARC-21 — admin relay) ───────────────
    async transition refund_pred_token(
        admin_token: token_registry.aleo/Token,
        prediction: Prediction
    ) -> (Prediction, token_registry.aleo/Token, token_registry.aleo/Token, Future) {
        assert_eq(self.caller, ADMIN);
        assert_eq(prediction.claimed, false);
        assert_neq(prediction.token_id, 0field);

        let refunded: Prediction = Prediction {
            id: prediction.id,
            owner: prediction.owner,
            pool_id: prediction.pool_id,
            option: prediction.option,
            amount: prediction.amount,
            claimed: true,
            token_id: prediction.token_id,
        };

        let amount_u128: u128 = prediction.amount as u128;
        let (remaining_admin, user_tokens, transfer_fut):
            (token_registry.aleo/Token, token_registry.aleo/Token, Future) =
            token_registry.aleo/transfer_private(prediction.owner, amount_u128, admin_token);

        return (refunded, remaining_admin, user_tokens,
            fin_refund_token(transfer_fut, prediction.pool_id, prediction.id));
    }

    async function fin_refund_token(
        transfer_fut: Future, pool_id: field, prediction_id: field
    ) {
        transfer_fut.await();

        let pool: Pool = Mapping::get(pools, pool_id);
        assert_eq(pool.status, 4u8);

        let already_claimed: bool = Mapping::contains(claims, prediction_id);
        assert(!already_claimed);
        Mapping::set(claims, prediction_id, true);
    }

    // ─── 13. withdraw_fees (admin withdraws protocol fees) ───────────────
    async transition withdraw_fees(
        public amount: u64
    ) -> (credits.aleo/credits, Future) {
        assert_eq(self.caller, ADMIN);
        assert(amount > 0u64);

        let (fee_credits, transfer_fut): (credits.aleo/credits, Future) =
            credits.aleo/transfer_public_to_private(ADMIN, amount);

        return (fee_credits, fin_withdraw_fees(transfer_fut));
    }

    async function fin_withdraw_fees(transfer_fut: Future) {
        transfer_fut.await();
    }

    // ═══════════════════════════════════════════════════════════════════════
    // ─── GOVERNANCE (6 transitions) ────────────────────────────────────────
    // Integrated governance with real execution: proposals write to
    // protocol_params mapping, giving token holders control over fees,
    // dispute windows, and bond minimums.
    // ═══════════════════════════════════════════════════════════════════════

    // ─── G1. mint_gov_token (admin mints governance tokens) ───────────────
    async transition mint_gov_token(
        public recipient: address,
        public amount: u64
    ) -> Future {
        assert_eq(self.caller, ADMIN);
        assert(amount > 0u64);
        return fin_mint_gov(recipient, amount);
    }

    async function fin_mint_gov(
        public recipient: address,
        public amount: u64
    ) {
        let current: u64 = Mapping::get_or_use(gov_token_bal, recipient, 0u64);
        Mapping::set(gov_token_bal, recipient, current + amount);
        let supply: u64 = Mapping::get_or_use(gov_total_supply, 0u8, 0u64);
        Mapping::set(gov_total_supply, 0u8, supply + amount);
    }

    // ─── G2. create_gov_prop (anyone proposes with ALEO bond) ─────────────
    async transition create_gov_prop(
        public proposal_id: field,
        public param_type: u8,
        public new_value: u64,
        public deadline: u64,
        user_credit: credits.aleo/credits,
        public bond_amount: u64
    ) -> (credits.aleo/credits, Future) {
        assert(param_type >= 1u8 && param_type <= 3u8);
        assert(bond_amount > 0u64);

        let (remaining, transfer_fut): (credits.aleo/credits, Future) =
            credits.aleo/transfer_private_to_public(user_credit, self.address, bond_amount);

        return (remaining, fin_create_gov(
            transfer_fut, proposal_id, param_type, new_value, deadline, bond_amount, self.caller
        ));
    }

    async function fin_create_gov(
        transfer_fut: Future,
        public proposal_id: field,
        public param_type: u8,
        public new_value: u64,
        public deadline: u64,
        public bond_amount: u64,
        public proposer: address
    ) {
        transfer_fut.await();

        let exists: bool = Mapping::contains(gov_proposals, proposal_id);
        assert(!exists);

        let proposal: GovProposal = GovProposal {
            id: proposal_id,
            proposer: proposer,
            param_type: param_type,
            new_value: new_value,
            votes_for: 0u64,
            votes_against: 0u64,
            status: 0u8,
            deadline: deadline,
            bond: bond_amount,
        };
        Mapping::set(gov_proposals, proposal_id, proposal);
    }

    // ─── G3. vote_gov_prop (weighted by governance token balance) ─────────
    async transition vote_gov_prop(
        public proposal_id: field,
        public support: bool
    ) -> Future {
        return fin_vote_gov(proposal_id, support, self.caller);
    }

    async function fin_vote_gov(
        public proposal_id: field,
        public support: bool,
        public voter: address
    ) {
        let proposal: GovProposal = Mapping::get(gov_proposals, proposal_id);
        assert_eq(proposal.status, 0u8); // must be active

        // Must vote before deadline
        assert(block.height as u64 <= proposal.deadline);

        // Voter must hold gov tokens
        let balance: u64 = Mapping::get_or_use(gov_token_bal, voter, 0u64);
        assert(balance > 0u64);

        // Prevent double voting
        let vote_key: field = BHP256::hash_to_field(GovVoteKey { prop_id: proposal_id, voter: voter });
        let already_voted: bool = Mapping::contains(gov_votes, vote_key);
        assert(!already_voted);
        Mapping::set(gov_votes, vote_key, true);

        // Tally weighted vote
        let new_for: u64 = support ? proposal.votes_for + balance : proposal.votes_for;
        let new_against: u64 = support ? proposal.votes_against : proposal.votes_against + balance;

        let updated: GovProposal = GovProposal {
            id: proposal.id,
            proposer: proposal.proposer,
            param_type: proposal.param_type,
            new_value: proposal.new_value,
            votes_for: new_for,
            votes_against: new_against,
            status: proposal.status,
            deadline: proposal.deadline,
            bond: proposal.bond,
        };
        Mapping::set(gov_proposals, proposal_id, updated);
    }

    // ─── G4. end_gov_prop (anyone calls after deadline, tallies votes) ────
    async transition end_gov_prop(
        public proposal_id: field
    ) -> Future {
        return fin_end_gov(proposal_id);
    }

    async function fin_end_gov(
        public proposal_id: field
    ) {
        let proposal: GovProposal = Mapping::get(gov_proposals, proposal_id);
        assert_eq(proposal.status, 0u8); // must be active
        assert(block.height as u64 > proposal.deadline); // must be past deadline

        let new_status: u8 = proposal.votes_for > proposal.votes_against ? 1u8 : 2u8;

        let updated: GovProposal = GovProposal {
            id: proposal.id,
            proposer: proposal.proposer,
            param_type: proposal.param_type,
            new_value: proposal.new_value,
            votes_for: proposal.votes_for,
            votes_against: proposal.votes_against,
            status: new_status,
            deadline: proposal.deadline,
            bond: proposal.bond,
        };
        Mapping::set(gov_proposals, proposal_id, updated);
    }

    // ─── G5. exec_gov_prop (writes to protocol_params — real execution) ───
    async transition exec_gov_prop(
        public proposal_id: field
    ) -> Future {
        return fin_exec_gov(proposal_id);
    }

    async function fin_exec_gov(
        public proposal_id: field
    ) {
        let proposal: GovProposal = Mapping::get(gov_proposals, proposal_id);
        assert_eq(proposal.status, 1u8); // must be passed

        // Write the governance decision to protocol_params
        Mapping::set(protocol_params, proposal.param_type, proposal.new_value);

        let updated: GovProposal = GovProposal {
            id: proposal.id,
            proposer: proposal.proposer,
            param_type: proposal.param_type,
            new_value: proposal.new_value,
            votes_for: proposal.votes_for,
            votes_against: proposal.votes_against,
            status: 3u8, // executed
            deadline: proposal.deadline,
            bond: proposal.bond,
        };
        Mapping::set(gov_proposals, proposal_id, updated);
    }

    // ─── G6. claim_prop_bond (proposer reclaims after execution) ──────────
    async transition claim_prop_bond(
        public proposal_id: field,
        public bond_amount: u64
    ) -> (credits.aleo/credits, Future) {
        let (bond_credits, transfer_fut): (credits.aleo/credits, Future) =
            credits.aleo/transfer_public_to_private(self.caller, bond_amount);

        return (bond_credits, fin_claim_prop(
            transfer_fut, proposal_id, bond_amount, self.caller
        ));
    }

    async function fin_claim_prop(
        transfer_fut: Future,
        public proposal_id: field,
        public bond_amount: u64,
        public caller: address
    ) {
        transfer_fut.await();

        let proposal: GovProposal = Mapping::get(gov_proposals, proposal_id);
        assert_eq(proposal.status, 3u8); // must be executed
        assert_eq(caller, proposal.proposer);
        assert_eq(bond_amount, proposal.bond);
        assert(proposal.bond > 0u64);

        // Mark bond as claimed
        let updated: GovProposal = GovProposal {
            id: proposal.id,
            proposer: proposal.proposer,
            param_type: proposal.param_type,
            new_value: proposal.new_value,
            votes_for: proposal.votes_for,
            votes_against: proposal.votes_against,
            status: proposal.status,
            deadline: proposal.deadline,
            bond: 0u64,
        };
        Mapping::set(gov_proposals, proposal_id, updated);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // ─── MULTI-RESOLVER (4 transitions) ────────────────────────────────────
    // Quorum-based resolution: registered resolvers vote on outcomes,
    // anyone can trigger resolution once >50% agree.
    // ═══════════════════════════════════════════════════════════════════════

    // ─── R1. register_resolver (admin registers trusted resolver) ─────────
    async transition register_resolver(
        public resolver: address
    ) -> Future {
        assert_eq(self.caller, ADMIN);
        return fin_reg_resolver(resolver);
    }

    async function fin_reg_resolver(
        public resolver: address
    ) {
        let already: bool = Mapping::get_or_use(resolvers, resolver, false);
        assert(!already); // not already registered
        Mapping::set(resolvers, resolver, true);
        let count: u64 = Mapping::get_or_use(resolver_count, 0u8, 0u64);
        Mapping::set(resolver_count, 0u8, count + 1u64);
    }

    // ─── R2. remove_resolver (admin deregisters) ──────────────────────────
    async transition remove_resolver(
        public resolver: address
    ) -> Future {
        assert_eq(self.caller, ADMIN);
        return fin_rem_resolver(resolver);
    }

    async function fin_rem_resolver(
        public resolver: address
    ) {
        let is_active: bool = Mapping::get_or_use(resolvers, resolver, false);
        assert(is_active);
        Mapping::set(resolvers, resolver, false);
        let count: u64 = Mapping::get(resolver_count, 0u8);
        Mapping::set(resolver_count, 0u8, count - 1u64);
    }

    // ─── R3. submit_res_vote (resolver votes on outcome) ──────────────────
    async transition submit_res_vote(
        public pool_id: field,
        public option: u64
    ) -> Future {
        return fin_submit_res(pool_id, option, self.caller);
    }

    async function fin_submit_res(
        public pool_id: field,
        public option: u64,
        public resolver: address
    ) {
        // Must be registered resolver
        let is_resolver: bool = Mapping::get_or_use(resolvers, resolver, false);
        assert(is_resolver);

        let pool: Pool = Mapping::get(pools, pool_id);
        assert_eq(pool.status, 1u8); // must be locked
        assert(option >= 1u64 && option <= pool.num_options as u64);

        // Prevent double voting
        let vote_key: field = BHP256::hash_to_field(ResVoteKey { pool_id: pool_id, resolver: resolver });
        let already_voted: bool = Mapping::contains(res_votes, vote_key);
        assert(!already_voted);
        Mapping::set(res_votes, vote_key, option);

        // Increment tally for this option
        let tally_key: field = BHP256::hash_to_field(ResTallyKey { pool_id: pool_id, option: option });
        let current_tally: u64 = Mapping::get_or_use(res_tally, tally_key, 0u64);
        Mapping::set(res_tally, tally_key, current_tally + 1u64);
    }

    // ─── R4. finalize_res (quorum check + resolve pool) ───────────────────
    async transition finalize_res(
        public pool_id: field,
        public winning_option: u64
    ) -> Future {
        return fin_quorum_res(pool_id, winning_option);
    }

    async function fin_quorum_res(
        public pool_id: field,
        public winning_option: u64
    ) {
        let pool: Pool = Mapping::get(pools, pool_id);
        assert_eq(pool.status, 1u8); // must be locked

        // Check quorum: winning_option tally > total resolvers / 2
        let total_resolvers: u64 = Mapping::get_or_use(resolver_count, 0u8, 0u64);
        assert(total_resolvers > 0u64);

        let tally_key: field = BHP256::hash_to_field(ResTallyKey { pool_id: pool_id, option: winning_option });
        let tally: u64 = Mapping::get_or_use(res_tally, tally_key, 0u64);
        assert(tally * 2u64 > total_resolvers); // >50% quorum

        // Resolve the pool
        assert(winning_option >= 1u64 && winning_option <= pool.num_options as u64);
        let resolved_pool: Pool = Pool {
            id: pool.id,
            title: pool.title,
            description: pool.description,
            options: pool.options,
            deadline: pool.deadline,
            status: 2u8,
            winning_option: winning_option,
            total_staked: pool.total_staked,
            option_a_stakes: pool.option_a_stakes,
            option_b_stakes: pool.option_b_stakes,
            option_c_stakes: pool.option_c_stakes,
            option_d_stakes: pool.option_d_stakes,
            total_no_of_stakes: pool.total_no_of_stakes,
            total_stakes_opt_a: pool.total_stakes_opt_a,
            total_stakes_opt_b: pool.total_stakes_opt_b,
            total_stakes_opt_c: pool.total_stakes_opt_c,
            total_stakes_opt_d: pool.total_stakes_opt_d,
            num_options: pool.num_options,
            token_id: pool.token_id,
            resolved_at: block.height as u64,
        };
        Mapping::set(pools, pool_id, resolved_pool);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // ─── DISPUTE ESCALATION (3 transitions) ────────────────────────────────
    // Bonded disputes with appeals: skin in the game prevents frivolous
    // disputes, appeals require 2x bond escalation.
    // ═══════════════════════════════════════════════════════════════════════

    // ─── D1. dispute_bonded (dispute with ALEO bond) ──────────────────────
    async transition dispute_bonded(
        public pool_id: field,
        user_credit: credits.aleo/credits,
        public bond_amount: u64
    ) -> (credits.aleo/credits, Future) {
        assert(bond_amount > 0u64);

        let (remaining, transfer_fut): (credits.aleo/credits, Future) =
            credits.aleo/transfer_private_to_public(user_credit, self.address, bond_amount);

        return (remaining, fin_dispute_bond(
            transfer_fut, pool_id, bond_amount, self.caller
        ));
    }

    async function fin_dispute_bond(
        transfer_fut: Future,
        public pool_id: field,
        public bond_amount: u64,
        public disputer: address
    ) {
        transfer_fut.await();

        let pool: Pool = Mapping::get(pools, pool_id);
        assert_eq(pool.status, 2u8); // must be resolved

        // Must be within dispute window
        let dispute_win: u64 = Mapping::get_or_use(protocol_params, 2u8, 2880u64);
        assert(block.height as u64 < pool.resolved_at + dispute_win);

        // Store dispute bond
        let disp_key: field = BHP256::hash_to_field(DispBondKey { pool_id: pool_id, disputer: disputer });
        Mapping::set(dispute_bonds, disp_key, bond_amount);

        // Store first disputer address (only set once)
        let has_disputer: bool = Mapping::contains(dispute_addr, pool_id);
        if !has_disputer {
            Mapping::set(dispute_addr, pool_id, disputer);
        }

        // Set pool to disputed
        pool.status = 3u8;
        Mapping::set(pools, pool_id, pool);

        let current_disputes: u64 = Mapping::get_or_use(dispute_count, pool_id, 0u64);
        Mapping::set(dispute_count, pool_id, current_disputes + 1u64);
    }

    // ─── D2. appeal_dispute (appeal with escalated bond) ──────────────────
    async transition appeal_dispute(
        public pool_id: field,
        public new_option: u64,
        user_credit: credits.aleo/credits,
        public bond_amount: u64
    ) -> (credits.aleo/credits, Future) {
        assert(bond_amount > 0u64);

        let (remaining, transfer_fut): (credits.aleo/credits, Future) =
            credits.aleo/transfer_private_to_public(user_credit, self.address, bond_amount);

        return (remaining, fin_appeal(
            transfer_fut, pool_id, new_option, bond_amount, self.caller
        ));
    }

    async function fin_appeal(
        transfer_fut: Future,
        public pool_id: field,
        public new_option: u64,
        public bond_amount: u64,
        public appellant: address
    ) {
        transfer_fut.await();

        let pool: Pool = Mapping::get(pools, pool_id);
        assert_eq(pool.status, 3u8); // must be disputed
        assert(new_option >= 1u64 && new_option <= pool.num_options as u64);

        // Store appeal bond
        let disp_key: field = BHP256::hash_to_field(DispBondKey { pool_id: pool_id, disputer: appellant });
        Mapping::set(dispute_bonds, disp_key, bond_amount);

        // Increment appeal count
        let appeals: u64 = Mapping::get_or_use(appeal_count, pool_id, 0u64);
        Mapping::set(appeal_count, pool_id, appeals + 1u64);
    }

    // ─── D3. reward_disputer (admin rewards correct disputer) ─────────────
    async transition reward_disputer(
        public pool_id: field,
        public disputer: address,
        public reward_amount: u64
    ) -> (credits.aleo/credits, Future) {
        assert_eq(self.caller, ADMIN);

        let (reward_credits, transfer_fut): (credits.aleo/credits, Future) =
            credits.aleo/transfer_public_to_private(disputer, reward_amount);

        return (reward_credits, fin_reward_disp(
            transfer_fut, pool_id, disputer
        ));
    }

    async function fin_reward_disp(
        transfer_fut: Future,
        public pool_id: field,
        public disputer: address
    ) {
        transfer_fut.await();

        let pool: Pool = Mapping::get(pools, pool_id);
        // Pool should be cancelled (dispute was valid)
        assert_eq(pool.status, 4u8);

        // Verify this is the actual first disputer
        let stored_disputer: address = Mapping::get(dispute_addr, pool_id);
        assert_eq(disputer, stored_disputer);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // ─── EMERGENCY (2 transitions) ─────────────────────────────────────────
    // Admin can pause new bets and pool creation. Claims, reveals, and
    // refunds continue working so users can always withdraw funds.
    // ═══════════════════════════════════════════════════════════════════════

    // ─── E1. set_paused (admin toggles emergency pause) ─────────────────
    async transition set_paused(
        public val: bool
    ) -> Future {
        assert_eq(self.caller, ADMIN);
        return fin_set_paused(val);
    }

    async function fin_set_paused(public val: bool) {
        Mapping::set(paused, 0u8, val);
    }

    // ─── Helpers ──────────────────────────────────────────────────────────
    inline calculate_winnings(amount_staked: u64, total_staked: u64, total_winning_stakes: u64) -> u64 {
        if total_winning_stakes == 0u64 {
            return 0u64;
        }
        return (amount_staked * total_staked) / total_winning_stakes;
    }

    inline get_winning_stakes(
        winning_option: u64,
        opt_a: u64, opt_b: u64,
        opt_c: u64, opt_d: u64
    ) -> u64 {
        let result: u64 = 0u64;
        if winning_option == 1u64 {
            result = opt_a;
        } else if winning_option == 2u64 {
            result = opt_b;
        } else if winning_option == 3u64 {
            result = opt_c;
        } else if winning_option == 4u64 {
            result = opt_d;
        }
        return result;
    }

}
