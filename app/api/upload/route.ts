import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { requireRole } from '@/lib/auth';

const SUPABASE_URL = process.env.SUPABASE_URL?.trim();
// Supports new Supabase sb_secret_... key and legacy service_role/anon JWT keys
const SUPABASE_STORAGE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
  process.env.SUPABASE_ANON_KEY?.trim();
const STORAGE_BUCKET = 'activities';

const MAX_FILES_PER_REQUEST = 10;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per file

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
};

interface VerifiedFileType {
  mime: string;
  ext: string;
}

function isLegacyJwtKey(key: string): boolean {
  return key.startsWith('eyJ') && key.split('.').length === 3;
}

function buildSupabaseAuthHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: key,
  };
  // Only attach Authorization: Bearer for legacy JWT keys; sb_secret_ / sb_publishable_ use apikey only
  if (isLegacyJwtKey(key)) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function isTrustedOrigin(req: NextRequest): boolean {
  const fetchSite = req.headers.get('sec-fetch-site')?.toLowerCase();
  if (
    fetchSite &&
    fetchSite !== 'same-origin' &&
    fetchSite !== 'same-site' &&
    fetchSite !== 'none'
  ) {
    return false;
  }

  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost !== host.toLowerCase()) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

/**
 * Inspects actual binary magic bytes instead of trusting user-controlled
 * MIME headers or file extensions (blocks spoofed .html, .svg, .js, .exe).
 */
function detectVerifiedFileType(bytes: Uint8Array): VerifiedFileType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  // GIF: GIF87a or GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return { mime: 'image/gif', ext: 'gif' };
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  // PDF: %PDF-
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return { mime: 'application/pdf', ext: 'pdf' };
  }

  return null;
}

function sanitizeBaseName(name: string): string {
  const withoutExt = name.replace(/\.[^.]+$/, '');
  const cleaned = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return cleaned || 'upload';
}

export async function POST(req: NextRequest) {
  if (!isTrustedOrigin(req)) {
    return NextResponse.json(
      { error: 'Forbidden cross-site upload request.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  // Enforce authenticated portal session (Admin or Docs role)
  const auth = requireRole(req, ['admin', 'docs']);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS }
    );
  }

  if (!SUPABASE_URL || !SUPABASE_STORAGE_KEY) {
    return NextResponse.json(
      { error: 'Storage service is not configured.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const formData = await req.formData();
    const rawFiles = formData.getAll('files');
    const singleFile = formData.get('file');

    const files = [...rawFiles, ...(singleFile ? [singleFile] : [])].filter(
      (item): item is File => item instanceof File && item.size > 0
    );

    if (files.length === 0) {
      return NextResponse.json(
        { error: 'No valid file provided in form-data.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (files.length > MAX_FILES_PER_REQUEST) {
      return NextResponse.json(
        { error: `Maximum of ${MAX_FILES_PER_REQUEST} files allowed per upload.` },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
    const urls: string[] = [];
    const keys: string[] = [];

    for (const file of files) {
      if (file.size > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          { error: 'File exceeds the 10 MB maximum size limit.' },
          { status: 413, headers: NO_STORE_HEADERS }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const bodyBuffer = new Uint8Array(arrayBuffer);

      const verifiedType = detectVerifiedFileType(bodyBuffer);
      if (!verifiedType) {
        return NextResponse.json(
          {
            error:
              'Unsupported or invalid file format. Only JPG, PNG, GIF, WebP, and PDF files are allowed.',
          },
          { status: 415, headers: NO_STORE_HEADERS }
        );
      }

      const safeBase = sanitizeBaseName(file.name || 'upload');
      const randomPart = crypto.randomBytes(8).toString('hex');
      const objectKey = `posts/${Date.now()}-${randomPart}-${safeBase}.${verifiedType.ext}`;

      const encodedKey = objectKey
        .split('/')
        .map((segment) => encodeURIComponent(segment))
        .join('/');

      const uploadEndpoint = `${baseUrl}/storage/v1/object/${STORAGE_BUCKET}/${encodedKey}`;

      const uploadRes = await fetch(uploadEndpoint, {
        method: 'POST',
        headers: {
          ...buildSupabaseAuthHeaders(SUPABASE_STORAGE_KEY),
          'Content-Type': verifiedType.mime,
          'x-upsert': 'false',
        },
        body: bodyBuffer,
      });

      if (!uploadRes.ok) {
        const errText = await uploadRes.text();
        console.error(
          `[upload] Supabase Storage failed (${uploadRes.status}) for user=${auth.user.username}:`,
          errText.slice(0, 300)
        );
        return NextResponse.json(
          { error: 'Failed to store uploaded file. Please try again.' },
          { status: 502, headers: NO_STORE_HEADERS }
        );
      }

      const publicUrl = `${baseUrl}/storage/v1/object/public/${STORAGE_BUCKET}/${encodedKey}`;
      keys.push(objectKey);
      urls.push(publicUrl);
    }

    return NextResponse.json(
      {
        url: urls[0],
        urls,
        key: keys[0],
        keys,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    console.error('[upload] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Unable to process file upload.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
