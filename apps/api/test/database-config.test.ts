import { describe, expect, it } from 'vitest';
import { assertSeparateDatabaseLogins, databaseConfig, postgresUrl } from '../src/database-config.js';

const hosted = 'postgresql://postgres:owner@db.example.test:5432/findnearpg?sslmode=verify-full';

describe('PostgreSQL connection settings', () => {
  it('requires different privileged and runtime logins', () => {
    expect(() => assertSeparateDatabaseLogins(
      'postgres://postgres:owner@db.example.test/findnearpg',
      'postgres://postgres:owner@db.example.test/findnearpg',
    )).toThrow('separate PostgreSQL login');
    expect(() => assertSeparateDatabaseLogins(
      'postgres://postgres:owner@db.example.test/findnearpg',
      'postgres://findnearpg_app:runtime@db.example.test/findnearpg',
    )).not.toThrow();
  });

  it('requires an explicit schema and verified TLS for hosted connections', () => {
    expect(() => databaseConfig(hosted, undefined, true)).toThrow('Set DATABASE_SCHEMA explicitly');
    expect(() => databaseConfig(hosted, 'staging', true)).toThrow('DATABASE_SCHEMA must be');
    expect(() => databaseConfig(hosted.replace('verify-full', 'disable'), 'findnearpg', true))
      .toThrow('requires sslmode');
    expect(databaseConfig(hosted, 'findnearpg', true)).toMatchObject({
      privateSchema: true,
      schema: 'findnearpg',
      connection: { connectionString: hosted },
    });
    expect(databaseConfig(hosted, 'public', true).privateSchema).toBe(false);
  });

  it('uses a safe public default only for local PostgreSQL', () => {
    const local = 'postgres://tester@127.0.0.1:5432/findnearpg_test';
    expect(databaseConfig(local)).toMatchObject({
      connection: { connectionString: local },
      privateSchema: false,
      schema: 'public',
    });
    expect(databaseConfig(local, 'findnearpg').privateSchema).toBe(true);
  });

  it('rejects unsafe remote connection overrides, public Supabase schemas and transaction pooling', () => {
    const direct = hosted.replace('db.example.test', 'db.example.supabase.co');
    expect(databaseConfig(direct, 'findnearpg').privateSchema).toBe(true);
    expect(() => databaseConfig(direct, 'public')).toThrow('private');
    expect(() => databaseConfig(direct.replace('5432', '6543'), 'findnearpg')).toThrow('5432');
    for (const extra of ['&sslmode=disable', '&ssl=no-verify', '&host=localhost', '&options=override']) {
      expect(() => databaseConfig(direct + extra, 'findnearpg')).toThrow('sslmode');
    }
  });

  it('rejects malformed or non-PostgreSQL connection strings without echoing them', () => {
    expect(() => postgresUrl('https://secret.example.test/path')).toThrow('PostgreSQL connection URL');
    expect(() => postgresUrl('not-a-url')).toThrow('PostgreSQL connection URL');
  });
});
