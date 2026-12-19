import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mobile = createRequire(import.meta.url)('../../mobile/app.config.js');
afterEach(() => vi.unstubAllEnvs());

describe('release configuration', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('APP_ENV', 'production');
    vi.stubEnv('DATABASE_URL', 'postgresql://postgres@db.example.test:5432/findnearpg?sslmode=verify-full');
    vi.stubEnv('APP_DATABASE_URL', 'postgresql://findnearpg_app@db.example.test:5432/findnearpg?sslmode=verify-full');
    vi.stubEnv('DATABASE_SCHEMA', 'findnearpg');
    vi.stubEnv('AUTH_SECRET', randomBytes(32).toString('hex'));
    vi.stubEnv('SMTP_URL', 'smtps://smtp.test');
    vi.stubEnv('MAIL_FROM', 'qa@site.test');
    vi.stubEnv('CORS_ORIGINS', 'https://site.test');
    vi.stubEnv('PUBLIC_API_URL', 'https://api.site.test');
    vi.stubEnv('EAS_BUILD_PROFILE', 'production');
    vi.stubEnv('EXPO_PUBLIC_APP_VARIANT', 'renter');
    vi.stubEnv('EXPO_PUBLIC_ENABLE_PUSH', '0');
    vi.stubEnv('EXPO_PUBLIC_APP_ENV', 'production');
    vi.stubEnv('EXPO_PUBLIC_API_URL', 'https://api.site.test');
  });

  it.each([
    ['AUTH_SECRET', 'too-short'],
    ['CORS_ORIGINS', 'https://*.site.test'],
    ['PUBLIC_API_URL', 'http://localhost:4000'],
    ['SMTP_URL', ''],
    ['MAIL_FROM', 'invalid'],
    ['DATABASE_URL', 'postgresql://postgres@db.example.test:5432/findnearpg?sslmode=disable'],
  ])('rejects unsafe %s before opening a connection', async (key, value) => {
    vi.stubEnv(key, value);
    await expect(import('../src/config.js')).rejects.toThrow();
  });

  it.each(['staging', 'production'])('never falls back to development files in %s', async environment => {
    vi.stubEnv('APP_ENV', environment);
    vi.stubEnv('AUTH_SECRET', undefined);
    const loadLocalFile = vi.spyOn(process, 'loadEnvFile').mockImplementation(() => {});
    try {
      await expect(import('../src/config.js')).rejects.toThrow('Missing required environment variable AUTH_SECRET');
      expect(loadLocalFile).not.toHaveBeenCalled();
    } finally {
      loadLocalFile.mockRestore();
    }
  });

  it('uses the authenticated Gmail sender and accepts a grouped App Password', async () => {
    vi.stubEnv('SMTP_URL', '');
    vi.stubEnv('EMAIL_USER', ' sender+qa@example.test ');
    vi.stubEnv('EMAIL_PASSWORD', ' abcd efgh ijkl mnop ');
    const { config } = await import('../src/config.js');
    expect(config.mailFrom).toBe('FindNearPG <sender+qa@example.test>');
    const url = new URL(config.smtpUrl);
    expect(url.protocol).toBe('smtps:');
    expect(url.host).toBe('smtp.gmail.com:465');
    expect(decodeURIComponent(url.username)).toBe('sender+qa@example.test');
    expect(decodeURIComponent(url.password)).toBe('abcdefghijklmnop');
  });

  it('rejects a malformed Google sender without echoing any credentials', async () => {
    vi.stubEnv('SMTP_URL', '');
    vi.stubEnv('EMAIL_USER', 'broken@example.test\r\nBcc: another@example.test');
    vi.stubEnv('EMAIL_PASSWORD', 'test-only');
    await expect(import('../src/config.js')).rejects.toThrow(/^Set EMAIL_USER to a valid Google email address\.$/);
  });

  it.each(['local', 'staging', 'production'])('handles an address without an App Password in %s', async environment => {
    vi.stubEnv('APP_ENV', environment);
    vi.stubEnv('SMTP_URL', '');
    vi.stubEnv('EMAIL_USER', 'sender@example.test');
    vi.stubEnv('EMAIL_PASSWORD', '');
    if (environment === 'local') {
      vi.stubEnv('DATABASE_URL', process.env.TEST_DATABASE_URL);
      vi.stubEnv('APP_DATABASE_URL', process.env.TEST_APP_DATABASE_URL);
      const { config } = await import('../src/config.js');
      expect(config.smtpUrl).toBe('');
    } else {
      await expect(import('../src/config.js')).rejects.toThrow('Google SMTP requires both EMAIL_USER and EMAIL_PASSWORD.');
    }
  });

  it('keeps local diagnostics away from remote databases', async () => {
    vi.stubEnv('APP_ENV', 'local');
    await expect(import('../src/config.js')).rejects.toThrow('loopback databases');
  });

  it('requires an explicit matching target and disables local diagnostics for Supabase previews', async () => {
    const ref = 'a'.repeat(20);
    vi.stubEnv('APP_ENV', 'local');
    vi.stubEnv('LOCAL_SUPABASE_PROJECT_REF', ref);
    vi.stubEnv('LOCAL_UPLOAD_DIR', '/private/photos');
    vi.stubEnv('DATABASE_URL', `postgresql://operator@db.${ref}.supabase.co/postgres?sslmode=verify-full`);
    vi.stubEnv('APP_DATABASE_URL', `postgresql://requests@db.${ref}.supabase.co/postgres?sslmode=verify-full`);
    vi.stubEnv('E2E_DISPOSABLE', undefined);
    expect((await import('../src/config.js')).config.localDiagnostics).toBe(false);
    vi.resetModules();
    vi.stubEnv('E2E_DISPOSABLE', '1');
    await expect(import('../src/config.js')).rejects.toThrow('loopback databases');
    vi.resetModules();
    vi.stubEnv('E2E_DISPOSABLE', undefined);
    vi.stubEnv('LOCAL_SUPABASE_PROJECT_REF', 'b'.repeat(20));
    await expect(import('../src/config.js')).rejects.toThrow('loopback databases');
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

  it('only allows the USB exception on a local build using the loopback API', () => {
    vi.stubEnv('EAS_BUILD_PROFILE', undefined);
    vi.stubEnv('EXPO_PUBLIC_API_URL', 'http://127.0.0.1:4000');
    expect(mobile({ config: {} }).plugins).toContain('./plugins/usb-api');
    vi.stubEnv('EXPO_PUBLIC_API_URL', 'http://192.168.0.1:4000');
    expect(mobile({ config: {} }).plugins).not.toContain('./plugins/usb-api');
  });

  it('requires the selected app’s own push configuration before enabling alerts', () => {
    vi.stubEnv('EAS_BUILD_PLATFORM', 'android');
    vi.stubEnv('EXPO_PUBLIC_ENABLE_PUSH', '1');
    vi.stubEnv('EXPO_PUBLIC_APP_VARIANT', 'owner');
    vi.stubEnv('EAS_BUILD_PROFILE', 'production-owner');
    vi.stubEnv('RENTER_EAS_PROJECT_ID', 'renter-id');
    vi.stubEnv('RENTER_GOOGLE_SERVICES_FILE', 'renter.json');
    vi.stubEnv('OWNER_EAS_PROJECT_ID', undefined);
    vi.stubEnv('OWNER_GOOGLE_SERVICES_FILE', undefined);
    expect(() => mobile({ config: {} })).toThrow('Push requires');
    vi.stubEnv('OWNER_EAS_PROJECT_ID', 'owner-id');
    expect(() => mobile({ config: {} })).toThrow('Push requires');
    vi.stubEnv('OWNER_GOOGLE_SERVICES_FILE', 'owner.json');
    const config = mobile({ config: createRequire(import.meta.url)('../../mobile/app.json').expo });
    expect(config.extra.eas.projectId).toBe('owner-id');
    expect(config.android.googleServicesFile).toBe('owner.json');
    expect(config.android.blockedPermissions).not.toContain('android.permission.POST_NOTIFICATIONS');
  });

  it('builds separate Android, iOS and deep link identities for each app', () => {
    const base = createRequire(import.meta.url)('../../mobile/app.json').expo;
    const renter = mobile({ config: base });
    expect(renter.android.package).toBe('in.findnearpg.app');
    expect(renter.ios.bundleIdentifier).toBe(renter.android.package);
    expect(renter.ios.infoPlist.NSPhotoLibraryUsageDescription).toBeUndefined();
    vi.stubEnv('EXPO_PUBLIC_APP_VARIANT', 'owner');
    expect(() => mobile({ config: base })).toThrow('Mismatched');
    vi.stubEnv('EAS_BUILD_PROFILE', 'preview-owner');
    const owner = mobile({ config: base });
    expect(owner.name).toBe('FindNearPG Owner');
    expect(owner.android.package).toBe('in.findnearpg.owner');
    expect(owner.ios.bundleIdentifier).toBe(owner.android.package);
    expect(owner.ios.infoPlist.NSPhotoLibraryUsageDescription).toBeTruthy();
    expect(owner.scheme).not.toBe(renter.scheme);
    expect(owner.plugins).not.toContain('./plugins/usb-api');
    vi.stubEnv('EXPO_PUBLIC_API_URL', 'http://127.0.0.1:4000');
    expect(() => mobile({ config: base })).toThrow('EXPO_PUBLIC_API_URL');
    vi.stubEnv('EXPO_PUBLIC_APP_VARIANT', 'admin');
    expect(() => mobile({ config: base })).toThrow('renter or owner');
  });

  it.each([
    ['production-apk', 'renter', 'in.findnearpg.app'],
    ['production-apk-owner', 'owner', 'in.findnearpg.owner'],
  ] as const)('resolves the direct-download profile %s for %s', (profile, variant, packageId) => {
    const eas = createRequire(import.meta.url)('../../mobile/eas.json');
    const config = eas.build[profile];
    const apkBase = variant === 'owner' ? eas.build['production-apk'] : config;
    expect(config.extends).toBe(variant === 'owner' ? 'production-apk' : 'production');
    expect(apkBase.extends).toBe('production');
    const effective = { ...eas.build.production, ...apkBase, ...config };
    expect(effective.distribution).toBe('internal');
    expect(effective.android.buildType).toBe('apk');
    expect(effective.environment).toBe('production');
    expect(effective.env.EXPO_PUBLIC_APP_VARIANT).toBe(variant);
    vi.stubEnv('EAS_BUILD_PROFILE', profile);
    vi.stubEnv('EXPO_PUBLIC_APP_VARIANT', effective.env.EXPO_PUBLIC_APP_VARIANT);
    const resolved = mobile({ config: createRequire(import.meta.url)('../../mobile/app.json').expo });
    expect(resolved.android.package).toBe(packageId);
    expect(resolved.ios.bundleIdentifier).toBe(packageId);
  });
});
