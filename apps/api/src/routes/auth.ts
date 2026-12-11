import type { FastifyInstance } from 'fastify';
import {
  passwordRecoverySchema,
  otpRequestSchema,
  otpVerifySchema,
  profileUpdateSchema,
  signInSchema,
  signUpSchema,
  type AuthUser,
} from '@findnearpg/shared';
import {
  bearerToken,
  createSession,
  ensureOwnerProfile,
  hashPassword,
  hashSecret,
  requireUser,
  resolveSession,
  verifyPassword,
} from '../auth.js';
import { config } from '../config.js';
import { query, withUser } from '../db.js';
import { badRequest, conflict, tooMany, unauthorized } from '../errors.js';
import { parse } from '../http.js';
import { otpMail, sendMail } from '../mailer.js';

const OTP_COOLDOWN_MS = 30_000;
const OTP_COOLDOWN_SECONDS = OTP_COOLDOWN_MS / 1000;
const OTP_ATTEMPTS = 5;

async function issueOtp(email: string, purpose: 'signup_verify' | 'password_reset') {
  const recent = await query<{ created_at: Date }>(
    `select created_at from email_tokens
     where lower(email) = lower($1) and purpose = $2
     order by created_at desc limit 1`,
    [email, purpose],
  );
  if (recent[0]) {
    const elapsed = Date.now() - new Date(recent[0].created_at).getTime();
    if (elapsed < OTP_COOLDOWN_MS) {
      throw tooMany('A code was just sent. Wait a few seconds before trying again.', {
        retryAfterSeconds: Math.max(1, Math.ceil((OTP_COOLDOWN_MS - elapsed) / 1000)),
      });
    }
  }
  const code = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
  await query(
    `insert into email_tokens (email, purpose, code_hash, expires_at)
     values ($1, $2, $3, now() + ($4 || ' minutes')::interval)`,
    [email, purpose, hashSecret(code), String(config.otpTtlMinutes)],
  );
  const mail = otpMail(code, purpose);
  await sendMail({ ...mail, to: email });
}

async function consumeOtp(email: string, code: string, purpose: 'signup_verify' | 'password_reset') {
  const rows = await query<{
    id: string;
    code_hash: string;
    attempts: number;
    expires_at: Date;
  }>(
    `select id, code_hash, attempts, expires_at from email_tokens
     where lower(email) = lower($1) and purpose = $2 and consumed_at is null
     order by created_at desc limit 1`,
    [email, purpose],
  );
  const token = rows[0];
  if (!token) throw badRequest('Request a new code to continue', { reason: 'no_code' });
  if (new Date(token.expires_at).getTime() < Date.now()) {
    throw badRequest('That code expired. Request a new one.', { reason: 'expired' });
  }
  if (token.attempts >= OTP_ATTEMPTS) {
    throw tooMany('Too many attempts. Request a new code.', { reason: 'too_many_attempts' });
  }
  if (token.code_hash !== hashSecret(code)) {
    await query('update email_tokens set attempts = attempts + 1 where id = $1', [token.id]);
    throw badRequest('That code is not right. Check the email and try again.', {
      reason: 'wrong_code',
      attemptsLeft: OTP_ATTEMPTS - token.attempts - 1,
    });
  }
  await query('update email_tokens set consumed_at = now() where id = $1', [token.id]);
}

async function loadAuthUser(userId: string): Promise<AuthUser> {
  const rows = await query<{
    id: string;
    email: string;
    full_name: string;
    role: AuthUser['role'];
    phone: string | null;
    email_verified_at: Date | null;
    owner_status: AuthUser['ownerStatus'];
  }>(
    `select u.id, u.email, u.full_name, u.role, u.phone, u.email_verified_at,
            op.verification_status as owner_status
     from app_users u
     left join owner_profiles op on op.user_id = u.id
     where u.id = $1`,
    [userId],
  );
  const row = rows[0];
  if (!row) throw unauthorized('Your session expired. Sign in again.');
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    phone: row.phone,
    emailVerified: Boolean(row.email_verified_at),
    ownerStatus: row.owner_status ?? null,
  };
}

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/signup', async (request) => {
    const input = parse(signUpSchema, request.body);
    const existing = await query<{ id: string; email_verified_at: Date | null }>(
      'select id, email_verified_at from app_users where lower(email) = lower($1)',
      [input.email],
    );
    const passwordHash = await hashPassword(input.password);

    if (existing[0]?.email_verified_at) {
      throw conflict('That email already has an account. Sign in instead.');
    }

    let userId: string;
    if (existing[0]) {
      const updated = await query<{ id: string }>(
        `update app_users set full_name = $2, password_hash = $3, role = $4
         where id = $1 returning id`,
        [existing[0].id, input.fullName, passwordHash, input.role],
      );
      userId = updated[0]!.id;
    } else {
      const inserted = await query<{ id: string }>(
        `insert into app_users (email, full_name, role, password_hash)
         values ($1, $2, $3, $4) returning id`,
        [input.email, input.fullName, input.role, passwordHash],
      );
      userId = inserted[0]!.id;
    }
    if (input.role === 'owner') await ensureOwnerProfile(userId, input.fullName);

    await issueOtp(input.email, 'signup_verify');
    return {
      ok: true,
      email: input.email,
      next: 'verify',
      expiresInMinutes: config.otpTtlMinutes,
      resendAfterSeconds: OTP_COOLDOWN_SECONDS,
    };
  });

  app.post('/auth/otp/request', async (request) => {
    const input = parse(otpRequestSchema, request.body);
    const users = await query<{ id: string; email_verified_at: Date | null }>(
      'select id, email_verified_at from app_users where lower(email) = lower($1)',
      [input.email],
    );
    const user = users[0];
    if (user && (input.purpose === 'password_reset' || !user.email_verified_at)) {
      await issueOtp(input.email, input.purpose);
    }
    // Always the same answer so the endpoint cannot be used to probe accounts.
    return {
      ok: true,
      message: 'If that email has an account, a 6-digit code is on its way.',
      expiresInMinutes: config.otpTtlMinutes,
      resendAfterSeconds: OTP_COOLDOWN_SECONDS,
    };
  });

  app.post('/auth/otp/verify', async (request) => {
    const input = parse(otpVerifySchema, request.body);
    await consumeOtp(input.email, input.code, 'signup_verify');
    const users = await query<{ id: string }>(
      'select id from app_users where lower(email) = lower($1)',
      [input.email],
    );
    const user = users[0];
    if (!user) throw badRequest('Start again with your email to create an account');
    await query('update app_users set email_verified_at = now() where id = $1 and email_verified_at is null', [
      user.id,
    ]);
    const session = await createSession(user.id, request.headers['user-agent'] ?? null);
    return { token: session.token, expiresAt: session.expiresAt, user: await loadAuthUser(user.id) };
  });

  app.post('/auth/signin', async (request) => {
    const input = parse(signInSchema, request.body);
    const users = await query<{
      id: string;
      password_hash: string | null;
      email_verified_at: Date | null;
    }>('select id, password_hash, email_verified_at from app_users where lower(email) = lower($1)', [
      input.email,
    ]);
    const user = users[0];
    const valid = user ? await verifyPassword(input.password, user.password_hash) : false;
    if (!user || !valid) throw unauthorized('Email or password is incorrect');
    if (!user.email_verified_at) {
      throw unauthorized('Verify your email first. Request a new code.');
    }
    const session = await createSession(user.id, request.headers['user-agent'] ?? null);
    return { token: session.token, expiresAt: session.expiresAt, user: await loadAuthUser(user.id) };
  });

  app.post('/auth/recover', async (request) => {
    const input = parse(passwordRecoverySchema, request.body);
    await consumeOtp(input.email, input.code, 'password_reset');
    const users = await query<{ id: string }>(
      'select id from app_users where lower(email) = lower($1)',
      [input.email],
    );
    const user = users[0];
    if (!user) throw badRequest('Start again from the sign-in screen');
    await query('update app_users set password_hash = $2, email_verified_at = coalesce(email_verified_at, now()) where id = $1', [
      user.id,
      await hashPassword(input.password),
    ]);
    await query('update auth_sessions set revoked_at = now() where user_id = $1 and revoked_at is null', [
      user.id,
    ]);
    const session = await createSession(user.id, request.headers['user-agent'] ?? null);
    return { token: session.token, expiresAt: session.expiresAt, user: await loadAuthUser(user.id) };
  });

  app.get('/auth/me', async (request) => {
    const user = await requireUser(request);
    return { user };
  });

  app.patch('/auth/me', async (request) => {
    const user = await requireUser(request);
    const input = parse(profileUpdateSchema, request.body);
    const phone = input.phone ? input.phone.replace(/^\+91/, '') : null;
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await client.query('update app_users set full_name = $1, phone = $2 where id = $3', [
        input.fullName,
        phone,
        user.id,
      ]);
    });
    return { user: await loadAuthUser(user.id) };
  });

  app.post('/auth/logout', async (request) => {
    const token = bearerToken(request);
    const session = await resolveSession(token);
    if (token && session) {
      await query('update auth_sessions set revoked_at = now() where token_hash = $1', [
        hashSecret(token),
      ]);
    }
    return { ok: true };
  });
}
