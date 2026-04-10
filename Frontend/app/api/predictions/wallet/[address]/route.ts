import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.NEXT_PUBLIC_DEV_MODE === 'true'
  ? 'http://localhost:3001'
  : 'https://blockseer.onrender.com';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await params;

    if (!address || !address.startsWith('aleo1')) {
      return NextResponse.json({ error: 'Invalid address' }, { status: 400 });
    }

    const response = await fetch(`${BACKEND_URL}/predictions/wallet/${address}`, {
      signal: AbortSignal.timeout(10000),
    });

    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error('Wallet predictions proxy error:', error);
    return NextResponse.json({ error: 'Failed to fetch wallet predictions' }, { status: 502 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await params;
    const body = await request.json();

    const response = await fetch(`${BACKEND_URL}/predictions/wallet/${address}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });

    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error('Wallet predictions backfill error:', error);
    return NextResponse.json({ error: 'Failed to backfill' }, { status: 502 });
  }
}
