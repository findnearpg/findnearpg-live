-- Shared fixed-window buckets. Keys are server-side HMACs, never raw IPs or
-- emails. Access is through atomic functions only; the API role cannot read
-- or alter the bucket table directly.
create table rate_limit_buckets (
  bucket_key text primary key check (bucket_key ~ '^[a-f0-9]{64}$'),
  current_count int not null check (current_count > 0),
  expires_at timestamptz not null
);
create index rate_limit_buckets_expiry_idx on rate_limit_buckets (expires_at);
alter table rate_limit_buckets enable row level security;

create function fn_rate_limit_incr(p_key text, p_window_ms int)
returns table(current int, ttl int)
language plpgsql security definer set search_path from current as $$
begin
  if p_key !~ '^[a-f0-9]{64}$' or p_window_ms < 1 or p_window_ms > 86400000 then
    raise exception 'invalid rate limit bucket' using errcode = '22023';
  end if;
  return query
  insert into rate_limit_buckets as existing (bucket_key, current_count, expires_at)
    values (p_key, 1, clock_timestamp() + (p_window_ms * interval '1 millisecond'))
  on conflict (bucket_key) do update set
    current_count = case when existing.expires_at <= clock_timestamp() then 1 else existing.current_count + 1 end,
    expires_at = case when existing.expires_at <= clock_timestamp()
      then clock_timestamp() + (p_window_ms * interval '1 millisecond') else existing.expires_at end
  returning existing.current_count,
    greatest(1, ceil(extract(epoch from (existing.expires_at - clock_timestamp())) * 1000)::int);
end;
$$;

create function fn_rate_limit_cleanup()
returns int language plpgsql security definer set search_path from current as $$
declare removed int;
begin
  with expired as (
    select ctid from rate_limit_buckets where expires_at < clock_timestamp()
    order by expires_at limit 5000 for update skip locked
  )
  delete from rate_limit_buckets b using expired where b.ctid = expired.ctid;
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke execute on function fn_rate_limit_incr(text, int) from public;
revoke execute on function fn_rate_limit_cleanup() from public;
grant execute on function fn_rate_limit_incr(text, int) to findnearpg_api;
grant execute on function fn_rate_limit_cleanup() to findnearpg_api;
