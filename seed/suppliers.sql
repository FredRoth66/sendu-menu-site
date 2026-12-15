-- Shared supplier directory (southern Indiana / Louisville / Indianapolis area).
-- From a Google Maps listing of area food distributors + Walmart Seymour and Sam's Club Columbus.
-- Phones/websites intentionally left blank: fill from the businesses directly.
insert into public.suppliers (slug, name, kind, city, state, notes) values
  ('sysco-louisville',            'Sysco Louisville',                    'broadline',      'Louisville',     'KY', null),
  ('sysco-indianapolis',          'Sysco Indianapolis',                  'broadline',      'Indianapolis',   'IN', null),
  ('performance-foodservice-louisville', 'Performance Foodservice – Louisville', 'broadline', 'Louisville',  'KY', null),
  ('restaurant-depot-indianapolis','Restaurant Depot – Indianapolis',    'cash_and_carry', 'Indianapolis',   'IN', 'Membership warehouse'),
  ('restaurant-depot-louisville', 'Restaurant Depot – Louisville',       'cash_and_carry', 'Louisville',     'KY', 'Membership warehouse'),
  ('jj-distributors',             'JJ Distributors – Cash and Carry',    'cash_and_carry', 'Louisville',     'KY', null),
  ('7k-farms',                    '7k Farms',                            'wholesale',      'Columbus',       'IN', null),
  ('sj-distributors',             'S.J. Distributors LLC',               'wholesale',      'Bloomington',    'IN', null),
  ('wabash-food-service',         'Wabash Food Service',                 'broadline',      'Vincennes',      'IN', null),
  ('heartland-food-products',     'Heartland Food Products Group',       'wholesale',      'Indianapolis',   'IN', null),
  ('delco-foods',                 'Delco Foods',                         'wholesale',      'Whitestown',     'IN', null),
  ('if-and-p-foods',              'I F & P Foods Inc',                   'produce',        'Indianapolis',   'IN', 'Produce wholesaler'),
  ('tova-industries',             'Tova Industries LLC',                 'specialty',      'Jeffersontown',  'KY', null),
  ('custom-food-solutions',       'Custom Food Solutions LLC',           'specialty',      'Louisville',     'KY', null),
  ('specialty-distributors',      'Specialty Distributors',              'specialty',      'Louisville',     'KY', 'Restaurant supply'),
  ('north-vernon-beverage',       'North Vernon Beverage Co',            'beverage',       'North Vernon',   'IN', 'Beer distributor'),
  ('walmart-seymour',             'Walmart Supercenter – Seymour',       'retail',         'Seymour',        'IN', 'Public shelf prices; quick runs'),
  ('sams-club-columbus',          'Sam''s Club – Columbus',              'warehouse_club', 'Columbus',       'IN', 'Membership warehouse; public prices')
on conflict (slug) do nothing;

-- On The Rox: Sysco (both houses) + Walmart/Sam's active; everyone else listed as an option
insert into public.restaurant_suppliers (restaurant_id, supplier_id, status)
select r.id, s.id,
       case when s.slug in ('sysco-louisville','sysco-indianapolis','walmart-seymour','sams-club-columbus')
            then 'active' else 'option' end
  from public.restaurants r cross join public.suppliers s
 where r.slug = 'on-the-rox'
on conflict do nothing;
