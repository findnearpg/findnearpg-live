import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.doUnmock('../src/config.js');
  vi.resetModules();
});

it('opens neither Worker socket before first use and never falls back outside a request', async () => {
  vi.stubEnv('FINDNEARPG_WORKER', '1');
  vi.doMock('../src/config.js', () => ({
    config: { database: { connection: {} }, runtimeDatabase: { connection: {} }, isProduction: true },
  }));
  const { pool, appPool, withRequestDatabase, closePool } = await import('../src/db.js');
  const bindings = {
    ADMIN_DB: { connectionString: 'postgresql://admin@127.0.0.1:1/unused' },
    RUNTIME_DB: { connectionString: 'postgresql://runtime@127.0.0.1:1/unused' },
  };
  try {
    await expect(withRequestDatabase(bindings, async () => 'no data required')).resolves.toBe('no data required');
    const failure = new Error('operation interrupted');
    await expect(withRequestDatabase(bindings, async () => { throw failure; })).rejects.toBe(failure);
    expect(() => pool.connect()).toThrow('requires a request scope');
    expect(() => appPool.connect()).toThrow('requires a request scope');
  } finally {
    await closePool();
  }
});
