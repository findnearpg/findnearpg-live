import { existsSync } from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
for (const file of ['.env', '.env.local']) {
  const candidate = path.join(repoRoot, file);
  if (existsSync(candidate)) process.loadEnvFile(candidate);
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

const appEnv = (process.env.APP_ENV ?? 'local') as 'local' | 'staging' | 'production';
if (!['local', 'staging', 'production'].includes(appEnv)) {
  throw new Error(`APP_ENV must be local, staging or production (received ${appEnv})`);
}

const uploadDir = path.resolve(repoRoot, process.env.UPLOAD_DIR ?? './var/uploads');

export const config = {
  appEnv,
  isProduction: appEnv === 'production',
  demoDataEnabled: appEnv !== 'production',
  databaseUrl: required('DATABASE_URL'),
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

if (config.authSecret.length < 16) {
  throw new Error('AUTH_SECRET must be at least 16 characters');
}
if (config.isProduction && !config.smtpUrl) {
  throw new Error('SMTP_URL is required in production so OTP emails can be delivered');
}
