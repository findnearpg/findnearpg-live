\set ON_ERROR_STOP on
-- Manual DBA action on a dedicated database only. Never part of app startup.
-- Verify project and TLS independently. Run with psql -X -w, expected_db
-- and runtime_login first. Without approved_acl_sha256 this is read-only.
-- Inventory other consumers and pre-grant legitimate TEMP access explicitly.
-- Capture the database ACL and grants in the restricted change record.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
SELECT current_database() = :'expected_db'
  AND current_database() NOT IN ('template0', 'template1')
  AND current_user <> :'runtime_login'
  AND EXISTS (SELECT FROM pg_roles WHERE rolname = :'runtime_login'
              AND rolcanlogin AND NOT (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication)
              AND pg_has_role(oid,'findnearpg_runtime','MEMBER'))
  AND to_regclass('findnearpg.schema_migrations') IS NOT NULL AS target_ok
\gset
\if :target_ok
\else
  DO $$ BEGIN RAISE EXCEPTION 'Unexpected target or runtime principal'; END $$;
\endif
SELECT encode(sha256(convert_to(json_build_array(d.oid,d.datname,d.datdba,
        coalesce(d.datacl,acldefault('d',d.datdba)),:'runtime_login'::text)::text,'UTF8')), 'hex') AS acl_sha256,
       EXISTS (SELECT FROM aclexplode(coalesce(d.datacl,acldefault('d',d.datdba)))
               WHERE grantee=0 AND privilege_type='TEMPORARY') AS public_temp
FROM pg_database d WHERE d.datname=current_database()
\gset
\echo Reviewed-database-fingerprint :acl_sha256 PUBLIC-TEMP :public_temp
\if :{?approved_acl_sha256}
  -- Approval must explicitly cover removing TEMP from PUBLIC on this database.
  SELECT :'approved_acl_sha256' = :'acl_sha256' AND :'public_temp'::boolean
         AND :'approved_action' = 'remove-public-temp-on-dedicated-database' AS approved
  \gset
  \if :approved
    REVOKE TEMPORARY ON DATABASE :"expected_db" FROM PUBLIC;
    SELECT NOT EXISTS (
      SELECT FROM pg_roles WHERE pg_has_role(:'runtime_login',oid,'MEMBER')
        AND has_database_privilege(oid,current_database(),'TEMP')
    ) AS restricted
    \gset
    \if :restricted
      COMMIT;
      \echo TEMP change committed. Reconnect and verify application and other database users.
    \else
      ROLLBACK;
      DO $$ BEGIN RAISE EXCEPTION 'Runtime retains TEMP via another grant. Change rolled back'; END $$;
    \endif
  \else
    ROLLBACK;
    DO $$ BEGIN RAISE EXCEPTION 'Approval, grant or fingerprint mismatch. No change'; END $$;
  \endif
\else
  ROLLBACK;
  \echo Inventory only. No change.
\endif
