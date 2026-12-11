import {
  createHash,
  randomBytes,
  randomInt,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';
import type { FastifyRequest } from 'fastify';
import type { AuthUser, UserRole } from '@findnearpg/shared';
import { config } from './config.js';
import { query } from './db.js';
import { forbidden, unauthorized } from './errors.js';

const scrypt = promisify(scryptCallback);

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(hash, 'hex');
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(derived, expected);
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
  user_id: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone: string | null;
  email_verified_at: Date | null;
  owner_status: string | null;
};

export async function createSession(
  userId: string,
  userAgent: string | null,
): Promise<{ token: string; expiresAt: Date }> {
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + config.sessionDays * 24 * 60 * 60 * 1000);
  await query(
    `insert into auth_sessions (user_id, token_hash, expires_at, user_agent)
     values ($1, $2, $3, $4)`,
    [userId, hashSecret(token), expiresAt, userAgent?.slice(0, 200) ?? null],
  );
  return { token, expiresAt };
}

export async function resolveSession(token: string | null): Promise<AuthUser | null> {
  if (!token) return null;
  const rows = await query<SessionRow>(
    `select u.id as user_id, u.email, u.full_name, u.role, u.phone, u.email_verified_at,
            op.verification_status as owner_status
     from auth_sessions s
     join app_users u on u.id = s.user_id
     left join owner_profiles op on op.user_id = u.id
     where s.token_hash = $1 and s.revoked_at is null and s.expires_at > now()`,
    [hashSecret(token)],
  );
  const row = rows[0];
  if (!row) return null;
  await query('update auth_sessions set last_seen_at = now() where token_hash = $1', [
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
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export async function requireUser(request: FastifyRequest): Promise<AuthUser> {
  const user = await resolveSession(bearerToken(request));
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
  if (user.role !== 'owner' && user.role !== 'admin') {
    throw forbidden('Owner accounts only');
  }
  return user;
}

/** Ensures an owner profile exists before verification (draft rows are private). */
export async function ensureOwnerProfile(userId: string, fullName: string): Promise<void> {
  await query(
    `insert into owner_profiles (user_id, business_name, contact_phone, city, area)
     values ($1, $2, '', 'Bengaluru', '')
     on conflict (user_id) do nothing`,
    [userId, `${fullName}'s PG`],
  );
}
