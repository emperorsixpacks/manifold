import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.NEXT_PUBLIC_DEV_MODE === 'true'
  ? 'http://localhost:3001'
  : 'https://blockseer.onrender.com';

export async function GET(
  request: Request,
  { params }: { params: { address: string } }
) {
  try {
    const { address } = await params;
    const response = await fetch(`${BACKEND_URL}/users/${address}/stats`, {
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `Backend returned ${response.status}` },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('User stats proxy error:', error);
    return NextResponse.json({ error: 'Failed to fetch user stats' }, { status: 502 });
  }
}
