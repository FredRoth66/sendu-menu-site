\set ON_ERROR_STOP 1
update restaurants set ordering_enabled = true where slug = 'on-the-rox';
-- receive some stock so we can watch it move
insert into inventory_transactions (restaurant_id, ingredient_id, quantity_delta, reason)
select restaurant_id, id, 100, 'receive' from ingredients;

create temp table ids as
select
 (select id from menu_items where slug='build-your-own-pizza') pizza,
 (select v.id from item_variants v join menu_items m on m.id=v.item_id where m.slug='build-your-own-pizza' and v.name='10"') v10,
 (select id from menu_items where slug='rox-burger') burger,
 (select id from menu_items where slug='sample-platter') platter,
 (select id from menu_items where slug='tuesday-homestyle') tue;

create temp table opt as select g.slug gs, o.name, o.id from modifier_options o join modifier_groups g on g.id=o.group_id;

\echo '== quote: valid cart'
select jsonb_pretty(quote_cart((select id from restaurants), jsonb_build_array(
  jsonb_build_object('item_id',(select pizza from ids),'variant_id',(select v10 from ids),'quantity',2,
    'option_ids', (select jsonb_agg(id) from opt where (gs,name) in (('pizza-crust','Regular'),('pizza-cheese','Mozzarella'),('pizza-sauce','Marinara'),('pizza-meats','Pepperoni'),('pizza-veggies','Mushrooms')))),
  jsonb_build_object('item_id',(select burger from ids),'quantity',1,
    'option_ids', (select jsonb_agg(id) from opt where (gs,name) in (('burger-add-ons','Bacon'),('hold-toppings','No Onions'))), 'instructions','extra pickles'),
  jsonb_build_object('item_id',(select platter from ids),'quantity',1,
    'option_ids', (select jsonb_agg(id) from opt where gs='sample-platter-picks' and name in ('Onion Rings','Mozzarella','Fried Pickles')))
)) - 'lines');

\echo '== quote: bad cart (no size, missing required, too many picks, not orderable)'
select quote_cart((select id from restaurants), jsonb_build_array(
  jsonb_build_object('item_id',(select pizza from ids)),
  jsonb_build_object('item_id',(select pizza from ids),'variant_id',(select v10 from ids)),
  jsonb_build_object('item_id',(select platter from ids),'option_ids',(select jsonb_agg(id) from opt where gs='sample-platter-picks')),
  jsonb_build_object('item_id',(select tue from ids))
))->'errors';

\echo '== create order + pay'
select create_order('on-the-rox', jsonb_build_array(
  jsonb_build_object('item_id',(select pizza from ids),'variant_id',(select v10 from ids),'quantity',2,
    'option_ids', (select jsonb_agg(id) from opt where (gs,name) in (('pizza-crust','Regular'),('pizza-cheese','Mozzarella'),('pizza-sauce','Marinara'),('pizza-meats','Pepperoni'),('pizza-veggies','Mushrooms')))),
  jsonb_build_object('item_id',(select burger from ids),'quantity',1,
    'option_ids', (select jsonb_agg(id) from opt where (gs,name) in (('burger-add-ons','Bacon'),('hold-toppings','No Onions')))),
  jsonb_build_object('item_id',(select platter from ids),'quantity',1,
    'option_ids', (select jsonb_agg(id) from opt where gs='sample-platter-picks' and name in ('Onion Rings','Mozzarella','Fried Pickles')))
), '{"name":"Test","phone":"+18125550100"}', 'carry_out', null, 300) as result \gset
\echo :result
update orders set status='paid', stripe_payment_intent_id='pi_test' where id = (:'result'::jsonb->>'order_id')::uuid;
select i.name, round(-t.quantity_delta,3) used, i.unit from inventory_transactions t join ingredients i on i.id=t.ingredient_id
 where t.order_id = (:'result'::jsonb->>'order_id')::uuid order by i.name;

\echo '== re-saving status does not double-deduct; cancel restocks'
update orders set status='in_kitchen' where id = (:'result'::jsonb->>'order_id')::uuid;
update orders set status='cancelled' where id = (:'result'::jsonb->>'order_id')::uuid;
select reason, count(*), sum(quantity_delta) from inventory_transactions where order_id = (:'result'::jsonb->>'order_id')::uuid group by reason;
select name, on_hand from ingredient_stock where name in ('Pepperoni','Sliced Onion','Pizza Dough Ball (10")') order by 1;
