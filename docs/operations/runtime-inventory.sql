\set ON_ERROR_STOP on
-- Aggregate evidence only. Use psql -X -w with expected_db, runtime_login and migration_login.
-- Check project, server, authorization and TLS independently before connecting.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '2s';
SELECT current_database() = :'expected_db' AND :'runtime_login' <> :'migration_login'
   AND EXISTS (SELECT FROM pg_roles WHERE rolname = :'runtime_login' AND rolcanlogin)
   AND EXISTS (SELECT FROM pg_roles WHERE rolname = :'migration_login' AND rolcanlogin)
   AND to_regclass('findnearpg.schema_migrations') IS NOT NULL AS target_ok
\gset
\if :target_ok
\else
  \echo 'Unexpected database, login pair or missing private schema. Stop.'
  SELECT 1/0;
\endif
WITH reachable AS (
  SELECT * FROM pg_roles WHERE pg_has_role(:'runtime_login', oid, 'MEMBER')
)
SELECT count(*) AS reachable_roles,
  count(*) FILTER (WHERE rolname NOT IN (:'runtime_login','findnearpg_runtime','findnearpg_api')) AS extra_memberships,
  count(*) FILTER (WHERE rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication) AS elevated,
  count(*) FILTER (WHERE rolname <> :'runtime_login' AND rolcanlogin) AS other_logins,
  bool_or(has_database_privilege(oid,current_database(),'TEMP')) AS can_temp,
  bool_or(has_database_privilege(oid,current_database(),'CREATE')) AS can_create_schema,
  bool_or(EXISTS (SELECT FROM pg_namespace n WHERE has_schema_privilege(reachable.oid,n.oid,'CREATE')
                  AND n.nspname !~ '^pg_(toast_)?temp_')) AS can_create_objects,
  bool_or(rolname='findnearpg_api') AS api_role,
  bool_or(rolname='findnearpg_runtime') AS runtime_group,
  (SELECT count(*) FROM pg_class c JOIN reachable r ON r.oid=c.relowner WHERE c.relnamespace='findnearpg'::regnamespace) AS owned_relations,
  (SELECT count(*) FROM pg_namespace n JOIN reachable r ON r.oid=n.nspowner WHERE n.nspname='findnearpg') AS owned_schema,
  (SELECT count(*) FROM pg_proc p JOIN reachable r ON r.oid=p.proowner WHERE p.pronamespace='findnearpg'::regnamespace) AS owned_routines
FROM reachable;
SELECT count(*) AS provider_roles_present,
  count(*) FILTER (WHERE has_schema_privilege(oid,'findnearpg','USAGE')) AS provider_roles_with_usage
FROM pg_roles WHERE rolname IN ('anon','authenticated');
SELECT count(*) AS policies FROM pg_policies WHERE schemaname='findnearpg';
SELECT count(*) AS identities FROM information_schema.columns WHERE table_schema='findnearpg' AND is_identity='YES';
SELECT count(*) AS indexes,count(*) FILTER(WHERE NOT indisvalid OR NOT indisready) AS unusable
FROM pg_index JOIN pg_class ON oid=indrelid WHERE relnamespace='findnearpg'::regnamespace;
-- The deletion-job FK is a single column. A non-null partial index covers
-- equality lookups for that FK. Do not assume other partial predicates qualify.
SELECT count(*) AS foreign_keys_without_matching_leading_index FROM pg_constraint k
WHERE k.contype='f' AND k.connamespace='findnearpg'::regnamespace AND NOT EXISTS (
  SELECT FROM pg_index i WHERE i.indrelid=k.conrelid AND i.indisvalid AND i.indisready
    AND (i.indpred IS NULL OR (
      k.conrelid='findnearpg.account_deletion_jobs'::regclass
      AND k.conname='account_deletion_jobs_user_id_fkey'
      AND cardinality(k.conkey)=1
      AND pg_get_expr(i.indpred,i.indrelid)='(user_id IS NOT NULL)'
    )) AND i.indnkeyatts >= cardinality(k.conkey)
    AND (i.indkey::smallint[])[0:cardinality(k.conkey)-1]=k.conkey);
SELECT count(*) AS unexpected_definer_paths FROM pg_proc
WHERE pronamespace='findnearpg'::regnamespace AND prosecdef
  AND NOT coalesce(proconfig @> ARRAY['search_path=findnearpg, pg_temp'],false);
ROLLBACK;
