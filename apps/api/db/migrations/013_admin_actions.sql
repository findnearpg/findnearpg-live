-- Record moderation and security decisions without storing user-supplied text,
-- email addresses, bearer tokens or a durable reference to an account.
alter table moderation_events
  drop constraint moderation_events_entity_type_check,
  add constraint moderation_events_entity_type_check
    check (entity_type in ('owner_profile', 'property', 'review', 'session')),
  drop constraint moderation_events_action_check,
  add constraint moderation_events_action_check
    check (action in ('submit', 'approve', 'reject', 'archive', 'restore', 'hide', 'revoke'));

create index reviews_moderation_idx on reviews (created_at desc, id desc);
create index active_sessions_moderation_idx on auth_sessions (created_at desc, id desc)
  where revoked_at is null;

create function fn_admin_action(target uuid, decision text, explanation text)
returns void language plpgsql security definer set search_path from current as $$
declare
  kind text;
  affected integer;
begin
  if is_admin() is not true then
    raise exception 'Administrator required' using errcode = 'FN403';
  end if;
  if explanation is null or decision is null then
    raise exception 'Decision and reason required' using errcode = 'FN400';
  end if;

  if decision = 'revoke' and explanation in ('account request', 'security concern') then
    kind := 'session';
    update auth_sessions s set revoked_at = now()
      from app_users u where s.id = target and s.user_id = u.id
        and u.role in ('tenant', 'owner') and s.revoked_at is null and s.expires_at > now();
  elsif (decision = 'hide' and explanation in ('privacy concern', 'spam or abuse'))
     or (decision = 'restore' and explanation = 'moderation reviewed') then
    kind := 'review';
    update reviews set status = case when decision = 'hide' then 'hidden' else 'published' end
      where id = target and status = case when decision = 'hide' then 'published' else 'hidden' end;
  else
    raise exception 'Unsupported decision or reason' using errcode = 'FN400';
  end if;
  get diagnostics affected = row_count;
  if affected <> 1 then
    raise exception 'Item unavailable or already changed' using errcode = 'FN409';
  end if;
  insert into moderation_events(entity_type, entity_id, actor_id, action, reason)
    values (kind, target, current_app_user(), decision, explanation);
end;
$$;
revoke execute on function fn_admin_action(uuid, text, text) from public;
grant execute on function fn_admin_action(uuid, text, text) to findnearpg_api;

-- Retain the complete lack of direct grants on auth_sessions. The only
-- projection exposes a single page of non-administrator sessions to an admin.
create function fn_admin_sessions(before_time timestamptz, before_id uuid)
returns table (id uuid, full_name text, role text, created_at timestamptz)
language plpgsql stable security definer set search_path from current as $$
begin
  if is_admin() is not true then
    raise exception 'Administrator required' using errcode = 'FN403';
  end if;
  return query
    select s.id, u.full_name, u.role, s.created_at
    from auth_sessions s join app_users u on u.id = s.user_id
    where s.revoked_at is null and s.expires_at > now() and u.role in ('tenant', 'owner')
      and (before_time is null or (s.created_at, s.id) < (before_time, before_id))
    order by s.created_at desc, s.id desc limit 101;
end;
$$;
revoke execute on function fn_admin_sessions(timestamptz, uuid) from public;
grant execute on function fn_admin_sessions(timestamptz, uuid) to findnearpg_api;
