import { NextRequest, NextResponse } from 'next/server';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const RESEND_FROM_EMAIL =
  process.env.RESEND_FROM_EMAIL || 'PDMU Portal <onboarding@resend.dev>';
const TARGET_EMAIL = 'pdmu.dilg13@gmail.com';

export async function POST(req: NextRequest) {
  try {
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

    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      return NextResponse.json(
        {
          error:
            'Missing SUPABASE_URL or SUPABASE_ANON_KEY in environment variables.',
        },
        { status: 500 }
      );
    }

    const cleanSupabaseUrl = SUPABASE_URL.trim().replace(/\/+$/, '');

    const dbRes = await fetch(`${cleanSupabaseUrl}/rest/v1/issues`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY.trim(),
        Authorization: `Bearer ${SUPABASE_ANON_KEY.trim()}`,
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

    // Optional email attempt via Resend (non-blocking if custom domain is not yet verified)
    let emailSent = false;
    let emailWarning: string | null = null;

    if (RESEND_API_KEY) {
      try {
        const subject = `[PDMU ${priority.toUpperCase()}] ${category} — ${lguOrOffice} (${id})`;
        const textBody = [
          `Reference ID: ${id}`,
          `Submitted At: ${submittedAt}`,
          `Priority: ${priority}`,
          `Category: ${category}`,
          `LGU / Province / Office: ${lguOrOffice}`,
          `Submitted By: ${name}`,
          `Sender Email: ${email}`,
          '',
          'Issue / Concern Details:',
          '----------------------------------------',
          message,
        ].join('\n');

        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${RESEND_API_KEY.trim()}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: RESEND_FROM_EMAIL.trim(),
            to: [TARGET_EMAIL],
            reply_to: email,
            subject,
            text: textBody,
          }),
        });

        const resendData = await resendRes.json().catch(() => ({}));
        if (resendRes.ok) {
          emailSent = true;
        } else {
          emailWarning =
            resendData?.message ||
            'Saved to database; direct email requires a verified Resend domain.';
        }
      } catch {
        emailWarning = 'Saved to database; email notification skipped.';
      }
    }

    return NextResponse.json(
      {
        ok: true,
        id,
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
