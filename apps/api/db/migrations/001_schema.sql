-- FindNearPG schema. Portable to Supabase PostgreSQL: no extensions required,
-- no database-level roles beyond the API role created below.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'findnearpg_api') then
    create role findnearpg_api nologin;
    -- Supabase's postgres login is not a superuser. Allow SET LOCAL ROLE.
    grant findnearpg_api to current_user;
  elsif exists (select 1 from pg_roles where rolname = 'findnearpg_api'
      and (rolcanlogin or rolsuper or rolbypassrls or rolcreaterole or rolcreatedb)) then
    raise exception 'findnearpg_api must be a restricted, non-login role';
  end if;
  execute format('grant usage on schema %I to findnearpg_api', current_schema());
end
$$;

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------
create table app_users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text not null,
  phone text,
  role text not null check (role in ('tenant', 'owner', 'admin')),
  password_hash text,
  email_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index app_users_email_key on app_users (lower(email));

create table auth_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app_users (id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  user_agent text
);
create index auth_sessions_user_idx on auth_sessions (user_id);

create table email_tokens (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  purpose text not null check (purpose in ('signup_verify', 'password_reset')),
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index email_tokens_lookup_idx on email_tokens (lower(email), purpose, created_at desc);

-- Development / staging mail sink. Never readable by the API role.
create table mail_outbox (
  id uuid primary key default gen_random_uuid(),
  to_email text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Owners
-- ---------------------------------------------------------------------------
create table owner_profiles (
  user_id uuid primary key references app_users (id) on delete cascade,
  business_name text not null,
  contact_phone text not null,
  whatsapp text,
  city text not null,
  area text not null,
  bio text,
  verification_status text not null default 'draft'
    check (verification_status in ('draft', 'pending', 'approved', 'rejected')),
  rejection_reason text,
  submitted_at timestamptz,
  verified_at timestamptz,
  verified_by uuid references app_users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table owner_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app_users (id) on delete cascade,
  doc_type text not null check (doc_type in ('id_proof', 'property_proof')),
  reference text not null,
  storage_path text,
  created_at timestamptz not null default now()
);
create index owner_documents_owner_idx on owner_documents (owner_id);

-- ---------------------------------------------------------------------------
-- Inventory
-- ---------------------------------------------------------------------------
create table properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app_users (id) on delete cascade,
  title text not null,
  description text not null default '',
  address text not null,
  city text not null,
  area text not null,
  gender_policy text not null check (gender_policy in ('boys', 'girls', 'coed')),
  food_policy text not null default 'none' check (food_policy in ('veg', 'nonveg', 'both', 'none')),
  amenities text[] not null default '{}',
  status text not null default 'draft'
    check (status in ('draft', 'pending', 'approved', 'rejected', 'archived')),
  moderation_note text,
  submitted_at timestamptz,
  published_at timestamptz,
  archived_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index properties_city_status_idx on properties (city, status);
create index properties_area_idx on properties (lower(area));
create index properties_owner_idx on properties (owner_id);

create table property_photos (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties (id) on delete cascade,
  storage_path text not null,
  alt_text text not null default '',
  sort_order int not null default 0,
  is_cover boolean not null default false,
  created_at timestamptz not null default now()
);
create index property_photos_property_idx on property_photos (property_id, sort_order);

create table room_types (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties (id) on delete cascade,
  name text not null,
  sharing int not null check (sharing between 1 and 6),
  monthly_rent int not null check (monthly_rent between 1000 and 500000),
  deposit int not null default 0 check (deposit >= 0),
  total_beds int not null check (total_beds between 1 and 200),
  available_beds int not null check (available_beds >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint room_types_available_within_total check (available_beds <= total_beds)
);
create index room_types_property_idx on room_types (property_id);

-- ---------------------------------------------------------------------------
-- Tenant activity
-- ---------------------------------------------------------------------------
create table shortlists (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app_users (id) on delete cascade,
  property_id uuid not null references properties (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (tenant_id, property_id)
);

create table booking_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app_users (id) on delete cascade,
  property_id uuid not null references properties (id) on delete cascade,
  room_type_id uuid not null references room_types (id) on delete restrict,
  rent_at_submission int not null check (rent_at_submission > 0),
  status text not null default 'requested'
    check (status in ('requested', 'accepted', 'declined', 'completed', 'cancelled')),
  visit_at date,
  message text,
  owner_note text,
  terms_accepted_at timestamptz not null,
  decided_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index booking_requests_tenant_idx on booking_requests (tenant_id, created_at desc);
create index booking_requests_property_idx on booking_requests (property_id);
create unique index booking_requests_one_active_idx
  on booking_requests (tenant_id, room_type_id)
  where status in ('requested', 'accepted');

create table reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references booking_requests (id) on delete cascade,
  tenant_id uuid not null references app_users (id) on delete cascade,
  property_id uuid not null references properties (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  body text not null default '',
  author_name text not null default 'Verified tenant',
  status text not null default 'published' check (status in ('published', 'hidden')),
  created_at timestamptz not null default now()
);
create index reviews_property_idx on reviews (property_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Ops
-- ---------------------------------------------------------------------------
create table moderation_events (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('owner_profile', 'property')),
  entity_id uuid not null,
  actor_id uuid references app_users (id),
  action text not null check (action in ('submit', 'approve', 'reject', 'archive', 'restore')),
  reason text,
  created_at timestamptz not null default now()
);
create index moderation_events_entity_idx on moderation_events (entity_type, entity_id, created_at desc);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app_users (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications (user_id, created_at desc);

create table support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references app_users (id) on delete set null,
  email text not null,
  category text not null check (category in ('account', 'listing', 'booking', 'payment', 'other')),
  message text not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);

create table plan_definitions (
  code text primary key,
  name text not null,
  price_inr int not null,
  billing_period text not null default 'month',
  summary text not null,
  entitlements text[] not null default '{}',
  is_active boolean not null default true,
  is_purchasable boolean not null default false,
  sort_order int not null default 0
);
