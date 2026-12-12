import { createRequire } from 'node:module';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mobile = createRequire(import.meta.url)('../../mobile/app.config.js');
afterEach(() => vi.unstubAllEnvs());

describe('release configuration', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('APP_ENV', 'production');
    vi.stubEnv('DATABASE_URL', 'postgresql://postgres@db.example.supabase.co:5432/postgres');
    vi.stubEnv('APP_DATABASE_URL', 'postgresql://findnearpg_app@db.example.supabase.co:5432/postgres');
    vi.stubEnv('SUPABASE_DB_PASSWORD', 'test-only-owner-password');
    vi.stubEnv('APP_DATABASE_PASSWORD', 'test-only-runtime-password');
    vi.stubEnv('DATABASE_SCHEMA', 'findnearpg');
    vi.stubEnv('AUTH_SECRET', randomBytes(32).toString('hex'));
    vi.stubEnv('SMTP_URL', 'smtps://smtp.test');
    vi.stubEnv('MAIL_FROM', 'qa@site.test');
    vi.stubEnv('CORS_ORIGINS', 'https://site.test');
    vi.stubEnv('PUBLIC_API_URL', 'https://api.site.test');
    vi.stubEnv('UPLOAD_DIR', path.resolve('findnearpg-staging-uploads'));
    vi.stubEnv('UPLOAD_STORAGE_DURABLE', 'true');
    vi.stubEnv('EAS_BUILD_PROFILE', 'production');
    vi.stubEnv('EXPO_PUBLIC_APP_ENV', 'production');
    vi.stubEnv('EXPO_PUBLIC_API_URL', 'https://api.site.test');
  });

  it.each([
    ['AUTH_SECRET', 'too-short'],
    ['CORS_ORIGINS', 'https://*.site.test'],
    ['PUBLIC_API_URL', 'http://localhost:4000'],
    ['SMTP_URL', ''],
    ['MAIL_FROM', 'invalid'],
  ])('rejects unsafe %s before opening a connection', async (key, value) => {
    vi.stubEnv(key, value);
    await expect(import('../src/config.js')).rejects.toThrow();
  });

  it('allows explicit HTTPS origins and server-only mail settings', async () => {
    const { config } = await import('../src/config.js');
    expect(config.isProduction).toBe(true);
    const app = mobile({
      config: { name: 'FindNearPG', android: { blockedPermissions: ['android.permission.CAMERA'] } },
    });
    expect(app.name).toBe('FindNearPG');
    expect(app.android.blockedPermissions).toEqual(
      expect.arrayContaining([
        'android.permission.CAMERA',
        'android.permission.USE_BIOMETRIC',
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.ACCESS_LOCAL_NETWORK',
        'android.permission.USE_FINGERPRINT',
        'android.permission.VIBRATE',
      ]),
    );
  });

  it.each(['', 'http://10.0.2.2:4000', 'https://localhost', 'https://api.site.test/api'])(
    'refuses an invalid mobile release endpoint "%s"',
    (value) => {
      vi.stubEnv('EXPO_PUBLIC_API_URL', value);
      expect(() => mobile({ config: {} })).toThrow('EXPO_PUBLIC_API_URL');
    },
  );

  it('rejects the local inbox in internal distribution', () => {
    vi.stubEnv('EAS_BUILD_PROFILE', 'preview');
    vi.stubEnv('EXPO_PUBLIC_APP_ENV', 'local');
    expect(() => mobile({ config: {} })).toThrow('inbox');
  });
});
