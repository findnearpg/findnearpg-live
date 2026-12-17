import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { ApiError, badRequest, conflict, forbidden, notFound, tooMany } from './errors.js';
import { schemaDigest } from './schema-digest.js';

export type SessionContext = { userId: string | null; role: string };
export type Row = Record<string, unknown>;
export type Statement = { sql: string; params: (string | number | null)[] };
export type Result = { rows: Row[]; rowCount: number };
export type Driver = (statements: Statement[]) => Promise<Result[]>;

const scope = new AsyncLocalStorage<Driver>();
let local: Driver | undefined;

export function withRequestDatabase<T>(driver: Driver, operation: () => Promise<T>) {
  return scope.run(driver, operation);
}

export function setLocalDatabase(driver: Driver | undefined) {
  if (process.env.FINDNEARPG_WORKER === '1' || process.env.APP_ENV !== 'local') {
    throw new Error('Local SQLite is disabled outside development');
  }
  local = driver;
}

function parameter(value: unknown) {
  if (value === null || typeof value === 'string') return value;
  if (typeof value === 'boolean') return Number(value);
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value) || (value && typeof value === 'object')) return JSON.stringify(value);
  throw new TypeError('Unsupported database parameter');
}

export function statement(sql: string, values: unknown[] = []): Statement {
  return { sql, params: values.map(parameter) };
}

// D1 executes a batch transactionally. A zero-row UPDATE alone would still
// commit subsequent writes. Fail the entire batch when a precondition is lost.
export function guard(condition: string, params: unknown[] = [], reason: 'conflict' | 'invalid_code' | 'cooldown' = 'conflict') {
  return statement(`insert into write_guards(${reason}) select 1 where not coalesce((${condition}), false)`, params);
}

const knownErrors: Record<string, () => ApiError> = {
  stale_write: () => conflict('Item unavailable or already changed. Refresh and try again.'),
  stale_code: () => badRequest('Request a new code to continue', { reason: 'no_code' }),
  code_cooldown: () => tooMany('A code was just sent. Wait before trying again.', { retryAfterSeconds: 30 }),
  last_room: () => badRequest('Keep at least one room on the listing'),
  open_requests: () => badRequest('This room has open requests. Resolve them before removing it.'),
  invalid_tenant: () => forbidden('Only renter accounts can request a booking'),
  listing_unavailable: () => conflict('This listing is not open for requests'),
  room_missing: () => notFound('Room not found on this listing'),
  no_beds: () => conflict('No beds left in this sharing option'),
  rent_changed: () => conflict('The rent has changed. Your original visit is unchanged. Review the listing first.'),
  invalid_transition: () => conflict('This request has already changed'),
  visit_incomplete: () => conflict('Reviews open after a completed visit'),
  last_admin: () => conflict('Another administrator must be provisioned first'),
};

function databaseError(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  for (const [key, makeError] of Object.entries(knownErrors)) {
    if (message.includes(key)) return makeError();
  }
  if (/UNIQUE constraint failed: booking_requests/.test(message)) return conflict('You already have a request for this room');
  if (/UNIQUE constraint failed: reviews/.test(message)) return conflict('You already reviewed this visit');
  if (/UNIQUE constraint|FOREIGN KEY constraint/.test(message)) return conflict('This change conflicts with existing data.');
  if (/CHECK constraint|NOT NULL constraint/.test(message)) return badRequest('Check the details you entered.');
  // Keep driver messages, SQL and bound values out of the response and logs.
  return Object.assign(new Error('Database request failed', { cause: error }), { code: 'DB_UNAVAILABLE' });
}

const jsonFields = new Set(['amenities','photos','reviews','rooms','owner','pin','entitlements','file_paths','inventory']);
const flags = new Set(['is_demo','is_cover','is_purchasable','default_city','is_live']);

export async function batch(statements: Statement[]): Promise<Result[]> {
  const driver = scope.getStore() ?? local;
  if (!driver) throw new Error('Database access requires a request scope');
  try {
    const results = await driver(statements);
    if (results.length !== statements.length) throw new Error('Incomplete database response');
    for (const { rows } of results) {
      for (const row of rows) {
        for (const [key, value] of Object.entries(row)) {
          if (jsonFields.has(key) && typeof value === 'string') row[key] = JSON.parse(value);
          if (flags.has(key) && typeof value === 'number') row[key] = value === 1;
        }
      }
    }
    return results;
  } catch (error) {
    throw databaseError(error);
  }
}

export async function query<T extends Row = Row>(sql: string, params: unknown[] = []) {
  const [result] = await batch([statement(sql, params)]);
  if (!result) throw new Error('Missing query result');
  return { rows: result.rows as T[], rowCount: result.rowCount };
}

export async function adminQuery<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await query<T>(sql, params)).rows;
}

export async function verifyDatabaseBoundaries() {
  const rows = await adminQuery<{ sql: string }>(
    `select sql from sqlite_schema where sql is not null and name not like 'sqlite_%'
      and name not glob '_cf_*' and name <> 'd1_migrations' order by name`,
  );
  const digest = createHash('sha256').update(rows.map(r => r.sql.trim().replace(/\s+/g, ' ')).join('\n')).digest('hex');
  if (digest !== schemaDigest) throw new Error('Unexpected D1 schema. Verify tables, triggers and indexes.');
}
