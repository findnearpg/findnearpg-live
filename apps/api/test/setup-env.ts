import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';

// Test-only configuration. The database is the configured Postgres server with
// the database name swapped for an isolated one; everything is reset per run.
// The repo .env is loaded here so `npm test` works without exporting anything.
const repoRoot = path.resolve(import.meta.dirname, '../../..');
for (const file of ['.env', '.env.local']) {
  const candidate = path.join(repoRoot, file);
  if (existsSync(candidate)) process.loadEnvFile(candidate);
}

const testUrl = new URL(process.env.DATABASE_URL!);
testUrl.pathname = '/findnearpg_test';

process.env.APP_ENV = 'local';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? testUrl.toString();
process.env.AUTH_SECRET = process.env.AUTH_SECRET ?? randomBytes(32).toString('hex');
process.env.UPLOAD_DIR = './var/test-uploads';
process.env.CORS_ORIGINS = 'http://localhost:3000';
