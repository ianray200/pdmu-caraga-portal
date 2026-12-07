import { NextRequest, NextResponse } from 'next/server';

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

    const resendApiKey = process.env.RESEND_API_KEY;
    const fromEmail =
      process.env.RESEND_FROM_EMAIL || 'PDMU Portal <onboarding@resend.dev>';

    if (!resendApiKey) {
      return NextResponse.json(
        {
          error:
            'Missing RESEND_API_KEY in environment variables. Add it in Vercel Settings -> Environment Variables.',
        },
        { status: 500 }
      );
    }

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
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [TARGET_EMAIL],
        reply_to: email,
        subject,
        text: textBody,
      }),
    });

    const resendData = await resendRes.json().catch(() => ({}));

    if (!resendRes.ok) {
      return NextResponse.json(
        {
          error:
            resendData?.message ||
            resendData?.error ||
            `Email delivery failed with status ${resendRes.status}`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        id,
        emailId: resendData?.id || null,
        deliveredTo: TARGET_EMAIL,
      },
      { status: 200 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
