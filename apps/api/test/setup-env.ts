import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';

// Never derive a reset target from a hosted database.
const repoRoot = path.resolve(import.meta.dirname, '../../..');
for (const file of ['.env.local', '.env']) {
  const candidate = path.join(repoRoot, file);
  if (existsSync(candidate)) process.loadEnvFile(candidate);
}

function testConnection(value: string | undefined) {
  if (!value || !URL.canParse(value)) throw new Error('Set TEST_DATABASE_URL and TEST_APP_DATABASE_URL');
  const url = new URL(value);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.username ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
      url.pathname !== '/findnearpg_test' || url.search || url.hash) {
    throw new Error('Tests require loopback findnearpg_test URLs without connection overrides');
  }
  return url;
}
const testUrl = testConnection(process.env.TEST_DATABASE_URL);
const runtimeUrl = testConnection(process.env.TEST_APP_DATABASE_URL);
if (testUrl.host !== runtimeUrl.host || testUrl.username === runtimeUrl.username) {
  throw new Error('Test logins must be distinct and use the same loopback host and port');
}

process.env.APP_ENV = 'local';
process.env.PORT = '3000';
process.env.SMTP_URL = '';
process.env.EMAIL_USER = '';
process.env.EMAIL_PASSWORD = '';
process.env.MAIL_FROM = 'FindNearPG <test@example.test>';
process.env.GOOGLE_CLIENT_ID = '';
process.env.GOOGLE_CLIENT_SECRET = '';
delete process.env.PUSH_DEVICE_DIR;
process.env.DATABASE_URL = testUrl.toString();
process.env.APP_DATABASE_URL = runtimeUrl.toString();
delete process.env.APP_DATABASE_PASSWORD;
process.env.DATABASE_SCHEMA = 'findnearpg';
delete process.env.SUPABASE_DB_PASSWORD;
process.env.AUTH_SECRET = randomBytes(32).toString('hex');
process.env.UPLOAD_DIR = './var/test-uploads';
process.env.CORS_ORIGINS = 'http://localhost:3000';
