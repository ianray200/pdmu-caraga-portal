import { NextRequest, NextResponse } from 'next/server';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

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
    apikey: SUPABASE_ANON_KEY!,
    Authorization: `Bearer ${SUPABASE_ANON_KEY!}`,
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

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return NextResponse.json(
      { error: 'Missing SUPABASE_URL or SUPABASE_ANON_KEY environment variables.' },
      { status: 500 }
    );
  }

  try {
    const { id } = await context.params;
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

    const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/activities?id=eq.${encodeURIComponent(id)}`;
    const res = await fetch(endpoint, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(updates),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: `Failed to update activity: ${errText}` },
        { status: res.status }
      );
    }

    const updated: SupabaseActivityRow[] = await res.json();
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
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return NextResponse.json(
      { error: 'Missing SUPABASE_URL or SUPABASE_ANON_KEY environment variables.' },
      { status: 500 }
    );
  }

  try {
    const { id } = await context.params;
    const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/activities?id=eq.${encodeURIComponent(id)}`;

    const res = await fetch(endpoint, {
      method: 'DELETE',
      headers: getHeaders(),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: `Failed to delete activity: ${errText}` },
        { status: res.status }
      );
    }

    return NextResponse.json({ deletedId: id }, { status: 200 });
  } catch (error) {
    console.error('DELETE /api/activities/[id] error:', error);
    return NextResponse.json(
      { error: 'Unexpected error deleting activity.' },
      { status: 500 }
    );
  }
}
