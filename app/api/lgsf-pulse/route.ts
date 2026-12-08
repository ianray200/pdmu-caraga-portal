import { NextResponse } from 'next/server';

const PULSE_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ8qk4T4Bt77oLrAjGYk6dLuWlG_Ychn0DZYbzpISNW_1itj8OTB1-09OxxqTryDgalIE4Qq27SQoCm/pub?gid=0&single=true&output=csv';

export async function GET() {
  try {
    const res = await fetch(PULSE_CSV_URL, {
      cache: 'no-store',
      headers: {
        Accept: 'text/csv,text/plain,*/*',
      },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Google Sheet responded with status ${res.status}` },
        { status: 502 }
      );
    }

    const csvText = await res.text();
    return new NextResponse(csvText, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to fetch PULSE CSV';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
