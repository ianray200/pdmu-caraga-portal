import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';

const SCRIPT_URL = (process.env.DOC_TRACKER_SCRIPT_URL || '').trim();
const SCRIPT_TOKEN = (process.env.DOC_TRACKER_SCRIPT_TOKEN || '').trim();

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB Vercel-safe limit

function safeParseJson(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: 'Apps Script returned non-JSON response. Check deployment access (Anyone) and URL.',
    };
  }
}

export async function GET(req: NextRequest) {
  const auth = requireRole(req, ['admin', 'docs']);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  if (!SCRIPT_URL || !SCRIPT_TOKEN) {
    return NextResponse.json(
      { ok: false, error: 'Missing DOC_TRACKER_SCRIPT_URL or DOC_TRACKER_SCRIPT_TOKEN.' },
      { status: 500 }
    );
  }

  try {
    const downloadId = req.nextUrl.searchParams.get('downloadId')?.trim();

    // 1. Direct Download from Google Drive via Apps Script
    if (downloadId) {
      const url = new URL(SCRIPT_URL);
      url.searchParams.set('token', SCRIPT_TOKEN);
      url.searchParams.set('action', 'download');
      url.searchParams.set('fileId', downloadId);

      const res = await fetch(url.toString(), { cache: 'no-store', redirect: 'follow' });
      const data = safeParseJson(await res.text());
      if (!data.ok || !data.base64Data) {
        return NextResponse.json(
          { ok: false, error: data.error || 'Unable to download file.' },
          { status: 502 }
        );
      }

      const fileBuffer = Buffer.from(data.base64Data, 'base64');
      const safeName = String(data.fileName || 'document.pdf').replace(/["\r\n]/g, '_');
      return new NextResponse(new Uint8Array(fileBuffer), {
        status: 200,
        headers: {
          'Content-Type': data.mimeType || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${safeName}"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    // 2. Standard Tracker Sync
    const url = new URL(SCRIPT_URL);
    url.searchParams.set('token', SCRIPT_TOKEN);

    const res = await fetch(url.toString(), { cache: 'no-store', redirect: 'follow' });
    const data = safeParseJson(await res.text());
    return NextResponse.json(data, { status: res.ok && data.ok !== false ? 200 : 502 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to load documents.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = requireRole(req, ['admin', 'docs']);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  if (!SCRIPT_URL || !SCRIPT_TOKEN) {
    return NextResponse.json(
      { ok: false, error: 'Missing DOC_TRACKER_SCRIPT_URL or DOC_TRACKER_SCRIPT_TOKEN.' },
      { status: 500 }
    );
  }

  try {
    const contentType = req.headers.get('content-type') || '';

    // 1. Scanned Document Upload -> Google Drive Date Folder
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      const tab = String(formData.get('tab') || 'DMS');
      const recordId = String(formData.get('recordId') || '').trim();
      const dmsNo = String(formData.get('dmsNo') || '').trim();
      const folderDate = String(formData.get('folderDate') || '').trim();

      if (!file) {
        return NextResponse.json({ ok: false, error: 'No file selected.' }, { status: 400 });
      }
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        return NextResponse.json(
          { ok: false, error: 'Invalid file type. Allowed: PDF, JPG, PNG, WEBP.' },
          { status: 400 }
        );
      }
      if (file.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { ok: false, error: 'File exceeds 4 MB Vercel upload limit. Please compress the PDF or scan at 150 DPI.' },
          { status: 413 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const base64Data = Buffer.from(arrayBuffer).toString('base64');
      const datePrefix = /^\d{4}-\d{2}-\d{2}$/.test(folderDate)
        ? folderDate
        : new Date().toISOString().slice(0, 10);
      const prefix = tab === 'Non-DMS' ? 'NONDMS' : 'DMS';
      const cleanOriginal = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const cleanDms = dmsNo.replace(/[^a-zA-Z0-9._-]/g, '_');
      const standardizedName = cleanDms
        ? `${prefix}_${datePrefix}_${cleanDms}_${cleanOriginal}`
        : `${prefix}_${datePrefix}_${cleanOriginal}`;

      const res = await fetch(SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: SCRIPT_TOKEN,
          action: 'upload',
          tab,
          recordId,
          folderDate: datePrefix,
          fileName: standardizedName,
          mimeType: file.type,
          base64Data,
        }),
        cache: 'no-store',
        redirect: 'follow',
      });

      const data = safeParseJson(await res.text());
      return NextResponse.json(data, { status: res.ok && data.ok !== false ? 200 : 502 });
    }

    // 2. JSON Actions (add, update, delete, saveDropdowns)
    const body = await req.json();
    const res = await fetch(SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, token: SCRIPT_TOKEN }),
      cache: 'no-store',
      redirect: 'follow',
    });

    const data = safeParseJson(await res.text());
    return NextResponse.json(data, { status: res.ok && data.ok !== false ? 200 : 502 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Operation failed.' },
      { status: 500 }
    );
  }
}
