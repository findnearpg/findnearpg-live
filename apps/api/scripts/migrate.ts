import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pool, query } from '../src/db.js';

const migrationsDir = path.resolve(import.meta.dirname, '../db/migrations');

async function main() {
  await query(`
    create table if not exists schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )
  `);
  const applied = new Set((await query<{ name: string }>('select name from schema_migrations')).map((row) => row.name));
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await readFile(path.join(migrationsDir, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query(sql);
      await client.query('insert into schema_migrations (name) values ($1)', [file]);
      await client.query('commit');
      console.log(`applied ${file}`);
    } catch (error) {
      await client.query('rollback');
      console.error(`failed ${file}:`, (error as Error).message);
      process.exitCode = 1;
      return;
    } finally {
      client.release();
    }
  }
  console.log('migrations up to date');
}

await main();
await pool.end();
