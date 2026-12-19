import { createHash, randomUUID } from 'node:crypto';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import { config } from '../src/config.js';
import { adminQuery, closePool, withUser } from '../src/db.js';
import { adminGoogleChallenge, verifyAdminGoogleChallenge } from '../src/google-auth.js';
import { createNodePhotoServices } from '../src/node-image-processing.js';
import { TestPhotoStorage } from './support/photo-storage.js';
import { resetTestDatabase } from './reset-db.js';

const app = buildApp(createNodePhotoServices(new TestPhotoStorage()));
const owner = { host: 'owner.localhost:3000', origin: 'http://owner.localhost:3000', 'x-findnearpg-client': 'web' };
const renter = { ...owner, host: 'localhost:3000', origin: 'http://localhost:3000' };
const admin = { ...owner, host: 'admin.localhost:3000', origin: 'http://admin.localhost:3000' };
const native = { 'x-findnearpg-client': 'app-owner' };
const clientId = '123-test.apps.googleusercontent.com';
const codes = new Map<string, { token: string; challenge: string; redirect: string }>();
const keys = await generateKeyPair('RS256');
let exchanges = 0;

beforeAll(async () => {
  await resetTestDatabase();
  config.googleClientId = clientId;
  config.googleClientSecret = randomUUID();
  await app.ready();
  const publicKey = { ...await exportJWK(keys.publicKey), kid: 'test-key', alg: 'RS256' };
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (String(url) === 'https://www.googleapis.com/oauth2/v3/certs') return Response.json({ keys: [publicKey] });
    if (String(url) !== 'https://oauth2.googleapis.com/token' || !(init.body instanceof URLSearchParams)) {
      throw new Error('Unexpected provider request');
    }
    exchanges++;
    const code = init.body.get('code')!;
    const entry = codes.get(code);
    codes.delete(code);
    if (!entry || entry.redirect !== init.body.get('redirect_uri') ||
        createHash('sha256').update(init.body.get('code_verifier')!).digest('base64url') !== entry.challenge ||
        init.body.get('client_secret') !== config.googleClientSecret || init.body.get('client_id') !== clientId) {
      return Response.json({ error: 'invalid_grant' }, { status: 400 });
    }
    return Response.json({ id_token: entry.token });
  });
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await app.close();
  await closePool();
});

type Headers = Record<string, string>;
const post = (path: string, headers: Headers, payload?: Record<string, string>) =>
  app.inject({ method: 'POST', url: '/api/auth/' + path, headers, payload });
const start = (headers: Headers) => post('google/start', headers);
const finish = (headers: Headers, payload: Record<string, string>) => post('google/finish', headers, payload);

async function authorize(headers: Headers, claims: Record<string, unknown> = {}) {
  const response = await start(headers);
  expect(response.statusCode).toBe(200);
  expect(response.headers['cache-control']).toBe('no-store');
  const { url, verifier, state } = response.json<{ url: string; verifier: string; state: string }>();
  const target = new URL(url);
  expect(target.origin).toBe('https://accounts.google.com');
  expect(url).not.toContain(verifier);
  expect(url).not.toContain(config.googleClientSecret);
  const params = target.searchParams;
  expect(params.get('state')).toBe(state);
  expect(params.get('code_challenge_method')).toBe('S256');
  const code = randomUUID();
  const token = await new SignJWT({
    iss: 'https://accounts.google.com', sub: 'test-subject', aud: clientId, nonce: params.get('nonce'),
    email: 'google-owner@example.test', email_verified: true, hd: 'example.test', name: 'Google Owner',
    exp: Math.floor(Date.now() / 1000) + 300, ...claims,
  }).setIssuedAt().setProtectedHeader({ alg: 'RS256', kid: 'test-key' }).sign(keys.privateKey);
  codes.set(code, { token, redirect: params.get('redirect_uri')!, challenge: params.get('code_challenge')! });
  return { code, verifier, state };
}

it('allows the admin portal to begin Google sign-in while rejecting unscoped clients and foreign origins', async () => {
  expect((await start(admin)).statusCode).toBe(200);
  expect((await start({})).statusCode).toBe(403);
  expect((await start({ ...owner, origin: renter.origin })).statusCode).toBe(403);
  config.googleClientId = '';
  try {
    expect((await app.inject({ url: '/api/auth/google', headers: owner })).json()).toEqual({ enabled: false });
    expect((await start(owner)).statusCode).toBe(503);
  } finally {
    config.googleClientId = clientId;
  }
});

it('issues a short-lived Google challenge before administrator password sign-in or recovery', async () => {
  const email = 'findnearpg@gmail.com';
  const password = 'AdminStepUp!2026';
  await adminQuery(`insert into app_users(email, full_name, role, password_hash, email_verified_at)
    values ($1, 'FindNearPG Administrator', 'admin', $2, now())`, [email, await hashPassword(password)]);

  const response = await finish(admin, await authorize(admin, { sub: 'admin-google', email, hd: undefined }));
  expect(response.statusCode).toBe(200);
  const stepUp = response.json<{ stepUpRequired: boolean; email: string; challenge: string }>();
  expect(stepUp).toMatchObject({ stepUpRequired: true, email });
  expect(response.headers['set-cookie']).toBeUndefined();
  expect(verifyAdminGoogleChallenge(stepUp.challenge, email)).toBe(true);
  expect(verifyAdminGoogleChallenge(stepUp.challenge, 'other@example.com')).toBe(false);
  expect(verifyAdminGoogleChallenge(stepUp.challenge + 'x', email)).toBe(false);
  expect(verifyAdminGoogleChallenge(stepUp.challenge + '.', email)).toBe(false);
  expect(verifyAdminGoogleChallenge(stepUp.challenge.slice(0, -1) + '€', email)).toBe(false);
  expect((await post('signin', {}, { email, password, googleChallenge: stepUp.challenge })).statusCode).toBe(403);
  expect((await post('recover', {}, { email, code: '123456', password })).statusCode).toBe(400);
  expect((await post('otp/request', {}, { email, purpose: 'password_reset' })).statusCode).toBe(200);
  expect(await adminQuery('select 1 from email_tokens where email=$1', [email])).toHaveLength(0);

  const signIn = (googleChallenge?: string) => post('signin', admin, {
    email, password, ...(googleChallenge ? { googleChallenge } : {}),
  });
  expect((await signIn()).statusCode).toBe(401);
  expect((await post('recover', admin, { email, code: '123456', password })).statusCode).toBe(401);
  const accepted = await signIn(stepUp.challenge);
  expect(accepted.statusCode).toBe(200);
  expect(accepted.json()).toMatchObject({ user: { email, role: 'admin' } });
  expect(accepted.headers['set-cookie']).toMatch(/^fnpg_admin=/);
});

it('expires administrator Google challenges after ten minutes', () => {
  const email = 'findnearpg@gmail.com';
  const issuedAt = Date.now();
  const challenge = adminGoogleChallenge(email);
  const clock = vi.spyOn(Date, 'now').mockReturnValue(issuedAt + 600_001);
  try {
    expect(verifyAdminGoogleChallenge(challenge, email)).toBe(false);
  } finally {
    clock.mockRestore();
  }
});

it('shares one localhost web callback while binding the portal hint to the signed state', async () => {
  const count = exchanges;
  for (const [headers, suffix] of [[renter, ''], [owner, '.owner'], [admin, '.admin']] as const) {
    const input = await authorize(headers);
    expect(codes.get(input.code)?.redirect).toBe('http://localhost:3000/auth/sign-in');
    const base = input.state.split('.').slice(0, 2).join('.');
    expect(input.state).toBe(base + suffix);
    if (suffix) {
      expect((await finish(renter, { ...input, state: base })).statusCode).toBe(401);
      const other = headers === owner ? admin : owner;
      expect((await finish(other, { ...input, state: base + (other === admin ? '.admin' : '.owner') })).statusCode).toBe(401);
    }
  }
  expect(exchanges).toBe(count);
});

it('binds the code to the right portal, channel and verifier before contacting Google', async () => {
  const input = await authorize(owner);
  const count = exchanges;
  expect((await finish(renter, input)).statusCode).toBe(401);
  expect((await finish(native, input)).statusCode).toBe(401);
  expect((await finish(owner, { ...input, verifier: 'a'.repeat(43) })).statusCode).toBe(401);
  expect((await finish(owner, { ...input, role: 'admin' })).statusCode).toBe(400);
  expect(exchanges).toBe(count);
});

it.each([
  { aud: 'wrong' }, { iss: 'https://invalid.test' }, { exp: 1 }, { nonce: 'wrong' },
  { email_verified: false }, { hd: undefined }, { azp: 'other-client' },
])('rejects invalid identity claim %j without creating a session', async (claims) => {
  const before = await adminQuery('select id from app_users order by id');
  const sessions = await adminQuery('select id from auth_sessions order by id');
  const response = await finish(owner, await authorize(owner, claims));
  expect([401, 403]).toContain(response.statusCode);
  expect(response.headers['set-cookie']).toBeUndefined();
  expect(await adminQuery('select id from app_users order by id')).toEqual(before);
  expect(await adminQuery('select id from auth_sessions order by id')).toEqual(sessions);
});

it('rejects a changed signature and never grants a session using a client-supplied ID token', async () => {
  const input = await authorize(renter);
  const entry = codes.get(input.code)!;
  const signedPart = entry.token.slice(0, entry.token.lastIndexOf('.') + 1);
  entry.token = signedPart + 'A'.repeat(342);
  const response = await finish(renter, input);
  expect(response.statusCode).toBe(401);
  expect(response.headers['set-cookie']).toBeUndefined();
  expect(response.body).not.toContain(entry.token);
  expect((await finish(renter, { ...input, id_token: entry.token })).statusCode).toBe(400);
});

it('creates a verified Gmail renter without sending an email code or giving owner privileges', async () => {
  const identity = { sub: 'gmail-test', email: 'renter-signin-test@gmail.com', hd: undefined };
  const response = await finish(renter, await authorize(renter, identity));
  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ user: { emailVerified: true, role: 'tenant', ownerStatus: null } });
  expect(response.headers['set-cookie']).toMatch(/^fnpg_tenant=/);
  expect(await adminQuery('select 1 from email_tokens where email = $1', [identity.email])).toHaveLength(0);
});

it('resolves a pending signup without retaining the untrusted password or email code', async () => {
  const email = 'google-owner@example.test';
  const password = randomUUID();
  expect((await post('signup', owner, { email, password, fullName: 'Unverified', role: 'owner' })).statusCode).toBe(200);
  const input = await authorize(owner);
  const response = await finish(owner, input);
  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ token: 'cookie', user: { role: 'owner', ownerStatus: 'draft', emailVerified: true } });
  expect(response.headers['set-cookie']).toMatch(/^fnpg_owner=.*HttpOnly; SameSite=Strict/);
  expect(response.body).not.toContain('test-subject');
  expect((await post('signin', owner, { email, password })).statusCode).toBe(401);
  expect(await adminQuery('select 1 from email_tokens where consumed_at is null')).toHaveLength(0);
  expect((await finish(owner, input)).statusCode).toBe(401);
  await expect(withUser({ userId: null, role: 'anon' }, client =>
    client.query('select google_subject from app_users limit 0'))).rejects.toMatchObject({ code: '42501' });
});

it('uses the same owner in the installed app, with a distinct bearer session and a fixed callback', async () => {
  const input = await authorize(native);
  expect(codes.get(input.code)?.redirect).toBe('http://owner.localhost:3000/api/auth/google/native');
  const redirect = await app.inject({ url: '/api/auth/google/native', headers: { host: owner.host },
    query: { code: input.code, state: input.state, next: 'https://invalid.test' } });
  expect(redirect.headers.location).toBe('findnearpg-owner://google-auth?state=' + input.state + '&code=' + input.code);
  const result = await finish(native, input);
  expect(result.statusCode).toBe(200);
  expect(result.headers['set-cookie']).toBeUndefined();
  expect(result.json().token).toMatch(/^[\w-]{43}$/);
  expect(await adminQuery("select id from app_users where google_subject = 'test-subject'")).toHaveLength(1);
  expect((await finish(renter, await authorize(renter))).statusCode).toBe(403);
  expect((await finish(owner, await authorize(owner, { sub: 'other' }))).statusCode).toBe(403);
  expect((await finish(owner, await authorize(owner, { email: 'other@example.test' }))).statusCode).toBe(403);
});

it('preserves verified renter credentials, profile and role when linking an authoritative Google email', async () => {
  const email = 'renter-google@example.test';
  await adminQuery(`insert into app_users(email, full_name, role, password_hash, email_verified_at)
    values ($1, 'Existing Renter', 'tenant', 'previous', now())`, [email]);
  const response = await finish(renter, await authorize(renter, { email, sub: 'renter-test' }));
  expect(response.json()).toMatchObject({ token: 'cookie', user: { role: 'tenant', fullName: 'Existing Renter' } });
  expect(await adminQuery('select password_hash, google_subject from app_users where email = $1', [email]))
    .toEqual([{ password_hash: 'previous', google_subject: 'renter-test' }]);
});
