import { NextRequest, NextResponse } from 'next/server';

export async function GET() {
  try {
    const scriptUrl = process.env.PDMU_TRACKER_SCRIPT_URL?.trim();
    const token = process.env.PDMU_TRACKER_SCRIPT_TOKEN?.trim();

    if (!scriptUrl) {
      return NextResponse.json(
        { ok: false, error: 'Missing PDMU_TRACKER_SCRIPT_URL in server environment' },
        { status: 500 }
      );
    }

    const url = new URL(scriptUrl);
    if (token) url.searchParams.set('token', token);

    const res = await fetch(url.toString(), { method: 'GET', cache: 'no-store' });
    const data = await res.json();

    if (!res.ok || data.ok === false) {
      return NextResponse.json(
        { ok: false, error: String(data.error || `Fetch failed (${res.status})`) },
        { status: 502 }
      );
    }

    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Unexpected fetch error' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const scriptUrl = process.env.PDMU_TRACKER_SCRIPT_URL?.trim();
    const token = process.env.PDMU_TRACKER_SCRIPT_TOKEN?.trim();

    if (!scriptUrl) {
      return NextResponse.json(
        { ok: false, error: 'Missing PDMU_TRACKER_SCRIPT_URL in server environment' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const res = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        action: body?.action, // 'add' or 'update'
        rowNumber: body?.rowNumber,
        record: body?.record,
      }),
      cache: 'no-store',
    });

    const data = await res.json();
    if (!res.ok || data.ok === false) {
      return NextResponse.json(
        { ok: false, error: String(data.error || `Save failed (${res.status})`) },
        { status: 502 }
      );
    }

    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Unexpected save error' },
      { status: 500 }
    );
  }
}
