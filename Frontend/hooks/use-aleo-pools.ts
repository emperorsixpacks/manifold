'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Market } from '@/types';
import { fetchAllMarkets, ApiMarket } from '@/lib/api-client';
import { getPool, AleoPool } from '@/lib/aleo-client';
import { calculateOdds } from '@/lib/utils';
import { inferCategory } from '@/lib/category-map';
import { getTokenSymbol, formatTokenAmount, getTokenConfig } from '@/lib/tokens';

// Convert API market to Market type, optionally enriched with on-chain data
function apiMarketToMarket(market: ApiMarket, onChain?: AleoPool | null): Market {
  const now = Math.floor(Date.now() / 1000);
  const revealWindowEnd = market.reveal_window_end ?? null;

  // Reveal window is active when pool is locked and reveal window hasn't ended yet
  const isInRevealWindow = market.status === 'locked'
    && revealWindowEnd !== null
    && now < revealWindowEnd;

  // Odds are revealed when: pool is resolved, OR pool is locked and reveal window has ended
  const oddsRevealed = market.status === 'resolved'
    || market.status === 'disputed'
    || market.status === 'cancelled'
    || (market.status === 'locked' && revealWindowEnd !== null && now >= revealWindowEnd);

  // v7: multi-outcome support
  const numOptions = market.num_options ?? 2;

  // During blind betting (pending), use Oracle-tracked stakes; on-chain is 0 until reveal
  const optionAStakes = market.status === 'pending'
    ? parseInt(market.option_a_stakes || '0', 10)
    : (onChain ? onChain.option_a_stakes : parseInt(market.option_a_stakes || '0', 10));
  const optionBStakes = market.status === 'pending'
    ? parseInt(market.option_b_stakes || '0', 10)
    : (onChain ? onChain.option_b_stakes : parseInt(market.option_b_stakes || '0', 10));
  const optionCStakes = market.status === 'pending'
    ? parseInt(market.option_c_stakes || '0', 10)
    : (onChain ? onChain.option_c_stakes : parseInt(market.option_c_stakes || '0', 10));
  const optionDStakes = market.status === 'pending'
    ? parseInt(market.option_d_stakes || '0', 10)
    : (onChain ? onChain.option_d_stakes : parseInt(market.option_d_stakes || '0', 10));

  // Build option labels array
  const optionLabels = [
    market.option_a_label,
    market.option_b_label,
    ...(market.option_c_label ? [market.option_c_label] : []),
    ...(market.option_d_label ? [market.option_d_label] : []),
  ].slice(0, numOptions);

  // Build option stakes array
  const allOptionStakes = [optionAStakes, optionBStakes, optionCStakes, optionDStakes].slice(0, numOptions);

  // Always calculate odds from stakes (Oracle-tracked during betting, on-chain after reveal)
  // Falls back to equal split only when no stakes exist yet
  const hasStakes = allOptionStakes.reduce((sum, s) => sum + s, 0) > 0;
  const oddsResult = hasStakes
    ? calculateOdds(optionAStakes, optionBStakes, numOptions > 2 ? optionCStakes : undefined, numOptions > 3 ? optionDStakes : undefined)
    : null;
  // Fallback equal prices that sum to exactly 100
  const equalPrice = Math.round(100 / numOptions);
  const equalPrices = allOptionStakes.map(() => equalPrice);
  const eqSum = equalPrices.reduce((s, p) => s + p, 0);
  if (eqSum !== 100 && equalPrices.length > 0) equalPrices[0] += 100 - eqSum;

  const yesPrice = oddsResult ? oddsResult.yesPrice : equalPrices[0];
  const noPrice = oddsResult ? oddsResult.noPrice : equalPrices[1] ?? equalPrices[0];
  const optionPrices = oddsResult ? oddsResult.prices : equalPrices;

  // Trader count: use Oracle prediction_count (tracks actual bets), fallback to on-chain reveals
  const traders = market.prediction_count
    ? parseInt(String(market.prediction_count), 10)
    : (onChain ? onChain.total_no_of_stakes : 0);

  let status: 'live' | 'upcoming' | 'resolved' = 'live';
  if (market.status === 'pending') {
    status = 'live';
  } else if (market.status === 'locked') {
    status = 'upcoming';
  } else if (market.status === 'resolved' || market.status === 'disputed' || market.status === 'cancelled') {
    status = 'resolved';
  }

  const deadlineTimestamp = parseInt(market.deadline || '0', 10);
  const deadline = deadlineTimestamp ? new Date(deadlineTimestamp * 1000) : new Date();
  const endDate = deadline.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  // Token denomination
  const tokenId = market.token_id || '0';
  const tokenSymbol = getTokenSymbol(tokenId);
  const tokenConfig = getTokenConfig(tokenId);
  // During blind betting (pending), use Oracle stats; on-chain stakes are 0 until reveal
  const totalStaked = market.status === 'pending'
    ? parseInt(market.total_staked || '0', 10)
    : (onChain ? onChain.total_staked : parseInt(market.total_staked || '0', 10));
  const volumeHuman = formatTokenAmount(totalStaked, tokenId);
  const volume = volumeHuman >= 1000
    ? `${(volumeHuman / 1000).toFixed(1)}K ${tokenSymbol}`
    : `${volumeHuman.toFixed(2)} ${tokenSymbol}`;

  const subtitle = optionLabels.join(' vs ');

  // v5 fields: dispute window, winning option, cancelled, claimable
  const disputeWindowEnd = market.dispute_window_end ?? null;
  const isInDisputeWindow = market.status === 'resolved'
    && disputeWindowEnd !== null
    && now < disputeWindowEnd;
  const isCancelled = market.cancelled ?? false;
  const winningOption = market.winning_option ?? null;
  const isClaimable = market.status === 'resolved'
    && !isCancelled
    && disputeWindowEnd !== null
    && now >= disputeWindowEnd;

  return {
    id: market.market_id,
    title: market.title || `Market`,
    subtitle: subtitle,
    category: (
      // Use Oracle category if explicitly set (not the default 'Crypto'),
      // otherwise infer from title keywords for better classification
      market.category && market.category !== 'Crypto'
        ? market.category
        : inferCategory(market.metric_type, market.title)
    ) as import('@/types').MarketCategory,
    endDate,
    volume,
    traders,
    yesPrice,
    noPrice,
    change: 0,
    status,
    description: market.description || `A prediction market on Manifold.`,
    resolution: `This market resolves based on the ${market.metric_type} oracle. Threshold: ${market.threshold}`,
    history: [yesPrice, yesPrice, yesPrice, yesPrice, yesPrice, yesPrice, yesPrice, yesPrice, yesPrice, yesPrice],
    oddsRevealed,
    isInRevealWindow,
    revealWindowEnd,
    volumeRaw: volumeHuman,
    endTimestamp: deadlineTimestamp,
    tokenId,
    tokenSymbol,
    winningOption,
    disputeWindowEnd,
    isInDisputeWindow,
    isCancelled,
    isClaimable,
    // v7 multi-outcome fields
    numOptions,
    optionLabels,
    optionPrices,
    optionStakes: allOptionStakes,
    imageUrl: market.image_url || undefined,
  };
}

export function useAleoPools() {
  const queryClient = useQueryClient();

  // Phase 1: Fetch markets from API only (fast)
  const { data: pools = [], isLoading, error, refetch } = useQuery({
    queryKey: ['markets'],
    queryFn: async () => {
      const allMarkets = await fetchAllMarkets();
      return allMarkets.map((market) => apiMarketToMarket(market));
    },
    staleTime: 15_000,
    refetchInterval: 20_000, // Auto-refresh every 20s
    refetchOnWindowFocus: true,
    retry: 3,
    retryDelay: (attempt) => Math.min(2000 * 2 ** attempt, 15000),
  });

  // Phase 2: Enrich with on-chain data in the background
  // Uses the API data already fetched in Phase 1 — no duplicate network call
  useEffect(() => {
    if (pools.length === 0 || isLoading) return;

    let cancelled = false;

    async function enrichWithOnChain() {
      // Re-fetch markets from cache (React Query or localStorage — near-instant)
      const allMarkets = await fetchAllMarkets();
      if (allMarkets.length === 0) return; // Nothing to enrich

      // Only enrich non-pending markets (on-chain data is 0 during blind betting)
      const enriched = await Promise.all(
        allMarkets.map(async (market) => {
          if (market.status === 'pending') {
            return apiMarketToMarket(market);
          }
          try {
            const onChainPool = await getPool(market.market_id);
            return apiMarketToMarket(market, onChainPool);
          } catch {
            return apiMarketToMarket(market);
          }
        })
      );

      if (!cancelled) {
        queryClient.setQueryData(['markets'], enriched);
      }
    }

    enrichWithOnChain();

    return () => { cancelled = true; };
  }, [pools.length, isLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    pools,
    isLoading,
    error: error ? (error instanceof Error ? error.message : 'Failed to fetch markets') : null,
    refetch,
  };
}
