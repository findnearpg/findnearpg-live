import { createHash } from 'node:crypto';
import type { Client, PoolClient } from 'pg';

export type Reader = Client | PoolClient;
export type Schema = 'findnearpg' | 'public';
export type Snapshot = Record<string, Record<string, string>>;

export function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

// One pinned client. Never use a pool-level query for the individual statements.
// pg_catalog alone keeps name resolution and expression deparsing deterministic.
export async function readOnly<T>(client: Reader, work: () => Promise<T>): Promise<T> {
  try {
    // Static simple-query batch, no user input. Keep all settings local to
    // the read-only snapshot and roll back even if a SET fails midway.
    await client.query(`begin isolation level repeatable read read only;
      set local statement_timeout = '8s';
      set local lock_timeout = '2s';
      set local search_path = pg_catalog`);
    return await work();
  } finally {
    await client.query('rollback');
  }
}

// Only stable, owner-independent facts go into the reviewed manifest. Owners,
// protected reads and membership are checked separately against live identities.
export async function catalog(client: Reader, schema: Schema): Promise<Snapshot> {
  const snapshot: Snapshot = {};
  function put(group: string, key: string, value: string) {
    const map = snapshot[group] ??= Object.create(null) as Record<string, string>;
    if (Object.hasOwn(map, key)) throw new Error('Duplicate catalog identity');
    map[key] = value;
  }

  // One parameterized catalog read. Preserve all identities and fingerprints,
  // including duplicate detection. Do not parallelize work on a single socket.
  const { rows } = await client.query(`
    select 'relation' as kind, to_jsonb(entry) as value from (
    select c.relname, c.relkind, c.relrowsecurity, c.relforcerowsecurity,
      array(
        select concat(a.grantee::regrole::text, '/', a.privilege_type, '/', a.is_grantable)
        from aclexplode(c.relacl) a where a.grantee <> c.relowner
      ) as grants,
      array(
        select concat(k.attname, '/', a.grantee::regrole::text, '/', a.privilege_type, '/', a.is_grantable)
        from pg_attribute k cross join lateral aclexplode(k.attacl) a
        where k.attrelid=c.oid and not k.attisdropped and a.grantee <> c.relowner
      ) as columns
    from pg_class c where c.relnamespace=to_regnamespace($1)
      and c.relkind in ('r','p','v','m','f','S')
    ) entry union all select 'policy', to_jsonb(entry) from (
    select c.relname, p.polname, p.polcmd, p.polpermissive,
      array(select role_id::regrole::text from unnest(p.polroles) role_id) as roles,
      pg_get_expr(p.polqual,p.polrelid) as using_expr,
      pg_get_expr(p.polwithcheck,p.polrelid) as check_expr
    from pg_policy p join pg_class c on c.oid=p.polrelid
    where c.relnamespace=to_regnamespace($1)
    ) entry union all select 'routine', to_jsonb(entry) from (
    select p.oid::regprocedure::text as signature, p.prosecdef,
      pg_get_functiondef(p.oid) as definition,
      array(select concat(a.grantee::regrole::text,'/',a.is_grantable)
            from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
            where a.grantee<>p.proowner and a.privilege_type='EXECUTE') as grants
    from pg_proc p where p.pronamespace=to_regnamespace($1) and p.prokind<>'a'
    ) entry union all select 'trigger', to_jsonb(entry) from (
    select c.relname,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid) as definition
    from pg_trigger t join pg_class c on c.oid=t.tgrelid
    where c.relnamespace=to_regnamespace($1) and not t.tgisinternal
    ) entry`, [schema]);
  for (const { kind, value: row } of rows) {
    if (kind === 'relation') {
      put('relation', row.relname, row.relkind);
      put('rls', row.relname, [row.relrowsecurity ? 'enabled' : 'disabled',
        row.relforcerowsecurity ? 'forced' : 'normal'].join('/'));
      put('table_acl', row.relname, digest([...row.grants, ...row.columns].sort()));
    } else if (kind === 'policy') {
      put('policy', row.relname + '.' + row.polname, digest([
        row.polcmd, row.polpermissive, row.roles.sort(), row.using_expr, row.check_expr,
      ]));
    } else if (kind === 'routine') {
      put('routine', row.signature, digest(row.definition.replace(/\r\n/g, '\n')));
      put('definer', row.signature, row.prosecdef ? 'definer' : 'invoker');
      put('execute', row.signature, digest(row.grants.sort()));
    } else if (kind === 'trigger') {
      put('trigger', row.relname + '.' + row.tgname, digest([row.tgenabled, row.definition]));
    } else throw new Error('Unexpected catalog group');
  }
  return snapshot;
}
