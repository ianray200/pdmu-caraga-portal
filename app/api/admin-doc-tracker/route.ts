import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';

const DEFAULT_ADMIN_DOCS_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vR-WoAX3GjAbCDdK1QN06b3oL_3y54loDpbU30GR6MePTHlVKmE_2nwch67vphJQBuxNCe4BZQUbF3P/pub?output=csv';

const DEFAULT_TOKEN =
  (process.env.PDMU_TRACKER_SCRIPT_TOKEN || 'PDMU_CARAGA_TRACKER_2026').trim();

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const cleanText = csvText.replace(/^\uFEFF/, '');

  for (let i = 0; i < cleanText.length; i++) {
    const char = cleanText[i];
    const nextChar = cleanText[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentCell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') i++;
      if (currentCell.length > 0 || currentRow.length > 0) {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      }
    } else {
      currentCell += char;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function parseAdminCsv(csvText: string) {
  const matrix = parseCsvRows(csvText);
  if (matrix.length === 0) {
    return { headers: [] as string[], rows: [] as Record<string, unknown>[] };
  }

  const row0 = matrix[0] || [];
  const row1 = matrix[1] || [];
  const row0Upper = row0.map((c) => c.trim().toUpperCase());

  const isGroupedTwoRow =
    row0Upper.includes('INCOMING') ||
    row0Upper.includes('FOR ACTION') ||
    row0Upper.includes('OUTGOING');

  const headers: string[] = [];
  let dataStartIdx = 1;

  if (isGroupedTwoRow) {
    dataStartIdx = 2;
    let end = row1.length;
    while (end > 0 && !row1[end - 1]?.trim()) end--;

    let currentGroup = '';
    const seen: Record<string, number> = {};
    for (let i = 0; i < end; i++) {
      const g = (row0[i] || '').trim();
      if (g) currentGroup = g;
      const sub = (row1[i] || '').trim() || `Column ${i + 1}`;
      const base = currentGroup ? `${currentGroup} — ${sub}` : sub;
      const key = base.toLowerCase();
      seen[key] = (seen[key] || 0) + 1;
      headers.push(seen[key] > 1 ? `${base} (${seen[key]})` : base);
    }
  } else {
    let end = row0.length;
    while (end > 0 && !row0[end - 1]?.trim()) end--;
    const seen: Record<string, number> = {};
    for (let i = 0; i < end; i++) {
      const base = (row0[i] || '').trim() || `Column ${i + 1}`;
      const key = base.toLowerCase();
      seen[key] = (seen[key] || 0) + 1;
      headers.push(seen[key] > 1 ? `${base} (${seen[key]})` : base);
    }
  }

  const rows: Record<string, unknown>[] = [];
  for (let r = dataStartIdx; r < matrix.length; r++) {
    const line = matrix[r];
    if (!line.some((c) => c.trim() !== '')) continue;

    const obj: Record<string, unknown> = {
      _rowNumber: r + 1,
    };
    headers.forEach((h, idx) => {
      obj[h] = (line[idx] ?? '').trim();
    });
    rows.push(obj);
  }

  return { headers, rows };
}

export async function GET(req: NextRequest) {
  const auth = requireRole(req, ['admin', 'docs']);
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status }
    );
  }

  const scriptUrl = (process.env.PDMU_ADMIN_DOCS_SCRIPT_URL || '').trim();
  const csvUrl = (
    process.env.PDMU_ADMIN_DOCS_CSV_URL || DEFAULT_ADMIN_DOCS_CSV_URL
  ).trim();

  if (scriptUrl) {
    try {
      const requestedSheet = req.nextUrl.searchParams.get('sheet')?.trim() || '';
      const url = new URL(scriptUrl);
      if (DEFAULT_TOKEN) url.searchParams.set('token', DEFAULT_TOKEN);
      if (requestedSheet) url.searchParams.set('sheet', requestedSheet);

      const res = await fetch(url.toString(), {
        method: 'GET',
        cache: 'no-store',
        redirect: 'follow',
      });
      const rawText = await res.text();
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Admin Docs Apps Script returned non-JSON response. Check Web App access (Anyone).',
            preview: rawText.slice(0, 200),
          },
          { status: 502 }
        );
      }

      return NextResponse.json(
        {
          ...parsed,
          mode: 'apps_script',
          canWrite: true,
        },
        { status: res.ok ? 200 : res.status }
      );
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Failed to fetch from Admin Docs Apps Script.',
        },
        { status: 502 }
      );
    }
  }

  try {
    const res = await fetch(csvUrl, {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow',
    });

    if (!res.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: `Unable to load Admin Office Document sheet (HTTP ${res.status}).`,
        },
        { status: 502 }
      );
    }

    const csvText = await res.text();
    const trimmed = csvText.trim();
    if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Google Sheets returned HTML instead of CSV. Make sure the sheet is published as CSV.',
        },
        { status: 502 }
      );
    }

    const { headers, rows } = parseAdminCsv(csvText);

    return NextResponse.json({
      ok: true,
      mode: 'csv',
      canWrite: false,
      sheetName: 'Published CSV (1st Tab)',
      sheets: ['Published CSV (1st Tab)'],
      headers,
      rows,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Failed to fetch Admin Office Document tracker.',
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = requireRole(req, ['admin', 'docs']);
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status }
    );
  }

  const scriptUrl = (process.env.PDMU_ADMIN_DOCS_SCRIPT_URL || '').trim();
  if (!scriptUrl) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'Two-way editing is not enabled yet. Deploy the Admin Docs Apps Script and set PDMU_ADMIN_DOCS_SCRIPT_URL in Vercel.',
      },
      { status: 400 }
    );
  }

  try {
    const body = await req.json();
    const action = String(body?.action || '').trim().toLowerCase();
    if (!['add', 'update', 'delete'].includes(action)) {
      return NextResponse.json(
        { ok: false, error: `Unsupported action: ${action || '(empty)'}` },
        { status: 400 }
      );
    }

    const res = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...body,
        token: DEFAULT_TOKEN,
      }),
      cache: 'no-store',
      redirect: 'follow',
    });

    const rawText = await res.text();
    let parsed: Record<string, unknown>;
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
        error:
          err instanceof Error
            ? err.message
            : 'Failed to save communication record.',
      },
      { status: 500 }
    );
  }
}
