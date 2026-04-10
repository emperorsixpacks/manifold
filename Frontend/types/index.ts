export interface Market {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  resolution: string;
  category: MarketCategory;
  status: MarketStatus;
  endDate: string;
  volume: string;
  traders: number;
  yesPrice: number;
  noPrice: number;
  change: number;
  history: number[];
  oddsRevealed: boolean;
  isInRevealWindow: boolean;
  revealWindowEnd: number | null; // Unix timestamp
  volumeRaw: number;
  endTimestamp: number;
  // v5 fields
  tokenId: string; // '0' = ALEO, else ARC-21 token_id
  tokenSymbol: string; // 'ALEO', 'USDCx', 'USAD'
  winningOption: number | null; // 1 or 2 (or 3/4 for multi-outcome), null if unresolved
  disputeWindowEnd: number | null; // Unix timestamp
  isInDisputeWindow: boolean;
  isCancelled: boolean;
  isClaimable: boolean; // resolved + dispute window passed + not cancelled
  // v7 multi-outcome fields
  numOptions: number; // 2, 3, or 4
  optionLabels: string[]; // ['Yes', 'No'] for binary, up to 4 labels
  optionPrices: number[]; // implied probability in cents for each option
  optionStakes: number[]; // raw stakes per option (microcredits)
  imageUrl?: string; // optional market image URL
}

export type MarketCategory = 'Crypto' | 'Tech' | 'AI' | 'DeFi' | 'Finance' | 'Iran' | 'Oil' | 'Politics' | 'Sports' | 'Culture' | 'Climate' | 'Science';

export type MarketStatus = 'live' | 'upcoming' | 'resolved';

export type MarketFilter = 'all' | 'live' | 'upcoming' | 'resolved';

export type MarketSort = 'volume' | 'ending_soon' | 'newest' | 'needs_resolution';

export type OutcomeType = 'option1' | 'option2' | 'option3' | 'option4';

export interface Activity {
  user: string;
  action: 'bought' | 'sold';
  type: string; // option label e.g. 'Yes', 'No', or custom labels
  amount: string;
  time: string;
}

export interface OrderSummary {
  shares: string;
  avgPrice: number;
  potentialReturn: string;
  odds: string;
  profit: string;
}

export interface OddsInfo {
  yesPrice: number; // kept for backward compat
  noPrice: number;  // kept for backward compat
  yesOdds: number;
  noOdds: number;
  prices: number[];  // array of prices for each option
  odds: number[];    // array of odds for each option
  noPrices: number[];  // 100 - yesPrice per option (complement)
  noOdds_arr: number[];  // total / (total - stakes_i) per option
}
