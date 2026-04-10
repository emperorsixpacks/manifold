import { NextResponse } from 'next/server';
import { consumeInvalidation } from '@/lib/market-cache';

const BACKEND_URL = process.env.NEXT_PUBLIC_DEV_MODE === 'true'
  ? 'http://localhost:3001'
  : 'https://blockseer.onrender.com';

// Map Oracle-generated market IDs to actual on-chain pool IDs.
// The Oracle hashes string titles while the contract hashes field values,
// so IDs diverge. This mapping bridges them for markets deployed on-chain.
const POOL_ID_OVERRIDES: Record<string, string> = {
  // "Test-Prediction-Market" Oracle ID → manifoldpredictionv3.aleo on-chain pool ID
  '31576401999306672833621161106305244191113734632727924field':
    '6511715996739103003044919780246594659129815625196693239225108113980664847959field',
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyPoolIdOverrides(data: any): any {
  const markets = Array.isArray(data) ? data : data?.markets;
  if (!Array.isArray(markets)) return data;

  const patched = markets.map((m: Record<string, unknown>) => {
    const id = m.market_id as string;
    return POOL_ID_OVERRIDES[id] ? { ...m, market_id: POOL_ID_OVERRIDES[id] } : m;
  });

  return Array.isArray(data) ? patched : { ...data, markets: patched };
}

const MAX_RETRIES = 2;
const RETRY_DELAY = 2000; // ms
const CACHE_TTL = 15_000; // 15s — fresh cache
const STALE_TTL = 5 * 60_000; // 5 min — serve stale on error

// In-memory cache (persists while Vercel instance is warm)
let cachedData: { data: unknown; timestamp: number } | null = null;

async function fetchWithRetry(url: string, options?: RequestInit): Promise<Response> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        // Render free tier cold starts can take 30-60s; give enough time
        signal: AbortSignal.timeout(attempt === 0 ? 20000 : 30000),
      });
      return response;
    } catch (error) {
      if (attempt === MAX_RETRIES) throw error;
      const delay = RETRY_DELAY * (attempt + 1); // exponential backoff
      console.warn(`Proxy attempt ${attempt + 1} failed, retrying in ${delay}ms...`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw new Error('Max retries exceeded');
}

function isCacheFresh(): boolean {
  return !!cachedData && Date.now() - cachedData.timestamp < CACHE_TTL;
}

// Stale cache is acceptable when the backend is unreachable
function isCacheUsable(): boolean {
  return !!cachedData && Date.now() - cachedData.timestamp < STALE_TTL;
}

async function refreshCacheInBackground() {
  try {
    const response = await fetchWithRetry(`${BACKEND_URL}/markets`, {
      headers: { 'Content-Type': 'application/json' },
    });
    if (response.ok) {
      const data = await response.json();
      cachedData = { data, timestamp: Date.now() };
    }
  } catch (error) {
    console.error('Background cache refresh failed:', error);
  }
}

export async function GET() {
  // Check if another route requested cache invalidation
  if (consumeInvalidation()) {
    cachedData = null;
  }

  // Serve from cache if fresh
  if (isCacheFresh()) {
    return NextResponse.json(applyPoolIdOverrides(cachedData!.data), {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120',
        'X-Cache': 'HIT',
      },
    });
  }

  // If stale cache exists, serve it immediately and refresh in background
  if (cachedData) {
    refreshCacheInBackground();
    return NextResponse.json(applyPoolIdOverrides(cachedData.data), {
      headers: {
        'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=120',
        'X-Cache': 'STALE',
      },
    });
  }

  // No cache — fetch synchronously
  try {
    const response = await fetchWithRetry(`${BACKEND_URL}/markets`, {
      headers: { 'Content-Type': 'application/json' },
    });

    if (!response.ok) {
      // Backend returned an error — serve stale cache if available
      if (isCacheUsable()) {
        return NextResponse.json(applyPoolIdOverrides(cachedData!.data), {
          headers: {
            'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=120',
            'X-Cache': 'STALE-ON-ERROR',
          },
        });
      }
      return NextResponse.json(
        { error: `Backend returned ${response.status}` },
        { status: response.status }
      );
    }

    const data = await response.json();
    cachedData = { data, timestamp: Date.now() };

    return NextResponse.json(applyPoolIdOverrides(data), {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120',
        'X-Cache': 'MISS',
      },
    });
  } catch (error) {
    console.error('Proxy error:', error);
    // Serve stale cache when backend is completely unreachable (Render sleeping)
    if (isCacheUsable()) {
      return NextResponse.json(applyPoolIdOverrides(cachedData!.data), {
        headers: {
          'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=120',
          'X-Cache': 'STALE-ON-ERROR',
        },
      });
    }
    return NextResponse.json({ error: 'Failed to fetch markets' }, { status: 502 });
  }
}

const ADMIN_API_SECRET = process.env.ADMIN_API_SECRET;

export async function POST(request: Request) {
  // Verify admin auth via Bearer token
  if (ADMIN_API_SECRET) {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || authHeader !== `Bearer ${ADMIN_API_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  try {
    const body = await request.json();
    const response = await fetchWithRetry(`${BACKEND_URL}/markets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `Backend returned ${response.status}` },
        { status: response.status }
      );
    }

    const data = await response.json();

    // Invalidate cache on new market creation
    cachedData = null;

    return NextResponse.json(data);
  } catch (error) {
    console.error('Proxy error:', error);
    return NextResponse.json({ error: 'Failed to create market' }, { status: 502 });
  }
}
