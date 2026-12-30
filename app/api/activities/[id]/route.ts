import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';

const SUPABASE_URL = process.env.SUPABASE_URL?.trim();
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
  process.env.SUPABASE_ANON_KEY?.trim();
const STORAGE_BUCKET = 'activities';

const MAX_CAPTION_LENGTH = 10000;
const MAX_AUTHOR_LENGTH = 120;
const MAX_PHOTOS_PER_POST = 20;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
};

interface SupabaseActivityRow {
  id: string;
  caption: string | null;
  photos: string[] | null;
  image_url: string | null;
  author: string | null;
  created_at: string;
  updated_at: string | null;
}

function isLegacyJwtKey(key: string): boolean {
  return key.startsWith('eyJ') && key.split('.').length === 3;
}

function buildSupabaseAuthHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: key,
  };
  if (isLegacyJwtKey(key)) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function getHeaders(): Record<string, string> {
  return {
    ...buildSupabaseAuthHeaders(SUPABASE_KEY!),
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };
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

function sanitizeIdParam(raw: string | undefined): string | null {
  const clean = raw?.trim() || '';
  if (!clean || !/^[a-zA-Z0-9_-]{1,128}$/.test(clean)) {
    return null;
  }
  return clean;
}

function sanitizePhotoUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return trimmed;
    }
    if (parsed.protocol === 'http:' && process.env.NODE_ENV !== 'production') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeRow(row: SupabaseActivityRow) {
  const photos = Array.isArray(row.photos)
    ? row.photos.filter((p): p is string => typeof p === 'string' && p.length > 0)
    : row.image_url
      ? [row.image_url]
      : [];

  return {
    id: row.id,
    caption: row.caption ?? '',
    photos,
    imageUrl: row.image_url ?? photos[0] ?? undefined,
    author: row.author ?? 'PDMU Caraga Admin',
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? undefined,
  };
}

function extractStoragePath(photoUrl: string, baseUrl: string): string | null {
  try {
    const cleanBase = baseUrl.replace(/\/$/, '');
    const publicPrefix = `${cleanBase}/storage/v1/object/public/${STORAGE_BUCKET}/`;
    if (!photoUrl.startsWith(publicPrefix)) {
      return null;
    }

    const decoded = decodeURIComponent(
      photoUrl.slice(publicPrefix.length).split('?')[0]
    );
    if (
      !decoded ||
      decoded.startsWith('/') ||
      decoded.includes('..') ||
      decoded.includes('\\')
    ) {
      return null;
    }

    return decoded;
  } catch {
    return null;
  }
}

async function deleteStorageFiles(urls: string[], baseUrl: string) {
  const paths = urls
    .map((u) => extractStoragePath(u, baseUrl))
    .filter((p): p is string => Boolean(p));

  if (paths.length === 0) return;

  const endpoint = `${baseUrl.replace(/\/$/, '')}/storage/v1/object/${STORAGE_BUCKET}`;
  await fetch(endpoint, {
    method: 'DELETE',
    headers: {
      ...buildSupabaseAuthHeaders(SUPABASE_KEY!),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prefixes: paths }),
  }).catch(() => {
    // Ignore storage cleanup error if file is already removed or external
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isTrustedOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: 'Forbidden cross-site request.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const auth = requireRole(req, ['admin']);
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS }
    );
  }

  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return NextResponse.json(
      { error: 'Activities service is not configured.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const { id } = await context.params;
  const cleanId = sanitizeIdParam(id);
  if (!cleanId) {
    return NextResponse.json(
      { error: 'Invalid activity ID.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request payload.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return NextResponse.json(
      { error: 'Invalid update payload.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const body = rawBody as Record<string, unknown>;

  try {
    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof body.caption === 'string') {
      updates.caption = body.caption.trim().slice(0, MAX_CAPTION_LENGTH);
    }

    if (Array.isArray(body.photos)) {
      const cleanPhotos = body.photos
        .map(sanitizePhotoUrl)
        .filter((p): p is string => p !== null)
        .slice(0, MAX_PHOTOS_PER_POST);
      updates.photos = cleanPhotos;
      updates.image_url = cleanPhotos[0] ?? null;
    } else if (typeof body.imageUrl === 'string') {
      const trimmedUrl = body.imageUrl.trim();
      if (!trimmedUrl) {
        updates.image_url = null;
      } else {
        const validUrl = sanitizePhotoUrl(trimmedUrl);
        if (!validUrl) {
          return NextResponse.json(
            { error: 'Invalid image URL.' },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
        updates.image_url = validUrl;
      }
    }

    if (typeof body.author === 'string' && body.author.trim().length > 0) {
      updates.author = body.author.trim().slice(0, MAX_AUTHOR_LENGTH);
    }

    const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/activities?id=eq.${encodeURIComponent(cleanId)}`;
    const res = await fetch(endpoint, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(updates),
    });

    const rawText = await res.text();
    if (!res.ok) {
      console.error(
        `[activities] Supabase PATCH failed (${res.status}) by user=${auth.user.username}:`,
        rawText.slice(0, 300)
      );
      return NextResponse.json(
        { error: 'Failed to update activity. Please try again.' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    const updated: SupabaseActivityRow[] = rawText ? JSON.parse(rawText) : [];
    if (!updated.length) {
      return NextResponse.json(
        { error: 'Activity not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { activity: normalizeRow(updated[0]) },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error('PATCH /api/activities/[id] error:', error);
    return NextResponse.json(
      { error: 'Unexpected error updating activity.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isTrustedOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: 'Forbidden cross-site request.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const auth = requireRole(req, ['admin']);
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS }
    );
  }

  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return NextResponse.json(
      { error: 'Activities service is not configured.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const { id } = await context.params;
  const cleanId = sanitizeIdParam(id);
  if (!cleanId) {
    return NextResponse.json(
      { error: 'Invalid activity ID.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const baseUrl = SUPABASE_URL.replace(/\/$/, '');
    const endpoint = `${baseUrl}/rest/v1/activities?id=eq.${encodeURIComponent(cleanId)}`;

    const res = await fetch(endpoint, {
      method: 'DELETE',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const rawText = await res.text();
    if (!res.ok) {
      console.error(
        `[activities] Supabase DELETE failed (${res.status}) by user=${auth.user.username}:`,
        rawText.slice(0, 300)
      );
      return NextResponse.json(
        { error: 'Failed to delete activity. Please try again.' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    const deleted: SupabaseActivityRow[] = rawText ? JSON.parse(rawText) : [];
    if (!deleted.length) {
      return NextResponse.json(
        { error: 'Activity not found in database or already deleted.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const deletedPhotos = Array.isArray(deleted[0].photos)
      ? deleted[0].photos
      : deleted[0].image_url
        ? [deleted[0].image_url]
        : [];

    if (deletedPhotos.length > 0) {
      await deleteStorageFiles(deletedPhotos, baseUrl);
    }

    return NextResponse.json(
      { deletedId: cleanId },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error('DELETE /api/activities/[id] error:', error);
    return NextResponse.json(
      { error: 'Unexpected error deleting activity.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
