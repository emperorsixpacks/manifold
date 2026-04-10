import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const BACKEND_URL = process.env.NEXT_PUBLIC_DEV_MODE === 'true'
  ? 'http://localhost:3001'
  : 'https://blockseer.onrender.com';

const ALLOWED_ACTIONS = ['resolve', 'lock', 'cancel', 'delete', 'update-image'];

function validateSession(sessionValue: string | undefined): boolean {
  if (!sessionValue) return false;
  try {
    const parsed = JSON.parse(Buffer.from(sessionValue, 'base64').toString());
    return parsed.expiry && parsed.expiry > Date.now();
  } catch {
    return false;
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ marketId: string; action: string }> }
) {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get('admin_session');

    if (!validateSession(session?.value)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { marketId, action } = await params;

    if (!ALLOWED_ACTIONS.includes(action)) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));

    const response = await fetch(`${BACKEND_URL}/markets/${marketId}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(data, { status: response.status });
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('Admin proxy error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
