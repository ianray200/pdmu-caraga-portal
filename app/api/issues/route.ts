import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
const GOOGLE_APPS_SCRIPT_URL = process.env.GOOGLE_APPS_SCRIPT_URL;
const GOOGLE_APPS_SCRIPT_TOKEN = process.env.GOOGLE_APPS_SCRIPT_TOKEN || '';

interface PhotoRow {
  id: number;
  issue_id: string;
  photo_url: string;
  file_name?: string | null;
  created_at?: string;
}

interface IssueRow {
  id: string;
  name: string;
  email: string;
  lgu_or_office?: string;
  category?: string;
  priority?: string;
  message: string;
  submitted_at?: string;
  created_at?: string;
  photos?: string[];
}

function getCleanSupabaseConfig() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return null;
  }
  return {
    url: SUPABASE_URL.trim().replace(/\/+$/, ''),
    key: SUPABASE_KEY.trim(),
  };
}

function normalizePhotoList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((u) => (typeof u === 'string' ? u.trim() : ''))
    .filter((u) => u.length > 0 && !u.startsWith('blob:'));
}

export async function GET(req: NextRequest) {
  const auth = requireRole(req, ['admin']);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  try {
    const sb = getCleanSupabaseConfig();
    if (!sb) {
      return NextResponse.json(
        { error: 'Missing SUPABASE_URL or Supabase key in environment variables.' },
        { status: 500 }
      );
    }

    const headers = {
      apikey: sb.key,
      Authorization: `Bearer ${sb.key}`,
    };

    const [issuesRes, photosRes] = await Promise.all([
      fetch(`${sb.url}/rest/v1/issues?select=*&order=created_at.desc`, {
        headers,
        cache: 'no-store',
      }),
      fetch(`${sb.url}/rest/v1/photos?select=*&order=id.asc`, {
        headers,
        cache: 'no-store',
      }),
    ]);

    const issuesText = await issuesRes.text();
    if (!issuesRes.ok) {
      return NextResponse.json(
        { error: `Failed to fetch issues from Supabase: ${issuesText}` },
        { status: 502 }
      );
    }

    const rawIssues: IssueRow[] = JSON.parse(issuesText || '[]');

    let photoRows: PhotoRow[] = [];
    if (photosRes.ok) {
      const photosText = await photosRes.text();
      const parsedPhotos = JSON.parse(photosText || '[]');
      if (Array.isArray(parsedPhotos)) {
        photoRows = parsedPhotos;
      }
    }

    const photosByIssueId = new Map<string, string[]>();
    for (const row of photoRows) {
      if (row?.issue_id && row?.photo_url) {
        const list = photosByIssueId.get(row.issue_id) || [];
        list.push(row.photo_url);
        photosByIssueId.set(row.issue_id, list);
      }
    }

    const issues = rawIssues.map((issue) => {
      const fromPhotosTable = photosByIssueId.get(issue.id) || [];
      const existingPhotos = Array.isArray(issue.photos) ? issue.photos : [];
      return {
        ...issue,
        photos: fromPhotosTable.length > 0 ? fromPhotosTable : existingPhotos,
      };
    });

    return NextResponse.json({ ok: true, issues }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const sb = getCleanSupabaseConfig();
    if (!sb) {
      return NextResponse.json(
        { error: 'Missing SUPABASE_URL or Supabase key in environment variables.' },
        { status: 500 }
      );
    }

    const body = await req.json();

    const id = String(body?.id || `ISS-${Date.now().toString().slice(-6)}`);
    const name = String(body?.name || '').trim();
    const email = String(body?.email || '').trim();
    const lguOrOffice = String(
      body?.lguOrOffice || 'DILG Caraga / LGU Stakeholder'
    ).trim();
    const category = String(body?.category || 'General Inquiry').trim();
    const priority = String(body?.priority || 'Normal').trim();
    const message = String(body?.message || '').trim();
    const photos = normalizePhotoList(body?.photos ?? body?.photoUrls);
    const submittedAt = String(
      body?.submittedAt ||
        new Date().toLocaleString('en-PH', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
    ).trim();

    if (!name || !email || !message) {
      return NextResponse.json(
        { error: 'Name, email, and concern details are required.' },
        { status: 400 }
      );
    }

    const dbRes = await fetch(`${sb.url}/rest/v1/issues`, {
      method: 'POST',
      headers: {
        apikey: sb.key,
        Authorization: `Bearer ${sb.key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify([
        {
          id,
          name,
          email,
          lgu_or_office: lguOrOffice,
          category,
          priority,
          message,
          submitted_at: submittedAt,
        },
      ]),
    });

    const dbText = await dbRes.text();
    if (!dbRes.ok) {
      return NextResponse.json(
        { error: `Failed to save concern to Supabase: ${dbText}` },
        { status: 502 }
      );
    }

    const insertedRows = JSON.parse(dbText || '[]');
    const savedIssue = Array.isArray(insertedRows) ? insertedRows[0] : null;

    if (photos.length > 0) {
      const photoRecords = photos.map((photoUrl, index) => ({
        issue_id: id,
        photo_url: photoUrl,
        file_name: `attachment-${index + 1}`,
      }));

      const photoInsertRes = await fetch(`${sb.url}/rest/v1/photos`, {
        method: 'POST',
        headers: {
          apikey: sb.key,
          Authorization: `Bearer ${sb.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify(photoRecords),
      });

      if (!photoInsertRes.ok) {
        const photoErrText = await photoInsertRes.text();
        return NextResponse.json(
          {
            error: `Concern saved, but failed to save photo links in public.photos: ${photoErrText}`,
          },
          { status: 502 }
        );
      }
    }

    // Non-blocking email dispatch via Google Apps Script
    let emailSent = false;
    let emailWarning: string | null = null;

    if (GOOGLE_APPS_SCRIPT_URL) {
      try {
        const gasRes = await fetch(GOOGLE_APPS_SCRIPT_URL.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: GOOGLE_APPS_SCRIPT_TOKEN.trim(),
            id,
            name,
            email,
            lguOrOffice,
            category,
            priority,
            message,
            photos,
            submittedAt,
          }),
        });

        const gasData = await gasRes.json().catch(() => ({}));
        if (gasRes.ok && gasData?.ok) {
          emailSent = true;
        } else {
          emailWarning =
            gasData?.error ||
            'Saved to database; email notification via Apps Script encountered an issue.';
        }
      } catch {
        emailWarning = 'Saved to database; email notification skipped.';
      }
    }

    return NextResponse.json(
      {
        ok: true,
        id,
        issue: savedIssue ? { ...savedIssue, photos } : { id, photos },
        savedToSupabase: true,
        photosSavedCount: photos.length,
        emailSent,
        emailWarning,
      },
      { status: 200 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = requireRole(req, ['admin']);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  try {
    const sb = getCleanSupabaseConfig();
    if (!sb) {
      return NextResponse.json(
        { error: 'Missing SUPABASE_URL or Supabase key in environment variables.' },
        { status: 500 }
      );
    }

    const id = req.nextUrl.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json(
        { error: 'Missing issue id parameter.' },
        { status: 400 }
      );
    }

    const encodedId = encodeURIComponent(id);
    const delRes = await fetch(
      `${sb.url}/rest/v1/issues?id=eq.${encodedId}`,
      {
        method: 'DELETE',
        headers: {
          apikey: sb.key,
          Authorization: `Bearer ${sb.key}`,
          Prefer: 'return=representation',
        },
      }
    );

    const text = await delRes.text();
    if (!delRes.ok) {
      return NextResponse.json(
        { error: `Failed to delete issue from Supabase: ${text}` },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, id }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
