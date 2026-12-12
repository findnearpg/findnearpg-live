-- Guests cannot read the queue. Return only the delay, while holding the
-- email lock until the caller has inserted the ticket or rolled back.
create function fn_support_retry_after(address text) returns integer
language plpgsql security definer set search_path from current as $$
declare
  retry integer;
begin
  perform pg_advisory_xact_lock(hashtext('findnearpg.support'), hashtext(lower(address)));
  select ceil(extract(epoch from (created_at + interval '60 seconds' - clock_timestamp())))::integer
    into retry
    from support_requests
    where lower(email) = lower(address)
    order by created_at desc limit 1;
  return greatest(0, coalesce(retry, 0));
end $$;
revoke execute on function fn_support_retry_after(text) from public;
grant execute on function fn_support_retry_after(text) to findnearpg_api;
