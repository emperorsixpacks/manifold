import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Market, MarketFilter, MarketSort, OddsInfo, OrderSummary } from '@/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function filterMarkets(markets: Market[], filter: MarketFilter): Market[] {
  if (filter === 'all') return markets;
  return markets.filter((m) => m.status === filter);
}

export function sortMarkets(markets: Market[], sort: MarketSort): Market[] {
  const sorted = [...markets];
  switch (sort) {
    case 'volume':
      return sorted.sort((a, b) => b.volumeRaw - a.volumeRaw);
    case 'ending_soon':
      return sorted.sort((a, b) => a.endTimestamp - b.endTimestamp);
    case 'newest':
      return sorted.sort((a, b) => b.endTimestamp - a.endTimestamp);
    case 'needs_resolution': {
      const priority = (m: Market) => {
        if (m.isInRevealWindow) return 0;
        if (m.status === 'upcoming') return 1;
        if (m.status === 'live') return 2;
        return 3;
      };
      return sorted.sort((a, b) => priority(a) - priority(b));
    }
    default:
      return sorted;
  }
}

export function countMarketsByStatus(markets: Market[]) {
  return {
    live: markets.filter((m) => m.status === 'live').length,
    upcoming: markets.filter((m) => m.status === 'upcoming').length,
    resolved: markets.filter((m) => m.status === 'resolved').length,
  };
}

// Pari-mutuel odds calculation from on-chain stakes (supports 2-4 options)
export function calculateOdds(optionAStakes: number, optionBStakes: number, optionCStakes?: number, optionDStakes?: number): OddsInfo {
  const allStakes = [optionAStakes, optionBStakes];
  if (optionCStakes !== undefined) allStakes.push(optionCStakes);
  if (optionDStakes !== undefined) allStakes.push(optionDStakes);

  const totalStaked = allStakes.reduce((sum, s) => sum + s, 0);
  const n = allStakes.length;
  const MIN_PRICE = 1; // Floor: 1¢ per outcome (never 0%)
  const MAX_PRICE = 99; // Cap: 99¢ per outcome (never 100%)

  if (totalStaked === 0) {
    const equalPrice = Math.round(100 / n);
    const equalOdds = n;
    const prices = allStakes.map(() => equalPrice);
    // Ensure equal prices sum to exactly 100
    const eqSum = prices.reduce((s, p) => s + p, 0);
    if (eqSum !== 100) prices[0] += 100 - eqSum;
    const odds = allStakes.map(() => equalOdds);
    const noPrices = prices.map((p) => 100 - p);
    const noOdds_arr = allStakes.map(() => n > 1 ? n / (n - 1) : 0);
    return { yesPrice: equalPrice, noPrice: equalPrice, yesOdds: equalOdds, noOdds: equalOdds, prices, odds, noPrices, noOdds_arr };
  }

  // Raw proportional prices (1-99 range, always sums to 100)
  const rawPrices = allStakes.map((s) => (s / totalStaked) * 100);
  const prices = rawPrices.map((p) => Math.max(MIN_PRICE, Math.min(MAX_PRICE, Math.round(p))));

  // Adjust so prices sum to exactly 100 (= $1.00)
  let priceSum = prices.reduce((sum, p) => sum + p, 0);
  while (priceSum !== 100) {
    const diff = 100 - priceSum;
    const step = diff > 0 ? 1 : -1;
    // Adjust the option furthest from its raw value, respecting bounds
    let bestIdx = -1;
    let bestDelta = -1;
    for (let i = 0; i < prices.length; i++) {
      const adjusted = prices[i] + step;
      if (adjusted < MIN_PRICE || adjusted > MAX_PRICE) continue;
      const delta = Math.abs(rawPrices[i] - prices[i]);
      if (delta > bestDelta) { bestDelta = delta; bestIdx = i; }
    }
    if (bestIdx === -1) break;
    prices[bestIdx] += step;
    priceSum += step;
  }

  const odds = allStakes.map((s) => (s > 0 ? totalStaked / s : 0));
  const noPrices = prices.map((p) => 100 - p);
  const noOdds_arr = allStakes.map((s) => {
    const otherStakes = totalStaked - s;
    return totalStaked > 0 && otherStakes > 0 ? totalStaked / otherStakes : 0;
  });

  // Backward compat: yesPrice/noPrice = first two options
  const yesPrice = prices[0] ?? 50;
  const noPrice = prices[1] ?? 50;
  const yesOdds = odds[0] ?? 0;
  const noOdds = odds[1] ?? 0;

  return { yesPrice, noPrice, yesOdds, noOdds, prices, odds, noPrices, noOdds_arr };
}

export function calculateOrderSummary(
  amount: string,
  selectedOption: number, // 1-based option index (1, 2, 3, or 4)
  market: Market,
  onChainStakes?: { optionAStakes: number; optionBStakes: number; optionCStakes?: number; optionDStakes?: number },
  betDirection: 'yes' | 'no' = 'yes'
): OrderSummary {
  const amountNum = parseFloat(amount) || 0;
  const optionIdx = selectedOption - 1; // convert to 0-based

  // Use on-chain stakes for odds if available, otherwise fall back to market prices
  let price: number;
  let odds: number;

  if (onChainStakes) {
    const oddsInfo = calculateOdds(
      onChainStakes.optionAStakes,
      onChainStakes.optionBStakes,
      onChainStakes.optionCStakes,
      onChainStakes.optionDStakes
    );
    if (betDirection === 'no') {
      price = oddsInfo.noPrices[optionIdx] ?? 50;
      odds = oddsInfo.noOdds_arr[optionIdx] ?? 0;
    } else {
      price = oddsInfo.prices[optionIdx] ?? 50;
      odds = oddsInfo.odds[optionIdx] ?? 0;
    }
  } else {
    if (betDirection === 'no') {
      const yesPrice = market.optionPrices[optionIdx] ?? (optionIdx === 0 ? market.yesPrice : market.noPrice);
      price = 100 - yesPrice;
      const totalImplied = market.optionPrices.reduce((sum, p) => sum + p, 0) || (market.yesPrice + market.noPrice);
      odds = totalImplied > 0 && price > 0 ? totalImplied / price : 0;
    } else {
      price = market.optionPrices[optionIdx] ?? (optionIdx === 0 ? market.yesPrice : market.noPrice);
      const totalImplied = market.optionPrices.reduce((sum, p) => sum + p, 0) || (market.yesPrice + market.noPrice);
      odds = totalImplied > 0 && price > 0 ? totalImplied / price : 0;
    }
  }

  // Pari-mutuel return: potentialReturn = amount * odds
  // odds = totalStaked / optionStakes (for the selected option)
  // After 2% protocol fee: netReturn = potentialReturn * 0.98
  const priceDecimal = price / 100;
  const shares = amountNum && priceDecimal > 0 ? (amountNum / priceDecimal).toFixed(2) : '0.00';
  const potentialReturn = amountNum && odds > 0 ? (amountNum * odds).toFixed(2) : '0.00';
  const fee = parseFloat(potentialReturn) * 0.02;
  const netReturn = parseFloat(potentialReturn) - fee;
  const profit = (netReturn - amountNum).toFixed(2);

  return {
    shares,
    avgPrice: price,
    potentialReturn: netReturn.toFixed(2),
    odds: odds > 0 ? odds.toFixed(2) : '0.00',
    profit,
  };
}

export function formatNumber(num: number): string {
  return num.toLocaleString();
}

export function truncateAddress(address: string): string {
  if (address.length <= 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
