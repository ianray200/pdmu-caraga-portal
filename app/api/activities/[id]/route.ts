import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
const STORAGE_BUCKET = 'activities';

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

function extractStoragePath(photoUrl: string, baseUrl: string): string | null {
  try {
    const cleanBase = baseUrl.replace(/\/$/, '');
    const publicPrefix = `${cleanBase}/storage/v1/object/public/${STORAGE_BUCKET}/`;
    if (photoUrl.startsWith(publicPrefix)) {
      return decodeURIComponent(photoUrl.slice(publicPrefix.length).split('?')[0]);
    }
    return null;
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
      apikey: SUPABASE_KEY!,
      Authorization: `Bearer ${SUPABASE_KEY!}`,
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
    const { id } = await context.params;
    const cleanId = id?.trim();
    if (!cleanId) {
      return NextResponse.json({ error: 'Invalid activity ID.' }, { status: 400 });
    }

    const body = await req.json();

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof body.caption === 'string') {
      updates.caption = body.caption.trim();
    }

    if (Array.isArray(body.photos)) {
      const cleanPhotos = body.photos.filter(
        (p: unknown): p is string => typeof p === 'string' && p.trim().length > 0
      );
      updates.photos = cleanPhotos;
      updates.image_url = cleanPhotos[0] ?? null;
    } else if (typeof body.imageUrl === 'string') {
      updates.image_url = body.imageUrl.trim() || null;
    }

    if (typeof body.author === 'string' && body.author.trim().length > 0) {
      updates.author = body.author.trim();
    }

    const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/activities?id=eq.${encodeURIComponent(cleanId)}`;
    const res = await fetch(endpoint, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(updates),
    });

    const rawText = await res.text();
    if (!res.ok) {
      return NextResponse.json(
        { error: `Failed to update activity (${res.status}): ${rawText}` },
        { status: res.status }
      );
    }

    const updated: SupabaseActivityRow[] = rawText ? JSON.parse(rawText) : [];
    if (!updated.length) {
      return NextResponse.json({ error: 'Activity not found.' }, { status: 404 });
    }

    return NextResponse.json({ activity: normalizeRow(updated[0]) }, { status: 200 });
  } catch (error) {
    console.error('PATCH /api/activities/[id] error:', error);
    return NextResponse.json(
      { error: 'Unexpected error updating activity.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;
    const cleanId = id?.trim();
    if (!cleanId) {
      return NextResponse.json({ error: 'Invalid activity ID.' }, { status: 400 });
    }

    const baseUrl = SUPABASE_URL.replace(/\/$/, '');
    const endpoint = `${baseUrl}/rest/v1/activities?id=eq.${encodeURIComponent(cleanId)}`;

    const res = await fetch(endpoint, {
      method: 'DELETE',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const rawText = await res.text();
    if (!res.ok) {
      return NextResponse.json(
        { error: `Failed to delete activity (${res.status}): ${rawText}` },
        { status: res.status }
      );
    }

    const deleted: SupabaseActivityRow[] = rawText ? JSON.parse(rawText) : [];
    if (!deleted.length) {
      return NextResponse.json(
        { error: 'Activity not found in database or already deleted.' },
        { status: 404 }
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

    return NextResponse.json({ deletedId: cleanId }, { status: 200 });
  } catch (error) {
    console.error('DELETE /api/activities/[id] error:', error);
    return NextResponse.json(
      { error: 'Unexpected error deleting activity.' },
      { status: 500 }
    );
  }
}
