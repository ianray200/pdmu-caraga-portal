import { NextResponse } from 'next/server';

const PULSE_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ8qk4T4Bt77oLrAjGYk6dLuWlG_Ychn0DZYbzpISNW_1itj8OTB1-09OxxqTryDgalIE4Qq27SQoCm/pub?gid=0&single=true&output=csv';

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
        { error: `Google Sheet returned status ${response.status}` },
        { status: 502 }
      );
    }

    const csvText = await response.text();

    if (!csvText || csvText.trim().startsWith('<!DOCTYPE html>')) {
      return NextResponse.json(
        { error: 'Invalid CSV output received from Google Sheets.' },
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
