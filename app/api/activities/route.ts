import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';

const SUPABASE_URL = process.env.SUPABASE_URL?.trim();
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
  process.env.SUPABASE_ANON_KEY?.trim();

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

function sanitizePhotoUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  // Allow relative portal paths (e.g., /images/...)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return trimmed;
    }
    // Allow http only in local development
    if (parsed.protocol === 'http:' && process.env.NODE_ENV !== 'production') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeActivityId(raw: unknown): string {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    if (cleaned.length > 0) return cleaned;
  }
  return `act_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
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

export async function GET() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return NextResponse.json(
      { error: 'Activities service is not configured.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/activities?select=*&order=created_at.desc`;
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const rawText = await res.text();
    if (!res.ok) {
      console.error(
        `[activities] Supabase GET failed (${res.status}):`,
        rawText.slice(0, 300)
      );
      return NextResponse.json(
        { error: 'Unable to load activities at this time.' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    const rows: SupabaseActivityRow[] = rawText ? JSON.parse(rawText) : [];
    return NextResponse.json(
      { activities: rows.map(normalizeRow) },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error('GET /api/activities error:', error);
    return NextResponse.json(
      { error: 'Unexpected error loading activities.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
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
      { error: 'Invalid activity payload.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const body = rawBody as Record<string, unknown>;

  try {
    const caption =
      typeof body.caption === 'string'
        ? body.caption.trim().slice(0, MAX_CAPTION_LENGTH)
        : '';

    const rawPhotoCandidates: unknown[] = Array.isArray(body.photos)
      ? body.photos
      : typeof body.imageUrl === 'string'
        ? [body.imageUrl]
        : [];

    const validPhotos = rawPhotoCandidates
      .map(sanitizePhotoUrl)
      .filter((p): p is string => p !== null)
      .slice(0, MAX_PHOTOS_PER_POST);

    if (!caption && validPhotos.length === 0) {
      return NextResponse.json(
        { error: 'Please provide a caption or at least one valid photo URL.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const id = sanitizeActivityId(body.id);

    const parsedCreatedAt =
      typeof body.createdAt === 'string' && !Number.isNaN(Date.parse(body.createdAt))
        ? new Date(body.createdAt).toISOString()
        : new Date().toISOString();

    const author =
      typeof body.author === 'string' && body.author.trim().length > 0
        ? body.author.trim().slice(0, MAX_AUTHOR_LENGTH)
        : 'PDMU Caraga Admin';

    const payload = [
      {
        id,
        caption,
        photos: validPhotos,
        image_url: validPhotos[0] ?? null,
        author,
        created_at: parsedCreatedAt,
        updated_at: null,
      },
    ];

    const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/activities`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });

    const rawText = await res.text();
    if (!res.ok) {
      console.error(
        `[activities] Supabase POST failed (${res.status}) by user=${auth.user.username}:`,
        rawText.slice(0, 300)
      );
      return NextResponse.json(
        { error: 'Unable to create activity post. Please try again.' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    const inserted: SupabaseActivityRow[] = rawText ? JSON.parse(rawText) : [];
    const activity = inserted[0] ? normalizeRow(inserted[0]) : null;

    return NextResponse.json(
      { activity },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error('POST /api/activities error:', error);
    return NextResponse.json(
      { error: 'Unexpected error creating activity.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
