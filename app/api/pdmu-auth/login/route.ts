import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

type Role = 'ADMIN' | 'USER';

interface AccountRecord {
  username: string;
  password: string;
  role: Role;
  assignedProvince?: string;
}

function getAccountsFromEnv(): AccountRecord[] {
  // Optional JSON array in Vercel Env: PDMU_USERS_JSON='[{"username":"...","password":"...","role":"USER","assignedProvince":"Surigao del Norte"}]'
  const rawJson = process.env.PDMU_USERS_JSON;
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Fallback to individual env vars below
    }
  }

  const accounts: AccountRecord[] = [];
  if (process.env.PDMU_ADMIN_USER && process.env.PDMU_ADMIN_PASS) {
    accounts.push({
      username: process.env.PDMU_ADMIN_USER,
      password: process.env.PDMU_ADMIN_PASS,
      role: 'ADMIN',
    });
  }
  if (process.env.PDMU_FOCAL_USER && process.env.PDMU_FOCAL_PASS) {
    accounts.push({
      username: process.env.PDMU_FOCAL_USER,
      password: process.env.PDMU_FOCAL_PASS,
      role: 'USER',
      assignedProvince: process.env.PDMU_FOCAL_PROVINCE || 'Surigao del Norte',
    });
  }
  return accounts;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');
    const requestedRole = String(body?.role || '').trim().toUpperCase() as Role;

    if (!username || !password || (requestedRole !== 'ADMIN' && requestedRole !== 'USER')) {
      return NextResponse.json(
        { ok: false, error: 'Invalid login credentials.' },
        { status: 400 }
      );
    }

    const accounts = getAccountsFromEnv();
    const matched = accounts.find(
      (acc) =>
        acc.username.toLowerCase() === username.toLowerCase() &&
        acc.role === requestedRole &&
        safeEqual(acc.password, password)
    );

    if (!matched) {
      return NextResponse.json(
        { ok: false, error: 'Invalid username, password, or portal role.' },
        { status: 401 }
      );
    }

    const userSession = {
      username: matched.username,
      role: matched.role,
      assignedProvince:
        matched.role === 'USER'
          ? String(body?.assignedProvince || matched.assignedProvince || 'Surigao del Norte')
          : undefined,
    };

    const res = NextResponse.json({ ok: true, user: userSession });

    // Optional signed/opaque cookie (uses secret from env)
    const secret = process.env.PDMU_AUTH_SECRET || process.env.PDMU_TRACKER_SCRIPT_TOKEN || 'dev-secret';
    const payloadB64 = Buffer.from(JSON.stringify(userSession)).toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');

    res.cookies.set('pdmu_session', `${payloadB64}.${sig}`, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 12, // 12 hours
    });

    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Unable to process login right now.' },
      { status: 500 }
    );
  }
}
