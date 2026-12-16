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
  await client.query('begin isolation level repeatable read read only');
  try {
    // Keep all three settings transaction-local in one round trip per login.
    await client.query(`select pg_catalog.set_config('statement_timeout', '8s', true),
      pg_catalog.set_config('lock_timeout', '2s', true),
      pg_catalog.set_config('search_path', 'pg_catalog', true)`);
    return await work();
  } finally {
    await client.query('rollback');
  }
}

// Only stable, owner-independent facts go into the reviewed manifest. Owners,
// protected reads and membership are checked separately against live identities.
export async function catalog(client: Reader, schema: Schema): Promise<Snapshot> {
  const query = async (sql: string) => (await client.query(sql, [schema])).rows;
  const snapshot: Snapshot = {};
  function put(group: string, key: string, value: string) {
    const map = snapshot[group] ??= Object.create(null) as Record<string, string>;
    if (Object.hasOwn(map, key)) throw new Error('Duplicate catalog identity');
    map[key] = value;
  }

  const relations = await query(`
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
      and c.relkind in ('r','p','v','m','f','S') order by c.relname collate "C"`);
  for (const row of relations) {
    put('relation', row.relname, row.relkind);
    put('rls', row.relname, [row.relrowsecurity ? 'enabled' : 'disabled',
      row.relforcerowsecurity ? 'forced' : 'normal'].join('/'));
    put('table_acl', row.relname, digest([...row.grants, ...row.columns].sort()));
  }
  const policies = await query(`
    select c.relname, p.polname, p.polcmd, p.polpermissive,
      array(select role_id::regrole::text from unnest(p.polroles) role_id) as roles,
      pg_get_expr(p.polqual,p.polrelid) as using_expr,
      pg_get_expr(p.polwithcheck,p.polrelid) as check_expr
    from pg_policy p join pg_class c on c.oid=p.polrelid
    where c.relnamespace=to_regnamespace($1) order by 1,2`);
  for (const row of policies) {
    put('policy', row.relname + '.' + row.polname, digest([
      row.polcmd, row.polpermissive, row.roles.sort(), row.using_expr, row.check_expr,
    ]));
  }
  const functions = await query(`
    select p.oid::regprocedure::text as signature, p.prosecdef,
      pg_get_functiondef(p.oid) as definition,
      array(select concat(a.grantee::regrole::text,'/',a.is_grantable)
            from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
            where a.grantee<>p.proowner and a.privilege_type='EXECUTE') as grants
    from pg_proc p where p.pronamespace=to_regnamespace($1) and p.prokind<>'a'
    order by 1`);
  for (const row of functions) {
    put('routine', row.signature, digest(row.definition.replace(/\r\n/g, '\n')));
    put('definer', row.signature, row.prosecdef ? 'definer' : 'invoker');
    put('execute', row.signature, digest(row.grants.sort()));
  }
  const triggers = await query(`
    select c.relname,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid) as definition
    from pg_trigger t join pg_class c on c.oid=t.tgrelid
    where c.relnamespace=to_regnamespace($1) and not t.tgisinternal order by 1,2`);
  for (const row of triggers) {
    put('trigger', row.relname + '.' + row.tgname, digest([row.tgenabled, row.definition]));
  }
  return snapshot;
}
