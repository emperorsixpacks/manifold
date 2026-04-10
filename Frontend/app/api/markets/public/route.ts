import { NextResponse } from 'next/server';

const isDev = process.env.NEXT_PUBLIC_DEV_MODE === 'true';
const ORACLE_URL = isDev ? 'http://localhost:3001' : 'https://blockseer.onrender.com';

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const response = await fetch(`${ORACLE_URL}/markets/public`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        const data = await response.json();
        return NextResponse.json(data, { status: response.status });
    } catch (error) {
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Failed to create market' },
            { status: 500 }
        );
    }
}
