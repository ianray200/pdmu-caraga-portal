import crypto from 'crypto';
import { NextRequest } from 'next/server';

export type UserRole = 'admin' | 'focal' | 'docs';

export interface SessionUser {
  username: string;
  role: UserRole;
  province?: string;
  label: string;
  exp: number;
}

export const AUTH_COOKIE_NAME = 'pdmu_session';
const SESSION_DURATION_MS = 12 * 60 * 60 * 1000; // 12 hours

function cleanEnv(val?: string): string {
  return (val || '').trim().replace(/^["']+|["']+$/g, '');
}

function getAuthSecret(): string {
  const secret = cleanEnv(process.env.PDMU_AUTH_SECRET);
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Missing PDMU_AUTH_SECRET environment variable.');
    }
    return 'dev-only-pdmu-caraga-secret-change-me';
  }
  return secret;
}

function safeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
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

export function createSessionToken(
  user: Omit<SessionUser, 'exp'>
): { token: string; session: SessionUser } {
  const session: SessionUser = {
    ...user,
    exp: Date.now() + SESSION_DURATION_MS,
  };
  const payloadB64 = toBase64Url(JSON.stringify(session));
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(payloadB64)
    .digest();
  return {
    token: `${payloadB64}.${toBase64Url(sig)}`,
    session,
  };
}

export function verifySessionToken(token?: string | null): SessionUser | null {
  if (!token || !token.includes('.')) return null;
  try {
    const [payloadB64, sigB64] = token.split('.');
    if (!payloadB64 || !sigB64) return null;

    const expectedSig = toBase64Url(
      crypto.createHmac('sha256', getAuthSecret()).update(payloadB64).digest()
    );
    if (!safeEqual(sigB64, expectedSig)) return null;

    const parsed = JSON.parse(fromBase64Url(payloadB64)) as SessionUser;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    if (
      !parsed.username ||
      (parsed.role !== 'admin' && parsed.role !== 'focal' && parsed.role !== 'docs')
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getSessionFromRequest(req: NextRequest): SessionUser | null {
  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function requireRole(
  req: NextRequest,
  allowedRoles: UserRole[]
): { ok: true; user: SessionUser } | { ok: false; status: number; error: string } {
  const user = getSessionFromRequest(req);
  if (!user) {
    return { ok: false, status: 401, error: 'Unauthorized. Please sign in.' };
  }
  if (!allowedRoles.includes(user.role)) {
    return { ok: false, status: 403, error: 'Forbidden. Insufficient permissions.' };
  }
  return { ok: true, user };
}

interface AccountConfig {
  username: string;
  envKeys: string[];
  role: UserRole;
  province?: string;
  label: string;
}

interface JsonUserEntry {
  username: string;
  password: string;
  role: UserRole;
  province?: string;
  label: string;
}

function getAccounts(): AccountConfig[] {
  const adminUser = cleanEnv(process.env.PDMU_ADMIN_USER).toLowerCase() || 'pdmu.admin';
  const docsUser = cleanEnv(process.env.PDMU_DOCS_USER).toLowerCase() || 'pdmu.docs';
  const defaultFocalUser = cleanEnv(process.env.PDMU_FOCAL_USER).toLowerCase();

  const accounts: AccountConfig[] = [
    {
      username: adminUser,
      envKeys: ['PDMU_ADMIN_PASS', 'PDMU_ADMIN_PASSWORD'],
      role: 'admin',
      province: 'ALL',
      label: 'PDMU Portal Administrator',
    },
    {
      username: docsUser,
      envKeys: ['PDMU_PASS_DOCS', 'PDMU_DOCS_PASS'],
      role: 'docs',
      province: 'OFFICE',
      label: 'PDMU Office Documents & Records',
    },
    {
      username: 'pdmu.regional',
      envKeys: ['PDMU_PASS_REGIONAL', 'PDMU_FOCAL_PASS'],
      role: 'focal',
      province: 'ALL',
      label: 'PDMU Regional Focal',
    },
    {
      username: 'pdmu.adn',
      envKeys: ['PDMU_PASS_ADN', 'PDMU_FOCAL_PASS'],
      role: 'focal',
      province: 'Agusan del Norte',
      label: 'Agusan del Norte Focal',
    },
    {
      username: 'pdmu.ads',
      envKeys: ['PDMU_PASS_ADS', 'PDMU_FOCAL_PASS'],
      role: 'focal',
      province: 'Agusan del Sur',
      label: 'Agusan del Sur Focal',
    },
    {
      username: 'pdmu.sdn',
      envKeys: ['PDMU_PASS_SDN', 'PDMU_FOCAL_PASS'],
      role: 'focal',
      province: 'Surigao del Norte',
      label: 'Surigao del Norte Focal',
    },
    {
      username: 'pdmu.sds',
      envKeys: ['PDMU_PASS_SDS', 'PDMU_FOCAL_PASS'],
      role: 'focal',
      province: 'Surigao del Sur',
      label: 'Surigao del Sur Focal',
    },
    {
      username: 'pdmu.pdi',
      envKeys: ['PDMU_PASS_PDI', 'PDMU_FOCAL_PASS'],
      role: 'focal',
      province: 'Province of Dinagat Islands',
      label: 'Dinagat Islands Focal',
    },
  ];

  if (defaultFocalUser && !accounts.some((a) => a.username === defaultFocalUser)) {
    accounts.push({
      username: defaultFocalUser,
      envKeys: ['PDMU_FOCAL_PASS'],
      role: 'focal',
      province: 'ALL',
      label: 'PDMU Focal User',
    });
  }

  return accounts;
}

function getJsonUsers(defaultAccounts: AccountConfig[]): JsonUserEntry[] {
  const raw = (process.env.PDMU_USERS_JSON || '').trim();
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as unknown;
    const results: JsonUserEntry[] = [];

    const normalizeRole = (r: unknown, fallback: UserRole): UserRole => {
      const val = String(r || '').trim().toLowerCase();
      if (val === 'admin') return 'admin';
      if (val === 'docs' || val === 'records') return 'docs';
      if (val === 'focal' || val === 'user') return 'focal';
      return fallback;
    };

    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const uname = String(rec.username || rec.user || '').trim().toLowerCase();
        const pass = String(rec.password || rec.pass || '').trim();
        if (!uname || !pass) continue;

        const base = defaultAccounts.find((a) => a.username === uname);
        results.push({
          username: uname,
          password: pass,
          role: normalizeRole(rec.role, base?.role || 'focal'),
          province: String(rec.province || rec.assignedProvince || base?.province || 'ALL'),
          label: String(rec.label || base?.label || uname),
        });
      }
    } else if (parsed && typeof parsed === 'object') {
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        const uname = key.trim().toLowerCase();
        const base = defaultAccounts.find((a) => a.username === uname);

        if (typeof value === 'string' && value.trim()) {
          results.push({
            username: uname,
            password: value.trim(),
            role: base?.role || 'focal',
            province: base?.province || 'ALL',
            label: base?.label || uname,
          });
        } else if (value && typeof value === 'object') {
          const rec = value as Record<string, unknown>;
          const pass = String(rec.password || rec.pass || '').trim();
          if (!pass) continue;
          results.push({
            username: uname,
            password: pass,
            role: normalizeRole(rec.role, base?.role || 'focal'),
            province: String(rec.province || rec.assignedProvince || base?.province || 'ALL'),
            label: String(rec.label || base?.label || uname),
          });
        }
      }
    }

    return results;
  } catch {
    return [];
  }
}

export function authenticateUser(
  rawUsername: string,
  rawPassword: string
): Omit<SessionUser, 'exp'> | null {
  const username = rawUsername.trim().toLowerCase();
  const password = rawPassword.trim();
  if (!username || !password) return null;

  const adminUser = cleanEnv(process.env.PDMU_ADMIN_USER).toLowerCase() || 'pdmu.admin';
  const docsUser = cleanEnv(process.env.PDMU_DOCS_USER).toLowerCase() || 'pdmu.docs';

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

  const resolvedUsername = aliasMap[username] || username;
  const defaultAccounts = getAccounts();

  // 1. Check PDMU_USERS_JSON first (exact existing behavior)
  const jsonAccount = getJsonUsers(defaultAccounts).find(
    (u) => u.username === resolvedUsername
  );
  if (jsonAccount && safeEqual(password, jsonAccount.password)) {
    return {
      username: jsonAccount.username,
      role: jsonAccount.role,
      province: jsonAccount.province,
      label: jsonAccount.label,
    };
  }

  // 2. Fallback to individual env vars (PDMU_ADMIN_PASS, PDMU_PASS_DOCS, PDMU_PASS_*, PDMU_FOCAL_PASS)
  const account = defaultAccounts.find((a) => a.username === resolvedUsername);
  if (!account) return null;

  const expectedPassword = account.envKeys
    .map((k) => cleanEnv(process.env[k]))
    .find((v) => v.length > 0);

  if (!expectedPassword) return null;
  if (!safeEqual(password, expectedPassword)) return null;

  return {
    username: account.username,
    role: account.role,
    province: account.province,
    label: account.label,
  };
}
