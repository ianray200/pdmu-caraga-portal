import { NextRequest, NextResponse } from 'next/server';

function normalizeRowsPayload(rawPayload: Record<string, unknown>) {
  const headers: string[] = Array.isArray(rawPayload.headers)
    ? rawPayload.headers.map((h) => String(h ?? '').trim())
    : [];

  const sourceRows = Array.isArray(rawPayload.rows)
    ? rawPayload.rows
    : Array.isArray(rawPayload.data)
    ? rawPayload.data
    : [];

  const normalizedRows = sourceRows.map((item, idx) => {
    // Kung array of cell values ang gi-return sa Apps Script
    if (Array.isArray(item)) {
      const obj: Record<string, string | number> = { _rowNumber: idx + 2 };
      item.forEach((cellVal, colIdx) => {
        const headerKey = headers[colIdx] || `Column ${colIdx + 1}`;
        obj[headerKey] = cellVal ?? '';
      });
      return obj;
    }

    // Kung object ang gi-return sa Apps Script
    if (item && typeof item === 'object') {
      const recordObj = { ...(item as Record<string, unknown>) };

      // Kung may nested `values` o `cells` array sulod sa row object
      const nestedArray = Array.isArray(recordObj.values)
        ? recordObj.values
        : Array.isArray(recordObj.cells)
        ? recordObj.cells
        : null;

      if (nestedArray && headers.length > 0) {
        nestedArray.forEach((cellVal, colIdx) => {
          const headerKey = headers[colIdx];
          if (headerKey && recordObj[headerKey] === undefined) {
            recordObj[headerKey] = cellVal ?? '';
          }
        });
      }

      if (recordObj._rowNumber === undefined) {
        recordObj._rowNumber = idx + 2;
      }

      return recordObj;
    }

    return { _rowNumber: idx + 2 };
  });

  return {
    ...rawPayload,
    headers,
    rows: normalizedRows,
  };
}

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

    const normalizedData =
      data && typeof data === 'object'
        ? normalizeRowsPayload(data as Record<string, unknown>)
        : data;

    return NextResponse.json(normalizedData);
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
