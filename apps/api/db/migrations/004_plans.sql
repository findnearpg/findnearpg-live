-- Reference data that every environment needs: owner plan definitions.
-- Payments stay off (is_purchasable = false) until a provider is verified.
insert into plan_definitions
  (code, name, price_inr, billing_period, summary, entitlements, is_active, is_purchasable, sort_order)
values
  ('listed', 'Listed', 0, 'month',
   'Run one verified listing with unlimited booking requests.',
   array['1 active listing', 'Booking requests and owner contact', 'Email notifications'],
   true, false, 1),
  ('growth', 'Growth', 499, 'month',
   'For owners adding a second or third PG.',
   array['Up to 3 active listings', 'Priority placement in area results', 'Verification review in 2 working days'],
   true, false, 2),
  ('portfolio', 'Portfolio', 999, 'month',
   'For owners running four or more PGs.',
   array['Unlimited active listings', 'Priority placement in city results', 'Named support contact'],
   true, false, 3)
on conflict (code) do update set
  name = excluded.name,
  price_inr = excluded.price_inr,
  billing_period = excluded.billing_period,
  summary = excluded.summary,
  entitlements = excluded.entitlements,
  is_active = excluded.is_active,
  sort_order = excluded.sort_order;
