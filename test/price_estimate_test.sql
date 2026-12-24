\set ON_ERROR_STOP 1
-- Shared price estimates: averaged, rounded, region-first, never leaks who/how many, own restaurant excluded.
insert into auth.users values ('aaaaaaaa-0000-0000-0000-000000000001'),('aaaaaaaa-0000-0000-0000-000000000002'),('aaaaaaaa-0000-0000-0000-000000000003');
insert into restaurants (slug, name, address) values
  ('bar-a', 'Bar A', '{"state":"IN"}'), ('bar-b', 'Bar B', '{"state":"IN"}'),
  ('bar-c', 'Bar C', '{"state":"KY"}'), ('newbie', 'Newbie Grill', '{"state":"IN"}');
insert into restaurant_members select id, 'aaaaaaaa-0000-0000-0000-000000000001', 'owner' from restaurants where slug = 'newbie';
insert into restaurant_members select id, 'aaaaaaaa-0000-0000-0000-000000000002', 'owner' from restaurants where slug = 'bar-a';

-- Bar A + Bar B (IN) and Bar C (KY) each buy Sysco item 1234567 "Fries 3/8 Shoestring 6/5 LB"
insert into supplier_products (restaurant_id, supplier_id, supplier_sku, name, pack_text, pack_qty, pack_size, pack_unit)
select r.id, s.id, '1234567', 'Fries 3/8 Shoestring', '6/5 LB', 6, 5, 'lb'
  from restaurants r, suppliers s where r.slug in ('bar-a','bar-b','bar-c') and s.slug = 'sysco-louisville';
insert into supplier_prices (restaurant_id, product_id, price_cents, source)
select p.restaurant_id, p.id, case r.slug when 'bar-a' then 3800 when 'bar-b' then 4200 else 9000 end, 'csv'
  from supplier_products p join restaurants r on r.id = p.restaurant_id where p.supplier_sku = '1234567';
-- Bar A also pays for ground beef at another supplier, no item #
insert into supplier_products (restaurant_id, supplier_id, name, pack_text, pack_qty, pack_size, pack_unit)
select r.id, s.id, 'Ground Beef 80/20', '10 LB', 1, 10, 'lb' from restaurants r, suppliers s where r.slug = 'bar-a' and s.slug = 'restaurant-depot-indianapolis';
insert into supplier_prices (restaurant_id, product_id, price_cents, source)
select restaurant_id, id, 3487, 'manual' from supplier_products where name = 'Ground Beef 80/20';

set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

\echo '== same Sysco item #, same pack: average of the two IN bars (38 + 42 = $40), KY ignored'
select price_estimate((select id from restaurants where slug='newbie'), (select id from suppliers where slug='sysco-louisville'),
                      '1234567', 'whatever', 6, 5, 'lb');
\echo '== same item, half the pack (1/15 lb): scales per lb → $20'
select price_estimate((select id from restaurants where slug='newbie'), (select id from suppliers where slug='sysco-louisville'),
                      '1234567', 'fries', 1, 15, 'lb')->>'estimate_cents' as cents;
\echo '== one restaurant priced it (ground beef, any supplier, 5 lb): similar items, rounded ($17.435 → $17.50)'
select price_estimate((select id from restaurants where slug='newbie'), (select id from suppliers where slug='sysco-indianapolis'),
                      null, 'Ground beef 80/20 fine grind', 1, 5, 'lb');
\echo '== nothing similar → null'
select price_estimate((select id from restaurants where slug='newbie'), null, null, 'Saffron threads', 1, 1, 'oz') is null as no_estimate;
\echo '== result never says who or how many'
select jsonb_object_keys(price_estimate((select id from restaurants where slug='newbie'), (select id from suppliers where slug='sysco-louisville'),
                      '1234567', 'x', 6, 5, 'lb')) as keys order by 1;
\echo '== catalog search: what the item is + estimate, no restaurant'
select supplier_name, sku, name, pack_text, estimate_cents, area from catalog_search((select id from restaurants where slug='newbie'), 'fries');
\echo '== my_price_estimates: newbie adds the fries with no price of its own → shows the estimate'
reset role;
insert into supplier_products (restaurant_id, supplier_id, supplier_sku, name, pack_text, pack_qty, pack_size, pack_unit)
select r.id, s.id, '1234567', 'Fries 3/8 Shoestring', '6/5 LB', 6, 5, 'lb' from restaurants r, suppliers s where r.slug = 'newbie' and s.slug = 'sysco-louisville';
set role authenticated;
select name, estimate_cents, basis, area from my_price_estimates((select id from restaurants where slug='newbie'));
\echo '== once newbie enters its own price, the estimate goes away'
reset role;
insert into supplier_prices (restaurant_id, product_id, price_cents, source)
select restaurant_id, id, 4100, 'manual' from supplier_products where restaurant_id = (select id from restaurants where slug='newbie');
set role authenticated;
select count(*) as estimates_left from my_price_estimates((select id from restaurants where slug='newbie'));
\echo '== own prices excluded: Bar A asking about its own item gets only Bar B + newbie (42 + 41 → $41.50)'
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000002';
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
select price_estimate((select id from restaurants where slug='bar-a'), (select id from suppliers where slug='sysco-louisville'),
                      '1234567', 'x', 6, 5, 'lb')->>'estimate_cents' as cents;
\echo '== not a member → refused'
\set ON_ERROR_STOP 0
select price_estimate((select id from restaurants where slug='bar-b'), null, null, 'fries', 1, 1, 'lb');
\echo '== raw market rows are not callable'
select count(*) from _market_prices();
\echo '== other restaurants'' prices still invisible directly'
\set ON_ERROR_STOP 1
select count(*) as visible_price_rows from supplier_prices;
reset role;
