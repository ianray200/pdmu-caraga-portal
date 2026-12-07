import { NextResponse } from 'next/server';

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

async function fetchFirstWorkingCsv(): Promise<{ csvText: string; usedUrl: string }> {
  const candidates: string[] = [];

  if (process.env.PULSE_LACKING_DOCS_CSV_URL?.trim()) {
    candidates.push(process.env.PULSE_LACKING_DOCS_CSV_URL.trim());
  }

  candidates.push(
    `https://docs.google.com/spreadsheets/d/${DEFAULT_SHEET_ID}/gviz/tq?tqx=out:csv&sheet=Data`,
    `https://docs.google.com/spreadsheets/d/${DEFAULT_SHEET_ID}/gviz/tq?tqx=out:csv&gid=0`,
    `https://docs.google.com/spreadsheets/d/${DEFAULT_SHEET_ID}/export?format=csv&gid=0`
  );

  let lastStatus = 404;

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        cache: 'no-store',
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });

      if (!res.ok) {
        lastStatus = res.status;
        continue;
      }

      const text = await res.text();
      const trimmed = text.trim();

      if (
        !trimmed ||
        trimmed.toLowerCase().startsWith('<!doctype html') ||
        trimmed.includes('<html')
      ) {
        continue;
      }

      return { csvText: text, usedUrl: url };
    } catch {
      // Try next candidate URL
    }
  }

  throw new Error(
    `Unable to load PULSE Lacking Docs sheet (${lastStatus}). Siguraduha nga naka-Share as "Anyone with the link (Viewer)" ang sheet.`
  );
}

export async function GET() {
  try {
    const { csvText } = await fetchFirstWorkingCsv();
    const rows = parseCsv(csvText);

    if (rows.length < 2) {
      return NextResponse.json(
        { ok: true, totalProjects: 0, byProjectCode: {} },
        { status: 200 }
      );
    }

    const headers = rows[0];
    // Document checklist columns start at index 9 (Column J)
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
        // Blank cell = complied; only record cells that start with "Lacking"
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
      },
      { status: 200 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unexpected error parsing lacking docs.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
