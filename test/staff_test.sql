\set ON_ERROR_STOP 1
-- staff tablet → kitchen → tab → close; phone order fee; idle timeout; import_supplier_prices lockdown
update restaurants set ordering_enabled = true where slug = 'on-the-rox';
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
insert into restaurant_members (restaurant_id, user_id, role)
  select id, '00000000-0000-0000-0000-00000000000a', 'staff' from restaurants;
insert into staff_profiles (restaurant_id, user_id, display_name, tag, position)
  select id, '00000000-0000-0000-0000-00000000000a', 'Jess', 'jess', 'server' from restaurants;
create temp table ids as select (select id from restaurants) r,
  (select id from menu_items where slug='rox-burger') burger;
grant select on ids to authenticated;
insert into inventory_transactions (restaurant_id, ingredient_id, quantity_delta, reason)
select restaurant_id, id, 100, 'receive' from ingredients;

\echo '== quote shows 4% fee'
select q->>'total_cents' cash, q->>'service_fee_cents' fee, q->>'card_total_cents' card, q->>'service_fee_label' label
  from (select quote_cart((select r from ids), jsonb_build_array(jsonb_build_object('item_id',(select burger from ids),'quantity',2))) q) x;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a"}',false);

\echo '== order before sign-in is refused'
do $$ begin
  perform create_staff_order((select r from ids), jsonb_build_array(jsonb_build_object('item_id',(select burger from ids))), 'Mike');
  raise exception 'should have failed';
exception when sqlstate '28000' then raise notice 'refused ok: %', sqlerrm; end $$;

\echo '== sign in, send two orders for Mike (one carry out) + one for Amy'
select staff_sign_in((select r from ids));
select create_staff_order((select r from ids), jsonb_build_array(jsonb_build_object('item_id',(select burger from ids),'quantity',1)), 'Mike', 'dine_in', '12')->'ticket';
select create_staff_order((select r from ids), jsonb_build_array(jsonb_build_object('item_id',(select burger from ids),'quantity',1)), '  mike ', 'carry_out')->'ok';
select create_staff_order((select r from ids), jsonb_build_array(jsonb_build_object('item_id',(select burger from ids),'quantity',1)), 'Amy')->'ok';
select ticket_header, status, jsonb_array_length(lines) n from kitchen_tickets order by order_number;
select name, status, (select count(*) from orders o where o.tab_id = tabs.id) orders from tabs order by name;
\echo '== inventory deducted once per staff order (3 orders)'
select count(distinct order_id) from inventory_transactions where reason='order';

\echo '== Mike tab totals, close by card (fee), Amy by cash (no fee)'
select s->>'cash_total_cents' cash, s->>'service_fee_cents' fee, s->>'card_total_cents' card
  from (select tab_summary(id) s from tabs where name='Mike') x;
select close_tab((select id from tabs where name='Mike'), 'card', 300);
select close_tab((select id from tabs where name='Amy'), 'cash');
select name, status, payment_method, service_fee_cents, tip_cents, total_cents from tabs order by name;

\echo '== staff cannot write tabs directly'
update tabs set status='open'; -- RLS: 0 rows
select count(*) filter (where status='open') still_open from tabs;

\echo '== supplier price import now refused for a staff account'
do $$ begin
  perform import_supplier_prices((select r from ids), gen_random_uuid(), '[]'::jsonb);
  raise exception 'should have failed';
exception when others then
  if sqlerrm like '%not allowed%' then raise notice 'refused ok'; else raise; end if; end $$;
reset role;

\echo '== idle timeout'
update staff_profiles set last_active_at = now() - interval '61 minutes';
set role authenticated;
do $$ begin
  perform create_staff_order((select r from ids), jsonb_build_array(jsonb_build_object('item_id',(select burger from ids))), 'Mike');
  raise exception 'should have failed';
exception when sqlstate '28000' then raise notice 'timed out ok: %', sqlerrm; end $$;
reset role;

\echo '== phone order includes 4% fee'
select r->>'subtotal_cents' sub, r->>'tax_cents' tax, r->>'service_fee_cents' fee, r->>'total_cents' total
  from (select create_order('on-the-rox', jsonb_build_array(jsonb_build_object('item_id',(select burger from ids),'quantity',1)),
        '{"name":"Dana","phone":"8125550100"}', 'carry_out', null, 200) r) x;
select order_name, source, service_type, payment_method, status from orders where source='phone';
