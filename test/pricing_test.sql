\set ON_ERROR_STOP 1
-- Fake test prices (NOT real Sysco prices) to exercise conversions, costing, alerts, reorder
create temp table ids as select (select id from restaurants where slug='on-the-rox') rid,
  (select id from suppliers where slug='sysco-indianapolis') sysco, (select id from suppliers where slug='walmart-seymour') wm;

\echo '== CSV-style import (Sysco), 1st week'
select import_supplier_prices((select rid from ids),(select sysco from ids), jsonb_build_array(
  jsonb_build_object('sku','1001','name','FRIES SHOESTRING 3/8','pack_text','6/5 LB','pack_qty',6,'pack_size',5,'pack_unit','lb','price_cents',4218),
  jsonb_build_object('sku','1002','name','BEEF PATTY 4OZ','pack_text','40/4 OZ','pack_qty',40,'pack_size',4,'pack_unit','oz','price_cents',3650),
  jsonb_build_object('sku','1003','name','CHEESE AMERICAN SLICED 160CT','pack_text','4/5 LB','pack_qty',4,'pack_size',5,'pack_unit','lb','price_cents',5899),
  jsonb_build_object('sku','1004','name','BUN HAMBURGER 4IN','pack_text','12/8 CT','pack_qty',12,'pack_size',8,'pack_unit','ct','price_cents',2400),
  jsonb_build_object('sku','1005','name','SAUCE MARINARA','pack_text','6/#10','pack_qty',6,'pack_size',105,'pack_unit','fl_oz','price_cents',3300)
), 'csv', 'sysco_week1.csv', current_date - 14);

-- map products to ingredients (what the admin "match" step does); override units where lb→each/slice
update supplier_products p set ingredient_id = i.id,
  units_per_pack_override = case p.supplier_sku when '1002' then 40 when '1003' then 640 end
from ingredients i where i.restaurant_id = p.restaurant_id and
  (p.supplier_sku, i.name) in (('1001','French Fries'),('1002','Burger Patty'),('1003','American Cheese'),('1004','Burger Bun'),('1005','Marinara Sauce'));

\echo '== Walmart reference price (manual, no SKU) and Sysco week 2 with a beef jump'
select import_supplier_prices((select rid from ids),(select wm from ids), jsonb_build_array(
  jsonb_build_object('name','Great Value Fries 5 lb','pack_qty',1,'pack_size',5,'pack_unit','lb','price_cents',648,
                     'ingredient_id',(select id::text from ingredients where name='French Fries'))), 'reference');
select import_supplier_prices((select rid from ids),(select sysco from ids), jsonb_build_array(
  jsonb_build_object('sku','1001','name','FRIES SHOESTRING 3/8','price_cents',4218),
  jsonb_build_object('sku','1002','name','BEEF PATTY 4OZ','price_cents',4199),
  jsonb_build_object('sku','9999','name','PICKLE CHIP DILL','pack_text','5 GAL','pack_qty',1,'pack_size',5,'pack_unit','gal','price_cents',2899)
), 'csv', 'sysco_week2.csv');

\echo '== cost per unit'
select supplier_name, product_name, ingredient_name, units_per_pack, price_cents, cost_per_unit_cents, pct_change, price_source from supplier_product_costs order by 1,2;
\echo '== ingredient cost basis (fries: Sysco cheapest non-reference even though Walmart per-oz differs)'
select name, unit, supplier_name, cost_per_unit_cents, basis, cheapest_supplier, cheapest_cost_per_unit_cents, priced_sources from ingredient_costs where priced_sources > 0;
\echo '== plate cost'
select item_name, variant_name, price_cents, plate_cost_cents, food_cost_pct, cost_status, unpriced_count, depends_on_choices from menu_item_costs where slug in ('rox-burger','french-fries','build-your-own-pizza','sample-platter') order by 1,2;
\echo '== alerts'
select product_name, prev_price_cents, price_cents, pct_change from price_alerts;
\echo '== unmapped with suggestion'
select supplier_name, product_name, suggested_ingredient, score from unmapped_supplier_products;
\echo '== reorder'
update ingredients set reorder_point = 100, par_level = 400 where name = 'French Fries';
insert into inventory_transactions (restaurant_id, ingredient_id, quantity_delta, reason)
  select restaurant_id, id, 60, 'count' from ingredients where name='French Fries';
select ingredient_name, on_hand, order_qty_to_par, supplier_name, pack_text, units_per_pack, packs_to_order, est_cost_cents from reorder_suggestions;
