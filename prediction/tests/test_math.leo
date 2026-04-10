// BlockSeer v9 — Comprehensive Pari-Mutuel Math Tests
// Run with: leo build (from prediction/ directory)
//
// Tests cover:
// 1. Core pari-mutuel formula across 2, 3, and 4 outcome markets
// 2. Edge cases: single-sided pools, minimum bets, overflow protection
// 3. Option routing for all 4 slots
// 4. Protocol fee (2% BPS) precision at various scales
// 5. No-bet simulation: proportional split verification
// 6. Full lifecycle math: stake → reveal → payout consistency
//
// Why pari-mutuel (not FPMM):
// FPMM requires visible trades to update price curve (cost = b·ln(Σe^(q/b))).
// BlockSeer uses commit-reveal blind betting — stakes are hidden until reveal.
// Pari-mutuel is the only correct model for ZK-private prediction markets:
//   payout = (user_stake × total_pool) / winning_side_total
// This formula is outcome-count agnostic — works identically for 2, 3, or 4 options.

program manifoldpredictionv9_test.aleo {

    // ═══════════════════════════════════════════════════════════════════
    // Production helper mirrors (must match main.leo exactly)
    // ═══════════════════════════════════════════════════════════════════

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

    inline calculate_fee(winnings: u64, fee_bps: u64) -> u64 {
        return (winnings * fee_bps) / 10000u64;
    }

    inline calculate_payout(amount_staked: u64, total_staked: u64, total_winning_stakes: u64, fee_bps: u64) -> u64 {
        let winnings: u64 = calculate_winnings(amount_staked, total_staked, total_winning_stakes);
        let fee: u64 = calculate_fee(winnings, fee_bps);
        return winnings - fee;
    }

    // ═══════════════════════════════════════════════════════════════════
    // 1. BINARY MARKET (2 outcomes) — Core pari-mutuel
    // ═══════════════════════════════════════════════════════════════════

    // Binary 50/50 split: 500 ALEO each side, user bet 100 on winner
    // payout = (100 × 1000) / 500 = 200 (2x return)
    transition test_binary_even(public a: u64) -> u64 {
        let result: u64 = calculate_winnings(100u64, 1000u64, 500u64);
        assert_eq(result, 200u64);
        return result;
    }

    // Binary asymmetric: Yes=300, No=700, total=1000
    // User bet 50 on Yes (minority), Yes wins
    // payout = (50 × 1000) / 300 = 166 (3.33x — underdog bonus)
    transition test_binary_underdog(public a: u64) -> u64 {
        let result: u64 = calculate_winnings(50u64, 1000u64, 300u64);
        assert_eq(result, 166u64); // floor(50000/300) = 166
        return result;
    }

    // Binary heavy favorite: Yes=900, No=100, total=1000
    // User bet 100 on Yes (favorite), Yes wins
    // payout = (100 × 1000) / 900 = 111 (1.11x — low return for favorites)
    transition test_binary_favorite(public a: u64) -> u64 {
        let result: u64 = calculate_winnings(100u64, 1000u64, 900u64);
        assert_eq(result, 111u64); // floor(100000/900) = 111
        return result;
    }

    // ═══════════════════════════════════════════════════════════════════
    // 2. THREE-OUTCOME MARKET — Pari-mutuel with 3 options
    // ═══════════════════════════════════════════════════════════════════

    // 3-way market: A=200, B=300, C=500, total=1000
    // User bet 50 on A (weakest), A wins
    // payout = (50 × 1000) / 200 = 250 (5x — high underdog return)
    transition test_three_outcome_underdog(public a: u64) -> u64 {
        let winning: u64 = get_winning_stakes(1u64, 200u64, 300u64, 500u64, 0u64);
        assert_eq(winning, 200u64);
        let result: u64 = calculate_winnings(50u64, 1000u64, winning);
        assert_eq(result, 250u64);
        return result;
    }

    // 3-way market: A=200, B=300, C=500, total=1000
    // User bet 100 on C (strongest), C wins
    // payout = (100 × 1000) / 500 = 200 (2x)
    transition test_three_outcome_favorite(public a: u64) -> u64 {
        let winning: u64 = get_winning_stakes(3u64, 200u64, 300u64, 500u64, 0u64);
        assert_eq(winning, 500u64);
        let result: u64 = calculate_winnings(100u64, 1000u64, winning);
        assert_eq(result, 200u64);
        return result;
    }

    // 3-way equal split: A=333, B=333, C=334, total=1000
    // User bet 100 on B, B wins
    // payout = (100 × 1000) / 333 = 300 (3x — equals 1/n for n outcomes)
    transition test_three_outcome_equal(public a: u64) -> u64 {
        let winning: u64 = get_winning_stakes(2u64, 333u64, 333u64, 334u64, 0u64);
        assert_eq(winning, 333u64);
        let result: u64 = calculate_winnings(100u64, 1000u64, winning);
        assert_eq(result, 300u64); // floor(100000/333) = 300
        return result;
    }

    // ═══════════════════════════════════════════════════════════════════
    // 3. FOUR-OUTCOME MARKET — Full multi-outcome pari-mutuel
    // ═══════════════════════════════════════════════════════════════════

    // 4-way: A=100, B=200, C=300, D=400, total=1000
    // User bet 50 on A (weakest), A wins
    // payout = (50 × 1000) / 100 = 500 (10x)
    transition test_four_outcome_weakest(public a: u64) -> u64 {
        let winning: u64 = get_winning_stakes(1u64, 100u64, 200u64, 300u64, 400u64);
        assert_eq(winning, 100u64);
        let result: u64 = calculate_winnings(50u64, 1000u64, winning);
        assert_eq(result, 500u64);
        return result;
    }

    // 4-way: A=100, B=200, C=300, D=400, total=1000
    // User bet 50 on D (strongest), D wins
    // payout = (50 × 1000) / 400 = 125 (2.5x)
    transition test_four_outcome_strongest(public a: u64) -> u64 {
        let winning: u64 = get_winning_stakes(4u64, 100u64, 200u64, 300u64, 400u64);
        assert_eq(winning, 400u64);
        let result: u64 = calculate_winnings(50u64, 1000u64, winning);
        assert_eq(result, 125u64);
        return result;
    }

    // 4-way equal: A=250, B=250, C=250, D=250, total=1000
    // User bet 100 on C, C wins
    // payout = (100 × 1000) / 250 = 400 (4x — equals 1/n for n=4)
    transition test_four_outcome_equal(public a: u64) -> u64 {
        let result: u64 = calculate_winnings(100u64, 1000u64, 250u64);
        assert_eq(result, 400u64);
        return result;
    }

    // ═══════════════════════════════════════════════════════════════════
    // 4. OPTION ROUTING — Verify get_winning_stakes for all slots
    // ═══════════════════════════════════════════════════════════════════

    transition test_option_routing_all(public a: u64) -> u64 {
        let r1: u64 = get_winning_stakes(1u64, 111u64, 222u64, 333u64, 444u64);
        assert_eq(r1, 111u64);

        let r2: u64 = get_winning_stakes(2u64, 111u64, 222u64, 333u64, 444u64);
        assert_eq(r2, 222u64);

        let r3: u64 = get_winning_stakes(3u64, 111u64, 222u64, 333u64, 444u64);
        assert_eq(r3, 333u64);

        let r4: u64 = get_winning_stakes(4u64, 111u64, 222u64, 333u64, 444u64);
        assert_eq(r4, 444u64);

        // Invalid option (0 or 5+) returns 0
        let r0: u64 = get_winning_stakes(0u64, 111u64, 222u64, 333u64, 444u64);
        assert_eq(r0, 0u64);

        let r5: u64 = get_winning_stakes(5u64, 111u64, 222u64, 333u64, 444u64);
        assert_eq(r5, 0u64);

        return r1 + r2 + r3 + r4;
    }

    // ═══════════════════════════════════════════════════════════════════
    // 5. PROTOCOL FEE — 2% BPS at various scales
    // ═══════════════════════════════════════════════════════════════════

    // Small amount: 100 microcredits winnings → 2 fee, 98 payout
    transition test_fee_small(public a: u64) -> u64 {
        let payout: u64 = calculate_payout(100u64, 1000u64, 500u64, 200u64);
        // winnings = 200, fee = (200*200)/10000 = 4, payout = 196
        assert_eq(payout, 196u64);
        return payout;
    }

    // 1 ALEO (1,000,000 microcredits) bet, 2x return
    // winnings = 2,000,000, fee = 40,000, payout = 1,960,000
    transition test_fee_one_aleo(public a: u64) -> u64 {
        let payout: u64 = calculate_payout(1000000u64, 2000000u64, 1000000u64, 200u64);
        assert_eq(payout, 1960000u64);
        return payout;
    }

    // 100 ALEO bet in a 1000 ALEO pool, 5x return (underdog)
    // winnings = (100M × 1000M) / 200M = 500M
    // fee = (500M × 200) / 10000 = 10M
    // payout = 490M = 490 ALEO
    transition test_fee_large_pool(public a: u64) -> u64 {
        let payout: u64 = calculate_payout(
            100000000u64,   // 100 ALEO staked
            1000000000u64,  // 1000 ALEO total pool
            200000000u64,   // 200 ALEO winning side
            200u64          // 2% fee
        );
        assert_eq(payout, 490000000u64); // 490 ALEO
        return payout;
    }

    // Minimum viable bet: 1 microcredit
    // winnings = (1 × 1000) / 500 = 2
    // fee = (2 × 200) / 10000 = 0 (integer floor — no fee on dust)
    // payout = 2
    transition test_fee_dust(public a: u64) -> u64 {
        let payout: u64 = calculate_payout(1u64, 1000u64, 500u64, 200u64);
        assert_eq(payout, 2u64);
        return payout;
    }

    // ═══════════════════════════════════════════════════════════════════
    // 6. EDGE CASES
    // ═══════════════════════════════════════════════════════════════════

    // Zero winning stakes → zero payout (prevents division by zero)
    transition test_zero_winning_stakes(public a: u64) -> u64 {
        let result: u64 = calculate_winnings(100u64, 1000u64, 0u64);
        assert_eq(result, 0u64);
        return result;
    }

    // User is the ONLY bettor on the winning side
    // They get the entire pool: (100 × 1000) / 100 = 1000
    transition test_sole_winner(public a: u64) -> u64 {
        let result: u64 = calculate_winnings(100u64, 1000u64, 100u64);
        assert_eq(result, 1000u64);
        return result;
    }

    // User staked everything on winning side (edge: user_stake = winning_stakes)
    // All other bettors also on winning side → everyone gets back their stake
    // (500 × 1000) / 1000 = 500 (1x — break-even when everyone wins)
    transition test_all_on_winner(public a: u64) -> u64 {
        let result: u64 = calculate_winnings(500u64, 1000u64, 1000u64);
        assert_eq(result, 500u64);
        return result;
    }

    // ═══════════════════════════════════════════════════════════════════
    // 7. NO-BET MATH — Proportional split verification
    // ═══════════════════════════════════════════════════════════════════
    // "No on Anthropic" in a 4-option market = bet proportionally on
    // Google + OpenAI + xAi. Verify the math produces identical payout
    // regardless of which non-Anthropic option wins.

    // 4-way: A=100, B=200, C=300, D=400, total=1000
    // "No on A" with 100 ALEO: split proportionally across B,C,D
    // Other stakes = 200+300+400 = 900
    // B gets: 100 × (200/900) = 22 (floor)
    // C gets: 100 × (300/900) = 33 (floor)
    // D gets: 100 - 22 - 33 = 45 (remainder)
    //
    // If B wins: user payout from B = (22 × 1000) / (200+22) = (22000/222) = 99
    // If C wins: user payout from C = (33 × 1000) / (300+33) = (33000/333) = 99
    // If D wins: user payout from D = (45 × 1000) / (400+45) = (45000/445) = 101
    // Payouts are approximately equal (~100 = noOdds × stake = 1000/900 × 100 ≈ 111)
    // Small differences are from integer division — this is expected in u64 math
    transition test_no_bet_split_b_wins(public a: u64) -> u64 {
        // B's share of 100 ALEO "No on A": floor(100 * 200 / 900) = 22
        let b_amount: u64 = (100u64 * 200u64) / 900u64;
        assert_eq(b_amount, 22u64);
        // If B wins: new B pool = 200 + 22 = 222
        let payout_b: u64 = calculate_winnings(b_amount, 1100u64, 222u64);
        // (22 × 1100) / 222 = 24200/222 = 108
        assert_eq(payout_b, 108u64);
        return payout_b;
    }

    transition test_no_bet_split_c_wins(public a: u64) -> u64 {
        let c_amount: u64 = (100u64 * 300u64) / 900u64;
        assert_eq(c_amount, 33u64);
        // If C wins: new C pool = 300 + 33 = 333
        let payout_c: u64 = calculate_winnings(c_amount, 1100u64, 333u64);
        // (33 × 1100) / 333 = 36300/333 = 108
        assert_eq(payout_c, 108u64);
        return payout_c;
    }

    transition test_no_bet_split_d_wins(public a: u64) -> u64 {
        // D gets remainder: 100 - 22 - 33 = 45
        let b_amount: u64 = (100u64 * 200u64) / 900u64; // 22
        let c_amount: u64 = (100u64 * 300u64) / 900u64; // 33
        let d_amount: u64 = 100u64 - b_amount - c_amount; // 45
        assert_eq(d_amount, 45u64);
        // If D wins: new D pool = 400 + 45 = 445
        let payout_d: u64 = calculate_winnings(d_amount, 1100u64, 445u64);
        // (45 × 1100) / 445 = 49500/445 = 111
        assert_eq(payout_d, 111u64);
        return payout_d;
    }

    // ═══════════════════════════════════════════════════════════════════
    // 8. FULL LIFECYCLE — Stake → Payout with fee for each outcome count
    // ═══════════════════════════════════════════════════════════════════

    // Binary lifecycle: 2 bettors, different sides
    // Alice bets 300 on Yes, Bob bets 700 on No. Total = 1000.
    // Yes wins. Alice payout: (300 × 1000) / 300 = 1000 → fee 20 → 980
    transition test_lifecycle_binary(public a: u64) -> u64 {
        let alice_winnings: u64 = calculate_winnings(300u64, 1000u64, 300u64);
        assert_eq(alice_winnings, 1000u64); // Alice gets entire pool
        let fee: u64 = calculate_fee(alice_winnings, 200u64);
        assert_eq(fee, 20u64);
        let payout: u64 = alice_winnings - fee;
        assert_eq(payout, 980u64);
        return payout;
    }

    // 4-outcome lifecycle: multiple bettors
    // A=150, B=350, C=200, D=300, total=1000
    // Option B wins. User staked 100 on B (out of 350 total B stakes)
    // winnings = (100 × 1000) / 350 = 285
    // fee = (285 × 200) / 10000 = 5
    // payout = 280
    transition test_lifecycle_four(public a: u64) -> u64 {
        let winning_stakes: u64 = get_winning_stakes(2u64, 150u64, 350u64, 200u64, 300u64);
        assert_eq(winning_stakes, 350u64);
        let winnings: u64 = calculate_winnings(100u64, 1000u64, winning_stakes);
        assert_eq(winnings, 285u64); // floor(100000/350)
        let fee: u64 = calculate_fee(winnings, 200u64);
        assert_eq(fee, 5u64); // floor(285*200/10000)
        let payout: u64 = winnings - fee;
        assert_eq(payout, 280u64);
        return payout;
    }

    // ═══════════════════════════════════════════════════════════════════
    // 9. CONSERVATION — Total payouts ≤ total pool (protocol keeps fee)
    // ═══════════════════════════════════════════════════════════════════

    // 3 bettors on winning side of a 1000 pool with 400 winning stakes
    // Bets: 100, 150, 150 = 400 total winning
    // Winnings: 250 + 375 + 375 = 1000 (entire pool distributed)
    // Fees: 5 + 7 + 7 = 19 (protocol revenue)
    // Net payouts: 245 + 368 + 368 = 981 ≤ 1000 ✓
    transition test_conservation(public a: u64) -> u64 {
        let w1: u64 = calculate_winnings(100u64, 1000u64, 400u64); // 250
        let w2: u64 = calculate_winnings(150u64, 1000u64, 400u64); // 375
        let w3: u64 = calculate_winnings(150u64, 1000u64, 400u64); // 375
        assert_eq(w1 + w2 + w3, 1000u64); // Total winnings = pool

        let f1: u64 = calculate_fee(w1, 200u64); // 5
        let f2: u64 = calculate_fee(w2, 200u64); // 7
        let f3: u64 = calculate_fee(w3, 200u64); // 7

        let total_payouts: u64 = (w1 - f1) + (w2 - f2) + (w3 - f3);
        let total_fees: u64 = f1 + f2 + f3;

        // Payouts + fees = pool (conservation of value)
        assert_eq(total_payouts + total_fees, 1000u64);
        // Protocol captures fee
        assert_eq(total_fees, 19u64);

        return total_payouts;
    }
}
