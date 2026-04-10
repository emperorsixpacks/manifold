// BlockSeer Governance Token Skeleton
// Program: manifold_gov.aleo
//
// Demonstrates on-chain parameter governance for the prediction market.
// Token holders can propose and vote on changes to protocol parameters
// such as fee rates, dispute windows, and minimum bond amounts.
//
// This is a hackathon skeleton — enough to show the governance roadmap,
// not a production-ready DAO.

program manifold_gov.aleo {

    // ─── Constants ───────────────────────────────────────────────────────

    // Admin address (same as prediction market contract)
    const ADMIN: address = aleo12zz8gkxwgnqfhyaryyauvvsyvw0mnfzs2eu6scrt5jsv2f9klqxqcsa9sd;

    // Minimum total votes required for a proposal to be valid
    const QUORUM: u64 = 1000u64;

    // ─── Records ─────────────────────────────────────────────────────────

    // Governance token — private record held by token owners
    record GovToken {
        owner: address,
        amount: u64,
    }

    // ─── Structs ─────────────────────────────────────────────────────────

    // On-chain proposal for changing a governable parameter
    // param_type: 1 = fee_bps, 2 = dispute_window, 3 = min_bond
    // status: 0 = active, 1 = passed, 2 = rejected
    struct Proposal {
        id: field,
        proposer: address,
        param_type: u8,
        new_value: u64,
        votes_for: u64,
        votes_against: u64,
        status: u8,
        deadline: u64,
    }

    // ─── Mappings ────────────────────────────────────────────────────────

    // proposal_id => Proposal data
    mapping proposals: field => Proposal;

    // Governable parameters: key => value
    //   1u8 => fee_bps (default 200 = 2%)
    //   2u8 => dispute_window (default 2880 blocks ~24h)
    //   3u8 => min_bond (default 10_000_000 microcredits = 10 ALEO)
    mapping gov_params: u8 => u64;

    // Key 0u8 => total token supply
    mapping total_supply: u8 => u64;

    // Tracks whether an address has voted on a proposal
    // hash(proposal_id, voter_address) => true/false
    mapping voter_record: field => bool;

    // ─── 1. Constructor — initialize default gov params ──────────────────

    @noupgrade
    async constructor() {}

    // ─── 2. Initialize — set default governance parameters ───────────────

    // Admin calls this once after deployment to set default parameter values.
    // Sets: fee_bps=200, dispute_window=2880, min_bond=10_000_000
    async transition initialize() -> Future {
        assert_eq(self.caller, ADMIN);
        return finalize_initialize();
    }

    async function finalize_initialize() {
        // fee_bps: 200 (2%)
        Mapping::set(gov_params, 1u8, 200u64);
        // dispute_window: 2880 blocks (~24 hours at 30s/block)
        Mapping::set(gov_params, 2u8, 2880u64);
        // min_bond: 10,000,000 microcredits (10 ALEO)
        Mapping::set(gov_params, 3u8, 10000000u64);
        // Initialize total supply to 0
        Mapping::set(total_supply, 0u8, 0u64);
    }

    // ─── 3. Mint governance tokens (admin only) ──────────────────────────

    // Only the admin can mint new governance tokens.
    // Tokens represent voting power in the protocol.
    async transition mint_gov(
        recipient: address,
        amount: u64,
    ) -> (GovToken, Future) {
        // Admin-only gate
        assert_eq(self.caller, ADMIN);
        // Must mint a positive amount
        assert(amount > 0u64);

        let token: GovToken = GovToken {
            owner: recipient,
            amount: amount,
        };

        return (token, finalize_mint_gov(amount));
    }

    async function finalize_mint_gov(amount: u64) {
        let current: u64 = Mapping::get_or_use(total_supply, 0u8, 0u64);
        Mapping::set(total_supply, 0u8, current + amount);
    }

    // ─── 4. Transfer governance tokens ───────────────────────────────────

    // Transfer tokens between users. Returns change to sender + new record to recipient.
    // This is a pure transition (no on-chain state change needed).
    transition transfer_gov(
        token: GovToken,
        recipient: address,
        amount: u64,
    ) -> (GovToken, GovToken) {
        // Cannot transfer more than owned
        assert(token.amount >= amount);
        // Must transfer a positive amount
        assert(amount > 0u64);

        // Change back to sender
        let remaining: GovToken = GovToken {
            owner: token.owner,
            amount: token.amount - amount,
        };

        // New token for recipient
        let transferred: GovToken = GovToken {
            owner: recipient,
            amount: amount,
        };

        return (remaining, transferred);
    }

    // ─── 5. Create a governance proposal ─────────────────────────────────

    // Any token holder can propose a parameter change.
    // param_type: 1=fee_bps, 2=dispute_window, 3=min_bond
    // deadline: block height after which voting ends
    async transition create_proposal(
        public proposal_id: field,
        public param_type: u8,
        public new_value: u64,
        public deadline: u64,
    ) -> Future {
        // Validate param_type is 1, 2, or 3
        assert(param_type >= 1u8);
        assert(param_type <= 3u8);

        return finalize_create(proposal_id, self.caller, param_type, new_value, deadline);
    }

    async function finalize_create(
        proposal_id: field,
        proposer: address,
        param_type: u8,
        new_value: u64,
        deadline: u64,
    ) {
        // Ensure proposal doesn't already exist
        let exists: bool = Mapping::contains(proposals, proposal_id);
        assert_eq(exists, false);

        // Deadline must be in the future
        assert(deadline > block.height as u64);

        let proposal: Proposal = Proposal {
            id: proposal_id,
            proposer: proposer,
            param_type: param_type,
            new_value: new_value,
            votes_for: 0u64,
            votes_against: 0u64,
            status: 0u8,
            deadline: deadline,
        };

        Mapping::set(proposals, proposal_id, proposal);
    }

    // ─── 6. Vote on a proposal ───────────────────────────────────────────

    // Vote with token weight. Tokens are returned (not burned).
    // support: true = vote for, false = vote against
    // The voter's token amount is used as their vote weight.
    async transition vote(
        public proposal_id: field,
        public support: bool,
        token: GovToken,
    ) -> (GovToken, Future) {
        // Must have tokens to vote
        assert(token.amount > 0u64);

        // Return the token unchanged (voting doesn't consume tokens)
        let returned: GovToken = GovToken {
            owner: token.owner,
            amount: token.amount,
        };

        return (returned, finalize_vote(proposal_id, token.owner, token.amount, support));
    }

    async function finalize_vote(
        proposal_id: field,
        voter: address,
        weight: u64,
        support: bool,
    ) {
        // Load the proposal (fails if it doesn't exist)
        let proposal: Proposal = Mapping::get(proposals, proposal_id);

        // Proposal must still be active
        assert_eq(proposal.status, 0u8);

        // Voting must not have ended
        assert(block.height as u64 <= proposal.deadline);

        // Prevent double voting: hash(proposal_id, voter)
        let vote_key: field = BHP256::hash_to_field(proposal_id);
        let voter_hash: field = BHP256::hash_to_field(voter);
        let combined: field = vote_key + voter_hash;
        let has_voted: bool = Mapping::get_or_use(voter_record, combined, false);
        assert_eq(has_voted, false);

        // Record the vote
        Mapping::set(voter_record, combined, true);

        // Update vote tallies
        if support {
            let updated: Proposal = Proposal {
                id: proposal.id,
                proposer: proposal.proposer,
                param_type: proposal.param_type,
                new_value: proposal.new_value,
                votes_for: proposal.votes_for + weight,
                votes_against: proposal.votes_against,
                status: proposal.status,
                deadline: proposal.deadline,
            };
            Mapping::set(proposals, proposal_id, updated);
        } else {
            let updated: Proposal = Proposal {
                id: proposal.id,
                proposer: proposal.proposer,
                param_type: proposal.param_type,
                new_value: proposal.new_value,
                votes_for: proposal.votes_for,
                votes_against: proposal.votes_against + weight,
                status: proposal.status,
                deadline: proposal.deadline,
            };
            Mapping::set(proposals, proposal_id, updated);
        }
    }

    // ─── 7. Finalize a proposal after deadline ───────────────────────────

    // Anyone can call this after the deadline to tally votes.
    // If votes_for > votes_against AND total votes >= QUORUM,
    // the proposal passes and gov_params is updated.
    async transition end_proposal(
        public proposal_id: field,
    ) -> Future {
        return finalize_end(proposal_id);
    }

    async function finalize_end(
        proposal_id: field,
    ) {
        let proposal: Proposal = Mapping::get(proposals, proposal_id);

        // Must still be active
        assert_eq(proposal.status, 0u8);

        // Deadline must have passed
        assert(block.height as u64 > proposal.deadline);

        let total_votes: u64 = proposal.votes_for + proposal.votes_against;

        // Check quorum and majority
        if total_votes >= QUORUM && proposal.votes_for > proposal.votes_against {
            // Proposal passed — update the governable parameter
            Mapping::set(gov_params, proposal.param_type, proposal.new_value);

            let passed: Proposal = Proposal {
                id: proposal.id,
                proposer: proposal.proposer,
                param_type: proposal.param_type,
                new_value: proposal.new_value,
                votes_for: proposal.votes_for,
                votes_against: proposal.votes_against,
                status: 1u8,
                deadline: proposal.deadline,
            };
            Mapping::set(proposals, proposal_id, passed);
        } else {
            // Proposal rejected
            let rejected: Proposal = Proposal {
                id: proposal.id,
                proposer: proposal.proposer,
                param_type: proposal.param_type,
                new_value: proposal.new_value,
                votes_for: proposal.votes_for,
                votes_against: proposal.votes_against,
                status: 2u8,
                deadline: proposal.deadline,
            };
            Mapping::set(proposals, proposal_id, rejected);
        }
    }
}
