-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------
create table app_users (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  email text not null,
  full_name text not null,
  phone text,
  role text not null check (role in ('tenant', 'owner', 'admin')),
  password_hash text,
  google_subject text check (google_subject is null or
    (length(google_subject) between 1 and 255 and role <> 'admin' and email_verified_at is not null)),
  email_verified_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) strict;
create unique index app_users_email_key on app_users (lower(email));

create table auth_sessions (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references app_users (id) on delete cascade,
  token_hash text not null unique,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_seen_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at text not null,
  revoked_at text,
  user_agent text
) strict;
create index auth_sessions_user_idx on auth_sessions (user_id);

create table email_tokens (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  email text not null,
  purpose text not null check (purpose in ('signup_verify', 'password_reset')),
  code_hash text not null,
  attempts int not null default 0,
  expires_at text not null,
  consumed_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) strict;
create index email_tokens_lookup_idx on email_tokens (lower(email), purpose, created_at desc);

-- Development / staging mail sink. Only the local outbox route may read this.
create table mail_outbox (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  to_email text not null,
  subject text not null,
  body text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) strict;

-- ---------------------------------------------------------------------------
-- Owners
-- ---------------------------------------------------------------------------
create table owner_profiles (
  user_id text primary key references app_users (id) on delete cascade,
  business_name text not null,
  contact_phone text not null,
  whatsapp text,
  city text not null,
  area text not null,
  bio text,
  verification_status text not null default 'draft'
    check (verification_status in ('draft', 'pending', 'approved', 'rejected')),
  rejection_reason text,
  submitted_at text,
  verified_at text,
  verified_by text references app_users (id) on delete set null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) strict;

create table owner_documents (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  owner_id text not null references app_users (id) on delete cascade,
  doc_type text not null check (doc_type in ('id_proof', 'property_proof')),
  reference text not null,
  storage_path text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) strict;
create index owner_documents_owner_idx on owner_documents (owner_id);

-- ---------------------------------------------------------------------------
-- Inventory
-- ---------------------------------------------------------------------------
create table properties (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  owner_id text references app_users (id) on delete set null,
  title text not null,
  description text not null default '',
  address text not null,
  city text not null,
  area text not null,
  gender_policy text not null check (gender_policy in ('boys', 'girls', 'coed')),
  food_policy text not null default 'none' check (food_policy in ('veg', 'nonveg', 'both', 'none')),
  amenities text not null default '[]' check (json_valid(amenities) and json_type(amenities) = 'array'),
  status text not null default 'draft'
    check (status in ('draft', 'pending', 'approved', 'rejected', 'archived')),
  moderation_note text,
  submitted_at text,
  published_at text,
  archived_at text,
  pin text,
  h3_cell text,
  is_demo integer not null default false check (is_demo in (0,1)),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  constraint valid_pin check ((pin is null and h3_cell is null) or
     (pin is not null and h3_cell is not null and length(h3_cell) = 15
      and h3_cell glob '88*' and h3_cell not glob '*[^a-f0-9]*'
      and json_valid(pin) and json_type(pin) = 'object'
      and coalesce(json_type(pin,'$.lat') in ('integer','real'),0)
      and coalesce(json_type(pin,'$.lng') in ('integer','real'),0)
      and json_extract(pin,'$.lat') between -90 and 90
      and json_extract(pin,'$.lng') between -180 and 180))
) strict;
create index properties_city_status_idx on properties (city, status);
create index properties_area_idx on properties (lower(area));
create index properties_owner_idx on properties (owner_id);

create table property_photos (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  property_id text not null references properties (id) on delete cascade,
  storage_path text not null,
  alt_text text not null default '',
  sort_order int not null default 0,
  is_cover integer not null default false check (is_cover in (0,1)),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) strict;
create index property_photos_property_idx on property_photos (property_id, sort_order);

create table room_types (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  property_id text not null references properties (id) on delete cascade,
  name text not null,
  sharing int not null check (sharing between 1 and 6),
  monthly_rent int not null check (monthly_rent between 1000 and 500000),
  deposit int not null default 0 check (deposit >= 0),
  total_beds int not null check (total_beds between 1 and 200),
  available_beds int not null check (available_beds >= 0),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  constraint room_types_available_within_total check (available_beds <= total_beds)
) strict;
create index room_types_property_idx on room_types (property_id);

-- ---------------------------------------------------------------------------
-- Tenant activity
-- ---------------------------------------------------------------------------
create table shortlists (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  tenant_id text not null references app_users (id) on delete cascade,
  property_id text not null references properties (id) on delete cascade,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  unique (tenant_id, property_id)
) strict;

create table booking_requests (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  tenant_id text references app_users (id) on delete set null,
  property_id text not null references properties (id) on delete cascade,
  room_type_id text references room_types (id) on delete set null,
  rent_at_submission int not null check (rent_at_submission > 0),
  status text not null default 'requested'
    check (status in ('requested', 'accepted', 'declined', 'completed', 'cancelled')),
  visit_at text,
  message text,
  owner_note text,
  terms_accepted_at text not null,
  decided_at text,
  completed_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) strict;
create index booking_requests_tenant_idx on booking_requests (tenant_id, created_at desc);
create index booking_requests_property_idx on booking_requests (property_id);
create unique index booking_requests_one_active_idx
  on booking_requests (tenant_id, room_type_id)
  where status in ('requested', 'accepted');

create table reviews (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  booking_id text not null unique references booking_requests (id) on delete cascade,
  tenant_id text not null references app_users (id) on delete cascade,
  property_id text not null references properties (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  body text not null default '',
  author_name text not null default 'Verified tenant',
  status text not null default 'published' check (status in ('published', 'hidden')),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) strict;
create index reviews_property_idx on reviews (property_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Ops
-- ---------------------------------------------------------------------------
create table moderation_events (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  entity_type text not null check (entity_type in ('owner_profile', 'property', 'review', 'session')),
  entity_id text not null,
  actor_id text references app_users (id) on delete set null,
  action text not null check (action in ('submit', 'approve', 'reject', 'archive', 'restore', 'hide', 'revoke')),
  reason text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) strict;
create index moderation_events_entity_idx on moderation_events (entity_type, entity_id, created_at desc);

create table notifications (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references app_users (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  entity_type text,
  entity_id text,
  read_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) strict;
create index notifications_user_idx on notifications (user_id, created_at desc);

create table support_requests (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text references app_users (id) on delete set null,
  email text not null,
  category text not null check (category in ('account', 'listing', 'booking', 'payment', 'other')),
  message text not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) strict;

create table plan_definitions (
  code text primary key,
  name text not null,
  price_inr int not null,
  billing_period text not null default 'month',
  summary text not null,
  entitlements text not null default '[]' check (json_valid(entitlements) and json_type(entitlements) = 'array'),
  is_active integer not null default true check (is_active in (0,1)),
  is_purchasable integer not null default false check (is_purchasable in (0,1)),
  sort_order int not null default 0
) strict;

create table account_deletion_jobs (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2)
      || '-' || substr('89ab',(random() & 3)+1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text references app_users(id) on delete set null,
  file_paths text not null default '[]' check (json_valid(file_paths) and json_type(file_paths) = 'array'),
  status text not null default 'pending' check (status in ('pending', 'completed')),
  attempts int not null default 0 check (attempts >= 0),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  completed_at text
) strict;
create table rate_limit_buckets (
  bucket_key text primary key check (length(bucket_key) = 64 and bucket_key not glob '*[^a-f0-9]*'),
  current_count int not null check (current_count > 0),
  expires_at integer not null
) strict;
create index rate_limit_buckets_expiry_idx on rate_limit_buckets (expires_at);
create index owner_profiles_verified_by_idx on owner_profiles (verified_by);
create index shortlists_property_idx on shortlists (property_id);
create index booking_requests_room_type_idx on booking_requests (room_type_id);
create index reviews_tenant_idx on reviews (tenant_id);
create index moderation_events_actor_idx on moderation_events (actor_id);
create index support_requests_user_idx on support_requests (user_id);
create index account_deletion_jobs_user_idx on account_deletion_jobs (user_id)
  where user_id is not null;
create index support_requests_cooldown_idx on support_requests (lower(email), created_at desc);
create index properties_live_city_idx on properties (lower(city), published_at desc)
  where status = 'approved' and archived_at is null;
create index notifications_unread_idx on notifications (user_id) where read_at is null;
create index reviews_moderation_idx on reviews (created_at desc, id desc);
create index active_sessions_moderation_idx on auth_sessions (created_at desc, id desc)
  where revoked_at is null;

create index properties_map_idx on properties (lower(city), h3_cell)
  where status='approved' and archived_at is null and h3_cell is not null;

create unique index app_users_google_subject_key on app_users (google_subject)
  where google_subject is not null;
create index properties_latitude_idx on properties (json_extract(pin, '$.lat'))
  where status = 'approved' and archived_at is null and pin is not null;
create index support_queue_idx on support_requests(created_at desc, id desc);
create index jobs_pending_idx on account_deletion_jobs(created_at) where status = 'pending';
create unique index one_active_code on email_tokens(lower(email), purpose) where consumed_at is null;

-- A failed precondition in a D1 batch must abort every write in the batch.
-- Successful checks insert zero rows. This table can never store data.
create table write_guards (
  conflict integer constraint stale_write check (conflict = 0),
  invalid_code integer constraint stale_code check (invalid_code = 0),
  cooldown integer constraint code_cooldown check (cooldown = 0),
  check (0)
) strict;

-- Reference data that every environment needs: owner plan definitions.
-- Payments stay off (is_purchasable = false) until a provider is verified.
insert into plan_definitions
  (code, name, price_inr, billing_period, summary, entitlements, is_active, is_purchasable, sort_order)
values
  ('listed', 'Listed', 0, 'month',
   'Run one verified listing with unlimited booking requests.',
   json_array('1 active listing', 'Booking requests and owner contact', 'Email notifications'),
   true, false, 1),
  ('growth', 'Growth', 499, 'month',
   'For owners adding a second or third PG.',
   json_array('Up to 3 active listings', 'Priority placement in area results', 'Verification review in 2 working days'),
   true, false, 2),
  ('portfolio', 'Portfolio', 999, 'month',
   'For owners running four or more PGs.',
   json_array('Unlimited active listings', 'Priority placement in city results', 'Named support contact'),
   true, false, 3);

-- Publication is withdrawn as soon as the reviewed content changes.
create trigger review_properties_update after update on properties
when old.title is not new.title
  or old.description is not new.description
  or old.address is not new.address
  or old.city is not new.city
  or old.area is not new.area
  or old.gender_policy is not new.gender_policy
  or old.food_policy is not new.food_policy
  or old.amenities is not new.amenities
  or old.pin is not new.pin
  or old.h3_cell is not new.h3_cell
begin
  update properties set status = 'pending', submitted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
    published_at = null, moderation_note = null where id = new.id and status = 'approved';
end;

create trigger review_room_types_insert after insert on room_types
begin
  update properties set status = 'pending', submitted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
    published_at = null, moderation_note = null where id = new.property_id and status = 'approved';
end;

create trigger review_room_types_update after update on room_types
when old.name is not new.name
  or old.sharing is not new.sharing
  or old.monthly_rent is not new.monthly_rent
  or old.deposit is not new.deposit
begin
  update properties set status = 'pending', submitted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
    published_at = null, moderation_note = null where id = new.property_id and status = 'approved';
end;

create trigger review_room_types_delete after delete on room_types
begin
  update properties set status = 'pending', submitted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
    published_at = null, moderation_note = null where id = old.property_id and status = 'approved';
end;

create trigger review_property_photos_insert after insert on property_photos
begin
  update properties set status = 'pending', submitted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
    published_at = null, moderation_note = null where id = new.property_id and status = 'approved';
end;

create trigger review_property_photos_update after update on property_photos
when old.storage_path is not new.storage_path
  or old.alt_text is not new.alt_text
begin
  update properties set status = 'pending', submitted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
    published_at = null, moderation_note = null where id = new.property_id and status = 'approved';
end;

create trigger review_property_photos_delete after delete on property_photos
begin
  update properties set status = 'pending', submitted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
    published_at = null, moderation_note = null where id = old.property_id and status = 'approved';
end;


create trigger retain_last_room before delete on room_types
when exists (select 1 from properties where id = old.property_id and owner_id is not null)
begin
  select raise(abort,'last_room') where not exists
    (select 1 from room_types where property_id = old.property_id and id <> old.id);
  select raise(abort,'open_requests') where exists
    (select 1 from booking_requests where room_type_id = old.id and status in ('requested','accepted'));
end;

-- An insert, transition, bed adjustment and notification form one atomic change.
create trigger booking_check before insert on booking_requests
when new.status = 'requested'
begin
  select raise(abort,'invalid_tenant') where not exists
    (select 1 from app_users where id = new.tenant_id and role = 'tenant');
  select raise(abort,'listing_unavailable') where not exists
    (select 1 from properties where id = new.property_id and status = 'approved'
      and archived_at is null and owner_id <> new.tenant_id);
  select raise(abort,'room_missing') where not exists
    (select 1 from room_types where id = new.room_type_id and property_id = new.property_id);
  select raise(abort,'no_beds') where (select available_beds from room_types where id = new.room_type_id) < 1;
  select raise(abort,'rent_changed') where new.rent_at_submission <> (select monthly_rent from room_types where id = new.room_type_id);
end;

create trigger booking_requested after insert on booking_requests
when new.status = 'requested'
begin
  insert into notifications(user_id,kind,title,body,entity_type,entity_id)
    select p.owner_id,'booking_requested','New booking request',
      p.title || ' wants the ' || r.name || ' option.','booking',new.id
    from properties p join room_types r on r.property_id = p.id
    where p.id = new.property_id and r.id = new.room_type_id;
end;

create trigger booking_transition before update of status on booking_requests
when old.status <> new.status
begin
  select raise(abort,'invalid_transition') where not (
    (old.status = 'requested' and new.status in ('accepted','declined','cancelled')) or
    (old.status = 'accepted' and new.status in ('completed','declined','cancelled')));
  select raise(abort,'no_beds') where new.status = 'accepted'
    and not exists (select 1 from room_types where id = new.room_type_id and available_beds > 0);
  update room_types set available_beds = available_beds - 1
    where id = new.room_type_id and new.status = 'accepted';
  update room_types set available_beds = min(total_beds,available_beds + 1)
    where id = new.room_type_id and old.status = 'accepted' and new.status in ('cancelled','declined');
  insert into notifications(user_id,kind,title,body,entity_type,entity_id)
    select new.tenant_id,'booking_' || new.status,
      case new.status when 'accepted' then 'Visit confirmed' when 'declined' then 'Request declined' else 'Visit completed' end,
      case new.status when 'accepted' then p.title || ' accepted your request.'
        when 'declined' then coalesce(new.owner_note,p.title || ' could not take this request.')
        else 'You visited ' || p.title || '. Share a review when you are ready.' end,'booking',new.id
    from properties p where p.id = new.property_id and new.status <> 'cancelled' and new.tenant_id is not null;
end;

create trigger review_check before insert on reviews
begin
  select raise(abort,'visit_incomplete') where not exists (
    select 1 from booking_requests where id = new.booking_id and tenant_id = new.tenant_id
      and property_id = new.property_id and status = 'completed');
end;

create trigger review_created after insert on reviews
begin
  insert into notifications(user_id,kind,title,body,entity_type,entity_id)
    select owner_id,'review_received','New review',title || ' left ' || new.rating || ' stars.','property',id
    from properties where id = new.property_id and owner_id is not null;
end;

-- The API reauthenticates before deletion. Keep only anonymous receipts and
-- the file references needed for a retryable, post-commit storage cleanup.
create trigger erase_account before delete on app_users
begin
  select raise(abort,'last_admin') where old.role = 'admin' and not exists
    (select 1 from app_users where role = 'admin' and id <> old.id);
  update booking_requests set status = 'cancelled' where tenant_id = old.id and status in ('requested','accepted');
  update booking_requests set message = null where tenant_id = old.id;
  update booking_requests set status = 'declined', owner_note = 'The listing is no longer available.',
    decided_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
    where property_id in (select id from properties where owner_id = old.id) and status in ('requested','accepted');
  update booking_requests set owner_note = null where property_id in (select id from properties where owner_id = old.id);
  delete from email_tokens where lower(email) = lower(old.email);
  delete from mail_outbox where lower(to_email) = lower(old.email);
  delete from support_requests where user_id = old.id;
  update moderation_events set actor_id = null, reason = null where actor_id = old.id;
  delete from moderation_events where entity_type = 'owner_profile' and entity_id = old.id;
  update moderation_events set reason = null where entity_type = 'property'
    and entity_id in (select id from properties where owner_id = old.id);
  delete from shortlists where property_id in (select id from properties where owner_id = old.id);
  update properties set owner_id = null, title = 'Removed listing', description = '', address = 'Removed listing',
    city = 'Bengaluru', area = 'Removed listing', gender_policy = 'coed', food_policy = 'none', amenities = '[]',
    pin = null, h3_cell = null, status = 'archived', moderation_note = null, submitted_at = null, published_at = null,
    archived_at = coalesce(archived_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')), is_demo = false
    where owner_id = old.id;
end;

create trigger erase_inventory after update of owner_id on properties
when new.owner_id is null and old.owner_id is not null
begin
  delete from property_photos where property_id = new.id;
  delete from room_types where property_id = new.id;
end;
