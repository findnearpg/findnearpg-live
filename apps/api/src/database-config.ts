import type { PoolConfig } from 'pg';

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

export function isLocalDatabase(rawUrl: string): boolean {
  const url = postgresUrl(rawUrl);
  return ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && !url.search && !url.hash;
}

export function databaseConfig(
  rawUrl: string,
  schema?: string,
  requireTls = false,
) {
  const url = postgresUrl(rawUrl);
  requireTls ||= !isLocalDatabase(rawUrl);
  const supabase = url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.pooler.supabase.com');
  const schemaName = schema?.trim() || (requireTls ? '' : 'public');
  if (!schemaName) throw new Error('Set DATABASE_SCHEMA explicitly for hosted PostgreSQL');
  if (!['public', 'findnearpg'].includes(schemaName)) {
    throw new Error('DATABASE_SCHEMA must be public or findnearpg');
  }
  if (supabase && (schemaName !== 'findnearpg' || (url.port && url.port !== '5432'))) {
    throw new Error('Use the private findnearpg schema and direct or session-mode Supabase port 5432');
  }
  if (requireTls && (url.searchParams.get('sslmode') !== 'verify-full' ||
      url.searchParams.getAll('sslmode').length !== 1 ||
      [...url.searchParams.keys()].some(key => !['sslmode', 'sslrootcert', 'application_name'].includes(key)))) {
    throw new Error('Hosted PostgreSQL requires sslmode=verify-full');
  }

  const connection: PoolConfig = { connectionString: rawUrl };
  connection.onConnect = async (client) => {
    await client.query(`set search_path = ${schemaName}, pg_temp`);
  };
  return { connection, privateSchema: schemaName === 'findnearpg', schema: schemaName };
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
