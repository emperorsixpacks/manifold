// Backend API client for fetching markets
// Direct backend URL (used by admin POST and exported for reference)
const isDev = process.env.NEXT_PUBLIC_DEV_MODE === 'true';
export const API_BASE_URL = isDev
    ? 'http://localhost:3001'
    : 'https://blockseer.onrender.com';

// Proxy URL (same-origin, avoids CORS issues in the browser)
const PROXY_URL = '/api/markets';

// API response types matching backend format
export interface ApiMarket {
  market_id: string;
  title: string;
  description: string;
  status: 'pending' | 'locked' | 'resolved' | 'disputed' | 'cancelled';
  deadline: string;
  threshold: string;
  metric_type: string;
  total_staked: string;
  option_a_stakes: string;
  option_b_stakes: string;
  option_a_label: string;
  option_b_label: string;
  reveal_window_end?: number | null;
  // v5 fields
  token_id?: string;
  dispute_window_end?: number | null;
  winning_option?: number | null;
  cancelled?: boolean;
  // v7 multi-outcome fields
  option_c_label?: string;
  option_d_label?: string;
  option_c_stakes?: string;
  option_d_stakes?: string;
  num_options?: number;
  creator_address?: string | null;
  bond_amount?: string | null;
  prediction_count?: number;
  category?: string;
  image_url?: string;
}

const MARKETS_CACHE_KEY = 'blockseer_markets_cache';
const MARKETS_CACHE_MAX_AGE = 10 * 60_000; // 10 min — last resort fallback

// Persist markets to localStorage as a safety net
function cacheMarketsLocally(markets: ApiMarket[]) {
  try {
    if (typeof window === 'undefined') return;
    localStorage.setItem(MARKETS_CACHE_KEY, JSON.stringify({
      markets,
      timestamp: Date.now(),
    }));
  } catch { /* quota exceeded or SSR — ignore */ }
}

// Retrieve cached markets from localStorage
function getCachedMarkets(): ApiMarket[] | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem(MARKETS_CACHE_KEY);
    if (!raw) return null;
    const { markets, timestamp } = JSON.parse(raw);
    if (Date.now() - timestamp > MARKETS_CACHE_MAX_AGE) return null;
    return markets;
  } catch {
    return null;
  }
}

// Fetch all markets (through Next.js proxy to avoid CORS)
export async function fetchAllMarkets(): Promise<ApiMarket[]> {
  try {
    const response = await fetch(PROXY_URL);
    if (!response.ok) {
      throw new Error(`Failed to fetch markets: ${response.statusText}`);
    }
    const data = await response.json();
    const markets: ApiMarket[] = data.markets || data || [];
    if (markets.length > 0) {
      cacheMarketsLocally(markets);
    }
    return markets;
  } catch (error) {
    console.error('Error fetching all markets:', error);
    // Fallback: serve from localStorage if available
    const cached = getCachedMarkets();
    if (cached && cached.length > 0) {
      console.log(`[markets] Serving ${cached.length} markets from local cache`);
      return cached;
    }
    return [];
  }
}

// Submit a claim request to Oracle (for token-based claims that need relay)
export async function submitClaim(predictionId: string, marketId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const response = await fetch('/api/claims', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prediction_id: predictionId, market_id: marketId }),
    });
    const data = await response.json();
    return { success: data.success ?? false, error: data.error };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Failed to submit claim' };
  }
}
