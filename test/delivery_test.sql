\set ON_ERROR_STOP 1
-- delivery: local drivers first, DoorDash fallback, availability, alcohol block, driver payouts
update restaurants set ordering_enabled = true, is_published = true, delivery_enabled = true,
  delivery_fee_cents = 500, driver_pay_cents = 700, dispatch_mode = 'local_first', local_offer_minutes = 5,
  phone = '+18125550199', address = '{"street":"123 Main St","city":"Seymour","state":"IN","zip":"47274"}'
 where slug = 'on-the-rox';
insert into auth.users values ('00000000-0000-0000-0000-00000000000a');
insert into restaurant_members (restaurant_id, user_id, role) select id, '00000000-0000-0000-0000-00000000000a', 'staff' from restaurants;
insert into staff_profiles (restaurant_id, user_id, display_name, tag, position, last_active_at)
  select id, '00000000-0000-0000-0000-00000000000a', 'Bar', 'bar', 'bartender', now() from restaurants;
insert into categories (restaurant_id, name, slug, station) select id, 'Draft Beer', 'draft-beer', 'bar' from restaurants;
insert into menu_items (restaurant_id, category_id, name, slug, price_cents)
  select r.id, c.id, 'Bud Light Draft', 'bud-light-draft', 400 from restaurants r join categories c on c.slug='draft-beer';
create temp table ids as select (select id from restaurants) r,
  (select id from menu_items where slug='rox-burger') burger, (select id from menu_items where slug='bud-light-draft') bud;
grant select on ids to authenticated, anon;
create temp table tok (name text, token text); grant all on tok to authenticated, anon;

\echo '== no drivers clocked in: delivery still on (DoorDash fallback)'
select get_delivery_settings('on-the-rox');

\echo '== add drivers (as bartender)'
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false) \g /dev/null
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a"}',false) \g /dev/null
insert into tok select 'Earl', create_driver((select r from ids), 'Earl (Yellow Cab)', '8125550111')->>'token';
insert into tok select 'Dee',  create_driver((select r from ids), 'Dee', '8125550122')->>'token';
reset role;

\echo '== Earl clocks in on his link; Dee gets clocked in by the bartender'
set role anon;
select set_config('request.jwt.claims','{"role":"anon"}',false) \g /dev/null
select driver_set_shift((select token from tok where name='Earl'), true)->'driver';
reset role;
set role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a"}',false) \g /dev/null
select (staff_set_driver_shift((select id from drivers where name='Dee'), true))->'now' now;
reset role;
select get_delivery_settings('on-the-rox')->>'by' by, get_delivery_settings('on-the-rox')->>'local_drivers_available' avail;

\echo '== beer on a delivery order is refused'
select quote_order('on-the-rox', jsonb_build_array(jsonb_build_object('item_id',(select bud from ids))), 'delivery')->'errors';

\echo '== delivery order: burger + $5 delivery + 4% + $3 tip'
create temp table o1 as select create_order('on-the-rox', jsonb_build_array(jsonb_build_object('item_id',(select burger from ids))),
  '{"name":"Dana","phone":"8125550100","address":{"street":"500 W 2nd St","zip":"47274","instructions":"side door"}}',
  'delivery', null, 300) r;
select r->>'subtotal_cents' sub, r->>'tax_cents' tax, r->>'delivery_fee_cents' dfee, r->>'service_fee_cents' svc, r->>'total_cents' total from o1;
select status from deliveries;
update orders set status='paid' where id = (select (r->>'order_id')::uuid from o1);
select status, offer_expires_at > now() offer_open from deliveries;
create temp table dl as select id from deliveries; grant select on dl to anon, authenticated;

\echo '== Earl sees the offer (area only), accepts, Dee cannot take it'
set role anon;
select set_config('request.jwt.claims','{"role":"anon"}',false) \g /dev/null
select o->>'zip' zip, o->>'street' street_hidden, o->>'pay_cents' pay, o->>'tip_cents' tip
  from jsonb_array_elements(driver_board((select token from tok where name='Earl'))->'offers') o;
select jsonb_array_length(driver_accept((select token from tok where name='Earl'), (select id from dl))->'mine') mine;
do $$ begin perform driver_accept((select token from tok where name='Dee'), (select id from dl));
  raise exception 'should fail'; exception when sqlstate 'P0001' then raise notice 'Dee refused ok: %', sqlerrm; end $$;
select m->>'street' street, m->>'phone' phone, m->>'instructions' instr
  from jsonb_array_elements(driver_board((select token from tok where name='Earl'))->'mine') m;
reset role;
select get_delivery_settings('on-the-rox')->>'local_drivers_available' avail_while_earl_on_run;
set role anon;
select set_config('request.jwt.claims','{"role":"anon"}',false) \g /dev/null
select driver_update((select token from tok where name='Earl'), (select id from dl), 'picked_up')->'mine'->0->>'status';
select driver_board((select token from tok where name='Earl'))->'unpaid' before_drop;
select driver_update((select token from tok where name='Earl'), (select id from dl), 'delivered')->'unpaid' after_drop;
\echo '== bad link'
do $$ begin perform driver_board('nope'); raise exception 'should fail';
  exception when sqlstate '28000' then raise notice 'bad link refused ok'; end $$;
reset role;
select o.status order_status, d.status delivery_status from orders o join deliveries d on d.order_id=o.id;

\echo '== second order: nobody clocked in → straight to DoorDash queue; cron claims it'
select set_config('request.jwt.claims','{"role":"service_role"}',false) \g /dev/null
update drivers set on_shift = false;
create temp table o2 as select create_order('on-the-rox', jsonb_build_array(jsonb_build_object('item_id',(select burger from ids))),
  '{"name":"Lou","phone":"8125550133","address":{"street":"9 Elm","zip":"47274"}}', 'delivery', null, 0) r;
update orders set status='paid' where id = (select (r->>'order_id')::uuid from o2);
select status from deliveries where order_id = (select (r->>'order_id')::uuid from o2);
select c->>'external_id' like 'sendu-%' ext, c->'restaurant'->>'phone' pickup_phone, c->'dropoff'->>'street' street,
       c->>'order_value_cents' value from claim_doordash_dispatches() c;

\echo '== third order: local offer expires → DoorDash'
update drivers set on_shift = true, shift_ends_at = now() + interval '1 hour' where name='Dee';
create temp table o3 as select create_order('on-the-rox', jsonb_build_array(jsonb_build_object('item_id',(select burger from ids))),
  '{"name":"Max","phone":"8125550144","address":{"street":"1 Oak","zip":"47274"}}', 'delivery', null, 0) r;
update orders set status='paid' where id = (select (r->>'order_id')::uuid from o3);
select status from deliveries where order_id = (select (r->>'order_id')::uuid from o3);
update deliveries set offer_expires_at = now() - interval '1 second' where order_id = (select (r->>'order_id')::uuid from o3);
select count(*) claimed from claim_doordash_dispatches();
select status from deliveries where order_id = (select (r->>'order_id')::uuid from o3);

\echo '== payouts: Earl owed $7 + $3 tip, bartender pays him'
set role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a"}',false) \g /dev/null
select d->>'name' name, d->>'available' available, d->>'unpaid_cents' owed from jsonb_array_elements(delivery_board((select r from ids))->'drivers') d;
select staff_mark_driver_paid((select id from drivers where name like 'Earl%'));
\echo '== claim is backend-only'
do $$ begin perform claim_doordash_dispatches(); raise exception 'should fail';
  exception when others then if sqlerrm like '%permission denied%' or sqlerrm like '%backend only%' then raise notice 'refused ok'; else raise; end if; end $$;
reset role;
