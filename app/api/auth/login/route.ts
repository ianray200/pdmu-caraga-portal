import { NextRequest, NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME,
  authenticateUser,
  createSessionToken,
} from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');

    if (!username || !password) {
      return NextResponse.json(
        { ok: false, error: 'Please provide a valid username and password.' },
        { status: 400 }
      );
    }

    const authenticated = authenticateUser(username, password);
    if (!authenticated) {
      return NextResponse.json(
        { ok: false, error: 'Invalid username, password, or selected portal role.' },
        { status: 401 }
      );
    }

    const { token, session } = createSessionToken(authenticated);

    const res = NextResponse.json({
      ok: true,
      user: {
        username: session.username,
        role: session.role,
        province: session.province,
        assignedProvince: session.province,
        label: session.label,
      },
    });

    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 12,
    });

    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Unable to process login request.' },
      { status: 500 }
    );
  }
}
