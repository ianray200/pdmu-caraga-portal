import { NextRequest, NextResponse } from 'next/server';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const GOOGLE_APPS_SCRIPT_URL = process.env.GOOGLE_APPS_SCRIPT_URL;
const GOOGLE_APPS_SCRIPT_TOKEN = process.env.GOOGLE_APPS_SCRIPT_TOKEN || '';

function getCleanSupabaseConfig() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return null;
  }
  return {
    url: SUPABASE_URL.trim().replace(/\/+$/, ''),
    key: SUPABASE_ANON_KEY.trim(),
  };
}

export async function GET() {
  try {
    const sb = getCleanSupabaseConfig();
    if (!sb) {
      return NextResponse.json(
        { error: 'Missing SUPABASE_URL or SUPABASE_ANON_KEY in environment variables.' },
        { status: 500 }
      );
    }

    const res = await fetch(
      `${sb.url}/rest/v1/issues?select=*&order=created_at.desc`,
      {
        headers: {
          apikey: sb.key,
          Authorization: `Bearer ${sb.key}`,
        },
        cache: 'no-store',
      }
    );

    const text = await res.text();
    if (!res.ok) {
      return NextResponse.json(
        { error: `Failed to fetch issues from Supabase: ${text}` },
        { status: 502 }
      );
    }

    const issues = JSON.parse(text || '[]');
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
        { error: 'Missing SUPABASE_URL or SUPABASE_ANON_KEY in environment variables.' },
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
        issue: savedIssue,
        savedToSupabase: true,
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
  try {
    const sb = getCleanSupabaseConfig();
    if (!sb) {
      return NextResponse.json(
        { error: 'Missing SUPABASE_URL or SUPABASE_ANON_KEY in environment variables.' },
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
