import { NextRequest, NextResponse } from 'next/server';

const DEFAULT_TOKEN = process.env.PDMU_TRACKER_SCRIPT_TOKEN || 'PDMU_CARAGA_TRACKER_2026';

function getScriptUrl(): string {
  return (process.env.PDMU_TRACKER_SCRIPT_URL || '').trim();
}

export async function GET(req: NextRequest) {
  const scriptUrl = getScriptUrl();
  if (!scriptUrl) {
    return NextResponse.json(
      { ok: false, error: 'Missing PDMU_TRACKER_SCRIPT_URL in environment variables' },
      { status: 500 }
    );
  }

  try {
    const requestedSheet = req.nextUrl.searchParams.get('sheet')?.trim() || '';
    const url = new URL(scriptUrl);
    if (DEFAULT_TOKEN) {
      url.searchParams.set('token', DEFAULT_TOKEN);
    }
    if (requestedSheet) {
      url.searchParams.set('sheet', requestedSheet);
    }

    const res = await fetch(url.toString(), {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow',
    });

    const rawText = await res.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error: 'Apps Script returned non-JSON response. Check Web App access (Anyone).',
          preview: rawText.slice(0, 200),
        },
        { status: 502 }
      );
    }

    return NextResponse.json(parsed, { status: res.ok ? 200 : res.status });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to fetch tracker data',
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const scriptUrl = getScriptUrl();
  if (!scriptUrl) {
    return NextResponse.json(
      { ok: false, error: 'Missing PDMU_TRACKER_SCRIPT_URL in environment variables' },
      { status: 500 }
    );
  }

  try {
    const body = await req.json();
    const payload = {
      ...body,
      token: body.token || DEFAULT_TOKEN,
    };

    const res = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
      redirect: 'follow',
    });

    const rawText = await res.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error: 'Apps Script returned non-JSON response on POST.',
          preview: rawText.slice(0, 200),
        },
        { status: 502 }
      );
    }

    return NextResponse.json(parsed, { status: res.ok ? 200 : res.status });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to save tracker entry',
      },
      { status: 500 }
    );
  }
}
