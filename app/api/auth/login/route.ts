import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME,
  authenticateUser,
  createSessionToken,
} from '@/lib/auth';

const MAX_ACCOUNT_ATTEMPTS = 5;
const MAX_IP_ATTEMPTS = 15;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_TRACKED_KEYS = 2000;
const RL_COOKIE_NAME = 'pdmu_login_rl';

interface AttemptRecord {
  count: number;
  resetAt: number;
}

interface SignedRateLimitState {
  total: number;
  resetAt: number;
  users: Record<string, number>;
}

// In-memory sliding window per warm serverless instance (catches cookie-less bursts)
const accountAttempts = new Map<string, AttemptRecord>();
const ipAttempts = new Map<string, AttemptRecord>();

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
};

function getRateLimitSecret(): string {
  const base = (process.env.PDMU_AUTH_SECRET || '')
    .trim()
    .replace(/^["']+|["']+$/g, '');
  return `rl-v1:${base || 'dev-only-pdmu-caraga-secret-change-me'}`;
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function safeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signRateLimitState(state: SignedRateLimitState): string {
  const payloadB64 = toBase64Url(JSON.stringify(state));
  const sigB64 = toBase64Url(
    crypto
      .createHmac('sha256', getRateLimitSecret())
      .update(payloadB64)
      .digest()
  );
  return `${payloadB64}.${sigB64}`;
}

function readSignedRateLimitCookie(
  req: NextRequest,
  now: number
): SignedRateLimitState | null {
  const raw = req.cookies.get(RL_COOKIE_NAME)?.value;
  if (!raw || !raw.includes('.')) return null;

  try {
    const [payloadB64, sigB64] = raw.split('.');
    if (!payloadB64 || !sigB64) return null;

    const expectedSig = toBase64Url(
      crypto
        .createHmac('sha256', getRateLimitSecret())
        .update(payloadB64)
        .digest()
    );
    if (!safeEqual(sigB64, expectedSig)) return null;

    const parsed = JSON.parse(fromBase64Url(payloadB64)) as SignedRateLimitState;
    if (
      !parsed ||
      typeof parsed.resetAt !== 'number' ||
      parsed.resetAt <= now ||
      typeof parsed.total !== 'number' ||
      !parsed.users ||
      typeof parsed.users !== 'object'
    ) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function getClientIp(req: NextRequest): string {
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  const vercelForwarded = req.headers.get('x-vercel-forwarded-for');
  if (vercelForwarded) {
    return vercelForwarded.split(',')[0].trim();
  }

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }

  return 'unknown';
}

function normalizeRateLimitUsername(rawUsername: string): string {
  const lower = rawUsername.trim().toLowerCase();
  const adminUser =
    (process.env.PDMU_ADMIN_USER || '').trim().toLowerCase() || 'pdmu.admin';
  const docsUser =
    (process.env.PDMU_DOCS_USER || '').trim().toLowerCase() || 'pdmu.docs';

  const aliasMap: Record<string, string> = {
    admin: adminUser,
    'pdmu.admin': adminUser,
    docs: docsUser,
    records: docsUser,
    'pdmu.docs': docsUser,
    'pdmu.records': docsUser,
    'regional.pdmu@dilgcaraga.gov.ph': 'pdmu.regional',
    'adn.pdmu@dilgcaraga.gov.ph': 'pdmu.adn',
    'ads.pdmu@dilgcaraga.gov.ph': 'pdmu.ads',
    'sdn.pdmu@dilgcaraga.gov.ph': 'pdmu.sdn',
    'sds.pdmu@dilgcaraga.gov.ph': 'pdmu.sds',
    'pdi.pdmu@dilgcaraga.gov.ph': 'pdmu.pdi',
  };

  return aliasMap[lower] || lower;
}

function isTrustedOrigin(req: NextRequest): boolean {
  const fetchSite = req.headers.get('sec-fetch-site')?.toLowerCase();
  if (
    fetchSite &&
    fetchSite !== 'same-origin' &&
    fetchSite !== 'same-site' &&
    fetchSite !== 'none'
  ) {
    return false;
  }

  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost !== host.toLowerCase()) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

function cleanupStore(store: Map<string, AttemptRecord>, now: number) {
  if (store.size < 200) return;
  for (const [key, rec] of store.entries()) {
    if (rec.resetAt <= now) store.delete(key);
  }
  while (store.size >= MAX_TRACKED_KEYS) {
    const oldestKey = store.keys().next().value;
    if (!oldestKey) break;
    store.delete(oldestKey);
  }
}

function getBucketRecord(
  store: Map<string, AttemptRecord>,
  key: string,
  now: number
): AttemptRecord | null {
  cleanupStore(store, now);
  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) return null;
  return existing;
}

function recordBucketFailure(
  store: Map<string, AttemptRecord>,
  key: string,
  now: number
) {
  cleanupStore(store, now);
  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    existing.count += 1;
    store.set(key, existing);
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(req: NextRequest) {
  if (!isTrustedOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: 'Forbidden cross-site login request.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON request payload.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json(
      { ok: false, error: 'Invalid login payload.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const rawBody = body as Record<string, unknown>;
  if (
    typeof rawBody.username !== 'string' ||
    typeof rawBody.password !== 'string'
  ) {
    return NextResponse.json(
      { ok: false, error: 'Please provide a valid username and password.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const username = rawBody.username.trim().slice(0, 128);
  const password = rawBody.password.slice(0, 128);

  if (!username || !password) {
    return NextResponse.json(
      { ok: false, error: 'Please provide a valid username and password.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const now = Date.now();
  const clientIp = getClientIp(req);
  const canonicalUser = normalizeRateLimitUsername(username);
  const accountRateKey = `${clientIp}::${canonicalUser}`;

  // Combine in-memory buckets + HMAC-signed cookie state (survives serverless instance switches)
  const memAccount = getBucketRecord(accountAttempts, accountRateKey, now);
  const memIp = getBucketRecord(ipAttempts, clientIp, now);
  const cookieState = readSignedRateLimitCookie(req, now);

  const accountFailCount = Math.max(
    memAccount?.count || 0,
    cookieState?.users[canonicalUser] || 0
  );
  const totalFailCount = Math.max(memIp?.count || 0, cookieState?.total || 0);

  if (
    accountFailCount >= MAX_ACCOUNT_ATTEMPTS ||
    totalFailCount >= MAX_IP_ATTEMPTS
  ) {
    const resetAt = Math.max(
      memAccount?.resetAt || 0,
      memIp?.resetAt || 0,
      cookieState?.resetAt || now + WINDOW_MS
    );
    const retryAfterSec = Math.max(1, Math.ceil((resetAt - now) / 1000));
    const mins = Math.ceil(retryAfterSec / 60);

    return NextResponse.json(
      {
        ok: false,
        error: `Too many failed login attempts. Please try again in ${mins} minute(s).`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          'Retry-After': String(retryAfterSec),
        },
      }
    );
  }

  try {
    const authenticated = authenticateUser(username, password);
    if (!authenticated) {
      recordBucketFailure(accountAttempts, accountRateKey, now);
      recordBucketFailure(ipAttempts, clientIp, now);

      const nextUsers: Record<string, number> = {
        ...(cookieState?.users || {}),
      };
      nextUsers[canonicalUser] = (nextUsers[canonicalUser] || 0) + 1;

      // Keep cookie compact (max 15 distinct usernames tracked)
      const userKeys = Object.keys(nextUsers);
      if (userKeys.length > 15) {
        delete nextUsers[userKeys[0]];
      }

      const nextCookieState: SignedRateLimitState = {
        total: (cookieState?.total || 0) + 1,
        resetAt: cookieState?.resetAt || now + WINDOW_MS,
        users: nextUsers,
      };
      const remainingSec = Math.max(
        60,
        Math.ceil((nextCookieState.resetAt - now) / 1000)
      );

      const jitterMs = 350 + Math.floor(Math.random() * 150);
      await sleep(jitterMs);

      const failRes = NextResponse.json(
        {
          ok: false,
          error: 'Invalid username, password, or selected portal role.',
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );

      failRes.cookies.set(RL_COOKIE_NAME, signRateLimitState(nextCookieState), {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/api/auth',
        maxAge: remainingSec,
      });

      return failRes;
    }

    // Clear failed attempts for this account on successful login
    accountAttempts.delete(accountRateKey);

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
      { headers: NO_STORE_HEADERS }
    );

    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 12,
    });

    // Clear rate-limit cookie on successful login
    if (cookieState) {
      res.cookies.set(RL_COOKIE_NAME, '', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/api/auth',
        maxAge: 0,
      });
    }

    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Unable to process login request.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
