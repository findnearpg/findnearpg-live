import { existsSync } from 'node:fs';
import path from 'node:path';
import { assertSeparateDatabaseLogins, databaseConfig } from './database-config.js';
import { resolveMailSettings } from './mail-settings.js';

const cloudflareWorker = process.env.FINDNEARPG_WORKER === '1';
const repoRoot = cloudflareWorker ? '/' : path.resolve(import.meta.dirname, '../../..');
// Like the portal server, explicitly hosted processes use only injected settings.
if (!cloudflareWorker && (!process.env.APP_ENV || process.env.APP_ENV === 'local')) {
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
const privilegedDatabaseUrl = cloudflareWorker ? '' : required('DATABASE_URL');
const runtimeDatabaseUrl = process.env.APP_DATABASE_URL ?? (
  appEnv === 'local' ? privilegedDatabaseUrl : ''
);
if (!cloudflareWorker && !runtimeDatabaseUrl) throw new Error('Set APP_DATABASE_URL to a dedicated restricted runtime login');
// Hyperdrive supplies connection strings through separate bindings. The Worker
// startup gate verifies the actual PostgreSQL users and role graph after connect.
if (appEnv !== 'local' && !cloudflareWorker) {
  assertSeparateDatabaseLogins(privilegedDatabaseUrl, runtimeDatabaseUrl);
}

const uploadDirSetting = process.env.UPLOAD_DIR ?? './var/uploads';
if (appEnv !== 'local' && !cloudflareWorker) {
  if (!process.env.UPLOAD_DIR || !path.isAbsolute(process.env.UPLOAD_DIR)) {
    throw new Error('Set UPLOAD_DIR to an absolute mounted storage path outside local development');
  }
  if (process.env.UPLOAD_STORAGE_DURABLE !== 'true') {
    throw new Error('Set UPLOAD_STORAGE_DURABLE=true only after provisioning persistent shared storage');
  }
}
const uploadDir = path.resolve(repoRoot, uploadDirSetting);

export const config = {
  appEnv,
  isProduction: appEnv === 'production',
  trustProxy: cloudflareWorker ? true : process.env.TRUST_PROXY?.split(',')
    .map((item) => item.trim())
    .filter(Boolean),
  database: databaseConfig(
    privilegedDatabaseUrl,
    process.env.SUPABASE_DB_PASSWORD,
    databaseSchema,
    cloudflareWorker,
  ),
  runtimeDatabase: databaseConfig(
    runtimeDatabaseUrl,
    process.env.APP_DATABASE_PASSWORD,
    databaseSchema,
    cloudflareWorker,
  ),
  runtimeDatabaseExplicit: cloudflareWorker || Boolean(process.env.APP_DATABASE_URL),
  authSecret: required('AUTH_SECRET'),
  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() ?? '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() ?? '',
  port: Number(process.env.API_PORT ?? 4000),
  publicApiUrl: process.env.PUBLIC_API_URL ?? (cloudflareWorker ? '' : `http://localhost:${process.env.API_PORT ?? 4000}`),
  uploadDir: cloudflareWorker ? '/findnearpg/r2' : uploadDir,
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  ...resolveMailSettings({
    smtpUrl: process.env.SMTP_URL,
    // A developer may prefill the Gmail address and leave delivery off.
    emailUser: appEnv === 'local' && !process.env.EMAIL_PASSWORD?.trim() ? undefined : process.env.EMAIL_USER,
    emailPassword: process.env.EMAIL_PASSWORD,
    mailFrom: process.env.MAIL_FROM || (cloudflareWorker ? '' : 'FindNearPG <no-reply@findnearpg.example>'),
  }),
  sessionDays: 30,
  otpTtlMinutes: 10,
};

if (config.authSecret.length < 16 || config.authSecret.startsWith('change-me-')) {
  throw new Error('Use a unique AUTH_SECRET of at least 16 characters');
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
    (!smtpReady && (!cloudflareWorker || Boolean(config.smtpUrl))) ||
    ((!cloudflareWorker || smtpReady) && !realMailFrom)
  ) {
    throw new Error('Set Gmail credentials or a valid SMTP_URL and real MAIL_FROM outside local development');
  }
  if ((!config.corsOrigins.length && !cloudflareWorker) || !config.corsOrigins.every(isHttpsOrigin)) {
    throw new Error('Set exact HTTPS origins in CORS_ORIGINS');
  }
  if (
    (!cloudflareWorker && !config.publicApiUrl) ||
    (config.publicApiUrl && !isHttpsOrigin(config.publicApiUrl.replace(/\/+$/, '')))
  ) {
    throw new Error('Use an HTTPS origin for PUBLIC_API_URL');
  }
}
if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
  throw new Error('Invalid API_PORT');
}
