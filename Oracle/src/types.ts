/** Database row for a market */
export interface MarketRow {
  market_id: string;
  title: string;
  deadline: string; // BIGINT comes back as string from pg
  threshold: string; // DECIMAL comes back as string from pg
  status: 'pending' | 'locked' | 'resolved' | 'disputed' | 'cancelled';
  metric_type: string;
  description: string;
  option_a_label: string;
  option_b_label: string;
  total_staked: string;
  option_a_stakes: string;
  option_b_stakes: string;
  option_c_label: string;
  option_d_label: string;
  option_c_stakes: string;
  option_d_stakes: string;
  num_options: number;
  on_chain: boolean;
  creator_address: string | null;
  bond_amount: string | null; // BIGINT as string
  reveal_window_end: string | null;
  token_id: string;
  dispute_window_end: string | null;
  winning_option: number | null;
  cancelled: boolean;
  prediction_count: number;
  category: string;
  image_url: string;
}

/** Database row for a prediction */
export interface PredictionRow {
  prediction_id: string;
  market_id: string;
  option: number;
  amount: string; // BIGINT
  tx_id: string | null;
  reported_at: string;
}

/** Aggregate stakes for a market */
export interface AggregateStakes {
  total_staked: number;
  option_a_stakes: number;
  option_b_stakes: number;
  option_c_stakes: number;
  option_d_stakes: number;
}

/** PostgreSQL pool configuration */
export interface DbPoolConfig {
  connectionString?: string;
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl?: { rejectUnauthorized: boolean };
}

/** Database row for a comment */
export interface CommentRow {
  id: number;
  market_id: string;
  wallet_address: string;
  content: string;
  sentiment: 'bullish' | 'bearish' | null;
  parent_id: number | null;
  created_at: string;
}

/** Leaderboard entry */
export interface LeaderboardEntry {
  wallet_address: string;
  total_volume: string;
  win_count: number;
  total_predictions: number;
  markets_created: number;
  win_rate: number;
}

/** Single user stats */
export interface UserStats {
  wallet_address: string;
  total_volume: string;
  win_count: number;
  total_predictions: number;
  markets_created: number;
  win_rate: number;
}
