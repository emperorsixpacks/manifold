import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.NEXT_PUBLIC_DEV_MODE === 'true'
  ? 'http://localhost:3001'
  : 'https://blockseer.onrender.com';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sort = searchParams.get('sort') || 'volume';
    const limit = searchParams.get('limit') || '20';

    const response = await fetch(`${BACKEND_URL}/leaderboard?sort=${sort}&limit=${limit}`, {
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return NextResponse.json({ error: `Backend returned ${response.status}` }, { status: response.status });
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Leaderboard proxy error:', error);
    return NextResponse.json({ error: 'Failed to fetch leaderboard' }, { status: 502 });
  }
}
