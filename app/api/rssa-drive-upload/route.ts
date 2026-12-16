import { NextRequest, NextResponse } from 'next/server';

const RSSA_DRIVE_SCRIPT_URL = process.env.RSSA_DRIVE_SCRIPT_URL || '';
const RSSA_DRIVE_SCRIPT_TOKEN = process.env.RSSA_DRIVE_SCRIPT_TOKEN || '';
const RSSA_DRIVE_FOLDER_ID = '113njC2hA3ZdottlfQF6TooJ2-okKkuaN';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { ok: false, savedToDrive: false, error: 'Walay file nga nadawat.' },
        { status: 400 }
      );
    }

    if (!RSSA_DRIVE_SCRIPT_URL) {
      return NextResponse.json(
        {
          ok: false,
          savedToDrive: false,
          error: 'Wala pa ma-set ang RSSA_DRIVE_SCRIPT_URL sa Vercel environment variables.',
        },
        { status: 501 }
      );
    }

    const buffer = await file.arrayBuffer();
    const base64Data = Buffer.from(buffer).toString('base64');

    const gasRes = await fetch(RSSA_DRIVE_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: RSSA_DRIVE_SCRIPT_TOKEN,
        folderId: RSSA_DRIVE_FOLDER_ID,
        fileName: file.name,
        mimeType:
          file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        base64Data,
      }),
      cache: 'no-store',
    });

    const rawText = await gasRes.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = rawText ? JSON.parse(rawText) : {};
    } catch {
      return NextResponse.json(
        {
          ok: false,
          savedToDrive: false,
          error: `Invalid response gikan sa RSSA Apps Script: ${rawText.slice(0, 200)}`,
        },
        { status: 502 }
      );
    }

    if (!gasRes.ok || parsed.ok === false) {
      return NextResponse.json(
        {
          ok: false,
          savedToDrive: false,
          error: String(parsed.error || 'Napakyas pag-save sa file sa Google Drive.'),
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        savedToDrive: true,
        fileId: parsed.fileId ?? null,
        fileName: parsed.fileName ?? file.name,
        fileUrl: parsed.fileUrl ?? null,
      },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        savedToDrive: false,
        error: err instanceof Error ? err.message : 'Unexpected server error.',
      },
      { status: 500 }
    );
  }
}
