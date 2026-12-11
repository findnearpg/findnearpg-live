import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';

/** Recreates the test database from migrations. Runs against the real Postgres. */
export async function resetTestDatabase(): Promise<void> {
  const url = new URL(process.env.DATABASE_URL!);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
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
    await admin.query(`drop database if exists ${JSON.stringify(database).replace(/"/g, '"')}`);
    await admin.query(`create database ${JSON.stringify(database).replace(/"/g, '"')}`);
  } finally {
    await admin.end();
  }

  const { pool } = await import('../src/db.js');
  await pool.query('drop schema public cascade');
  await pool.query('create schema public');
  await pool.query('grant usage on schema public to public');

  const migrationsDir = path.resolve(import.meta.dirname, '../db/migrations');
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = await readFile(path.join(migrationsDir, file), 'utf8');
    await pool.query(sql);
  }
}
