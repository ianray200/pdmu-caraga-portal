import { NextRequest, NextResponse } from 'next/server';

const DEFAULT_FOLDER_ID = '113njC2hA3ZdottlfQF6TooJ2-okKkuaN';

export async function GET(req: NextRequest) {
  try {
    const scriptUrl = process.env.RSSA_DRIVE_SCRIPT_URL?.trim();
    const token = process.env.RSSA_DRIVE_SCRIPT_TOKEN?.trim();

    if (!scriptUrl) {
      return NextResponse.json(
        { ok: false, files: [], error: 'Missing RSSA_DRIVE_SCRIPT_URL in server environment' },
        { status: 500 }
      );
    }

    const folderId =
      req.nextUrl.searchParams.get('folderId')?.trim() || DEFAULT_FOLDER_ID;
    const url = new URL(scriptUrl);
    url.searchParams.set('folderId', folderId);
    if (token) {
      url.searchParams.set('token', token);
    }

    const scriptRes = await fetch(url.toString(), {
      method: 'GET',
      cache: 'no-store',
    });

    const rawText = await scriptRes.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          files: [],
          error: `Invalid response from Google Apps Script: ${rawText.slice(0, 200)}`,
        },
        { status: 502 }
      );
    }

    if (!scriptRes.ok || parsed.ok === false) {
      return NextResponse.json(
        {
          ok: false,
          files: [],
          error: String(parsed.error || `Apps Script fetch failed (${scriptRes.status})`),
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      files: Array.isArray(parsed.files) ? parsed.files : [],
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        files: [],
        error: err instanceof Error ? err.message : 'Unexpected fetch error',
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const scriptUrl = process.env.RSSA_DRIVE_SCRIPT_URL?.trim();
    const token = process.env.RSSA_DRIVE_SCRIPT_TOKEN?.trim();

    if (!scriptUrl) {
      return NextResponse.json(
        { ok: false, savedToDrive: false, error: 'Missing RSSA_DRIVE_SCRIPT_URL in server environment' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const fileName = String(body?.fileName || '').trim();
    const mimeType = String(
      body?.mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ).trim();
    const base64Data = String(body?.base64Data || '').trim();
    const folderId = String(body?.folderId || DEFAULT_FOLDER_ID).trim();
    const extractedDate = String(body?.extractedDate || '').trim();

    if (!fileName || !base64Data) {
      return NextResponse.json(
        { ok: false, savedToDrive: false, error: 'Missing fileName or base64Data' },
        { status: 400 }
      );
    }

    const scriptRes = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        folderId,
        fileName,
        mimeType,
        base64Data,
        extractedDate,
      }),
      cache: 'no-store',
    });

    const rawText = await scriptRes.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          savedToDrive: false,
          error: `Invalid response from Google Apps Script: ${rawText.slice(0, 200)}`,
        },
        { status: 502 }
      );
    }

    if (!scriptRes.ok || parsed.ok === false) {
      return NextResponse.json(
        {
          ok: false,
          savedToDrive: false,
          error: String(parsed.error || `Apps Script upload failed (${scriptRes.status})`),
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      savedToDrive: Boolean(parsed.savedToDrive ?? true),
      fileId: parsed.fileId ?? null,
      fileName: parsed.fileName ?? fileName,
      fileUrl: parsed.fileUrl ?? null,
      dateFolder: parsed.dateFolder ?? extractedDate ?? null,
      folderUrl: parsed.folderUrl ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        savedToDrive: false,
        error: err instanceof Error ? err.message : 'Unexpected upload error',
      },
      { status: 500 }
    );
  }
}
