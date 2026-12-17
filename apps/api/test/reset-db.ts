import { Client } from 'pg';
import { migrate } from '../scripts/migrations.js';

/** Recreates the test database from migrations. Runs against the real Postgres. */
export async function resetTestDatabase(): Promise<void> {
  const url = new URL(process.env.DATABASE_URL!);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
      url.pathname !== '/findnearpg_test' || url.search || url.hash || process.env.APP_ENV !== 'local') {
    throw new Error('Tests only reset findnearpg_test on loopback, without connection overrides');
  }
  const database = 'findnearpg_test';
  const adminUrl = new URL(process.env.DATABASE_URL!);
  adminUrl.pathname = '/postgres';

  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    await admin.query(
      `select pg_terminate_backend(pid) from pg_stat_activity
       where datname = $1 and pid <> pg_backend_pid()`,
      [database],
    );
    await admin.query(`drop database if exists findnearpg_test`);
    await admin.query(`create database findnearpg_test`);
    // This database was just created by the guarded loopback-only test setup.
    // Production and shared database ACLs require a separate DBA review.
    await admin.query('revoke temporary on database findnearpg_test from public');
  } finally {
    await admin.end();
  }

  await migrate();
}
