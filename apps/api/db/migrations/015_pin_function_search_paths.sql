-- Capture the runner's trusted application schema followed by pg_temp.
-- These remain invoker routines. No new execute grants are needed.
alter function current_app_user() set search_path = pg_catalog, pg_temp;
alter function current_app_role() set search_path = pg_catalog, pg_temp;
alter function set_updated_at() set search_path = pg_catalog, pg_temp;
alter function guard_user_update() set search_path from current;
alter function guard_room_write() set search_path from current;
alter function guard_property_write() set search_path from current;
alter function fn_require_user() set search_path from current;
alter function fn_require_admin() set search_path from current;

-- Preserve the OR of the two permissive SELECT policies from 002 and 005.
-- The separate column-level restriction on email remains in force.
alter policy app_users_select on app_users
  using (id = current_app_user() or is_admin() or shares_booking_with_owner(id));
drop policy app_users_select_counterparty on app_users;
