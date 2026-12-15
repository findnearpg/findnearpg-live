import { readFileSync } from 'node:fs';
import type { PoolConfig } from 'pg';

const placeholder = '[YOUR-DATABASE-PASSWORD]';

export function postgresUrl(rawUrl: string): URL {
  try {
    const url = new URL(rawUrl);
    if (!['postgresql:', 'postgres:'].includes(url.protocol) || !url.hostname) throw new Error();
    return url;
  } catch {
    // URL parsing errors can include the entire connection string.
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL');
  }
}

/** Keep the Supabase password separate so punctuation never changes the URL. */
export function databaseConfig(
  rawUrl: string,
  supabasePassword?: string,
  schema?: string,
  cloudflareWorker = false,
) {
  // Hyperdrive connection strings are available only inside an invocation.
  // Both origin roles have the private search path as their database default.
  if (cloudflareWorker) {
    if (schema !== 'findnearpg') throw new Error('Workers require the private findnearpg schema');
    const connection: PoolConfig = {};
    return { connection, privateSchema: true, schema };
  }
  const url = postgresUrl(rawUrl);

  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const hosted = /^db\.[a-z0-9]+\.supabase\.co$/.test(host)
    || host.endsWith('.pooler.supabase.com');
  const schemaName = schema?.trim() || (hosted ? '' : 'public');
  if (hosted && !schemaName) {
    throw new Error('Set DATABASE_SCHEMA explicitly for Supabase (public or findnearpg)');
  }
  if (!['public', 'findnearpg'].includes(schemaName)) {
    throw new Error('DATABASE_SCHEMA must be public or findnearpg');
  }
  const privateSchema = schemaName === 'findnearpg';
  let connection: PoolConfig = { connectionString: rawUrl };
  if (hosted) {
    if (url.port && url.port !== '5432') {
      throw new Error('Use the Supabase direct or session pooler URL on port 5432');
    }
    const embedded = decodeURIComponent(url.password);
    const password = embedded && embedded !== placeholder ? embedded : supabasePassword;
    if (!password || password === placeholder) {
      throw new Error('Set SUPABASE_DB_PASSWORD in .env.local or the API environment');
    }
    // URI parameters must never override the certificate checks.
    connection = {
      host,
      port: 5432,
      database: decodeURIComponent(url.pathname.slice(1)) || 'postgres',
      user: decodeURIComponent(url.username) || 'postgres',
      password,
      ssl: {
        rejectUnauthorized: true,
        ca: readFileSync(new URL('../db/prod-ca-2021.crt', import.meta.url), 'utf8'),
      },
    };
  }

  // Migrations capture this trusted path for security definer functions.
  // Never fall back to a same-named table in a different schema.
  connection.onConnect = async (client) => {
    await client.query(`set search_path = ${schemaName}, pg_temp`);
  };
  return { connection, privateSchema, schema: schemaName };
}

/** Production request traffic must authenticate with a different PostgreSQL login. */
export function assertSeparateDatabaseLogins(privilegedUrl: string, runtimeUrl: string): void {
  const identity = (raw: string) => {
    try {
      const url = new URL(raw);
      if (!['postgresql:', 'postgres:'].includes(url.protocol)) throw new Error();
      return decodeURIComponent(url.username).toLowerCase();
    } catch {
      throw new Error('Database connection URL is invalid');
    }
  };
  if (!identity(privilegedUrl) || !identity(runtimeUrl) || identity(privilegedUrl) === identity(runtimeUrl)) {
    throw new Error('APP_DATABASE_URL must use a separate PostgreSQL login from DATABASE_URL');
  }
}
