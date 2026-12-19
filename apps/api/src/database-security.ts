import expectations from '../db/security-expectations.json' with { type: 'json' };
import { catalog, digest, readOnly, type Reader, type Schema, type Snapshot } from './security-catalog.js';

function reference(schema: Schema): Snapshot {
  const data: Record<Schema | 'common', Snapshot> = expectations;
  return { ...data.common, ...data[schema] };
}

// A success report describes only controls that matched the entire live catalog.
export function inventory(schema: Schema) {
  const expected = reference(schema);
  return {
    schema, profile: digest(expected), tables: Object.keys(expected.relation!).length,
    policies: Object.keys(expected.policy!).length, routines: Object.keys(expected.routine!).length,
    definers: Object.values(expected.definer!).filter(value => value === 'definer').length,
    triggers: Object.keys(expected.trigger!).length,
  };
}

const migrations = [
  '001_schema.sql', '002_policies.sql', '003_functions.sql', '004_plans.sql',
  '005_owner_counterparty.sql', '006_moderation_and_privileges.sql', '007_support_cooldown.sql',
  '008_privilege_deletion_and_indexes.sql', '009_runtime_role.sql', '010_shared_rate_limits.sql',
  '011_deletion_job_user_index.sql', '012_discovery.sql', '013_admin_actions.sql', '014_google_signin.sql',
  '015_pin_function_search_paths.sql', '016_restore_archived_property.sql',
];

const actions: Record<string, string> = {
  identity: 'Verify the target, owner, connection identity and schema against the approved record.',
  reader: 'Use an independent non-member catalog reader without application grants.',
  ledger: 'Compare the ledger with the signed migration set before continuing.',
  role_membership: 'Review the membership chain. Restore only the two approved non-login groups.',
  admin_option: 'Remove unapproved delegation on the affected membership after DBA review.',
  role_privilege: 'Remove elevated flags and database CREATE or TEMP at the granting role.',
  schema_create: 'Review effective CREATE grants on every schema, including PUBLIC.',
  schema_acl: 'Restore approved schema usage, owner and trusted writers.',
  email_privacy: 'Remove raw email access at its grant source and retest guarded reads.',
  table_acl: 'Review table and column grants against the migration baseline.',
  relation: 'Reconcile unexpected, missing or replaced relations with the approved schema.',
  rls: 'Restore the approved RLS enablement and force flags before admitting traffic.',
  policy: 'Restore the reviewed policy including roles, predicates and write checks.',
  owner: 'Restore the approved object owner. Do not delegate ownership to request roles.',
  definer: 'Review definer status and remove unauthorized routines through an approved change.',
  search_path: 'Restore the exact trusted schema followed by pg_temp on the definer.',
  public_execute: 'Review default ACLs and remove PUBLIC execution on the definer.',
  execute: 'Restore the exact routine execution grants from the reviewed migrations.',
  routine: 'Compare the routine definition with the approved migration before restoring it.',
  trigger: 'Reconcile trigger binding, definition and enablement with the approved migrations.',
  index: 'Verify migration 011, index validity and its approved non-null predicate.',
  unavailable: 'Check identity, TLS, connectivity, catalog visibility and the installed control files.',
};

export function violation(category: string, object: string, expected: string, observed: string) {
  return { severity: 'high', category, object, expected, observed,
    remediation: actions[category] ?? actions.unavailable! };
}
export type Finding = ReturnType<typeof violation>;
export type Target = { schema: Schema; database: string; runtime: string; owner: string; reader?: string };
export class DatabaseGateError extends Error {
  constructor(readonly findings: Finding[]) {
    super('APP_DATABASE_URL is not restricted or database security verification failed');
    this.name = 'DatabaseGateError';
  }
}

// Never echo unreviewed database identifiers, SQL bodies, ACL text or connection errors.
function compare(expected: Snapshot, live: Snapshot, findings: Finding[]) {
  for (const group of new Set([...Object.keys(expected), ...Object.keys(live)])) {
    const approved = expected[group] ?? {};
    const actual = live[group] ?? {};
    for (const key of new Set([...Object.keys(approved), ...Object.keys(actual)])) {
      const known = Object.hasOwn(approved, key);
      const before = known ? approved[key]! : 'absent';
      const after = Object.hasOwn(actual, key) ? actual[key]! : 'absent';
      if (before === after) continue;
      const object = known ? key : 'unapproved-' + group + '-' + digest(key).slice(0, 16);
      findings.push(violation(group, object, before, after));
    }
  }
}

export async function checkLedger(client: Reader, schema: Schema, owner: string): Promise<Finding[]> {
  // Do not read through a replacement view or a ledger under untrusted ownership.
  const ledger = await client.query(`
    select 1 from pg_class c where c.relnamespace=to_regnamespace($1)
      and c.relname='schema_migrations' and c.relkind='r' and c.relowner=$2::regrole
      and c.relrowsecurity and not c.relhasrules and not c.relhassubclass`, [schema, owner]);
  if (ledger.rowCount !== 1) {
    return [violation('ledger', 'schema_migrations', 'protected ordinary table', 'invalid or absent')];
  }
  // Only these two constant SQL statements can address the ledger.
  const result = await client.query(schema === 'findnearpg'
    ? 'select name from only findnearpg.schema_migrations order by name collate "C"'
    : 'select name from only public.schema_migrations order by name collate "C"');
  const names = result.rows.map(row => row.name);
  return digest(names) === digest(migrations) ? [] :
    [violation('ledger', 'schema_migrations', digest(migrations), digest(names))];
}

export async function inspectSecurity(client: Reader, target: Target): Promise<Finding[]> {
  const { schema, runtime, owner, database, reader } = target;
  const findings: Finding[] = [];
  const expected = reference(schema);
  const check = (bad: boolean, category: string, object: string, required: string, observed: string) => {
    if (bad) findings.push(violation(category, object, required, observed));
  };
  return readOnly(client, async () => {
    const identity = (await client.query(`
      select session_user=current_user and current_user=$1 and current_database()=$2
        and current_setting('transaction_read_only')='on' as valid,
        exists (select from pg_roles where rolname=$3) as owner_exists`,
    [reader ?? runtime, database, owner])).rows[0];
    if (!identity?.valid || !identity.owner_exists || runtime === owner ||
        (reader && (reader === runtime || reader === owner))) {
      return [violation('identity', 'database/session', 'approved distinct identities', 'mismatch')];
    }

    // Check the login and every role it can reach, including NOINHERIT edges.
    const roles = (await client.query(`
      with chain as (select * from pg_roles where pg_has_role($1::name,oid,'MEMBER'))
      select r.rolname,
        r.rolcanlogin=(r.rolname=$1) and r.rolinherit as valid_login,
        r.rolsuper or r.rolbypassrls or r.rolcreaterole or r.rolcreatedb or r.rolreplication
          or has_database_privilege(r.oid,current_database(),'CREATE,TEMP') as elevated,
        exists (select from pg_auth_members m where m.member=r.oid and m.admin_option) as delegation,
        exists (select from pg_namespace n where has_schema_privilege(r.oid,n.oid,'CREATE')) as ddl,
        has_column_privilege(r.oid,(select oid from pg_class where relnamespace=to_regnamespace($2)
          and relname='app_users'),'email','SELECT') as email,
        has_schema_privilege(r.oid,$2::text,'USAGE') as usage,
        array(select g.rolname::text from pg_auth_members m join pg_roles g on g.oid=m.roleid
              where m.member=r.oid) as parents
      from chain r`, [runtime, schema])).rows;
    const chain = [runtime, 'findnearpg_runtime', 'findnearpg_api'];
    check(roles.length !== 3 || !chain.every(n => roles.some(r => r.rolname === n)),
      'role_membership', 'runtime chain', 'login → runtime → API', 'missing or extra membership');
    for (const role of roles) {
      const index = chain.indexOf(role.rolname);
      const label = ['runtime login', 'findnearpg_runtime', 'findnearpg_api'][index] ?? 'unexpected role';
      const parent = chain[index + 1];
      check(index < 0 || !role.valid_login || role.parents.length !== (parent ? 1 : 0) ||
        (parent !== undefined && role.parents[0] !== parent), 'role_membership', label, 'approved role graph', 'unexpected edge or flags');
      check(role.delegation, 'admin_option', label, 'no ADMIN OPTION', 'delegation enabled');
      check(role.elevated, 'role_privilege', label, 'no elevated flags, TEMP or CREATE', 'excess privilege');
      check(role.ddl, 'schema_create', label, 'no schema CREATE', 'CREATE available');
      check(!role.usage, 'schema_acl', label, 'application schema USAGE', 'missing');
      check(role.email, 'email_privacy', 'app_users.email', 'guarded only', 'SELECT via ' + label);
    }

    const ns = (await client.query(`
      select n.nspowner=$2::regrole or (n.nspname='public' and n.nspowner='pg_database_owner'::regrole
        and (select datdba=$2::regrole from pg_database where datname=current_database())) as owner_ok,
        exists (select from pg_roles r where r.rolname in ('anon','authenticated')
                 and has_schema_privilege(r.oid,n.oid,'USAGE')) as exposed,
        exists (select from aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
                where a.grantee<>n.nspowner and
                 (a.privilege_type='CREATE' or a.is_grantable or
                  (a.grantee=0 and n.nspname<>'public') or
                  (a.grantee<>0 and a.grantee<>'findnearpg_api'::regrole))) as extra
      from pg_namespace n where n.nspname=$1`, [schema, owner])).rows[0];
    check(!ns || !ns.owner_ok || ns.extra || (schema === 'findnearpg' && ns.exposed),
      'schema_acl', schema, 'trusted owner and writers, restricted usage', 'unexpected schema ACL or owner');

    const objects = (await client.query(`
      select c.relname::text as key, c.relowner=$2::regrole as owned, false as privileged,
        true as path_ok, false as open from pg_class c
        where c.relnamespace=to_regnamespace($1) and c.relkind in ('r','p','v','m','f','S')
      union all
      select p.oid::regprocedure::text, p.proowner=$2::regrole, p.prosecdef,
        coalesce(p.proconfig=array['search_path=' || $1 || ', pg_temp'],false),
        exists (select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
                where a.grantee=0 and a.privilege_type='EXECUTE')
      from pg_proc p where p.pronamespace=to_regnamespace($1)`, [schema, owner])).rows;
    for (const row of objects) {
      const name = Object.hasOwn(expected.relation!, row.key) || Object.hasOwn(expected.routine!, row.key)
        ? row.key : 'unapproved-' + digest(row.key).slice(0, 16);
      check(!row.owned, 'owner', name, 'approved owner', 'unexpected owner');
      check(row.privileged && !row.path_ok, 'search_path', name, schema + ', pg_temp', 'unsafe settings');
      check(row.privileged && row.open, 'public_execute', name, 'no PUBLIC execute', 'PUBLIC execute');
    }
    const index = await client.query(`
      select 1 from pg_index i join pg_class c on c.oid=i.indexrelid
      join pg_class t on t.oid=i.indrelid
      where t.relnamespace=to_regnamespace($1) and t.relname='account_deletion_jobs'
        and c.relname='account_deletion_jobs_user_idx' and i.indisvalid and i.indisready
        and pg_get_indexdef(i.indexrelid,1,true)='user_id'
        and pg_get_expr(i.indpred,i.indrelid)='(user_id IS NOT NULL)'`, [schema]);
    check(index.rowCount !== 1, 'index', 'account_deletion_jobs_user_idx',
      'valid partial index on user_id', 'absent or incompatible');
    compare(expected, await catalog(client, schema), findings);
    if (reader) {
      const restricted = (await client.query(`
        select not (rolsuper or rolbypassrls or rolcreatedb or rolcreaterole or rolreplication
          or has_database_privilege(current_user,current_database(),'TEMP,CREATE')
          or exists (select from pg_auth_members m where m.member=r.oid)
          or exists (select from pg_namespace n where has_schema_privilege(r.oid,n.oid,'CREATE'))
          or exists (select from pg_class c where c.relnamespace=to_regnamespace($1) and c.relkind in ('r','p','v','m','f')
            and (has_table_privilege(r.oid,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')
              or has_any_column_privilege(r.oid,c.oid,'INSERT,UPDATE,REFERENCES')
              or has_any_column_privilege(r.oid,c.oid,'SELECT')))
        ) as ok from pg_roles r where rolname=current_user`, [schema])).rows[0];
      check(!restricted?.ok, 'reader', 'verification identity', 'independent catalog reader', 'excess privilege');
    }
    return findings;
  });
}
