import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  passwordRecoverySchema,
  otpRequestSchema,
  otpVerifySchema,
  accountDeletionSchema,
  accountDeletionStatusSchema,
  profileUpdateSchema,
  signInSchema,
  signUpSchema,
  type AuthUser,
} from '@findnearpg/shared';
import {
  bearerToken,
  createSession,
  createOtpCode,
  hashPassword,
  hashSecret,
  passwordHashNeedsUpgrade,
  requireUser,
  resolveSession,
  verifyPassword,
} from '../auth.js';
import { config } from '../config.js';
import { adminGoogleChallenge, finishGoogle, googleEnabled, googleFinishSchema, nativeGoogleReturn, startGoogle, verifyAdminGoogleChallenge } from '../google-auth.js';
import type { PoolClient } from 'pg';
import { pool, adminQuery, withUser } from '../db.js';
import { ApiError, badRequest, conflict, forbidden, notFound, tooMany, unauthorized } from '../errors.js';
import { cookieName } from '../web-portal.js';
import { parse } from '../http.js';
import { otpMail, sendMail } from '../mailer.js';
import { accountDeletionStatus, completeAccountDeletionJob } from '../account-deletion.js';
import type { PhotoStorage } from '../photo-services.js';

const OTP_COOLDOWN_MS = 30_000;
const OTP_COOLDOWN_SECONDS = OTP_COOLDOWN_MS / 1000;
const OTP_ATTEMPTS = 5;

type Purpose = 'signup_verify' | 'password_reset';

// All credential changes for one address use the same lock, including the
// first signup, when there is no account row to lock yet.
async function withAccount<T>(email: string, run: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock(hashtextextended(lower($1), 1))', [email]);
    const result = await run(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function createOwnerDraft(client: PoolClient, userId: string, fullName: string) {
  await client.query(
    `insert into owner_profiles (user_id, business_name, contact_phone, city, area)
     values ($1, $2, '', 'Bengaluru', '') on conflict (user_id) do nothing`,
    [userId, `${fullName}'s PG`],
  );
}

async function googleAccount(client: PoolClient, identity: Awaited<ReturnType<typeof finishGoogle>>) {
  const { email, fullName, role, sub } = identity;
  const { rows } = await client.query<{
    id: string; role: AuthUser['role']; email: string; google_subject: string | null; email_verified_at: Date | null;
  }>(
    `select id, role, lower(email) as email, google_subject, email_verified_at from app_users
     where lower(email) = lower($1) or google_subject = $2 order by id for update`,
    [email, sub],
  );
  const account = rows[0];
  if (rows.length > 1 || (account && (account.email !== email || account.role !== role ||
      (account.google_subject !== null && account.google_subject !== sub)))) {
    throw forbidden('Use the original sign-in method and portal for this account.');
  }
  if (account?.google_subject === sub) return account.id;
  if (account?.email_verified_at) {
    await client.query('update app_users set google_subject = $2 where id = $1', [account.id, sub]);
    return account.id;
  }
  // Never activate a password or outstanding recovery code from an unverified
  // signup. That attempt could have been initiated by someone else.
  const { rows: [user] } = await client.query<{ id: string }>(
    `insert into app_users (email, full_name, role, google_subject, email_verified_at)
     values ($1, $2, $3, $4, now()) on conflict (lower(email)) do update
     set full_name = excluded.full_name, password_hash = null, google_subject = excluded.google_subject,
         email_verified_at = now()
     where app_users.email_verified_at is null and app_users.role = excluded.role returning id`,
    [email, fullName, role, sub],
  );
  if (!user) throw conflict('This account changed. Please sign in again.');
  await client.query('update email_tokens set consumed_at = now() where lower(email) = lower($1) and consumed_at is null', [email]);
  if (role === 'owner') {
    if (account) {
      await client.query("update owner_profiles set business_name = $2 where user_id = $1 and verification_status = 'draft'",
        [user.id, `${fullName}'s PG`]);
    }
    await createOwnerDraft(client, user.id, fullName);
  }
  return user.id;
}

async function issueOtp(client: PoolClient, email: string, purpose: Purpose) {
  const recent = await client.query<{ created_at: Date; code_hash: string }>(
    `select created_at, code_hash from email_tokens where lower(email) = lower($1)
     and purpose = $2 order by created_at desc limit 1`,
    [email, purpose],
  );
  const last = recent.rows[0];
  if (last) {
    const wait = last.created_at.getTime() + OTP_COOLDOWN_MS - Date.now();
    if (wait > 0)
      throw tooMany('A code was just sent. Wait before trying again.', {
        retryAfterSeconds: Math.ceil(wait / 1000),
      });
  }
  let code = createOtpCode();
  while (last?.code_hash === hashSecret(code)) code = createOtpCode();
  await client.query(
    `update email_tokens set consumed_at = now()
     where lower(email) = lower($1) and purpose = $2 and consumed_at is null`,
    [email, purpose],
  );
  await client.query(
    `insert into email_tokens (email, purpose, code_hash, expires_at)
     values ($1, $2, $3, now() + make_interval(mins => $4))`,
    [email, purpose, hashSecret(code), config.otpTtlMinutes],
  );
  return { ...otpMail(code, purpose), to: email };
}

async function redeem(request: FastifyRequest, email: string, code: string, password?: string) {
  const purpose = password ? 'password_reset' : 'signup_verify';
  const result = await withAccount(email, async (client) => {
    // Check before consuming a code, changing a password or revoking other sessions.
    const { rows: [account] } = await client.query<{ role: AuthUser['role'] }>(
      'select role from app_users where lower(email) = lower($1) for update', [email],
    );
    if (!account || (request.portal && account.role !== request.portal) ||
        (account.role === 'admin' && (!password || request.portal !== 'admin'))) {
      throw badRequest('Request a new code on the site for your account.');
    }
    const {
      rows: [token],
    } = await client.query<{
      id: string;
      code_hash: string;
      attempts: number;
      expires_at: Date;
    }>(
      `select id, code_hash, attempts, expires_at from email_tokens
        where lower(email) = lower($1) and purpose = $2 and consumed_at is null
        order by created_at desc limit 1 for update`,
      [email, purpose],
    );
    if (!token) throw badRequest('Request a new code to continue', { reason: 'no_code' });
    if (token.expires_at.getTime() <= Date.now()) {
      throw badRequest('That code expired. Request a new one.', { reason: 'expired' });
    }
    if (token.attempts >= OTP_ATTEMPTS) {
      throw tooMany('Too many attempts. Request a new code.', { reason: 'too_many_attempts' });
    }
    if (token.code_hash !== hashSecret(code)) {
      await client.query('update email_tokens set attempts = attempts + 1 where id = $1', [token.id]);
      // Commit the failed attempt before reporting it to the client.
      return badRequest('That code is not right. Check your email and try again.', {
        reason: 'wrong_code',
        attemptsLeft: OTP_ATTEMPTS - token.attempts - 1,
      });
    }
    const {
      rows: [user],
    } = await client.query<{ id: string }>(
      `update app_users set email_verified_at = coalesce(email_verified_at, now()),
          password_hash = coalesce($2, password_hash)
       where lower(email) = lower($1) and ($2::text is not null or email_verified_at is null)
       returning id`,
      [email, password ? await hashPassword(password) : null],
    );
    if (!user) throw badRequest('Request a new code to continue');
    await client.query(
      'update email_tokens set consumed_at = now() where lower(email) = lower($1) and consumed_at is null',
      [email],
    );
    if (password) {
      await client.query(
        'update auth_sessions set revoked_at = now() where user_id = $1 and revoked_at is null',
        [user.id],
      );
    }
    return {
      userId: user.id,
      session: await createSession(user.id, request.headers['user-agent'] ?? null, client, request.portal, request.nativeApp),
    };
  });
  if (result instanceof ApiError) throw result;
  return result;
}

function webCookie(reply: FastifyReply, portal: AuthUser['role'], token: string) {
  const age = token ? config.sessionDays * 86400 : 0;
  reply.header(
    'set-cookie',
    `${cookieName(portal)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${config.appEnv === 'local' ? '' : '; Secure'}`,
  );
}

async function sessionResponse(
  request: FastifyRequest,
  reply: FastifyReply,
  { userId, session }: { userId: string; session: Awaited<ReturnType<typeof createSession>> },
) {
  const web = request.nativeApp ? null : request.portal;
  if (web) webCookie(reply, web, session.token);
  return {
    token: web ? 'cookie' : session.token,
    expiresAt: session.expiresAt,
    user: await loadAuthUser(userId),
  };
}

async function loadAuthUser(userId: string): Promise<AuthUser> {
  const rows = await adminQuery<{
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

export async function authRoutes(app: FastifyInstance, options: { photos: PhotoStorage }) {
  const limited = {
    config: { rateLimit: { groupId: 'auth', max: config.localDiagnostics ? 60 : 12, timeWindow: '1 minute' } },
  };
  const timing = { expiresInMinutes: config.otpTtlMinutes, resendAfterSeconds: OTP_COOLDOWN_SECONDS };

  app.get('/auth/google', async (request) => ({
    enabled: (request.portal === 'tenant' || request.portal === 'owner' || request.portal === 'admin') && googleEnabled(),
  }));

  app.post('/auth/google/start', limited, async (request) => startGoogle(request));

  app.get('/auth/google/native', limited, async (request, reply) =>
    reply.header('referrer-policy', 'no-referrer').redirect(nativeGoogleReturn(request)));

  app.post('/auth/google/finish', limited, async (request, reply) => {
    const identity = await finishGoogle(request, parse(googleFinishSchema, request.body));
    if (identity.role === 'admin') {
      const [account] = await adminQuery<{ id: string }>(
        "select id from app_users where lower(email) = $1 and role = 'admin' and email_verified_at is not null",
        [identity.email],
      );
      if (!account) throw unauthorized('The administrator account is not available.');
      return { stepUpRequired: true, email: identity.email, challenge: adminGoogleChallenge(identity.email) };
    }
    const result = await withAccount(identity.email, async (client) => {
      const userId = await googleAccount(client, identity);
      const session = await createSession(userId, request.headers['user-agent'] ?? null, client, identity.role, request.nativeApp);
      return { userId, session };
    });
    return sessionResponse(request, reply, result);
  });

  app.post('/auth/signup', limited, async (request) => {
    const input = parse(signUpSchema, request.body);
    if (request.portal && request.portal !== input.role) throw forbidden('Registration is unavailable for this role here.');
    const passwordHash = await hashPassword(input.password);
    const mail = await withAccount(input.email, async (client) => {
      const {
        rows: [user],
      } = await client.query<{ id: string }>(
        `insert into app_users (email, full_name, role, password_hash)
         values ($1, $2, $3, $4) on conflict (lower(email)) do update
         set full_name = excluded.full_name, role = excluded.role, password_hash = excluded.password_hash
         where app_users.email_verified_at is null and app_users.role = excluded.role returning id`,
        [input.email, input.fullName, input.role, passwordHash],
      );
      if (!user) throw conflict('That email already has an account. Sign in instead.');
      if (input.role === 'owner') {
        await createOwnerDraft(client, user.id, input.fullName);
      } else {
        await client.query(
          "delete from owner_profiles where user_id = $1 and verification_status = 'draft'",
          [user.id],
        );
      }
      return issueOtp(client, input.email, 'signup_verify');
    });
    await sendMail(mail);
    return { ok: true, email: input.email, next: 'verify', ...timing };
  });

  app.post('/auth/otp/request', limited, async (request) => {
    const { email, purpose } = parse(otpRequestSchema, request.body);
    const mail = await withAccount(email, async (client) => {
      const {
        rows: [user],
      } = await client.query('select email_verified_at, role from app_users where lower(email) = lower($1)', [
        email,
      ]);
      if (!user || (request.portal && request.portal !== user.role) ||
          (user.role === 'admin' && request.portal !== 'admin') ||
          (purpose === 'signup_verify' && (user.email_verified_at || user.role === 'admin'))) return null;
      try {
        return await issueOtp(client, email, purpose);
      } catch (error) {
        if (purpose === 'password_reset' && error instanceof ApiError && error.statusCode === 429)
          return null;
        throw error;
      }
    });
    if (mail) {
      try {
        await sendMail(mail);
      } catch (error) {
        // A delivery failure must not identify a registered recovery address.
        // The mailer records the incident independently of this response.
        if (purpose !== 'password_reset' || !(error instanceof ApiError) || error.code !== 'mail_unconfirmed') throw error;
      }
    }
    return {
      ok: true,
      message: 'If that email has an account, check your inbox for a 6-digit code. If it does not arrive, try again later.',
      ...timing,
    };
  });

  app.post('/auth/otp/verify', limited, async (request, reply) => {
    const { email, code } = parse(otpVerifySchema, request.body);
    return sessionResponse(request, reply, await redeem(request, email, code));
  });

  app.post('/auth/signin', limited, async (request, reply) => {
    const { email, password } = parse(signInSchema, request.body);
    if (request.portal === 'admin' && (email.toLowerCase() !== config.adminGoogleEmail ||
        !verifyAdminGoogleChallenge((request.body as { googleChallenge?: unknown } | null)?.googleChallenge, email.toLowerCase()))) {
      throw unauthorized('Verify the authorized Google account before signing in.');
    }
    const result = await withAccount(email, async (client) => {
      const {
        rows: [user],
      } = await client.query<{ id: string; role: AuthUser['role']; password_hash: string | null; email_verified_at: Date | null }>(
        'select id, role, password_hash, email_verified_at from app_users where lower(email) = lower($1) for update',
        [email],
      );
      // A missing account should still incur the current password derivation cost.
      if (!user?.password_hash) {
        await hashPassword(password);
        throw unauthorized('Email or password is incorrect');
      }
      if (!(await verifyPassword(password, user.password_hash))) throw unauthorized('Email or password is incorrect');
      if ((request.portal || user.role === 'admin') && request.portal !== user.role) {
        if (request.nativeApp) throw forbidden('This account belongs to a different app. Check which app you opened.');
        if (request.portal === 'tenant' && user.role === 'owner') {
          throw new ApiError(403, 'This is an owner account. Sign in on the owner site.', 'owner_site');
        }
        throw forbidden('This account cannot sign in here. Use the site for your account.');
      }
      if (!user.email_verified_at) throw unauthorized('Verify your email first. Request a new code.');
      if (passwordHashNeedsUpgrade(user.password_hash)) {
        await client.query('update app_users set password_hash = $1 where id = $2', [
          await hashPassword(password),
          user.id,
        ]);
      }
      return {
        userId: user.id,
        session: await createSession(user.id, request.headers['user-agent'] ?? null, client, request.portal, request.nativeApp),
      };
    });
    return sessionResponse(request, reply, result);
  });

  app.post('/auth/recover', limited, async (request, reply) => {
    const { email, code, password } = parse(passwordRecoverySchema, request.body);
    if (request.portal === 'admin' && (email.toLowerCase() !== config.adminGoogleEmail ||
        !verifyAdminGoogleChallenge((request.body as { googleChallenge?: unknown } | null)?.googleChallenge, email.toLowerCase()))) {
      throw unauthorized('Verify the authorized Google account before resetting this password.');
    }
    return sessionResponse(request, reply, await redeem(request, email, code, password));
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

  app.delete('/auth/me/account', limited, async (request, reply) => {
    const user = await requireUser(request);
    const input = parse(accountDeletionSchema, request.body);
    const [account] = await adminQuery<{ password_hash: string | null }>(
      'select password_hash from app_users where id = $1',
      [user.id],
    );
    if (!account || !(await verifyPassword(input.password, account.password_hash))) {
      throw new ApiError(401, 'Current password did not match.', 'reauthentication_failed');
    }

    const job = await withUser({ userId: user.id, role: user.role }, async (client) => {
      const result = await client.query<{ id: string }>('select fn_delete_my_account() as id');
      return result.rows[0]?.id;
    });
    if (!job) throw notFound('Account deletion request was not created.');
    if (request.portal && !request.nativeApp) webCookie(reply, request.portal, '');
    await completeAccountDeletionJob(job, options.photos);
    const status = await accountDeletionStatus(job);
    return reply.code(status === 'completed' ? 200 : 202).send({
      ok: true,
      status: status ?? 'pending',
      requestId: job,
    });
  });

  app.post('/auth/account-deletion/status', limited, async (request) => {
    const { requestId } = parse(accountDeletionStatusSchema, request.body);
    await completeAccountDeletionJob(requestId, options.photos);
    const status = await accountDeletionStatus(requestId);
    if (!status) throw notFound('Deletion request not found.');
    return { ok: true, status, requestId };
  });

  app.post('/auth/logout', async (request, reply) => {
    if (request.portal && !request.nativeApp) webCookie(reply, request.portal, '');
    const token = bearerToken(request);
    const session = await resolveSession(token, request.portal);
    if (token && session) {
      await adminQuery('update auth_sessions set revoked_at = now() where token_hash = $1', [
        hashSecret(token),
      ]);
    }
    return { ok: true };
  });
}
