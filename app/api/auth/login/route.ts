import { NextRequest, NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME,
  authenticateUser,
  createSessionToken,
} from '@/lib/auth';

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

interface AttemptRecord {
  count: number;
  resetAt: number;
}

// In-memory sliding window per warm serverless instance
const loginAttempts = new Map<string, AttemptRecord>();

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

function cleanupExpiredAttempts(now: number) {
  if (loginAttempts.size < 200) return;
  for (const [key, rec] of loginAttempts.entries()) {
    if (rec.resetAt <= now) loginAttempts.delete(key);
  }
}

function getRateLimitStatus(key: string) {
  const now = Date.now();
  cleanupExpiredAttempts(now);
  const existing = loginAttempts.get(key);
  if (!existing || existing.resetAt <= now) {
    return { blocked: false, retryAfterSec: 0 };
  }
  if (existing.count >= MAX_ATTEMPTS) {
    return {
      blocked: true,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  return { blocked: false, retryAfterSec: 0 };
}

function recordFailedAttempt(key: string) {
  const now = Date.now();
  const existing = loginAttempts.get(key);
  if (!existing || existing.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    existing.count += 1;
    loginAttempts.set(key, existing);
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(req: NextRequest) {
  const noStoreHeaders = { 'Cache-Control': 'no-store' };

  try {
    const body = await req.json();
    const username = String(body?.username || '').trim().slice(0, 128);
    const password = String(body?.password || '').slice(0, 128);

    if (!username || !password) {
      return NextResponse.json(
        { ok: false, error: 'Please provide a valid username and password.' },
        { status: 400, headers: noStoreHeaders }
      );
    }

    const rateKey = `${getClientIp(req)}::${username.toLowerCase()}`;
    const limit = getRateLimitStatus(rateKey);
    if (limit.blocked) {
      const mins = Math.ceil(limit.retryAfterSec / 60);
      return NextResponse.json(
        {
          ok: false,
          error: `Too many failed login attempts. Please try again in ${mins} minute(s).`,
        },
        {
          status: 429,
          headers: {
            ...noStoreHeaders,
            'Retry-After': String(limit.retryAfterSec),
          },
        }
      );
    }

    const authenticated = authenticateUser(username, password);
    if (!authenticated) {
      recordFailedAttempt(rateKey);
      await sleep(350);
      return NextResponse.json(
        { ok: false, error: 'Invalid username, password, or selected portal role.' },
        { status: 401, headers: noStoreHeaders }
      );
    }

    // Clear failed attempts on successful login
    loginAttempts.delete(rateKey);

    const { token, session } = createSessionToken(authenticated);

    const res = NextResponse.json(
      {
        ok: true,
        user: {
          username: session.username,
          role: session.role,
          province: session.province,
          assignedProvince: session.province,
          label: session.label,
        },
      },
      { headers: noStoreHeaders }
    );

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
      { status: 500, headers: noStoreHeaders }
    );
  }
}
