-- Least-privilege email access. Users may read their own email; only admins
-- can retrieve another account's email through the guarded helper.
revoke select (email) on app_users from findnearpg_api;

create function fn_visible_user_email(p_user_id uuid) returns text
language plpgsql stable security definer set search_path from current as $$
declare result text;
begin
  if current_app_user() is null or
     (p_user_id <> current_app_user() and not is_admin()) then
    raise exception 'not allowed to read this email' using errcode = '42501';
  end if;
  select email into result from app_users where id = p_user_id;
  return result;
end;
$$;
revoke execute on function fn_visible_user_email(uuid) from public;
grant execute on function fn_visible_user_email(uuid) to findnearpg_api;

-- Support permanent deletion while retaining the other party's booking
-- receipt. Deleted owner listings become anonymous archived shells; rooms and
-- photos are removed and historical rent/status remain on the booking row.
alter table properties alter column owner_id drop not null;
alter table properties drop constraint properties_owner_id_fkey;
alter table properties add constraint properties_owner_id_fkey
  foreign key (owner_id) references app_users(id) on delete set null;

alter table booking_requests alter column tenant_id drop not null;
alter table booking_requests drop constraint booking_requests_tenant_id_fkey;
alter table booking_requests add constraint booking_requests_tenant_id_fkey
  foreign key (tenant_id) references app_users(id) on delete set null;

alter table booking_requests alter column room_type_id drop not null;
alter table booking_requests drop constraint booking_requests_room_type_id_fkey;
alter table booking_requests add constraint booking_requests_room_type_id_fkey
  foreign key (room_type_id) references room_types(id) on delete set null;

alter table owner_profiles drop constraint owner_profiles_verified_by_fkey;
alter table owner_profiles add constraint owner_profiles_verified_by_fkey
  foreign key (verified_by) references app_users(id) on delete set null;

alter table moderation_events drop constraint moderation_events_actor_id_fkey;
alter table moderation_events add constraint moderation_events_actor_id_fkey
  foreign key (actor_id) references app_users(id) on delete set null;

create table account_deletion_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references app_users(id) on delete set null,
  file_paths text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'completed')),
  attempts int not null default 0 check (attempts >= 0),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
alter table account_deletion_jobs enable row level security;

create or replace function fn_my_bookings() returns table (
  id uuid, status text, rent_at_submission int, property_id uuid, message text,
  owner_note text, visit_at date, created_at timestamptz, property_title text,
  property_area text, room_type_name text, review_id uuid, is_live boolean
) language sql stable security definer set search_path from current as $$
  select b.id, b.status, b.rent_at_submission, b.property_id, b.message,
    b.owner_note, b.visit_at, b.created_at,
    coalesce(p.title, 'Removed listing'), coalesce(p.area, ''),
    coalesce(r.name, 'Room option removed'), rv.id,
    (p.status = 'approved' and p.archived_at is null)
  from booking_requests b
    join properties p on p.id = b.property_id
    left join room_types r on r.id = b.room_type_id
    left join reviews rv on rv.booking_id = b.id
  where b.tenant_id = current_app_user()
  order by b.created_at desc
$$;

create function fn_delete_my_account() returns uuid
language plpgsql security definer set search_path from current as $$
declare
  uid uuid := fn_require_user();
  account_email text;
  account_role text;
  property_ids uuid[];
  file_refs text[];
  job_id uuid;
  booking record;
begin
  select email, role into account_email, account_role
    from app_users where id = uid for update;
  if not found then raise exception 'account no longer exists' using errcode = 'FN404'; end if;
  if account_role = 'admin' and not exists (
    select 1 from app_users where role = 'admin' and id <> uid
  ) then
    raise exception 'another administrator must be provisioned first' using errcode = 'FN409';
  end if;

  for booking in
    select id from booking_requests
    where tenant_id = uid and status in ('requested', 'accepted') for update
  loop
    perform fn_cancel_booking(booking.id);
  end loop;
  -- Messages can contain personal contact details that do not belong in the
  -- other participant's retained receipt after the tenant account is erased.
  update booking_requests set message = null where tenant_id = uid;

  for booking in
    select b.id from booking_requests b join properties p on p.id = b.property_id
    where p.owner_id = uid and b.status in ('requested', 'accepted') for update of b
  loop
    perform fn_decide_booking(booking.id, 'decline', 'The listing is no longer available.');
  end loop;

  select coalesce(array_agg(id), '{}') into property_ids from properties where owner_id = uid;
  update booking_requests set owner_note = null where property_id = any(property_ids);
  select coalesce(array_agg(distinct storage_path), '{}') into file_refs from (
    select ph.storage_path from property_photos ph where ph.property_id = any(property_ids)
    union all
    select d.storage_path from owner_documents d where d.owner_id = uid and d.storage_path is not null
  ) refs;

  insert into account_deletion_jobs(user_id, file_paths)
    values (uid, file_refs) returning id into job_id;

  update auth_sessions set revoked_at = now()
    where user_id = uid and revoked_at is null;

  delete from email_tokens where lower(email) = lower(account_email);
  delete from mail_outbox where lower(to_email) = lower(account_email);
  delete from support_requests where user_id = uid;
  update moderation_events set actor_id = null, reason = null where actor_id = uid;
  delete from moderation_events where entity_type = 'owner_profile' and entity_id = uid;
  update moderation_events set reason = null
    where entity_type = 'property' and entity_id = any(property_ids);

  -- Content-review triggers must not treat this system cleanup as an owner edit
  -- or reject removal of the last room from an anonymized archived listing.
  perform set_config('app.user_id', '', true);
  perform set_config('app.role', 'system', true);

  delete from property_photos where property_id = any(property_ids);
  delete from shortlists where property_id = any(property_ids);
  update properties set
    owner_id = null,
    title = 'Removed listing',
    description = '',
    address = 'Removed listing',
    city = 'Bengaluru',
    area = 'Removed listing',
    gender_policy = 'coed',
    food_policy = 'none',
    amenities = '{}',
    status = 'archived',
    moderation_note = null,
    submitted_at = null,
    published_at = null,
    archived_at = coalesce(archived_at, now()),
    is_demo = false,
    updated_at = now()
  where id = any(property_ids);
  delete from room_types where property_id = any(property_ids);

  delete from app_users where id = uid;
  return job_id;
end;
$$;

revoke execute on function fn_my_bookings() from public;
grant execute on function fn_my_bookings() to findnearpg_api;
revoke execute on function fn_delete_my_account() from public;
grant execute on function fn_delete_my_account() to findnearpg_api;

-- Foreign-key indexes found missing during the local catalog audit.
create index owner_profiles_verified_by_idx on owner_profiles (verified_by);
create index shortlists_property_idx on shortlists (property_id);
create index booking_requests_room_type_idx on booking_requests (room_type_id);
create index reviews_tenant_idx on reviews (tenant_id);
create index moderation_events_actor_idx on moderation_events (actor_id);
create index support_requests_user_idx on support_requests (user_id);
