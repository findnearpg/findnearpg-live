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
  newSession,
  createOtpCode,
  hashPassword,
  hashSecret,
  passwordHashNeedsUpgrade,
  requireUser,
  resolveSession,
  verifyPassword,
} from '../auth.js';
import { config } from '../config.js';
import { finishGoogle, googleEnabled, googleFinishSchema, nativeGoogleReturn, startGoogle } from '../google-auth.js';
import { randomUUID } from 'node:crypto';
import { batch, guard, statement, adminQuery, type Statement } from '../db.js';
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

const now = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

function ownerDraft(id: string, name: string) {
  return statement(
    `insert into owner_profiles (user_id, business_name, contact_phone, city, area)
     values (?1, ?2, '', 'Bengaluru', '') on conflict (user_id) do update set business_name = excluded.business_name
     where verification_status = 'draft'`, [id, `${name}'s PG`],
  );
}

async function googleAccount(request: FastifyRequest, identity: Awaited<ReturnType<typeof finishGoogle>>) {
  const { email, fullName, role, sub } = identity;
  const rows = await adminQuery<{
    id: string; role: AuthUser['role']; email: string; google_subject: string | null; email_verified_at: string | null;
  }>(
    `select id, role, lower(email) as email, google_subject, email_verified_at from app_users
      where lower(email) = lower(?1) or google_subject = ?2`, [email, sub],
  );
  const account = rows[0];
  if (rows.length > 1 || (account && (account.email !== email || account.role !== role ||
      (account.google_subject !== null && account.google_subject !== sub)))) {
    throw forbidden('Use the original sign-in method and portal for this account.');
  }
  const userId = account?.id ?? randomUUID();
  const writes: Statement[] = [];
  if (!account) {
    writes.push(statement(
      `insert into app_users (id,email,full_name,role,google_subject,email_verified_at)
       values (?1,?2,?3,?4,?5,${now})`, [userId,email,fullName,role,sub]));
  } else {
    // A concurrent email verification or Google link invalidates this snapshot.
    writes.push(guard(`exists (select 1 from app_users where id = ?1 and role = ?2
      and lower(email) = lower(?3) and google_subject is ?4 and email_verified_at is ?5)`,
    [userId,role,email,account.google_subject,account.email_verified_at]));
    if (!account.email_verified_at) {
      writes.push(statement(`update app_users set google_subject = ?2, full_name = ?3,
        email_verified_at = ${now}, password_hash = null where id = ?1`, [userId,sub,fullName]));
    } else if (!account.google_subject) {
      writes.push(statement('update app_users set google_subject = ?2 where id = ?1', [userId,sub]));
    }
  }
  if (!account?.email_verified_at) {
    writes.push(consumeCodes(email));
    if (role === 'owner') writes.push(ownerDraft(userId, fullName));
  }
  const { session, insert } = newSession(userId, request, role);
  await batch([...writes, insert]);
  return { userId, session };
}

function consumeCodes(email: string) {
  return statement(`update email_tokens set consumed_at = ${now} where lower(email) = lower(?1)
    and consumed_at is null`, [email]);
}

async function issueOtp(email: string, purpose: Purpose, writes: Statement[]) {
  const [last] = await adminQuery<{ created_at: string; code_hash: string }>(
    `select created_at, code_hash from email_tokens where lower(email) = lower(?1)
     and purpose = ?2 order by created_at desc limit 1`, [email, purpose],
  );
  if (last) {
    const wait = Date.parse(last.created_at) + OTP_COOLDOWN_MS - Date.now();
    if (wait > 0) throw tooMany('A code was just sent. Wait before trying again.', {
      retryAfterSeconds: Math.ceil(wait / 1000),
    });
  }
  let code = createOtpCode();
  while (last?.code_hash === hashSecret(code)) code = createOtpCode();
  await batch([
    guard(`not exists (select 1 from email_tokens where lower(email) = lower(?1) and purpose = ?2
      and created_at > strftime('%Y-%m-%dT%H:%M:%fZ','now',?3))`,
    [email,purpose,`-${OTP_COOLDOWN_SECONDS} seconds`], 'cooldown'),
    ...writes,
    statement(`update email_tokens set consumed_at = ${now}
      where lower(email) = lower(?1) and purpose = ?2 and consumed_at is null`, [email,purpose]),
    statement(`insert into email_tokens (email,purpose,code_hash,expires_at)
      values (?1,?2,?3,strftime('%Y-%m-%dT%H:%M:%fZ','now',?4))`,
    [email,purpose,hashSecret(code),`+${config.otpTtlMinutes} minutes`]),
  ]);
  return { ...otpMail(code, purpose), to: email };
}

async function redeem(request: FastifyRequest, email: string, code: string, password?: string) {
  const purpose = password ? 'password_reset' : 'signup_verify';
  const [token] = await adminQuery<{
    id: string; user_id: string; role: string; code_hash: string; attempts: number; expires_at: string;
  }>(`select t.id, u.id as user_id, u.role, t.code_hash, t.attempts, t.expires_at from email_tokens t
      join app_users u on lower(u.email) = lower(t.email)
      where lower(t.email) = lower(?1) and t.purpose = ?2 and t.consumed_at is null`, [email,purpose]);
  if (!token) throw badRequest('Request a new code to continue', { reason: 'no_code' });
  if ((request.portal && request.portal !== token.role) || (!password && token.role === 'admin')) {
    throw badRequest('Request a new code on the site for your account.');
  }
  if (Date.parse(token.expires_at) <= Date.now()) {
    throw badRequest('That code expired. Request a new one.', { reason: 'expired' });
  }
  if (token.attempts >= OTP_ATTEMPTS) {
    throw tooMany('Too many attempts. Request a new code.', { reason: 'too_many_attempts' });
  }
  if (token.code_hash !== hashSecret(code)) {
    const [count] = await adminQuery<{ attempts: number }>(
      `update email_tokens set attempts = attempts + 1 where id = ?1 and attempts < ?2
        and consumed_at is null and expires_at > ${now} returning attempts`, [token.id, OTP_ATTEMPTS]);
    if (!count) throw tooMany('Too many attempts. Request a new code.', { reason: 'too_many_attempts' });
    throw badRequest('That code is not right. Check your email and try again.', {
      reason: 'wrong_code', attemptsLeft: OTP_ATTEMPTS - count.attempts,
    });
  }
  const userId = token.user_id;
  const { session, insert } = newSession(userId, request);
  const newHash = password ? await hashPassword(password) : null;
  await batch([
    guard(`exists (select 1 from email_tokens t join app_users u on lower(u.email) = lower(t.email)
      where t.id = ?1 and t.code_hash = ?2 and t.attempts < ?3 and t.consumed_at is null
        and t.expires_at > ${now} and u.id = ?4 and u.role = ?5 and (?6 or u.email_verified_at is null))`,
    [token.id,hashSecret(code),OTP_ATTEMPTS,userId,token.role,Boolean(password)], 'invalid_code'),
    statement(`update app_users set email_verified_at = coalesce(email_verified_at,${now}),
      password_hash = coalesce(?2,password_hash) where id = ?1`, [userId,newHash]),
    consumeCodes(email),
    ...(password ? [statement(`update auth_sessions set revoked_at = ${now}
      where user_id = ?1 and revoked_at is null`, [userId])] : []),
    insert,
  ]);
  return { userId, session };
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
  { userId, session }: { userId: string; session: ReturnType<typeof newSession>['session'] },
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
     where u.id = ?1`,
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
    config: { rateLimit: { groupId: 'auth', max: config.appEnv === 'local' ? 60 : 12, timeWindow: '1 minute' } },
  };
  const timing = { expiresInMinutes: config.otpTtlMinutes, resendAfterSeconds: OTP_COOLDOWN_SECONDS };

  app.get('/auth/google', async (request) => ({
    enabled: (request.portal === 'tenant' || request.portal === 'owner') && googleEnabled(),
  }));

  app.post('/auth/google/start', limited, async (request) => startGoogle(request));

  app.get('/auth/google/native', limited, async (request, reply) =>
    reply.header('referrer-policy', 'no-referrer').redirect(nativeGoogleReturn(request)));

  app.post('/auth/google/finish', limited, async (request, reply) => {
    const identity = await finishGoogle(request, parse(googleFinishSchema, request.body));
    const result = await googleAccount(request, identity);
    return sessionResponse(request, reply, result);
  });

  app.post('/auth/signup', limited, async (request) => {
    const input = parse(signUpSchema, request.body);
    if (request.portal && request.portal !== input.role) throw forbidden('Registration is unavailable for this role here.');
    const passwordHash = await hashPassword(input.password);
    const [existing] = await adminQuery<{ id: string; role: string; email_verified_at: string | null }>(
      'select id,role,email_verified_at from app_users where lower(email) = lower(?1)', [input.email]);
    if (existing && (existing.email_verified_at || existing.role !== input.role)) {
      throw conflict('That email already has an account. Sign in instead.');
    }
    const id = existing?.id ?? randomUUID();
    const writes = [
      statement(`insert into app_users (id,email,full_name,role,password_hash) values (?1,?2,?3,?4,?5)
        on conflict(id) do update set full_name = excluded.full_name, password_hash = excluded.password_hash
        where app_users.email_verified_at is null and app_users.role = excluded.role
          and lower(app_users.email) = lower(excluded.email)`,
      [id, input.email, input.fullName, input.role, passwordHash]),
      guard('changes() = 1'),
    ];
    if (input.role === 'owner') writes.push(ownerDraft(id, input.fullName));
    const mail = await issueOtp(input.email, 'signup_verify', writes);
    await sendMail(mail);
    return { ok: true, email: input.email, next: 'verify', ...timing };
  });

  app.post('/auth/otp/request', limited, async (request) => {
    const { email, purpose } = parse(otpRequestSchema, request.body);
    const [user] = await adminQuery<{ id: string; role: string; email_verified_at: string | null }>(
      'select id, email_verified_at, role from app_users where lower(email) = lower(?1)', [email]);
    let mail;
    if (user && (!request.portal || request.portal === user.role) &&
        (purpose === 'password_reset' || (!user.email_verified_at && user.role !== 'admin'))) {
      try {
        mail = await issueOtp(email, purpose, [
          guard(`exists (select 1 from app_users where id = ?1 and role = ?2
            and lower(email) = lower(?3) and email_verified_at is ?4)`,
          [user.id,user.role,email,user.email_verified_at]),
        ]);
      } catch (error) {
        if (purpose !== 'password_reset' || !(error instanceof ApiError) || ![409,429].includes(error.statusCode)) throw error;
      }
    }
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
    const [user] = await adminQuery<{ id: string; role: AuthUser['role']; password_hash: string | null; email_verified_at: string | null }>(
      'select id, role, password_hash, email_verified_at from app_users where lower(email) = lower(?1)', [email]);
      // A missing account should still incur the current password derivation cost.
      if (!user?.password_hash) {
        await hashPassword(password);
        throw unauthorized('Email or password is incorrect');
      }
      if (!(await verifyPassword(password, user.password_hash))) throw unauthorized('Email or password is incorrect');
      if (request.portal && request.portal !== user.role) {
        if (request.nativeApp) throw forbidden('This account belongs to a different app. Check which app you opened.');
        if (request.portal === 'tenant' && user.role === 'owner') {
          throw new ApiError(403, 'This is an owner account. Sign in on the owner site.', 'owner_site');
        }
        throw forbidden('This account cannot sign in here. Use the site for your account.');
      }
      if (!user.email_verified_at) throw unauthorized('Verify your email first. Request a new code.');
    const { session, insert } = newSession(user.id, request);
    const writes = [guard(`exists (select 1 from app_users where id = ?1 and password_hash = ?2
      and role = ?3 and email_verified_at is not null)`, [user.id,user.password_hash,user.role])];
    if (passwordHashNeedsUpgrade(user.password_hash)) {
      writes.push(statement('update app_users set password_hash = ?1 where id = ?2', [await hashPassword(password),user.id]));
    }
    await batch([...writes,insert]);
    return sessionResponse(request, reply, { userId: user.id, session });
  });

  app.post('/auth/recover', limited, async (request, reply) => {
    const { email, code, password } = parse(passwordRecoverySchema, request.body);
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
    await adminQuery('update app_users set full_name = ?1, phone = ?2 where id = ?3', [input.fullName, phone, user.id]);
    return { user: await loadAuthUser(user.id) };
  });

  app.delete('/auth/me/account', limited, async (request, reply) => {
    const user = await requireUser(request);
    const input = parse(accountDeletionSchema, request.body);
    const [account] = await adminQuery<{ password_hash: string | null }>(
      'select password_hash from app_users where id = ?1',
      [user.id],
    );
    if (!account || !(await verifyPassword(input.password, account.password_hash))) {
      throw new ApiError(401, 'Current password did not match.', 'reauthentication_failed');
    }

    const job = randomUUID();
    await batch([
      guard('exists (select 1 from app_users where id = ?1 and password_hash = ?2)', [user.id,account.password_hash]),
      statement(`insert into account_deletion_jobs(id,user_id,file_paths)
        select ?1,?2,json_group_array(storage_path) from (
          select ph.storage_path from property_photos ph join properties p on p.id = ph.property_id where p.owner_id = ?2
          union select storage_path from owner_documents where owner_id = ?2 and storage_path is not null
        )`, [job,user.id]),
      statement('delete from app_users where id = ?1', [user.id]),
    ]);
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
      await adminQuery(`update auth_sessions set revoked_at = ${now} where token_hash = ?1`, [
        hashSecret(token),
      ]);
    }
    return { ok: true };
  });
}
