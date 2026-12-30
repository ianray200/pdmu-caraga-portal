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

interface AttemptRecord {
  count: number;
  resetAt: number;
}

// In-memory sliding window per warm serverless instance
const accountAttempts = new Map<string, AttemptRecord>();
const ipAttempts = new Map<string, AttemptRecord>();

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
};

function getClientIp(req: NextRequest): string {
  // Prefer Vercel-managed single-IP headers over multi-hop x-forwarded-for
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
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'same-site' && fetchSite !== 'none') {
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
  // Evict oldest keys if still above hard cap (prevents memory exhaustion)
  while (store.size >= MAX_TRACKED_KEYS) {
    const oldestKey = store.keys().next().value;
    if (!oldestKey) break;
    store.delete(oldestKey);
  }
}

function checkBucketLimit(
  store: Map<string, AttemptRecord>,
  key: string,
  maxAttempts: number,
  now: number
) {
  cleanupStore(store, now);
  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    return { blocked: false, retryAfterSec: 0 };
  }
  if (existing.count >= maxAttempts) {
    return {
      blocked: true,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  return { blocked: false, retryAfterSec: 0 };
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

  const ipLimit = checkBucketLimit(ipAttempts, clientIp, MAX_IP_ATTEMPTS, now);
  const accountLimit = checkBucketLimit(
    accountAttempts,
    accountRateKey,
    MAX_ACCOUNT_ATTEMPTS,
    now
  );

  if (ipLimit.blocked || accountLimit.blocked) {
    const retryAfterSec = Math.max(
      ipLimit.retryAfterSec,
      accountLimit.retryAfterSec
    );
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
      // Slight jitter (350–500ms) slows automated scripts and obscures timing
      const jitterMs = 350 + Math.floor(Math.random() * 150);
      await sleep(jitterMs);
      return NextResponse.json(
        {
          ok: false,
          error: 'Invalid username, password, or selected portal role.',
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    // Clear per-account failures on successful login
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

    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Unable to process login request.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
