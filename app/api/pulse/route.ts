import { NextResponse } from 'next/server';

const PULSE_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1_nQwT3A0C6l_hZHo0cfspeCalRtHD9B3600iWIUtyHQ/gviz/tq?tqx=out:csv&gid=0';

export async function GET() {
  try {
    const response = await fetch(PULSE_CSV_URL, {
      cache: 'no-store',
      headers: {
        'User-Agent': 'Mozilla/5.0',
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: 'Google Sheet returned status ' + response.status },
        { status: 502 }
      );
    }

    const csvText = await response.text();

    if (
      !csvText ||
      csvText.trim().toLowerCase().startsWith('<!doctype html') ||
      csvText.includes('<html')
    ) {
      return NextResponse.json(
        {
          error:
            'Google Sheet returned HTML instead of CSV. I-check ang General access (Anyone with the link) ug tab gid.',
        },
        { status: 502 }
      );
    }

    return new NextResponse(csvText, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch PULSE CSV';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
