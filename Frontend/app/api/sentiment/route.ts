import { NextResponse } from 'next/server';

const XAI_API_KEY = process.env.XAI_API_KEY;

// In-memory cache: normalized title → { data, timestamp }
const cache = new Map<string, { data: SentimentResponse; timestamp: number }>();
const CACHE_TTL = 30 * 60 * 1000; // 30 minutes

interface SentimentResponse {
  sentiment: 'Bullish' | 'Bearish' | 'Neutral';
  confidence: number;
  summary: string;
  signals: string[];
  cachedAt: number;
}

function normalizeTitle(title: string): string {
  return title.toLowerCase().trim().replace(/\s+/g, ' ');
}

function cleanCache() {
  const now = Date.now();
  cache.forEach((entry, key) => {
    if (now - entry.timestamp > CACHE_TTL) {
      cache.delete(key);
    }
  });
}

export async function POST(request: Request) {
  if (!XAI_API_KEY) {
    return NextResponse.json(
      { error: 'xAI API key not configured. Set XAI_API_KEY in environment variables.' },
      { status: 503 }
    );
  }

  let body: { title?: string; description?: string; category?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { title, description, category } = body;
  if (!title) {
    return NextResponse.json({ error: 'title is required' }, { status: 400 });
  }

  // Check cache
  cleanCache();
  const cacheKey = normalizeTitle(title);
  const cached = cache.get(cacheKey);
  if (cached) {
    return NextResponse.json(cached.data, {
      headers: { 'X-Cache': 'HIT' },
    });
  }

  // Build prompt
  const systemPrompt = `You are a market sentiment analyst. Analyze the sentiment around a prediction market topic. Return ONLY valid JSON with this exact structure:
{
  "sentiment": "Bullish" | "Bearish" | "Neutral",
  "confidence": <number 0-100>,
  "summary": "<1-2 paragraph analysis>",
  "signals": ["<signal 1>", "<signal 2>", "<signal 3>"]
}
Provide 3-5 key signals. Be concise and data-driven.`;

  const userPrompt = `Analyze market sentiment for this prediction market:
Title: ${title}${description ? `\nDescription: ${description}` : ''}${category ? `\nCategory: ${category}` : ''}

What is the current sentiment? Consider recent news, trends, and public opinion.`;

  try {
    const response = await fetch('https://api.x.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${XAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'grok-3-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.3,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => 'Unknown error');
      console.error(`xAI API error ${response.status}:`, errText);
      return NextResponse.json(
        { error: `xAI API returned ${response.status}` },
        { status: 502 }
      );
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      return NextResponse.json({ error: 'Empty response from xAI' }, { status: 502 });
    }

    // Parse JSON from response (handle markdown code blocks)
    let parsed: SentimentResponse;
    try {
      const jsonStr = content.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
      parsed = JSON.parse(jsonStr);
    } catch {
      console.error('Failed to parse xAI response:', content);
      return NextResponse.json({ error: 'Failed to parse sentiment response' }, { status: 502 });
    }

    // Validate and normalize
    const result: SentimentResponse = {
      sentiment: ['Bullish', 'Bearish', 'Neutral'].includes(parsed.sentiment)
        ? parsed.sentiment
        : 'Neutral',
      confidence: Math.min(100, Math.max(0, Number(parsed.confidence) || 50)),
      summary: String(parsed.summary || 'No analysis available.'),
      signals: Array.isArray(parsed.signals)
        ? parsed.signals.slice(0, 5).map(String)
        : [],
      cachedAt: Date.now(),
    };

    // Store in cache
    cache.set(cacheKey, { data: result, timestamp: Date.now() });

    return NextResponse.json(result, {
      headers: { 'X-Cache': 'MISS' },
    });
  } catch (error) {
    console.error('Sentiment API error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch sentiment analysis' },
      { status: 502 }
    );
  }
}
