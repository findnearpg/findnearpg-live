import { randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { hashPassword, passwordHashNeedsUpgrade, verifyPassword } from '../src/auth.js';

const scrypt = promisify(scryptCallback);

describe('password hash upgrades', () => {
  it('stores the current versioned scrypt parameters and verifies the password', async () => {
    const hash = await hashPassword('test-only-password-42');
    expect(hash).toMatch(/^scrypt\$v2\$16384\$8\$5\$/);
    expect(passwordHashNeedsUpgrade(hash)).toBe(false);
    await expect(verifyPassword('test-only-password-42', hash)).resolves.toBe(true);
    await expect(verifyPassword('wrong-password', hash)).resolves.toBe(false);
  });

  it('continues to verify legacy hashes so successful login can rehash them', async () => {
    const salt = randomBytes(16).toString('hex');
    const derived = (await scrypt('legacy-test-password', salt, 64)) as Buffer;
    const legacy = `scrypt$${salt}$${derived.toString('hex')}`;
    expect(passwordHashNeedsUpgrade(legacy)).toBe(true);
    await expect(verifyPassword('legacy-test-password', legacy)).resolves.toBe(true);
    await expect(verifyPassword('incorrect', legacy)).resolves.toBe(false);
  });

  it('rejects malformed or unexpected work factors without deriving a hash', async () => {
    const salt = 'a'.repeat(32);
    const digest = 'b'.repeat(128);
    const invalidHashes = [
      `scrypt$v2$99999999$8$5$${salt}$${digest}`,
      `scrypt$v2$16384$8$1$${salt}$${digest}`,
      `scrypt$v2$16384$8$5$${'g'.repeat(32)}$${digest}`,
      `scrypt$v2$16384$8$5$${salt}$${'b'.repeat(126)}`,
      `scrypt$v3$16384$8$5$${salt}$${digest}`,
      `scrypt$${salt}$1$`,
    ];
    for (const hash of invalidHashes) {
      expect(passwordHashNeedsUpgrade(hash)).toBe(true);
      await expect(verifyPassword('anything', hash)).resolves.toBe(false);
    }
    expect(passwordHashNeedsUpgrade(null)).toBe(true);
  });

  it('rejects extra fields and numeric aliases even with a matching digest', async () => {
    const password = randomBytes(16).toString('hex');
    const valid = await hashPassword(password);
    for (const malformed of [
      valid + '$extra',
      valid.replace('$16384$', '$0x4000$'),
      valid.replace('$8$', '$08$'),
      valid.replace('$5$', '$5.0$'),
    ]) {
      expect(passwordHashNeedsUpgrade(malformed)).toBe(true);
      await expect(verifyPassword(password, malformed)).resolves.toBe(false);
    }
  });
});
