\set ON_ERROR_STOP 1
-- bar tabs: drinks + food on one send, custom open-price lines, void/qty/move/merge, inventory reconcile
update restaurants set ordering_enabled = true where slug = 'on-the-rox';
insert into auth.users values ('00000000-0000-0000-0000-00000000000a');
insert into restaurant_members (restaurant_id, user_id, role) select id, '00000000-0000-0000-0000-00000000000a', 'staff' from restaurants;
insert into staff_profiles (restaurant_id, user_id, display_name, tag, position)
  select id, '00000000-0000-0000-0000-00000000000a', 'Bar', 'bar', 'bartender' from restaurants;
insert into categories (restaurant_id, name, slug, station, sort_order) select id, 'Draft Beer', 'draft-beer', 'bar', 99 from restaurants;
insert into menu_items (restaurant_id, category_id, name, slug, price_cents)
  select r.id, c.id, 'Bud Light Draft', 'bud-light-draft', 400 from restaurants r join categories c on c.slug='draft-beer';
insert into inventory_transactions (restaurant_id, ingredient_id, quantity_delta, reason)
  select restaurant_id, id, 100, 'receive' from ingredients;
create temp table ids as select (select id from restaurants) r,
  (select id from menu_items where slug='rox-burger') burger, (select id from menu_items where slug='bud-light-draft') bud;
grant select on ids to authenticated;

\echo '== custom lines are refused for phone/anon quotes'
select quote_cart((select r from ids), '[{"custom_name":"Bud Light","custom_price_cents":400}]')->'errors';

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false) \g /dev/null
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a"}',false) \g /dev/null
select staff_sign_in((select r from ids)) \g /dev/null

\echo '== table 5: open Mike and Sara; drinks-only round goes straight to tab (not kitchen)'
select open_tab((select r from ids), 'Mike', '5')->>'name';
select open_tab((select r from ids), 'Sara', '5')->>'name';
select x->>'to_kitchen' to_kitchen from (select create_staff_order((select r from ids),
  jsonb_build_array(jsonb_build_object('item_id',(select bud from ids),'quantity',2),
                    jsonb_build_object('custom_name','Fireball shot','custom_price_cents',500)), 'Mike') x) y;
\echo '== mixed send: burger to kitchen, beer to tab'
select x->>'to_kitchen' to_kitchen from (select create_staff_order((select r from ids),
  jsonb_build_array(jsonb_build_object('item_id',(select burger from ids)),
                    jsonb_build_object('item_id',(select bud from ids))), null, 'dine_in', null, null,
  (select id from tabs where name='Sara')) x) y;
select ticket_header, jsonb_array_length(lines) kitchen_lines from kitchen_tickets;
select o->>'name' name, o->>'table' tbl, o->>'items' items, o->>'drinks' drinks, o->>'cash_total_cents' cash
  from jsonb_array_elements(open_tabs((select r from ids))) o;

\echo '== Mike: 2 Bud -> 3, void the shot (comp), move 1 Bud line to Sara'
select set_tab_item_qty((select oi.id from order_items oi join orders o on o.id=oi.order_id join tabs t on t.id=o.tab_id
  where t.name='Mike' and oi.item_name='Bud Light Draft'), 3)->>'cash_total_cents' mike_cash;
select void_tab_item((select oi.id from order_items oi where oi.item_name='Fireball shot'), 'comp - birthday')->>'cash_total_cents' mike_cash;
select l->>'name' name, l->>'qty' qty, l->>'voided' voided, l->>'void_reason' reason, l->>'voided_by' who
  from jsonb_array_elements(tab_summary((select id from tabs where name='Mike'))->'lines') l;
select move_tab_item((select oi.id from order_items oi join orders o on o.id=oi.order_id join tabs t on t.id=o.tab_id
  where t.name='Mike' and oi.item_name='Bud Light Draft'), (select id from tabs where name='Sara'))->>'cash_total_cents' sara_cash;

\echo '== merge Mike into Sara (one check for table 5), rename to Table 5'
select merge_tabs((select id from tabs where name='Mike'), (select id from tabs where name='Sara'))->>'cash_total_cents';
select update_tab((select id from tabs where name='Sara'), 'Table 5', null)->>'name';
select name, status from tabs order by name;
reset role;

\echo '== burger inventory: deducted once, never touched by drink edits'
select i.name, sum(t.quantity_delta) net from inventory_transactions t join ingredients i on i.id=t.ingredient_id
 where t.order_id is not null group by i.name order by i.name limit 5;
select reason, count(*) from inventory_transactions group by reason order by reason;
