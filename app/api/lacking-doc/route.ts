import { NextResponse } from 'next/server';

const DEFAULT_PUBLISHED_LACKING_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTangXAIPsr8B_Qou3NQppvxGq2tbIrgBXH0tMwoMXPA5ACibLVimiutfzm-G2FixLng2pG-KrEzDaY/pub?gid=0&single=true&output=csv';

const DEFAULT_SHEET_ID = '1TRujECJSVsfAHSfvBqMyA0qiEK8JY_jr6LT_tHUiLg8';

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsv(text: string): string[][] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);
  return lines.map(parseCsvLine);
}

export async function GET() {
  const candidates: string[] = [];

  if (process.env.PULSE_LACKING_DOCS_CSV_URL?.trim()) {
    candidates.push(process.env.PULSE_LACKING_DOCS_CSV_URL.trim());
  }

  candidates.push(
    DEFAULT_PUBLISHED_LACKING_CSV_URL,
    `https://docs.google.com/spreadsheets/d/${DEFAULT_SHEET_ID}/gviz/tq?tqx=out:csv&sheet=Data`,
    `https://docs.google.com/spreadsheets/d/${DEFAULT_SHEET_ID}/gviz/tq?tqx=out:csv&gid=0`,
    `https://docs.google.com/spreadsheets/d/${DEFAULT_SHEET_ID}/export?format=csv&gid=0`
  );

  const attemptLogs: string[] = [];

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        cache: 'no-store',
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });

      const text = await res.text();
      const trimmed = text.trim();
      const isHtml =
        trimmed.toLowerCase().startsWith('<!doctype html') ||
        trimmed.includes('<html');

      if (!res.ok) {
        attemptLogs.push(`${url} -> HTTP ${res.status}`);
        continue;
      }

      if (!trimmed || isHtml) {
        attemptLogs.push(`${url} -> HTTP ${res.status} (HTML/Empty)`);
        continue;
      }

      const rows = parseCsv(text);
      if (rows.length < 2) {
        return NextResponse.json(
          { ok: true, totalProjects: 0, byProjectCode: {}, sourceUsed: url },
          { status: 200 }
        );
      }

      const headers = rows[0];
      const docStartIndex = 9;

      const byProjectCode: Record<
        string,
        {
          projectCode: string;
          projectTitle: string;
          program: string;
          year: string;
          province: string;
          municipality: string;
          barangay: string;
          lackingDocs: { documentName: string; remark: string }[];
        }
      > = {};

      for (let r = 1; r < rows.length; r++) {
        const row = rows[r];
        const projectCode = String(row[0] || '').trim();
        if (!projectCode) continue;

        const lackingDocs: { documentName: string; remark: string }[] = [];
        for (let c = docStartIndex; c < headers.length; c++) {
          const val = String(row[c] || '').trim();
          if (!val) continue;
          if (val.toLowerCase().startsWith('lacking')) {
            lackingDocs.push({
              documentName: headers[c] || `Column ${c + 1}`,
              remark: val,
            });
          }
        }

        byProjectCode[projectCode] = {
          projectCode,
          projectTitle: String(row[3] || '').trim(),
          program: String(row[1] || '').trim(),
          year: String(row[2] || '').trim(),
          province: String(row[4] || '').trim(),
          municipality: String(row[5] || '').trim(),
          barangay: String(row[6] || '').trim(),
          lackingDocs,
        };
      }

      return NextResponse.json(
        {
          ok: true,
          totalProjects: Object.keys(byProjectCode).length,
          byProjectCode,
          sourceUsed: url,
        },
        { status: 200 }
      );
    } catch (err) {
      attemptLogs.push(
        `${url} -> Fetch error: ${err instanceof Error ? err.message : 'unknown'}`
      );
    }
  }

  return NextResponse.json(
    {
      ok: false,
      error: `Unable to load PULSE Lacking Docs sheet (404). Attempts: ${attemptLogs.join(' | ')}`,
    },
    { status: 502 }
  );
}
