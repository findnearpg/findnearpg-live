-- Owners need the renter's name and phone to handle a visit request, but the
-- base app_users policy only exposes a user's own row. This adds exactly the
-- counterparty rows an owner needs, without widening tenant-to-tenant access.
create or replace function shares_booking_with_owner(candidate uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
    from booking_requests b
    join properties p on p.id = b.property_id
    where b.tenant_id = candidate
      and p.owner_id = current_app_user()
  )
$$;

drop policy if exists app_users_select_counterparty on app_users;
create policy app_users_select_counterparty on app_users for select
  using (shares_booking_with_owner(id));
