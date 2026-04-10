import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.NEXT_PUBLIC_DEV_MODE === 'true'
  ? 'http://localhost:3001'
  : 'https://blockseer.onrender.com';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const marketId = searchParams.get('marketId');
    if (!marketId) {
      return NextResponse.json({ error: 'marketId required' }, { status: 400 });
    }

    const response = await fetch(`${BACKEND_URL}/markets/${marketId}/comments`, {
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return NextResponse.json({ error: `Backend returned ${response.status}` }, { status: response.status });
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Comments proxy error:', error);
    return NextResponse.json({ error: 'Failed to fetch comments' }, { status: 502 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { marketId, wallet_address, content, sentiment, parent_id } = body;

    if (!marketId) {
      return NextResponse.json({ error: 'marketId required' }, { status: 400 });
    }

    const response = await fetch(`${BACKEND_URL}/markets/${marketId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wallet_address, content, sentiment, parent_id }),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { error: errorData.error || `Backend returned ${response.status}` },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, { status: 201 });
  } catch (error) {
    console.error('Comments proxy error:', error);
    return NextResponse.json({ error: 'Failed to post comment' }, { status: 502 });
  }
}
