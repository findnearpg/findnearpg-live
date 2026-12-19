import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import { z } from 'zod';
import { emailSchema } from '@findnearpg/shared';
import { config } from './config.js';
import { ApiError, badRequest, forbidden, unauthorized } from './errors.js';
import { portalOrigin } from './web-portal.js';
import { signAdminChallenge } from './admin-challenge.js';

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), {
  timeoutDuration: 5000,
});
const stateSchema = z.string().regex(/^\d{13}\.[A-Za-z0-9_-]{43}$/);
const webStateSchema = z.string().regex(/^\d{13}\.[A-Za-z0-9_-]{43}(?:\.(?:owner|admin|loopback))?$/);
const codeSchema = z.string().min(1).max(2048).regex(/^[\x21-\x7e]+$/);
export const googleFinishSchema = z.object({
  code: codeSchema,
  state: webStateSchema,
  verifier: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
}).strict();

const identitySchema = z.object({
  sub: z.string().min(1).max(255),
  email: emailSchema,
  email_verified: z.literal(true),
  hd: z.string().min(1).optional(),
  name: z.string().trim().max(256).optional(),
});

export function googleEnabled() {
  return /^[\w-]+\.apps\.googleusercontent\.com$/.test(config.googleClientId) && Boolean(config.googleClientSecret);
}

function settings(request: FastifyRequest) {
  const role = request.portal;
  const origin = portalOrigin(request);
  if (!origin || !role) throw forbidden('Google sign-in is unavailable here.');
  if (!googleEnabled()) throw new ApiError(503, 'Use email to sign in for now.', 'google_disabled');
  const localWeb = config.appEnv === 'local' && !request.nativeApp;
  const callback = new URL(request.nativeApp ? '/api/auth/google/native' : '/auth/sign-in', origin);
  // Google accepts localhost but rejects its subdomains. Keep the initiating
  // origin bound to the state even when several sites share a callback.
  const relay = localWeb && callback.hostname !== 'localhost'
    ? (role === 'tenant' ? 'loopback' : role) : null;
  if (localWeb) callback.hostname = 'localhost';
  return { role, redirect: callback.href, relay, origin };
}

function digest(value: string) {
  return createHash('sha256').update(value).digest('base64url');
}

// Bind Google's single-use authorization code to the initiating app/tab and portal.
// The verifier stays out of the browser redirect and is required again at exchange.
function makeState(issued: number, verifier: string, { redirect, relay, origin }: ReturnType<typeof settings>) {
  const binding = ['google', config.googleClientId, redirect, issued, verifier];
  if (relay) binding.push(origin, relay);
  const tag = createHmac('sha256', config.authSecret)
    .update(JSON.stringify(binding)).digest('base64url');
  return issued + '.' + tag + (relay ? '.' + relay : '');
}

export function startGoogle(request: FastifyRequest) {
  const flow = settings(request);
  const verifier = randomBytes(32).toString('base64url');
  const state = makeState(Date.now(), verifier, flow);
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: config.googleClientId, redirect_uri: flow.redirect, response_type: 'code',
    scope: 'openid email profile', prompt: 'select_account', state,
    nonce: digest('nonce:' + verifier), code_challenge: digest(verifier), code_challenge_method: 'S256',
  }).toString();
  return { url: url.href, state, verifier };
}

export function nativeGoogleReturn(request: FastifyRequest) {
  const { role } = settings(request);
  const result = z.object({
    state: stateSchema, code: codeSchema.optional(), error: z.string().optional(),
  }).safeParse(request.query);
  if (request.nativeApp || !result.success) throw badRequest('Restart Google sign-in in the app.');
  const { state, code, error } = result.data;
  const params = new URLSearchParams({ state });
  if (code && !error) params.set('code', code);
  else params.set('error', 'cancelled');
  return (role === 'owner' ? 'findnearpg-owner' : 'findnearpg') + '://google-auth?' + params.toString();
}

export async function finishGoogle(request: FastifyRequest, input: z.infer<typeof googleFinishSchema>) {
  const flow = settings(request);
  const { role, redirect } = flow;
  const { code, verifier, state } = input;
  const issued = Number(state.split('.')[0]);
  const age = Date.now() - issued;
  const expected = makeState(issued, verifier, flow);
  if (age < 0 || age > 600_000 || expected.length !== state.length ||
      !timingSafeEqual(Buffer.from(expected), Buffer.from(state))) {
    throw unauthorized('Google sign-in expired. Start again.');
  }
  try {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
      body: new URLSearchParams({
        code, client_id: config.googleClientId, client_secret: config.googleClientSecret,
        grant_type: 'authorization_code', redirect_uri: redirect, code_verifier: verifier,
      }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 400) throw unauthorized('Google sign-in expired. Start again.');
      throw new Error('Google unavailable');
    }
    const { id_token } = z.object({ id_token: z.string().max(16384) }).parse(await response.json());
    const { payload } = await jwtVerify(id_token, googleKeys, {
      algorithms: ['RS256'], audience: config.googleClientId, issuer: ['https://accounts.google.com', 'accounts.google.com'],
      requiredClaims: ['exp', 'iat', 'sub', 'nonce'], maxTokenAge: '10m', clockTolerance: 15,
    });
    if (payload.nonce !== digest('nonce:' + verifier) || payload.aud !== config.googleClientId ||
        (payload.azp !== undefined && payload.azp !== config.googleClientId)) {
      throw unauthorized('Google could not confirm this sign-in. Start again.');
    }
    const parsed = identitySchema.safeParse(payload);
    if (!parsed.success || (!parsed.data.email.endsWith('@gmail.com') && !parsed.data.hd)) {
      throw forbidden('Use a verified Gmail or Google Workspace account, or sign in with email.');
    }
    const { sub, email, name } = parsed.data;
    if (role === 'admin' && email.toLowerCase() !== config.adminGoogleEmail) {
      throw forbidden('Use the authorized administrator Google account.');
    }
    return { role, sub, email: email.toLowerCase(), fullName: (name || email.split('@')[0]!).slice(0, 80) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof errors.JWTClaimValidationFailed || error instanceof errors.JWTExpired ||
        error instanceof errors.JWSSignatureVerificationFailed || error instanceof errors.JOSEAlgNotAllowed) {
      throw unauthorized('Google could not confirm this sign-in. Start again.');
    }
    // Provider responses and library exceptions may contain credentials or claims.
    throw new ApiError(503, 'Google sign-in could not be completed. Try again or use email.', 'google_unavailable');
  }
}

export function adminGoogleChallenge(email: string) {
  return signAdminChallenge(email, config.authSecret);
}

export function verifyAdminGoogleChallenge(token: unknown, email: string) {
  if (typeof token !== 'string' || token.length > 512) return false;
  if (!/^[\w-]+\.[\w-]{43}$/.test(token)) return false;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return false;
  const expected = createHmac('sha256', config.authSecret).update('admin-google:' + payload).digest('base64url');
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return false;
  try {
    const value = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { email?: string; issued?: number };
    const age = Date.now() - Number(value.issued);
    return value.email === email && Number.isFinite(age) && age >= 0 && age <= 600_000;
  } catch { return false; }
}
