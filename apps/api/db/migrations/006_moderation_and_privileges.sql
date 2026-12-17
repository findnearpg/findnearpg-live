-- Restrict the application role to the columns used by profile and queue reads.
revoke select on app_users from findnearpg_api;
grant select (id, email, full_name, phone, role, email_verified_at) on app_users to findnearpg_api;
revoke select, delete on auth_sessions from findnearpg_api;
revoke insert, update on owner_profiles from findnearpg_api;

-- A renter can still read the booking receipt while the listing is under
-- review or archived. This does not grant access to unpublished listings.
create function fn_my_bookings() returns table (
  id uuid, status text, rent_at_submission int, property_id uuid, message text,
  owner_note text, visit_at date, created_at timestamptz, property_title text,
  property_area text, room_type_name text, review_id uuid, is_live boolean
) language sql stable security definer set search_path from current as $$
  select b.id, b.status, b.rent_at_submission, b.property_id, b.message,
    b.owner_note, b.visit_at, b.created_at, p.title, p.area, r.name, rv.id,
    (p.status = 'approved' and p.archived_at is null)
  from booking_requests b
    join properties p on p.id = b.property_id
    join room_types r on r.id = b.room_type_id
    left join reviews rv on rv.booking_id = b.id
  where b.tenant_id = current_app_user()
  order by b.created_at desc
$$;

-- Restrict only functions belonging to this application, including on hosts
-- that also install extensions in public.
do $$
declare f record;
begin
  for f in select oid::regprocedure as signature, proname from pg_proc
    where pronamespace = current_schema()::regnamespace and proname in (
      'fn_require_user','fn_require_admin','fn_notify','fn_submit_property',
      'fn_moderate_property','fn_archive_property','fn_update_availability',
      'fn_request_owner_verification','fn_moderate_owner','fn_create_booking',
      'fn_decide_booking','fn_complete_booking','fn_cancel_booking','fn_create_review',
      'fn_my_bookings','shares_booking_with_owner','is_admin','current_app_user','current_app_role'
    )
  loop
    execute format('revoke execute on function %s from public', f.signature);
    if f.proname = 'fn_notify' then
      execute format('revoke execute on function %s from findnearpg_api', f.signature);
    else
      execute format('grant execute on function %s to findnearpg_api', f.signature);
    end if;
  end loop;
end $$;

-- Availability can change in real time. Editing room descriptions, prices
-- or photos must pass the same review as edits to property details.
create function review_listing_content() returns trigger
language plpgsql security definer set search_path from current as $$
declare
  parent uuid := coalesce(new.property_id, old.property_id);
begin
  if current_app_user() is null then return null; end if;
  if tg_table_name = 'room_types' and tg_op = 'UPDATE' then
    if (old.name, old.sharing, old.monthly_rent, old.deposit)
      is not distinct from (new.name, new.sharing, new.monthly_rent, new.deposit)
      then return null;
    end if;
  end if;
  perform 1 from properties where id = parent for update;
  if tg_table_name = 'room_types' and tg_op = 'DELETE'
    and not exists (select 1 from room_types where property_id = parent) then
    raise exception 'Keep at least one room on the listing' using errcode = 'FN400';
  end if;
  update properties set status = 'pending', submitted_at = now(), published_at = null,
    moderation_note = null where id = parent and status = 'approved';
  return null;
end $$;
revoke execute on function review_listing_content() from public;
create trigger review_rooms after insert or delete or update of name, sharing, monthly_rent, deposit
  on room_types for each row execute function review_listing_content();
create trigger review_photos after insert or delete or update of storage_path, alt_text
  on property_photos for each row execute function review_listing_content();

create index support_requests_cooldown_idx on support_requests (lower(email), created_at desc);
create index properties_live_city_idx on properties (lower(city), published_at desc)
  where status = 'approved' and archived_at is null;
create index notifications_unread_idx on notifications (user_id) where read_at is null;
