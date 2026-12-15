-- Unmapped properties remain searchable by text.
alter table properties add column pin jsonb, add column h3_cell text,
  add constraint valid_pin check (
    (pin is null and h3_cell is null) or
    (pin is not null and h3_cell is not null and h3_cell ~ '^88[0-9a-f]{13}$'
      and jsonb_typeof(pin) = 'object' and pin ?& array['lat','lng']
      and jsonb_typeof(pin->'lat') = 'number' and jsonb_typeof(pin->'lng') = 'number'
      and (pin->>'lat')::float8 between -90 and 90
      and (pin->>'lng')::float8 between -180 and 180));
create index properties_map_idx on properties (lower(city), h3_cell)
  where status='approved' and archived_at is null and h3_cell is not null;

-- Preserve the original guard including its schema-specific settings.
do $$
declare original text := pg_get_functiondef('guard_property_write()'::regprocedure);
begin
  if position('new.address is distinct from old.address' in original) = 0 then
    raise exception 'Unexpected property moderation guard';
  end if;
  if position('if current_user <>' in original) = 0 then
    raise exception 'Unexpected property owner guard';
  end if;
  original := replace(original, 'if current_user <>',
    'if new.owner_id is null then new.pin := null; new.h3_cell := null; end if;
  if current_user <>');
  execute replace(original, 'new.address is distinct from old.address',
    'new.pin is distinct from old.pin or new.h3_cell is distinct from old.h3_cell or new.address is distinct from old.address');
end $$;

grant insert (pin, h3_cell) on properties to findnearpg_api;

-- Use the same expression as the radius predicate when PostGIS is provisioned.
do $$
begin
  if exists (select 1 from pg_extension where extname='postgis'
             and extnamespace=to_regnamespace('extensions')) then
    create index properties_distance_idx on properties using gist
      ((extensions.st_setsrid(extensions.st_makepoint((pin->>'lng')::float8,
        (pin->>'lat')::float8),4326)::extensions.geography))
      where status='approved' and archived_at is null and pin is not null;
  end if;
end $$;
