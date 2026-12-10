\set ON_ERROR_STOP 1
grant select, insert, update, delete on all tables in schema public to authenticated;
insert into auth.users values ('11111111-1111-1111-1111-111111111111'),('22222222-2222-2222-2222-222222222222');
insert into restaurant_members select id, '11111111-1111-1111-1111-111111111111', 'staff' from restaurants;
-- restaurant B that staff user is NOT a member of
insert into restaurants (slug,name) values ('other-bar','Other Bar');
insert into categories (restaurant_id,name,slug) select id,'Secret','secret' from restaurants where slug='other-bar';

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
\echo '== staff: sees own menu, not other tenant'
select (select count(*) from menu_items) own_items, (select count(*) from categories where slug='secret') other_tenant_rows;
\echo '== staff: cannot edit menu prices'
update menu_items set price_cents = 1 where slug='rox-burger';
\echo '== staff: can log waste'
insert into inventory_transactions (restaurant_id, ingredient_id, quantity_delta, reason)
select restaurant_id, id, -(select on_hand from ingredient_stock s where s.ingredient_id=i.id), 'waste' from ingredients i where name='Pepperoni';
reset role;

\echo '== auto_86: pepperoni at 0 → Meatlovers sold out'
update restaurants set auto_86 = true where slug='on-the-rox';
select x->>'name', x->>'in_stock' from jsonb_array_elements(get_public_menu('on-the-rox')->'categories'->4->'items') x;
select quote_cart(r.id, jsonb_build_array(jsonb_build_object('item_id',m.id,'variant_id',v.id,'option_ids',jsonb_build_array(o.id))))->'errors'
  from restaurants r join menu_items m on m.restaurant_id=r.id and m.slug='meatlovers-pizza'
  join item_variants v on v.item_id=m.id, modifier_options o join modifier_groups g on g.id=o.group_id and g.slug='pizza-crust' and o.name='Regular'
 where r.slug='on-the-rox';
update restaurants set auto_86 = false where slug='on-the-rox';
