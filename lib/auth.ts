import crypto from 'crypto';
import { NextRequest } from 'next/server';

export type UserRole = 'admin' | 'focal';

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
    if (!parsed.username || (parsed.role !== 'admin' && parsed.role !== 'focal')) {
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
  envKey: string;
  role: UserRole;
  province?: string;
  label: string;
}

const ACCOUNTS: AccountConfig[] = [
  {
    username: 'pdmu.admin',
    envKey: 'PDMU_ADMIN_PASSWORD',
    role: 'admin',
    province: 'ALL',
    label: 'PDMU Portal Administrator',
  },
  {
    username: 'pdmu.regional',
    envKey: 'PDMU_PASS_REGIONAL',
    role: 'focal',
    province: 'ALL',
    label: 'PDMU Regional Focal',
  },
  {
    username: 'pdmu.adn',
    envKey: 'PDMU_PASS_ADN',
    role: 'focal',
    province: 'Agusan del Norte',
    label: 'Agusan del Norte Focal',
  },
  {
    username: 'pdmu.ads',
    envKey: 'PDMU_PASS_ADS',
    role: 'focal',
    province: 'Agusan del Sur',
    label: 'Agusan del Sur Focal',
  },
  {
    username: 'pdmu.sdn',
    envKey: 'PDMU_PASS_SDN',
    role: 'focal',
    province: 'Surigao del Norte',
    label: 'Surigao del Norte Focal',
  },
  {
    username: 'pdmu.sds',
    envKey: 'PDMU_PASS_SDS',
    role: 'focal',
    province: 'Surigao del Sur',
    label: 'Surigao del Sur Focal',
  },
  {
    username: 'pdmu.pdi',
    envKey: 'PDMU_PASS_PDI',
    role: 'focal',
    province: 'Province of Dinagat Islands',
    label: 'Dinagat Islands Focal',
  },
];

export function authenticateUser(
  rawUsername: string,
  rawPassword: string
): Omit<SessionUser, 'exp'> | null {
  const username = rawUsername.trim().toLowerCase();
  const password = rawPassword.trim();
  if (!username || !password) return null;

  // Support legacy email-style login (e.g. adn.pdmu@dilgcaraga.gov.ph -> pdmu.adn)
  const aliasMap: Record<string, string> = {
    admin: 'pdmu.admin',
    'regional.pdmu@dilgcaraga.gov.ph': 'pdmu.regional',
    'adn.pdmu@dilgcaraga.gov.ph': 'pdmu.adn',
    'ads.pdmu@dilgcaraga.gov.ph': 'pdmu.ads',
    'sdn.pdmu@dilgcaraga.gov.ph': 'pdmu.sdn',
    'sds.pdmu@dilgcaraga.gov.ph': 'pdmu.sds',
    'pdi.pdmu@dilgcaraga.gov.ph': 'pdmu.pdi',
  };

  const resolvedUsername = aliasMap[username] || username;
  const account = ACCOUNTS.find((a) => a.username === resolvedUsername);
  if (!account) return null;

  const expectedPassword = cleanEnv(process.env[account.envKey]);
  if (!expectedPassword) return null;

  if (!safeEqual(password, expectedPassword)) return null;

  return {
    username: account.username,
    role: account.role,
    province: account.province,
    label: account.label,
  };
}
