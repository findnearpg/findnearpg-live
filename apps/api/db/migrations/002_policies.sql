-- Row level security. Every row the API can see is gated here, on the role the
-- request runs as (SET LOCAL ROLE findnearpg_api) and the authenticated user
-- (SET LOCAL app.user_id). Admin power never comes from the client payload.

create or replace function current_app_user() returns uuid
language sql stable as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

create or replace function current_app_role() returns text
language sql stable as $$
  select coalesce(nullif(current_setting('app.role', true), ''), 'anon')
$$;

-- Security definer so policies on app_users never recurse.
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from app_users
    where id = current_app_user() and role = 'admin'
  )
$$;

-- ---------------------------------------------------------------------------
create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger app_users_updated_at before update on app_users
  for each row execute function set_updated_at();
create trigger owner_profiles_updated_at before update on owner_profiles
  for each row execute function set_updated_at();
create trigger properties_updated_at before update on properties
  for each row execute function set_updated_at();
create trigger room_types_updated_at before update on room_types
  for each row execute function set_updated_at();
create trigger booking_requests_updated_at before update on booking_requests
  for each row execute function set_updated_at();

-- Accounts are immutable except profile fields; role and email never change
-- from an app request.
create or replace function guard_user_update() returns trigger
language plpgsql as $$
begin
  if current_user <> 'findnearpg_api' then
    return new;
  end if;
  if new.role <> old.role and not is_admin() then
    raise exception 'role cannot be changed' using errcode = '42501';
  end if;
  if lower(new.email) <> lower(old.email) then
    raise exception 'email cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger app_users_guard before update on app_users
  for each row execute function guard_user_update();

-- ---------------------------------------------------------------------------
-- Property status: owners may only move content through moderation, admins
-- decide. Content edits on an approved listing re-enter moderation.
-- ---------------------------------------------------------------------------
create or replace function guard_property_write() returns trigger
language plpgsql as $$
declare
  content_changed boolean;
begin
  if current_user <> 'findnearpg_api' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if not is_admin() then
      if new.owner_id <> current_app_user() then
        raise exception 'property owner must be the current user' using errcode = '42501';
      end if;
      if new.status not in ('draft') then
        raise exception 'new listings start as draft' using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  if new.owner_id <> old.owner_id then
    raise exception 'property owner cannot be changed' using errcode = '42501';
  end if;

  if is_admin() then
    return new;
  end if;

  if new.status <> old.status then
    if not (
      (old.status = 'draft' and new.status in ('pending', 'draft')) or
      (old.status = 'rejected' and new.status in ('draft', 'pending')) or
      (old.status = 'pending' and new.status in ('draft', 'pending')) or
      (old.status = 'approved' and new.status = 'archived') or
      (old.status = 'archived' and new.status = 'pending')
    ) then
      raise exception 'invalid listing status change: % -> %', old.status, new.status
        using errcode = '42501';
    end if;
    if new.status in ('draft', 'pending') then
      new.moderation_note = null;
    end if;
  end if;

  content_changed :=
    new.title is distinct from old.title or
    new.description is distinct from old.description or
    new.address is distinct from old.address or
    new.city is distinct from old.city or
    new.area is distinct from old.area or
    new.gender_policy is distinct from old.gender_policy or
    new.food_policy is distinct from old.food_policy or
    new.amenities is distinct from old.amenities;

  if content_changed and old.status = 'approved' then
    new.status := 'pending';
    new.published_at := null;
    new.moderation_note := null;
    new.submitted_at := now();
  end if;

  return new;
end;
$$;
create trigger properties_guard before insert or update on properties
  for each row execute function guard_property_write();

-- Rooms stay sane even on a direct write.
create or replace function guard_room_write() returns trigger
language plpgsql as $$
begin
  if new.available_beds < 0 or new.available_beds > new.total_beds then
    raise exception 'available beds must be between 0 and total beds' using errcode = '22000';
  end if;
  if new.monthly_rent <= 0 then
    raise exception 'rent must be positive' using errcode = '22000';
  end if;
  return new;
end;
$$;
create trigger room_types_guard before insert or update on room_types
  for each row execute function guard_room_write();

-- ---------------------------------------------------------------------------
-- Grants: read broadly, write narrowly. mail_outbox and email_tokens stay
-- server-only (no grants, RLS enabled with no policies for the API role).
-- ---------------------------------------------------------------------------
grant select on app_users, owner_profiles, owner_documents, properties,
  property_photos, room_types, shortlists, booking_requests, reviews,
  moderation_events, notifications, support_requests, plan_definitions
  to findnearpg_api;

grant update (full_name, phone) on app_users to findnearpg_api;

grant insert, update on owner_profiles to findnearpg_api;
grant insert, delete on owner_documents to findnearpg_api;

grant insert (owner_id, title, description, address, city, area, gender_policy,
  food_policy, amenities, status, submitted_at), update on properties
  to findnearpg_api;

grant insert, update, delete on property_photos to findnearpg_api;
grant insert, update, delete on room_types to findnearpg_api;

grant insert, delete on shortlists to findnearpg_api;

grant insert, insert (email, category, message, user_id) on support_requests to findnearpg_api;
grant update (status) on support_requests to findnearpg_api;

grant update (read_at) on notifications to findnearpg_api;
grant select on auth_sessions to findnearpg_api;
grant delete on auth_sessions to findnearpg_api;

grant execute on all functions in schema public to findnearpg_api;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------
alter table app_users enable row level security;
create policy app_users_select on app_users for select
  using (id = current_app_user() or is_admin());
create policy app_users_update on app_users for update
  using (id = current_app_user()) with check (id = current_app_user());

alter table auth_sessions enable row level security;
create policy auth_sessions_own on auth_sessions for select
  using (user_id = current_app_user() or is_admin());
create policy auth_sessions_delete on auth_sessions for delete
  using (user_id = current_app_user());

alter table email_tokens enable row level security;
-- no policies: nothing from the API role

alter table mail_outbox enable row level security;
-- no policies: server-side mail sink only

alter table owner_profiles enable row level security;
create policy owner_profiles_select on owner_profiles for select
  using (
    user_id = current_app_user()
    or is_admin()
    or verification_status = 'approved'
  );
create policy owner_profiles_insert on owner_profiles for insert
  with check (user_id = current_app_user());
create policy owner_profiles_update on owner_profiles for update
  using (user_id = current_app_user())
  with check (user_id = current_app_user());

alter table owner_documents enable row level security;
create policy owner_documents_select on owner_documents for select
  using (owner_id = current_app_user() or is_admin());
create policy owner_documents_insert on owner_documents for insert
  with check (owner_id = current_app_user());
create policy owner_documents_delete on owner_documents for delete
  using (owner_id = current_app_user() or is_admin());

alter table properties enable row level security;
create policy properties_select on properties for select
  using (
    (status = 'approved' and archived_at is null)
    or owner_id = current_app_user()
    or is_admin()
  );
create policy properties_insert on properties for insert
  with check (owner_id = current_app_user() or is_admin());
create policy properties_update on properties for update
  using (owner_id = current_app_user() or is_admin())
  with check (owner_id = current_app_user() or is_admin());
create policy properties_delete on properties for delete
  using (owner_id = current_app_user() or is_admin());

alter table property_photos enable row level security;
create policy property_photos_select on property_photos for select
  using (exists (select 1 from properties p where p.id = property_id));
create policy property_photos_write on property_photos for insert
  with check (exists (
    select 1 from properties p where p.id = property_id and p.owner_id = current_app_user()
  ));
create policy property_photos_update on property_photos for update
  using (exists (
    select 1 from properties p where p.id = property_id and p.owner_id = current_app_user()
  ));
create policy property_photos_delete on property_photos for delete
  using (exists (
    select 1 from properties p where p.id = property_id and p.owner_id = current_app_user()
  ));

alter table room_types enable row level security;
create policy room_types_select on room_types for select
  using (exists (select 1 from properties p where p.id = property_id));
create policy room_types_insert on room_types for insert
  with check (exists (
    select 1 from properties p where p.id = property_id and p.owner_id = current_app_user()
  ));
create policy room_types_update on room_types for update
  using (exists (
    select 1 from properties p where p.id = property_id and p.owner_id = current_app_user()
  ));
create policy room_types_delete on room_types for delete
  using (exists (
    select 1 from properties p where p.id = property_id and p.owner_id = current_app_user()
  ));

alter table shortlists enable row level security;
create policy shortlists_own on shortlists for select
  using (tenant_id = current_app_user());
create policy shortlists_insert on shortlists for insert
  with check (tenant_id = current_app_user());
create policy shortlists_delete on shortlists for delete
  using (tenant_id = current_app_user());

alter table booking_requests enable row level security;
create policy booking_requests_select on booking_requests for select
  using (
    tenant_id = current_app_user()
    or is_admin()
    or exists (
      select 1 from properties p
      where p.id = property_id and p.owner_id = current_app_user()
    )
  );
-- No insert/update grants: every state change goes through a function below.

alter table reviews enable row level security;
create policy reviews_select on reviews for select
  using (status = 'published' or tenant_id = current_app_user() or is_admin());

alter table moderation_events enable row level security;
create policy moderation_events_admin on moderation_events for select
  using (is_admin());

alter table notifications enable row level security;
create policy notifications_select on notifications for select
  using (user_id = current_app_user());
create policy notifications_update on notifications for update
  using (user_id = current_app_user())
  with check (user_id = current_app_user());

alter table support_requests enable row level security;
create policy support_requests_select on support_requests for select
  using (user_id = current_app_user() or is_admin());
create policy support_requests_insert on support_requests for insert
  with check (user_id is null or user_id = current_app_user() or is_admin());
create policy support_requests_update on support_requests for update
  using (is_admin());

alter table plan_definitions enable row level security;
create policy plan_definitions_select on plan_definitions for select
  using (is_active or is_admin());
