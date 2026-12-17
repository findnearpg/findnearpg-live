// Node-only development and tests. This module is never imported by the Worker.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { setLocalDatabase, type Statement } from './db.js';

let connection: DatabaseSync | undefined;

export function localDatabase() {
  if (config.appEnv !== 'local' || process.env.FINDNEARPG_WORKER === '1') {
    throw new Error('Hosted environments require a D1 binding');
  }
  if (connection) return connection;
  if (config.localDatabase !== ':memory:') mkdirSync(path.dirname(config.localDatabase), { recursive: true });
  const db = new DatabaseSync(config.localDatabase);
  db.exec('pragma foreign_keys = on; pragma busy_timeout = 5000');
  function run({ sql, params }: Statement) {
    const prepared = db.prepare(sql);
    const bindings = Object.fromEntries(params.map((value, index) => ['?' + (index + 1), value]));
    const rows = prepared.all(bindings);
    const rowCount = rows.length || (/^\s*(insert|update|delete)\b/i.test(sql)
      ? Number(db.prepare('select changes() as n').get()?.n) : 0);
    return { rows, rowCount };
  }
  setLocalDatabase(async statements => {
    if (statements.length === 1) return statements.map(run);
    db.exec('begin immediate');
    try {
      const results = statements.map(run);
      db.exec('commit');
      return results;
    } catch (error) {
      db.exec('rollback');
      throw error;
    }
  });
  connection = db;
  return db;
}

export function migrate() {
  const db = localDatabase();
  const folder = path.resolve(import.meta.dirname, '../db/d1');
  db.exec(`create table if not exists d1_migrations(name text primary key, applied_at text default current_timestamp)`);
  for (const name of readdirSync(folder).filter(name => name.endsWith('.sql')).sort()) {
    db.exec('begin immediate');
    try {
      if (!db.prepare('select 1 from d1_migrations where name = ?').get(name)) {
        db.exec(readFileSync(path.join(folder, name), 'utf8'));
        db.prepare('insert into d1_migrations(name) values (?)').run(name);
      }
      db.exec('commit');
    } catch (error) {
      db.exec('rollback');
      throw error;
    }
  }
}

export function closeDatabase() {
  connection?.close();
  connection = undefined;
  setLocalDatabase(undefined);
}
