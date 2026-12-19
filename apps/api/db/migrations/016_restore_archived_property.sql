create function fn_restore_archived_property(p_property_id uuid)
returns properties
language plpgsql security definer set search_path from current as $$
declare
  aid uuid := fn_require_admin();
  prop properties;
  owner_ok boolean;
begin
  select * into prop from properties where id = p_property_id for update;
  if not found then
    raise exception 'listing not found' using errcode = 'FN404';
  end if;
  if prop.status <> 'archived' then
    raise exception 'only an archived listing can be restored' using errcode = 'FN409';
  end if;

  select exists (
    select 1 from owner_profiles o
    where o.user_id = prop.owner_id and o.verification_status = 'approved'
  ) into owner_ok;
  if not owner_ok then
    raise exception 'owner verification must be approved before restoring this listing' using errcode = 'FN409';
  end if;
  if not exists (select 1 from room_types where property_id = p_property_id) then
    raise exception 'a room type is required before restoring this listing' using errcode = 'FN409';
  end if;

  update properties
    set status = 'approved', published_at = now(), archived_at = null, moderation_note = null
    where id = p_property_id returning * into prop;
  perform fn_notify(prop.owner_id, 'listing_approved', 'Listing restored',
    format('%s is live in search again.', prop.title), 'property', prop.id);
  insert into moderation_events (entity_type, entity_id, actor_id, action, reason)
    values ('property', p_property_id, aid, 'restore', 'moderation reviewed');
  return prop;
end;
$$;

revoke execute on function fn_restore_archived_property(uuid) from public;
grant execute on function fn_restore_archived_property(uuid) to findnearpg_api;
