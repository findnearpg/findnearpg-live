import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !/^(DATABASE_|APP_DATABASE_|AUTH_SECRET$|GOOGLE_CLIENT_|SMTP_|EMAIL_|MAIL_FROM$|SUPABASE_|CLOUDFLARE_|SECURITY_|PG[A-Z]|TEST_DATABASE_|TEST_APP_DATABASE_|LOCAL_POSTGRES_DIR$)/i.test(key)));
Object.assign(env, { EXPO_NO_DOTENV: '1', EXPO_PUBLIC_APP_ENV: 'production', EXPO_PUBLIC_API_URL: '' });
const result = spawnSync(process.execPath, [require.resolve('expo/bin/cli'),
  'export', '--platform', 'web', '--max-workers', '2', '--output-dir', 'dist'], {
  cwd: fileURLToPath(new URL('../apps/mobile/', import.meta.url)),
  env, stdio: 'inherit', windowsHide: true,
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
await import('./web-meta.mjs');
