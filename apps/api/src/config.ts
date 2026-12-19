import { existsSync } from 'node:fs';
import path from 'node:path';
import { assertSeparateDatabaseLogins, databaseConfig, isLocalDatabase, postgresUrl } from './database-config.js';
import { resolveMailSettings } from './mail-settings.js';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
// Like the portal server, explicitly hosted processes use only injected settings.
if (!process.env.APP_ENV || process.env.APP_ENV === 'local') {
  for (const file of ['.env.local', '.env']) {
    const candidate = path.join(repoRoot, file);
    if (existsSync(candidate)) process.loadEnvFile(candidate);
  }
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

const appEnv = required('APP_ENV') as 'local' | 'staging' | 'production';
if (!['local', 'staging', 'production'].includes(appEnv)) {
  throw new Error(`APP_ENV must be local, staging or production (received ${appEnv})`);
}

const databaseSchema = process.env.DATABASE_SCHEMA;
const privilegedDatabaseUrl = required('DATABASE_URL');
const runtimeDatabaseUrl = process.env.APP_DATABASE_URL ?? (
  appEnv === 'local' ? privilegedDatabaseUrl : ''
);
if (!runtimeDatabaseUrl) throw new Error('Set APP_DATABASE_URL to a dedicated restricted runtime login');
const loopback = isLocalDatabase(privilegedDatabaseUrl) && isLocalDatabase(runtimeDatabaseUrl);
if (appEnv !== 'local' || !loopback) {
  assertSeparateDatabaseLogins(privilegedDatabaseUrl, runtimeDatabaseUrl);
}
const localSupabase = appEnv === 'local' && !loopback;
if (localSupabase) {
  const ref = process.env.LOCAL_SUPABASE_PROJECT_REF ?? '';
  const matchesTarget = [privilegedDatabaseUrl, runtimeDatabaseUrl].every(raw => {
    const url = postgresUrl(raw);
    return url.hostname === `db.${ref}.supabase.co` && url.pathname === '/postgres';
  });
  if (!/^[a-z]{20}$/.test(ref) || !matchesTarget || !process.env.LOCAL_UPLOAD_DIR ||
      process.env.E2E_DISPOSABLE || process.env.API_DEBUG || process.env.TRUST_PROXY ||
      (process.env.API_HOST ?? '127.0.0.1') !== '127.0.0.1') {
    throw new Error('Local diagnostics require loopback databases. Check the isolated Supabase preview settings.');
  }
}

export const config = {
  appEnv,
  localDiagnostics: appEnv === 'local' && loopback,
  isProduction: appEnv === 'production',
  trustProxy: process.env.TRUST_PROXY?.split(',')
    .map((item) => item.trim())
    .filter(Boolean),
  database: databaseConfig(privilegedDatabaseUrl, databaseSchema, appEnv !== 'local'),
  runtimeDatabase: databaseConfig(runtimeDatabaseUrl, databaseSchema, appEnv !== 'local'),
  runtimeDatabaseExplicit: Boolean(process.env.APP_DATABASE_URL),
  authSecret: required('AUTH_SECRET'),
  adminGoogleEmail: process.env.ADMIN_GOOGLE_EMAIL?.trim().toLowerCase() || 'findnearpg@gmail.com',
  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() ?? '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() ?? '',
  port: Number(process.env.API_PORT ?? 4000),
  publicApiUrl: process.env.PUBLIC_API_URL ?? `http://localhost:${process.env.API_PORT ?? 4000}`,
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  ...resolveMailSettings({
    smtpUrl: process.env.SMTP_URL,
    // A developer may prefill the Gmail address and leave delivery off.
    emailUser: appEnv === 'local' && !process.env.EMAIL_PASSWORD?.trim() ? undefined : process.env.EMAIL_USER,
    emailPassword: process.env.EMAIL_PASSWORD,
    mailFrom: process.env.MAIL_FROM || 'FindNearPG <no-reply@findnearpg.example>',
  }),
  sessionDays: 30,
  otpTtlMinutes: 10,
};

if (config.authSecret.length < 16 || config.authSecret.startsWith('change-me-')) {
  throw new Error('Use a unique AUTH_SECRET of at least 16 characters');
}
if (localSupabase && (!config.smtpUrl || config.authSecret.length < 32 || /change-me/i.test(config.authSecret))) {
  throw new Error('A Supabase preview requires real SMTP and an independent, strong AUTH_SECRET');
}
if (appEnv !== 'local') {
  if (config.authSecret.length < 32 || /change-me/i.test(config.authSecret)) {
    throw new Error('Set a random AUTH_SECRET of at least 32 characters');
  }
  const isHttpsOrigin = (value: string) => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.origin === value && !url.hostname.includes('*');
    } catch {
      return false;
    }
  };
  let smtpReady = false;
  try {
    const url = new URL(config.smtpUrl);
    smtpReady = ['smtps:', 'smtp:'].includes(url.protocol) && Boolean(url.hostname);
  } catch {
    // Avoid logging a URL that might contain credentials.
  }
  const realMailFrom = /[^\s<>]+@[^\s<>]+\.[^\s<>]+/.test(config.mailFrom) &&
    !config.mailFrom.includes('.example');
  if (
    !smtpReady || !realMailFrom
  ) {
    throw new Error('Set Gmail credentials or a valid SMTP_URL and real MAIL_FROM outside local development');
  }
  if (!config.corsOrigins.length || !config.corsOrigins.every(isHttpsOrigin)) {
    throw new Error('Set exact HTTPS origins in CORS_ORIGINS');
  }
  if (
    !config.publicApiUrl ||
    (config.publicApiUrl && !isHttpsOrigin(config.publicApiUrl.replace(/\/+$/, '')))
  ) {
    throw new Error('Use an HTTPS origin for PUBLIC_API_URL');
  }
}
if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
  throw new Error('Invalid API_PORT');
}
