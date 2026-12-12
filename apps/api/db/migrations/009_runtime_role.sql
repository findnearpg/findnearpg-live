-- Staging/production operators provision a separate LOGIN role as a member
-- of this restricted NOLOGIN group. Never use the migration owner for API
-- request traffic.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'findnearpg_runtime') then
    create role findnearpg_runtime nologin inherit;
  elsif exists (
    select 1 from pg_roles where rolname = 'findnearpg_runtime'
      and (rolcanlogin or rolsuper or rolbypassrls or rolcreaterole or rolcreatedb)
  ) then
    raise exception 'findnearpg_runtime must be a restricted, non-login role';
  end if;
  grant findnearpg_api to findnearpg_runtime;
end
$$;
