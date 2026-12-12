import { describe, expect, it } from 'vitest';
import { assertSeparateDatabaseLogins, databaseConfig } from '../src/database-config.js';

const direct = 'postgresql://postgres@db.example.supabase.co:5432/postgres';
const template = direct.replace('postgres@', 'postgres:[YOUR-DATABASE-PASSWORD]@');

describe('database connection settings', () => {
  it('requires different privileged and runtime logins', () => {
    expect(() => assertSeparateDatabaseLogins(
      'postgres://postgres:owner@db.example.supabase.co/postgres',
      'postgres://postgres:owner@db.example.supabase.co/postgres',
    )).toThrow('separate PostgreSQL login');
    expect(() => assertSeparateDatabaseLogins(
      'postgres://postgres:owner@db.example.supabase.co/postgres',
      'postgres://findnearpg_app:runtime@db.example.supabase.co/postgres',
    )).not.toThrow();
  });
  it('verifies Supabase TLS and passes a raw password without URL interpolation', () => {
    const secret = 'p%#/@:?+';
    const { connection, privateSchema, schema } = databaseConfig(template + '?sslmode=disable', secret, 'findnearpg');
    expect(privateSchema).toBe(true);
    expect(schema).toBe('findnearpg');
    expect(connection).toMatchObject({
      host: 'db.example.supabase.co', port: 5432, database: 'postgres', user: 'postgres',
      password: secret, ssl: { rejectUnauthorized: true, ca: expect.stringContaining('BEGIN CERTIFICATE') },
    });
    expect(connection.connectionString).toBeUndefined();
  });

  it('rejects missing credentials and the dashboard placeholder before connecting', () => {
    expect(() => databaseConfig(direct, undefined, 'public')).toThrow('SUPABASE_DB_PASSWORD');
    expect(() => databaseConfig(template, undefined, 'public')).toThrow('SUPABASE_DB_PASSWORD');
  });

  it('requires an explicit schema for hosted databases and accepts only the two supported schemas', () => {
    expect(() => databaseConfig(direct, 'test-only-password')).toThrow('Set DATABASE_SCHEMA explicitly');
    expect(() => databaseConfig(direct, 'test-only-password', 'staging')).toThrow('DATABASE_SCHEMA must be');
    expect(databaseConfig(direct, 'test-only-password', 'public').schema).toBe('public');
  });

  it('supports a full session pooler URL and rejects transaction pooling', () => {
    const session = 'postgres://postgres.example:a%40b@aws-0-region.pooler.supabase.com:5432/postgres';
    expect(databaseConfig(session, undefined, 'findnearpg').connection).toMatchObject({
      user: 'postgres.example', password: 'a@b', ssl: { rejectUnauthorized: true },
    });
    expect(() => databaseConfig(session.replace('5432', '6543'), undefined, 'findnearpg')).toThrow('5432');
  });

  it('keeps local connection strings independent of Supabase secrets', () => {
    const local = 'postgres://tester@127.0.0.1:5432/findnearpg_test';
    const { connection, privateSchema, schema } = databaseConfig(local, 'cloud-secret');
    expect(connection.connectionString).toBe(local);
    expect(connection.password).toBeUndefined();
    expect(privateSchema).toBe(false);
    expect(schema).toBe('public');
    expect(databaseConfig(local, undefined, 'findnearpg').privateSchema).toBe(true);
  });
});
