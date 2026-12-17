import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

process.env.LOCAL_D1_FILE = ':memory:';
process.env.APP_ENV = 'local';
process.env.PORT = '3000';
process.env.SMTP_URL = '';
process.env.EMAIL_USER = '';
process.env.EMAIL_PASSWORD = '';
process.env.MAIL_FROM = 'FindNearPG <test@example.test>';
process.env.GOOGLE_CLIENT_ID = '';
process.env.GOOGLE_CLIENT_SECRET = '';
delete process.env.PUSH_DEVICE_DIR;
process.env.AUTH_SECRET = randomBytes(32).toString('hex');
process.env.UPLOAD_DIR = mkdtempSync(path.join(tmpdir(), 'findnearpg-test-'));
process.env.CORS_ORIGINS = 'http://localhost:3000';
