\set ON_ERROR_STOP on
-- Supplemental denial tests for the Phase 2 private schema on PostgreSQL 15.
-- Verify project, TLS peer and authorization independently before connecting.
-- psql -X -w -v expected_db=... -v runtime_login=... -v migration_login=... -f ...
-- Run alongside runtime-inventory.sql, once per deployment and after ACL edits.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';

WITH reachable AS (
  SELECT * FROM pg_roles WHERE pg_has_role(:'runtime_login', oid, 'MEMBER')
), relations AS (
  SELECT * FROM pg_class
  WHERE relnamespace='findnearpg'::regnamespace AND relkind IN ('r','p')
), sensitive AS (
  SELECT * FROM relations WHERE relname IN
    ('schema_migrations','auth_sessions','email_tokens','mail_outbox','account_deletion_jobs','rate_limit_buckets')
), definers AS (
  SELECT * FROM pg_proc WHERE pronamespace='findnearpg'::regnamespace AND prosecdef
), checks AS (
  SELECT
    current_database()=:'expected_db' AND :'runtime_login'<>:'migration_login'
      AND EXISTS (SELECT FROM pg_roles WHERE rolname=:'migration_login' AND rolcanlogin)
      AND EXISTS (SELECT FROM reachable WHERE rolname=:'runtime_login' AND rolcanlogin)
      AND :'runtime_login' NOT IN ('findnearpg_api','findnearpg_runtime') AS target_ok,
    (SELECT count(*)=3 FROM reachable)
      AND NOT EXISTS (
        SELECT FROM reachable r WHERE r.rolname NOT IN (:'runtime_login','findnearpg_runtime','findnearpg_api')
          OR (r.rolname<>:'runtime_login' AND r.rolcanlogin)
          OR r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication
          OR has_database_privilege(r.oid,current_database(),'TEMP,CREATE')
          OR EXISTS (SELECT FROM pg_auth_members m WHERE m.member=r.oid AND m.admin_option)
          OR EXISTS (SELECT FROM pg_namespace n WHERE has_schema_privilege(r.oid,n.oid,'CREATE'))
          OR EXISTS (SELECT FROM relations c WHERE c.relowner=r.oid)
          OR EXISTS (SELECT FROM definers p WHERE p.proowner=r.oid)
      ) AS roles_ok,
    (SELECT count(*)=19 AND bool_and(relrowsecurity) FROM relations)
      AND NOT EXISTS (SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated')
                      AND has_schema_privilege(oid,'findnearpg','USAGE')) AS rls_ok,
    (SELECT count(*)=6 FROM sensitive)
      AND NOT EXISTS (
        SELECT FROM reachable r CROSS JOIN sensitive s
        WHERE has_any_column_privilege(r.oid,s.oid,'SELECT,INSERT,UPDATE,REFERENCES')
           OR has_table_privilege(r.oid,s.oid,'DELETE,TRUNCATE,TRIGGER')
      )
      AND NOT EXISTS (
        SELECT FROM reachable r WHERE
          has_column_privilege(r.oid,'findnearpg.app_users','email','SELECT')
          OR has_column_privilege(r.oid,'findnearpg.app_users','password_hash','SELECT')
      ) AS private_data_ok,
    (SELECT count(*)=21 FROM definers)
      AND NOT EXISTS (
        SELECT FROM definers p WHERE
          NOT coalesce(p.proconfig @> ARRAY['search_path=findnearpg, pg_temp'],false)
          OR EXISTS (SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
                     WHERE a.grantee=0 AND a.privilege_type='EXECUTE')
      )
      AND NOT EXISTS (
        SELECT FROM reachable r WHERE
          has_function_privilege(r.oid,'findnearpg.fn_notify(uuid,text,text,text,text,uuid)','EXECUTE')
          OR has_function_privilege(r.oid,'findnearpg.review_listing_content()','EXECUTE')
      ) AS functions_ok
)
SELECT *, coalesce(target_ok AND roles_ok AND rls_ok AND private_data_ok AND functions_ok,false) AS accepted
FROM checks
\gset
\echo target :target_ok roles :roles_ok rls :rls_ok private_data :private_data_ok functions :functions_ok
ROLLBACK;
\if :accepted
  \echo Phase 2 access regression passed.
\else
  DO $$ BEGIN RAISE EXCEPTION 'Phase 2 access regression failed'; END $$;
\endif
