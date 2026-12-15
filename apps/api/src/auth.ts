import {
  createHash,
  randomBytes,
  randomInt,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import type { AuthUser, UserRole } from '@findnearpg/shared';
import { config } from './config.js';
import type { QueryResult, QueryResultRow } from 'pg';
import { pool, adminQuery } from './db.js';
import { forbidden, unauthorized } from './errors.js';
import { cookieName, sessionKey } from './web-portal.js';

const PASSWORD_HASH_VERSION = 'v2';
const PASSWORD_COST = { N: 16_384, r: 8, p: 5 };
const LEGACY_COST = { N: 16_384, r: 8, p: 1 };
const PASSWORD_PREFIX = ['scrypt', PASSWORD_HASH_VERSION, PASSWORD_COST.N, PASSWORD_COST.r, PASSWORD_COST.p].join('$');

function parsePasswordHash(stored: string | null) {
  if (!stored) return null;
  const parts = stored.split('$');
  const legacy = parts.length === 3 && parts[0] === 'scrypt';
  if (!legacy && (parts.length !== 7 || parts.slice(0, 5).join('$') !== PASSWORD_PREFIX)) return null;
  const salt = parts.at(-2);
  const hash = parts.at(-1);
  if (!salt || !hash || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(hash)) return null;
  return { legacy, salt, hash };
}

async function derivePassword(password: string, salt: string, params: { N: number; r: number; p: number }) {
  const options: ScryptOptions = { ...params, maxmem: 64 * 1024 * 1024 };
  return new Promise<Buffer>((resolve, reject) => {
    scryptCallback(password, salt, 64, options, (error, derived) => {
      if (error) reject(error);
      else resolve(derived);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = await derivePassword(password, salt, PASSWORD_COST);
  return `${PASSWORD_PREFIX}$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const parsed = parsePasswordHash(stored);
  if (!parsed) return false;
  const derived = await derivePassword(password, parsed.salt, parsed.legacy ? LEGACY_COST : PASSWORD_COST);
  const expected = Buffer.from(parsed.hash, 'hex');
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(derived, expected);
}

export function passwordHashNeedsUpgrade(stored: string | null): boolean {
  return parsePasswordHash(stored)?.legacy !== false;
}

export function hashSecret(value: string): string {
  return createHash('sha256').update(`${config.authSecret}:${value}`).digest('hex');
}

export function createOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function createSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

type SessionRow = {
  last_seen_at: Date;
  user_id: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone: string | null;
  email_verified_at: Date | null;
  owner_status: string | null;
};

type SessionDatabaseClient = {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<T>>;
};

export async function createSession(
  userId: string,
  userAgent: string | null,
  client: SessionDatabaseClient = pool,
  portal: UserRole | null = null,
  nativeApp = false,
): Promise<{ token: string; expiresAt: Date }> {
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + config.sessionDays * 24 * 60 * 60 * 1000);
  await client.query(
    `insert into auth_sessions (user_id, token_hash, expires_at, user_agent)
     values ($1, $2, $3, $4)`,
    [userId, hashSecret(sessionKey(token, portal, nativeApp)), expiresAt, userAgent?.slice(0, 200) ?? null],
  );
  return { token, expiresAt };
}

export async function resolveSession(token: string | null, portal: UserRole | null): Promise<AuthUser | null> {
  if (!token) return null;
  const rows = await adminQuery<SessionRow>(
    `select s.last_seen_at, u.id as user_id, u.email, u.full_name, u.role, u.phone, u.email_verified_at,
            op.verification_status as owner_status
     from auth_sessions s
     join app_users u on u.id = s.user_id
     left join owner_profiles op on op.user_id = u.id
     where s.token_hash = $1 and s.revoked_at is null and s.expires_at > now()`,
    [hashSecret(token)],
  );
  const row = rows[0];
  if (!row || (portal && row.role !== portal)) return null;
  if (Date.now() - row.last_seen_at.getTime() > 300_000)
    await adminQuery('update auth_sessions set last_seen_at = now() where token_hash = $1', [
      hashSecret(token),
    ]);
  return {
    id: row.user_id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    phone: row.phone,
    emailVerified: Boolean(row.email_verified_at),
    ownerStatus: (row.owner_status as AuthUser['ownerStatus']) ?? null,
  };
}

export function bearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (request.portal && !request.nativeApp) {
    const imageRead = request.method === 'GET' && request.url.startsWith('/api/files/');
    if (!imageRead && request.headers['x-findnearpg-client'] !== 'web') return null;
    const prefix = cookieName(request.portal) + '=';
    const matches = request.headers.cookie?.split(';').map(s => s.trim()).filter(s => s.startsWith(prefix));
    if (matches?.length !== 1) return null;
    const token = matches[0]!.slice(prefix.length);
    return /^[A-Za-z0-9_-]{43}$/.test(token) ? sessionKey(token, request.portal) : null;
  }
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? sessionKey(token, request.portal, request.nativeApp) : null;
}

export async function requireUser(request: FastifyRequest): Promise<AuthUser> {
  const user = await resolveSession(bearerToken(request), request.portal);
  if (!user) throw unauthorized('Your session expired. Sign in again.');
  return user;
}

export async function requireAdmin(request: FastifyRequest): Promise<AuthUser> {
  const user = await requireUser(request);
  if (user.role !== 'admin') throw forbidden('Admin access only');
  return user;
}

export async function requireOwner(request: FastifyRequest): Promise<AuthUser> {
  const user = await requireUser(request);
  if (user.role !== 'owner' && (request.portal || user.role !== 'admin')) {
    throw forbidden('Owner accounts only');
  }
  return user;
}
