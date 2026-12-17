import { describe, expect, it } from 'vitest';
import { orderTables } from '../scripts/copy-schema-data.js';
import { schemaInitializationError } from '../scripts/migrations.js';

const files = ['001_schema.sql', '002_policies.sql', '003_functions.sql'];

describe('schema migration safety preflight', () => {
  it('blocks gaps and unknown later migrations before executing any DDL', () => {
    for (const history of [files.filter((_, index) => index !== 1), [...files, '004_future.sql']]) {
      expect(schemaInitializationError('findnearpg', files, {
        targetTables: ['schema_migrations'], targetHistory: history, publicTables: [], publicHistory: [],
      })).toContain('not a prefix');
    }
    expect(schemaInitializationError('public', files, {
      targetTables: ['schema_migrations'], targetHistory: files.slice().reverse(), publicTables: [], publicHistory: [],
    })).toBeNull();
  });
  it('refuses to initialize the private schema when an existing public app has data or history', () => {
    expect(schemaInitializationError('findnearpg', files, {
      targetTables: [],
      targetHistory: [],
      publicTables: ['app_users', 'properties', 'schema_migrations'],
      publicHistory: ['001_schema.sql'],
    })).toContain('set DATABASE_SCHEMA=public');
  });

  it('allows a new private schema when no app schema exists', () => {
    expect(schemaInitializationError('findnearpg', files, {
      targetTables: [], targetHistory: [], publicTables: [], publicHistory: [],
    })).toBeNull();
  });

  it('allows an existing target with recognized migration history', () => {
    expect(schemaInitializationError('findnearpg', files, {
      targetTables: ['app_users', 'schema_migrations'],
      targetHistory: ['001_schema.sql'],
      publicTables: [],
      publicHistory: [],
    })).toBeNull();
  });

  it('refuses application tables whose migration history is absent or unrelated', () => {
    expect(schemaInitializationError('public', files, {
      targetTables: ['app_users', 'schema_migrations'],
      targetHistory: ['an_unrelated_migration.sql'],
      publicTables: ['app_users', 'schema_migrations'],
      publicHistory: ['an_unrelated_migration.sql'],
    })).toContain('without recognized migration history');
  });
});

describe('schema data-copy planning', () => {
  it('orders parent tables before dependent tables', () => {
    expect(orderTables(['booking_requests', 'properties', 'app_users'], [
      { parent: 'app_users', child: 'properties' },
      { parent: 'properties', child: 'booking_requests' },
    ])).toEqual(['app_users', 'properties', 'booking_requests']);
  });

  it('refuses foreign-key cycles that need an explicit strategy', () => {
    expect(() => orderTables(['a', 'b'], [
      { parent: 'a', child: 'b' },
      { parent: 'b', child: 'a' },
    ])).toThrow('Foreign-key cycle');
  });
});
