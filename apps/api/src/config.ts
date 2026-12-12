import { existsSync } from 'node:fs';
import path from 'node:path';
import { assertSeparateDatabaseLogins, databaseConfig } from './database-config.js';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
for (const file of ['.env.local', '.env']) {
  const candidate = path.join(repoRoot, file);
  if (existsSync(candidate)) process.loadEnvFile(candidate);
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
if (appEnv !== 'local') {
  assertSeparateDatabaseLogins(privilegedDatabaseUrl, runtimeDatabaseUrl);
}

const uploadDirSetting = process.env.UPLOAD_DIR ?? './var/uploads';
if (appEnv !== 'local') {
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
  trustProxy: process.env.TRUST_PROXY?.split(',')
    .map((item) => item.trim())
    .filter(Boolean),
  database: databaseConfig(
    privilegedDatabaseUrl,
    process.env.SUPABASE_DB_PASSWORD,
    databaseSchema,
  ),
  runtimeDatabase: databaseConfig(
    runtimeDatabaseUrl,
    process.env.APP_DATABASE_PASSWORD,
    databaseSchema,
  ),
  runtimeDatabaseExplicit: Boolean(process.env.APP_DATABASE_URL),
  authSecret: required('AUTH_SECRET'),
  port: Number(process.env.API_PORT ?? 4000),
  publicApiUrl: process.env.PUBLIC_API_URL ?? `http://localhost:${process.env.API_PORT ?? 4000}`,
  uploadDir,
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  mailFrom: process.env.MAIL_FROM ?? 'FindNearPG <no-reply@findnearpg.example>',
  smtpUrl: process.env.SMTP_URL ?? '',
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
  if (
    !smtpReady ||
    !/[^\s<>]+@[^\s<>]+\.[^\s<>]+/.test(config.mailFrom) ||
    config.mailFrom.includes('.example')
  ) {
    throw new Error('Set SMTP_URL and a real MAIL_FROM outside local development');
  }
  if (!config.corsOrigins.length || !config.corsOrigins.every(isHttpsOrigin)) {
    throw new Error('Set exact HTTPS origins in CORS_ORIGINS');
  }
  if (!isHttpsOrigin(required('PUBLIC_API_URL').replace(/\/+$/, ''))) {
    throw new Error('Use an HTTPS origin for PUBLIC_API_URL');
  }
}
if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
  throw new Error('Invalid API_PORT');
}
