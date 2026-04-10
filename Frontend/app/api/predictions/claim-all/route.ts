import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.NEXT_PUBLIC_DEV_MODE === 'true'
  ? 'http://localhost:3001'
  : 'https://blockseer.onrender.com';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const response = await fetch(`${BACKEND_URL}/predictions/claim-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });

    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error('Claim-all proxy error:', error);
    return NextResponse.json({ error: 'Failed to claim predictions' }, { status: 502 });
  }
}
