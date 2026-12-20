import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

interface SupabaseActivityRow {
  id: string;
  caption: string | null;
  photos: string[] | null;
  image_url: string | null;
  author: string | null;
  created_at: string;
  updated_at: string | null;
}

function getHeaders() {
  return {
    apikey: SUPABASE_KEY!,
    Authorization: `Bearer ${SUPABASE_KEY!}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };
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
      { error: 'Missing SUPABASE_URL or Supabase key environment variables.' },
      { status: 500 }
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
      return NextResponse.json(
        { error: `Supabase GET error (${res.status}): ${rawText}` },
        { status: res.status }
      );
    }

    const rows: SupabaseActivityRow[] = rawText ? JSON.parse(rawText) : [];
    return NextResponse.json({ activities: rows.map(normalizeRow) }, { status: 200 });
  } catch (error) {
    console.error('GET /api/activities error:', error);
    const message =
      error instanceof Error ? error.message : 'Unexpected error loading activities.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = requireRole(req, ['admin']);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return NextResponse.json(
      { error: 'Missing SUPABASE_URL or Supabase key environment variables.' },
      { status: 500 }
    );
  }

  try {
    const body = await req.json();
    const caption = typeof body.caption === 'string' ? body.caption.trim() : '';
    const rawPhotos = Array.isArray(body.photos)
      ? body.photos.filter(
          (p: unknown): p is string => typeof p === 'string' && p.trim().length > 0
        )
      : typeof body.imageUrl === 'string' && body.imageUrl.trim().length > 0
        ? [body.imageUrl.trim()]
        : [];

    if (!caption && rawPhotos.length === 0) {
      return NextResponse.json(
        { error: 'Please provide a caption or at least one photo.' },
        { status: 400 }
      );
    }

    const id =
      typeof body.id === 'string' && body.id.trim().length > 0
        ? body.id.trim()
        : `act_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const createdAt =
      typeof body.createdAt === 'string' && body.createdAt.trim().length > 0
        ? body.createdAt.trim()
        : new Date().toISOString();

    const author =
      typeof body.author === 'string' && body.author.trim().length > 0
        ? body.author.trim()
        : 'PDMU Caraga Admin';

    const payload = [
      {
        id,
        caption,
        photos: rawPhotos,
        image_url: rawPhotos[0] ?? null,
        author,
        created_at: createdAt,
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
      return NextResponse.json(
        { error: `Supabase POST error (${res.status}): ${rawText}` },
        { status: res.status }
      );
    }

    const inserted: SupabaseActivityRow[] = rawText ? JSON.parse(rawText) : [];
    const activity = inserted[0] ? normalizeRow(inserted[0]) : null;

    return NextResponse.json({ activity }, { status: 201 });
  } catch (error) {
    console.error('POST /api/activities error:', error);
    const message =
      error instanceof Error ? error.message : 'Unexpected error creating activity.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
