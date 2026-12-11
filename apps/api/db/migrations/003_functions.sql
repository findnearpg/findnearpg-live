-- Transactional operations. All state transitions live here so the API only
-- translates and never re-implements a rule. Error codes:
--   FN400 invalid input, FN403 not allowed, FN404 missing, FN409 conflict.

create or replace function fn_require_user() returns uuid
language plpgsql stable as $$
declare
  uid uuid := current_app_user();
begin
  if uid is null then
    raise exception 'sign in required' using errcode = 'FN403';
  end if;
  return uid;
end;
$$;

create or replace function fn_require_admin() returns uuid
language plpgsql stable as $$
declare
  uid uuid := fn_require_user();
begin
  if not is_admin() then
    raise exception 'admin only' using errcode = 'FN403';
  end if;
  return uid;
end;
$$;

create or replace function fn_notify(
  p_user uuid, p_kind text, p_title text, p_body text,
  p_entity_type text default null, p_entity_id uuid default null
) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into notifications (user_id, kind, title, body, entity_type, entity_id)
  values (p_user, p_kind, p_title, coalesce(p_body, ''), p_entity_type, p_entity_id)
$$;

-- ---------------------------------------------------------------------------
-- Listings
-- ---------------------------------------------------------------------------
create or replace function fn_submit_property(p_property_id uuid)
returns properties
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := fn_require_user();
  prop properties;
  rooms int;
begin
  select * into prop from properties where id = p_property_id for update;
  if not found then
    raise exception 'listing not found' using errcode = 'FN404';
  end if;
  if prop.owner_id <> uid then
    raise exception 'not your listing' using errcode = 'FN403';
  end if;
  if prop.status not in ('draft', 'rejected', 'pending') then
    raise exception 'listing cannot be submitted from %', prop.status using errcode = 'FN409';
  end if;
  select count(*) into rooms from room_types where property_id = p_property_id;
  if rooms = 0 then
    raise exception 'add at least one room type before submitting' using errcode = 'FN400';
  end if;

  update properties
    set status = 'pending', submitted_at = coalesce(submitted_at, now()), moderation_note = null
    where id = p_property_id
    returning * into prop;

  insert into moderation_events (entity_type, entity_id, actor_id, action)
  values ('property', p_property_id, uid, 'submit');

  return prop;
end;
$$;

create or replace function fn_moderate_property(
  p_property_id uuid, p_action text, p_reason text default null
) returns properties
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  aid uuid := fn_require_admin();
  prop properties;
  owner_ok boolean;
begin
  if p_action not in ('approve', 'reject', 'archive') then
    raise exception 'unknown moderation action' using errcode = 'FN400';
  end if;
  if p_action = 'reject' and coalesce(btrim(p_reason), '') = '' then
    raise exception 'a rejection reason is required' using errcode = 'FN400';
  end if;

  select * into prop from properties where id = p_property_id for update;
  if not found then
    raise exception 'listing not found' using errcode = 'FN404';
  end if;

  if p_action = 'approve' then
    if prop.status not in ('pending', 'rejected') then
      raise exception 'only a pending listing can be approved' using errcode = 'FN409';
    end if;
    select exists (
      select 1 from owner_profiles o
      where o.user_id = prop.owner_id and o.verification_status = 'approved'
    ) into owner_ok;
    if not owner_ok then
      raise exception 'owner verification must be approved first' using errcode = 'FN409';
    end if;
    update properties
      set status = 'approved', published_at = coalesce(published_at, now()),
          moderation_note = null, archived_at = null
      where id = p_property_id returning * into prop;
    perform fn_notify(prop.owner_id, 'listing_approved', 'Listing approved',
      format('%s is now live in search.', prop.title), 'property', prop.id);
  elsif p_action = 'reject' then
    if prop.status not in ('pending', 'approved') then
      raise exception 'only a pending listing can be rejected' using errcode = 'FN409';
    end if;
    update properties
      set status = 'rejected', moderation_note = p_reason, published_at = null
      where id = p_property_id returning * into prop;
    perform fn_notify(prop.owner_id, 'listing_rejected', 'Listing needs changes',
      coalesce(p_reason, ''), 'property', prop.id);
  else
    update properties
      set status = 'archived', archived_at = now(), published_at = null
      where id = p_property_id returning * into prop;
    perform fn_notify(prop.owner_id, 'listing_archived', 'Listing archived',
      coalesce(p_reason, 'This listing is no longer shown in search.'), 'property', prop.id);
  end if;

  insert into moderation_events (entity_type, entity_id, actor_id, action, reason)
  values ('property', p_property_id, aid, p_action, p_reason);

  return prop;
end;
$$;

create or replace function fn_archive_property(p_property_id uuid)
returns properties
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := fn_require_user();
  prop properties;
begin
  select * into prop from properties where id = p_property_id for update;
  if not found then
    raise exception 'listing not found' using errcode = 'FN404';
  end if;
  if prop.owner_id <> uid then
    raise exception 'not your listing' using errcode = 'FN403';
  end if;
  if prop.status = 'archived' then
    return prop;
  end if;
  update properties
    set status = 'archived', archived_at = now(), published_at = null
    where id = p_property_id returning * into prop;
  insert into moderation_events (entity_type, entity_id, actor_id, action)
  values ('property', p_property_id, uid, 'archive');
  return prop;
end;
$$;

create or replace function fn_update_availability(
  p_room_type_id uuid, p_available_beds int, p_monthly_rent int default null
) returns room_types
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := fn_require_user();
  room room_types;
begin
  select r.* into room from room_types r
    join properties p on p.id = r.property_id
    where r.id = p_room_type_id and p.owner_id = uid
    for update of r;
  if not found then
    raise exception 'room not found' using errcode = 'FN404';
  end if;
  if p_available_beds < 0 or p_available_beds > room.total_beds then
    raise exception 'available beds must be between 0 and %', room.total_beds
      using errcode = 'FN400';
  end if;
  update room_types
    set available_beds = p_available_beds,
        monthly_rent = coalesce(p_monthly_rent, monthly_rent)
    where id = p_room_type_id
    returning * into room;
  return room;
end;
$$;

-- ---------------------------------------------------------------------------
-- Owners
-- ---------------------------------------------------------------------------
create or replace function fn_request_owner_verification(
  p_business_name text, p_contact_phone text, p_whatsapp text,
  p_city text, p_area text, p_bio text
) returns owner_profiles
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := fn_require_user();
  prof owner_profiles;
  doc_count int;
begin
  if btrim(coalesce(p_business_name, '')) = '' or btrim(coalesce(p_area, '')) = '' then
    raise exception 'business name and area are required' using errcode = 'FN400';
  end if;

  insert into owner_profiles (user_id, business_name, contact_phone, whatsapp, city, area, bio,
      verification_status, submitted_at)
    values (uid, p_business_name, p_contact_phone, p_whatsapp, p_city, p_area, p_bio,
      'pending', now())
  on conflict (user_id) do update set
    business_name = excluded.business_name,
    contact_phone = excluded.contact_phone,
    whatsapp = excluded.whatsapp,
    city = excluded.city,
    area = excluded.area,
    bio = excluded.bio,
    verification_status = case
      when owner_profiles.verification_status = 'approved' then 'approved' else 'pending' end,
    submitted_at = now(),
    rejection_reason = case
      when owner_profiles.verification_status = 'approved' then owner_profiles.rejection_reason
      else null end
  returning * into prof;

  select count(*) into doc_count from owner_documents where owner_id = uid;
  if doc_count = 0 then
    raise exception 'attach at least one verification document' using errcode = 'FN400';
  end if;

  update owner_profiles set verification_status = 'pending', submitted_at = now()
    where user_id = uid and verification_status <> 'approved'
    returning * into prof;

  insert into moderation_events (entity_type, entity_id, actor_id, action)
  values ('owner_profile', uid, uid, 'submit');

  return prof;
end;
$$;

create or replace function fn_moderate_owner(
  p_owner_id uuid, p_action text, p_reason text default null
) returns owner_profiles
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  aid uuid := fn_require_admin();
  prof owner_profiles;
begin
  if p_action not in ('approve', 'reject') then
    raise exception 'unknown action' using errcode = 'FN400';
  end if;
  if p_action = 'reject' and coalesce(btrim(p_reason), '') = '' then
    raise exception 'a rejection reason is required' using errcode = 'FN400';
  end if;

  select * into prof from owner_profiles where user_id = p_owner_id for update;
  if not found then
    raise exception 'owner not found' using errcode = 'FN404';
  end if;
  if prof.verification_status not in ('pending', 'rejected', 'approved') then
    raise exception 'owner is not awaiting review' using errcode = 'FN409';
  end if;

  update owner_profiles set
    verification_status = case when p_action = 'approve' then 'approved' else 'rejected' end,
    rejection_reason = case when p_action = 'approve' then null else p_reason end,
    verified_at = case when p_action = 'approve' then now() else null end,
    verified_by = case when p_action = 'approve' then aid else null end
  where user_id = p_owner_id
  returning * into prof;

  insert into moderation_events (entity_type, entity_id, actor_id, action, reason)
  values ('owner_profile', p_owner_id, aid, p_action, p_reason);

  perform fn_notify(p_owner_id,
    case when p_action = 'approve' then 'owner_approved' else 'owner_rejected' end,
    case when p_action = 'approve' then 'Owner verification approved'
         else 'Owner verification needs attention' end,
    coalesce(p_reason, 'You can now publish listings.'), 'owner_profile', p_owner_id);

  return prof;
end;
$$;

-- ---------------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------------
create or replace function fn_create_booking(
  p_property_id uuid, p_room_type_id uuid, p_terms_accepted boolean,
  p_message text default null, p_visit_at date default null
) returns booking_requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := fn_require_user();
  role text;
  prop properties;
  room room_types;
  booking booking_requests;
  existing int;
begin
  select u.role into role from app_users u where u.id = uid;
  if role is distinct from 'tenant' then
    raise exception 'only tenant accounts can request a booking' using errcode = 'FN403';
  end if;
  if p_terms_accepted is not true then
    raise exception 'accept the visit terms to continue' using errcode = 'FN400';
  end if;

  select * into prop from properties where id = p_property_id;
  if not found or prop.status <> 'approved' or prop.archived_at is not null then
    raise exception 'this listing is not open for requests' using errcode = 'FN409';
  end if;
  if prop.owner_id = uid then
    raise exception 'you cannot book your own listing' using errcode = 'FN403';
  end if;

  select * into room from room_types
    where id = p_room_type_id and property_id = p_property_id
    for update;
  if not found then
    raise exception 'room not found on this listing' using errcode = 'FN404';
  end if;
  if room.available_beds < 1 then
    raise exception 'this sharing option is fully booked' using errcode = 'FN409';
  end if;

  select count(*) into existing from booking_requests
    where tenant_id = uid and room_type_id = p_room_type_id
      and status in ('requested', 'accepted');
  if existing > 0 then
    raise exception 'you already have a request for this room' using errcode = 'FN409';
  end if;

  insert into booking_requests (tenant_id, property_id, room_type_id, rent_at_submission,
    status, visit_at, message, terms_accepted_at)
    values (uid, p_property_id, p_room_type_id, room.monthly_rent, 'requested',
      p_visit_at, nullif(btrim(coalesce(p_message, '')), ''), now())
    returning * into booking;

  perform fn_notify(prop.owner_id, 'booking_requested', 'New booking request',
    format('%s wants the %s option.', prop.title, room.name), 'booking', booking.id);

  return booking;
end;
$$;

create or replace function fn_decide_booking(
  p_booking_id uuid, p_action text, p_note text default null
) returns booking_requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := fn_require_user();
  booking booking_requests;
  prop properties;
  room room_types;
begin
  if p_action not in ('accept', 'decline') then
    raise exception 'unknown action' using errcode = 'FN400';
  end if;
  select b.* into booking from booking_requests b where b.id = p_booking_id for update;
  if not found then
    raise exception 'request not found' using errcode = 'FN404';
  end if;
  select * into prop from properties where id = booking.property_id;
  if prop.owner_id <> uid and not is_admin() then
    raise exception 'not your listing' using errcode = 'FN403';
  end if;

  if p_action = 'accept' then
    if booking.status <> 'requested' then
      raise exception 'this request is already %', booking.status using errcode = 'FN409';
    end if;
    select * into room from room_types where id = booking.room_type_id for update;
    if room.available_beds < 1 then
      raise exception 'no beds left in this sharing option' using errcode = 'FN409';
    end if;
    update room_types set available_beds = available_beds - 1 where id = room.id;

    update booking_requests set status = 'accepted', decided_at = now(),
      owner_note = nullif(btrim(coalesce(p_note, '')), '')
      where id = p_booking_id returning * into booking;

    perform fn_notify(booking.tenant_id, 'booking_accepted', 'Visit confirmed',
      format('%s accepted your request.', prop.title), 'booking', booking.id);
  else
    if booking.status not in ('requested', 'accepted') then
      raise exception 'this request is already %', booking.status using errcode = 'FN409';
    end if;
    if booking.status = 'accepted' then
      update room_types set available_beds = least(available_beds + 1, total_beds)
        where id = booking.room_type_id;
    end if;
    update booking_requests set status = 'declined', decided_at = now(),
      owner_note = nullif(btrim(coalesce(p_note, '')), '')
      where id = p_booking_id returning * into booking;

    perform fn_notify(booking.tenant_id, 'booking_declined', 'Request declined',
      coalesce(p_note, format('%s could not take this request.', prop.title)),
      'booking', booking.id);
  end if;

  return booking;
end;
$$;

create or replace function fn_complete_booking(p_booking_id uuid)
returns booking_requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := fn_require_user();
  booking booking_requests;
  prop properties;
begin
  select b.* into booking from booking_requests b where b.id = p_booking_id for update;
  if not found then
    raise exception 'request not found' using errcode = 'FN404';
  end if;
  select * into prop from properties where id = booking.property_id;
  if prop.owner_id <> uid and not is_admin() then
    raise exception 'not your listing' using errcode = 'FN403';
  end if;
  if booking.status <> 'accepted' then
    raise exception 'only an accepted visit can be completed' using errcode = 'FN409';
  end if;

  update booking_requests set status = 'completed', completed_at = now()
    where id = p_booking_id returning * into booking;

  perform fn_notify(booking.tenant_id, 'booking_completed', 'Visit completed',
    format('You visited %s. Share a review when you are ready.', prop.title),
    'booking', booking.id);
  return booking;
end;
$$;

create or replace function fn_cancel_booking(p_booking_id uuid)
returns booking_requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := fn_require_user();
  booking booking_requests;
begin
  select * into booking from booking_requests where id = p_booking_id for update;
  if not found then
    raise exception 'request not found' using errcode = 'FN404';
  end if;
  if booking.tenant_id <> uid then
    raise exception 'not your request' using errcode = 'FN403';
  end if;
  if booking.status not in ('requested', 'accepted') then
    raise exception 'this request is already %', booking.status using errcode = 'FN409';
  end if;

  if booking.status = 'accepted' then
    update room_types set available_beds = least(available_beds + 1, total_beds)
      where id = booking.room_type_id;
  end if;
  update booking_requests set status = 'cancelled' where id = p_booking_id
    returning * into booking;
  return booking;
end;
$$;

create or replace function fn_create_review(
  p_booking_id uuid, p_rating int, p_body text
) returns reviews
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := fn_require_user();
  booking booking_requests;
  rev reviews;
  prop properties;
begin
  if p_rating < 1 or p_rating > 5 then
    raise exception 'rating must be between 1 and 5' using errcode = 'FN400';
  end if;
  select * into booking from booking_requests where id = p_booking_id;
  if not found then
    raise exception 'request not found' using errcode = 'FN404';
  end if;
  if booking.tenant_id <> uid then
    raise exception 'not your visit' using errcode = 'FN403';
  end if;
  if booking.status <> 'completed' then
    raise exception 'reviews open after a completed visit' using errcode = 'FN409';
  end if;

  begin
    insert into reviews (booking_id, tenant_id, property_id, rating, body, author_name)
      values (
        p_booking_id, uid, booking.property_id, p_rating, coalesce(p_body, ''),
        (select left(split_part(full_name, ' ', 1), 40) from app_users where id = uid)
      )
      returning * into rev;
  exception when unique_violation then
    raise exception 'you already reviewed this visit' using errcode = 'FN409';
  end;

  select * into prop from properties where id = booking.property_id;
  perform fn_notify(prop.owner_id, 'review_received', 'New review',
    format('%s left %s stars.', prop.title, p_rating), 'property', prop.id);
  return rev;
end;
$$;
