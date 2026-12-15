-- sendu.menu — suppliers, supplier products, price history, costing
-- Suppliers are a shared platform directory. Everything a restaurant knows about a supplier
-- (account #, products, prices) is private to that restaurant.

create extension if not exists pg_trgm with schema extensions;

-- ─────────────────────────────────────────────────────────────
-- Units: convert purchase packs (lb, gal, case) into ingredient units (oz, fl_oz, each)
-- ─────────────────────────────────────────────────────────────
create table public.units (
  unit       text primary key,
  dimension  text not null check (dimension in ('weight','volume','count','slice','portion')),
  to_base    numeric(14,6) not null   -- weight→oz, volume→fl_oz, count→each
);
insert into public.units values
  ('oz','weight',1), ('lb','weight',16), ('g','weight',0.035274), ('kg','weight',35.274),
  ('fl_oz','volume',1), ('cup','volume',8), ('pt','volume',16), ('qt','volume',32), ('gal','volume',128),
  ('ml','volume',0.033814), ('l','volume',33.814),
  ('each','count',1), ('ct','count',1), ('dz','count',12),
  ('slice','slice',1), ('portion','portion',1);
alter table public.units enable row level security;
create policy units_read on public.units for select to authenticated using (true);

-- Returns null when the units can't be converted (e.g. lb → each). Then set units_per_pack by hand.
create or replace function public.convert_qty(p_qty numeric, p_from text, p_to text) returns numeric
language sql immutable set search_path = public as $$
  select case when f.dimension = t.dimension then p_qty * f.to_base / t.to_base end
    from units f, units t where f.unit = lower(p_from) and t.unit = lower(p_to)
$$;

-- ─────────────────────────────────────────────────────────────
-- Shared supplier directory
-- ─────────────────────────────────────────────────────────────
create table public.suppliers (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name        text not null,
  kind        text not null check (kind in ('broadline','wholesale','cash_and_carry','produce','specialty','beverage','retail','warehouse_club')),
  city        text,
  state       text,
  phone       text,
  website     text,
  notes       text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
alter table public.suppliers enable row level security;
create policy suppliers_read on public.suppliers for select to authenticated using (true);
create policy suppliers_admin on public.suppliers for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- A restaurant's relationship with a supplier (private)
create table public.restaurant_suppliers (
  restaurant_id   uuid not null references public.restaurants(id) on delete cascade,
  supplier_id     uuid not null references public.suppliers(id) on delete cascade,
  status          text not null default 'option' check (status in ('active','option','inactive')),
  account_number  text,
  rep_name        text,
  rep_phone       text,
  rep_email       text,
  order_days      smallint[],             -- 0=Sun..6=Sat
  delivery_days   smallint[],
  min_order_cents integer,
  notes           text,
  primary key (restaurant_id, supplier_id)
);

-- A product as a supplier sells it to this restaurant, mapped to one of its ingredients.
-- "Fries 3/8 shoestring 6/5 LB" → pack_qty 6, pack_size 5, pack_unit lb → 480 oz of French Fries.
create table public.supplier_products (
  id                      uuid primary key default gen_random_uuid(),
  restaurant_id           uuid not null references public.restaurants(id) on delete cascade,
  supplier_id             uuid not null references public.suppliers(id) on delete cascade,
  supplier_sku            text,               -- Sysco SUPC, Sam's item #, etc. (null for ad-hoc store buys)
  name                    text not null,
  brand                   text,
  pack_text               text,               -- as printed: "6/5 LB", "4/1 GAL"
  pack_qty                numeric(10,3) not null default 1 check (pack_qty > 0),
  pack_size               numeric(12,4) check (pack_size > 0),
  pack_unit               text references public.units(unit),
  ingredient_id           uuid references public.ingredients(id) on delete set null,
  units_per_pack_override numeric(14,4) check (units_per_pack_override > 0),  -- when pack unit ≠ ingredient unit (40 lb case of 4 oz patties = 160 each)
  is_preferred            boolean not null default false,   -- use this product's cost for the ingredient
  is_active               boolean not null default true,
  created_at              timestamptz not null default now()
);
create unique index supplier_products_sku_uq  on public.supplier_products (restaurant_id, supplier_id, supplier_sku) where supplier_sku is not null;
create unique index supplier_products_name_uq on public.supplier_products (restaurant_id, supplier_id, lower(name)) where supplier_sku is null;
create unique index supplier_products_one_preferred on public.supplier_products (ingredient_id) where is_preferred;
create index on public.supplier_products (ingredient_id);

-- One row per import/entry batch (CSV file, manual session, store receipt)
create table public.price_imports (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  supplier_id   uuid not null references public.suppliers(id) on delete cascade,
  source        text not null check (source in ('csv','manual','reference','invoice')),
  filename      text,
  rows_total    integer not null default 0,
  rows_priced   integer not null default 0,
  rows_new      integer not null default 0,
  rows_unmapped integer not null default 0,
  created_by    uuid,
  created_at    timestamptz not null default now()
);

-- Append-only price history (price is per PACK as sold)
create table public.supplier_prices (
  id             bigint generated always as identity primary key,
  restaurant_id  uuid not null references public.restaurants(id) on delete cascade,
  product_id     uuid not null references public.supplier_products(id) on delete cascade,
  price_cents    integer not null check (price_cents >= 0),
  effective_date date not null default current_date,
  source         text not null check (source in ('csv','manual','reference','invoice')),
  import_id      uuid references public.price_imports(id) on delete set null,
  note           text,
  created_by     uuid,
  created_at     timestamptz not null default now()
);
create index on public.supplier_prices (product_id, effective_date desc, id desc);

alter table public.restaurants add column if not exists price_alert_pct numeric(5,2) not null default 10;
alter table public.restaurants add column if not exists price_stale_days integer not null default 30;

-- ─────────────────────────────────────────────────────────────
-- Costing views (security_invoker → RLS of the caller applies)
-- ─────────────────────────────────────────────────────────────

-- Latest + previous price per product, cost per ingredient unit, % change
create view public.supplier_product_costs with (security_invoker = true) as
with ranked as (
  select sp.*, row_number() over (partition by product_id order by effective_date desc, id desc) as rn
    from public.supplier_prices sp
), cur as (select * from ranked where rn = 1), prev as (select * from ranked where rn = 2)
select p.id as product_id, p.restaurant_id, p.supplier_id, s.name as supplier_name, p.supplier_sku, p.name as product_name,
       p.brand, p.pack_text, p.ingredient_id, i.name as ingredient_name, i.unit as ingredient_unit, p.is_preferred, p.is_active,
       round(coalesce(p.units_per_pack_override,
                public.convert_qty(p.pack_qty * p.pack_size, p.pack_unit, i.unit)), 4) as units_per_pack,
       cur.price_cents, cur.effective_date as priced_on, cur.source as price_source,
       prev.price_cents as prev_price_cents, prev.effective_date as prev_priced_on,
       case when prev.price_cents > 0
            then round(100.0 * (cur.price_cents - prev.price_cents) / prev.price_cents, 2) end as pct_change,
       round(cur.price_cents::numeric / nullif(coalesce(p.units_per_pack_override,
                public.convert_qty(p.pack_qty * p.pack_size, p.pack_unit, i.unit)), 0), 4) as cost_per_unit_cents,
       (cur.effective_date < current_date - r.price_stale_days) as is_stale
  from public.supplier_products p
  join public.suppliers s on s.id = p.supplier_id
  join public.restaurants r on r.id = p.restaurant_id
  left join public.ingredients i on i.id = p.ingredient_id
  left join cur on cur.product_id = p.id
  left join prev on prev.product_id = p.id;

-- Every ingredient with its cost basis: preferred product → cheapest invoice/csv/manual price → cheapest reference price
create view public.ingredient_costs with (security_invoker = true) as
select i.id as ingredient_id, i.restaurant_id, i.name, i.unit, i.category,
       pick.product_id, pick.supplier_id, pick.supplier_name, pick.product_name, pick.cost_per_unit_cents,
       pick.priced_on, pick.price_source, pick.is_stale,
       case when pick.product_id is null then 'none'
            when pick.is_preferred then 'preferred'
            when pick.price_source = 'reference' then 'reference'
            else 'cheapest' end as basis,
       cheapest.supplier_name as cheapest_supplier, cheapest.cost_per_unit_cents as cheapest_cost_per_unit_cents,
       (select count(*) from public.supplier_product_costs c
         where c.ingredient_id = i.id and c.is_active and c.cost_per_unit_cents is not null) as priced_sources
from public.ingredients i
left join lateral (
  select c.* from public.supplier_product_costs c
   where c.ingredient_id = i.id and c.is_active and c.cost_per_unit_cents is not null
   order by c.is_preferred desc, (c.price_source = 'reference'), c.cost_per_unit_cents
   limit 1) pick on true
left join lateral (
  select c.* from public.supplier_product_costs c
   where c.ingredient_id = i.id and c.is_active and c.cost_per_unit_cents is not null
   order by c.cost_per_unit_cents limit 1) cheapest on true;

-- What one plate of an item (in a given size) uses with its DEFAULT choices
create or replace function public.item_default_usage(p_item uuid, p_variant uuid)
returns table (ingredient_id uuid, quantity numeric)
language sql stable set search_path = public as $$
  with v as (select coalesce((select portion_multiplier from item_variants where id = p_variant), 1) as mult,
                    (select name from item_variants where id = p_variant) as vname),
  defaults as (
    select o.* from item_modifier_groups img
      join modifier_options o on o.group_id = img.group_id and o.is_default and o.is_active
     where img.item_id = p_item),
  usage as (
    select r.ingredient_id, r.quantity * (case when r.variant_id is null and r.scales_with_variant then v.mult else 1 end) as q
      from recipe_lines r, v
     where r.item_id = p_item and (r.variant_id is null or r.variant_id = p_variant)
    union all
    select moi.ingredient_id, moi.quantity * (case when moi.only_variant_name is null then v.mult else 1 end)
      from defaults d join modifier_option_ingredients moi on moi.option_id = d.id, v
     where moi.only_variant_name is null or moi.only_variant_name = v.vname
    union all
    select r.ingredient_id, r.quantity * d.linked_portion
      from defaults d join recipe_lines r on r.item_id = d.linked_item_id and r.variant_id is null)
  select ingredient_id, sum(q) from usage group by ingredient_id having sum(q) <> 0
$$;

-- Plate cost + margin per item and size, using default choices
create view public.menu_item_costs with (security_invoker = true) as
with plates as (
  select m.id as item_id, m.restaurant_id, m.name as item_name, m.slug, c.name as category,
         v.id as variant_id, v.name as variant_name,
         coalesce(v.price_cents, m.price_cents) as price_cents,
         m.is_orderable
    from public.menu_items m
    left join public.categories c on c.id = m.category_id
    left join public.item_variants v on v.item_id = m.id
   where m.is_active
), costed as (
  select p.*,
         sum(u.quantity * ic.cost_per_unit_cents) as cost_cents,
         count(u.ingredient_id) as ingredient_count,
         count(u.ingredient_id) filter (where ic.cost_per_unit_cents is null) as unpriced_count,
         array_agg(i.name order by i.name) filter (where ic.cost_per_unit_cents is null) as unpriced_ingredients,
         bool_or(ic.is_stale) as uses_stale_price,
         bool_or(ic.basis = 'reference') as uses_reference_price
    from plates p
    left join lateral public.item_default_usage(p.item_id, p.variant_id) u on true
    left join public.ingredients i on i.id = u.ingredient_id
    left join public.ingredient_costs ic on ic.ingredient_id = u.ingredient_id
   group by p.item_id, p.restaurant_id, p.item_name, p.slug, p.category, p.variant_id, p.variant_name, p.price_cents, p.is_orderable
)
select c.*,
       round(c.cost_cents)::int as plate_cost_cents,
       c.price_cents - round(c.cost_cents)::int as margin_cents,
       case when c.price_cents > 0 and c.cost_cents is not null
            then round(100.0 * c.cost_cents / c.price_cents, 1) end as food_cost_pct,
       exists (select 1 from public.item_modifier_groups img join public.modifier_groups g on g.id = img.group_id
                where img.item_id = c.item_id
                  and coalesce(img.min_override, g.min_select) >
                      (select count(*) from public.modifier_options o where o.group_id = g.id and o.is_default)) as depends_on_choices,
       case when c.ingredient_count = 0 then 'no_recipe'
            when c.unpriced_count = c.ingredient_count then 'unpriced'
            when c.unpriced_count > 0 then 'partial'
            else 'complete' end as cost_status
  from costed c;

-- Prices that moved more than the restaurant's alert threshold since the previous price
create view public.price_alerts with (security_invoker = true) as
select c.*, r.price_alert_pct
  from public.supplier_product_costs c
  join public.restaurants r on r.id = c.restaurant_id
 where c.pct_change is not null and abs(c.pct_change) >= r.price_alert_pct;

-- What to order: ingredients at/below reorder point → packs to reach par, from the cost-basis supplier
create view public.reorder_suggestions with (security_invoker = true) as
select s.restaurant_id, s.ingredient_id, s.name as ingredient_name, s.unit, s.on_hand, s.reorder_point, s.par_level,
       s.order_qty_to_par, ic.supplier_id, ic.supplier_name, ic.product_id, ic.product_name,
       pc.pack_text, pc.units_per_pack,
       case when pc.units_per_pack > 0 then ceil(s.order_qty_to_par / pc.units_per_pack) end as packs_to_order,
       pc.price_cents as pack_price_cents,
       case when pc.units_per_pack > 0 then ceil(s.order_qty_to_par / pc.units_per_pack) * pc.price_cents end as est_cost_cents
  from public.ingredient_stock s
  left join public.ingredient_costs ic on ic.ingredient_id = s.ingredient_id
  left join public.supplier_product_costs pc on pc.product_id = ic.product_id
 where s.reorder_point is not null and s.on_hand <= s.reorder_point;

-- Products with no ingredient yet, with the closest-named ingredient as a suggestion
create view public.unmapped_supplier_products with (security_invoker = true) as
select p.id as product_id, p.restaurant_id, s.name as supplier_name, p.supplier_sku, p.name as product_name, p.pack_text,
       sug.id as suggested_ingredient_id, sug.name as suggested_ingredient, sug.score
  from public.supplier_products p
  join public.suppliers s on s.id = p.supplier_id
  left join lateral (
    select i.id, i.name, round(extensions.similarity(lower(i.name), lower(p.name))::numeric, 2) as score
      from public.ingredients i where i.restaurant_id = p.restaurant_id
     order by extensions.similarity(lower(i.name), lower(p.name)) desc limit 1) sug on true
 where p.ingredient_id is null and p.is_active;

-- ─────────────────────────────────────────────────────────────
-- Price import (CSV rows already parsed, manual entry, store reference prices)
-- rows: [{ sku, name, brand, pack_text, pack_qty, pack_size, pack_unit, price_cents, effective_date? }]
-- Upserts products by SKU (or name when no SKU), keeps existing ingredient mappings,
-- and records a price only when it differs from the latest one.
-- ─────────────────────────────────────────────────────────────
create or replace function public.import_supplier_prices(
  p_restaurant uuid, p_supplier uuid, p_rows jsonb,
  p_source text default 'csv', p_filename text default null, p_effective date default current_date
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  imp uuid; x jsonb; pid uuid; is_new boolean; last_price int; n_total int := 0; n_priced int := 0; n_new int := 0;
  price int; eff date;
begin
  if not (public.can_edit_menu(p_restaurant) or current_user in ('postgres','service_role')) then
    raise exception 'import_supplier_prices: not allowed';
  end if;

  insert into restaurant_suppliers (restaurant_id, supplier_id, status) values (p_restaurant, p_supplier, 'active')
  on conflict do nothing;
  insert into price_imports (restaurant_id, supplier_id, source, filename, created_by)
  values (p_restaurant, p_supplier, p_source, p_filename, auth.uid()) returning id into imp;

  for x in select * from jsonb_array_elements(p_rows) loop
    n_total := n_total + 1;
    if coalesce(trim(x->>'name'), '') = '' then continue; end if;
    pid := null;
    if nullif(trim(x->>'sku'), '') is not null then
      select id into pid from supplier_products
       where restaurant_id = p_restaurant and supplier_id = p_supplier and supplier_sku = trim(x->>'sku');
    else
      select id into pid from supplier_products
       where restaurant_id = p_restaurant and supplier_id = p_supplier and supplier_sku is null and lower(name) = lower(trim(x->>'name'));
    end if;
    is_new := pid is null;

    if is_new then
      insert into supplier_products (restaurant_id, supplier_id, supplier_sku, name, brand, pack_text, pack_qty, pack_size, pack_unit,
                                     ingredient_id, units_per_pack_override)
      values (p_restaurant, p_supplier, nullif(trim(x->>'sku'), ''), trim(x->>'name'), x->>'brand', x->>'pack_text',
              coalesce((x->>'pack_qty')::numeric, 1), (x->>'pack_size')::numeric,
              (select unit from units where unit = lower(x->>'pack_unit')),
              (select id from ingredients where restaurant_id = p_restaurant and id = nullif(x->>'ingredient_id','')::uuid),
              (x->>'units_per_pack')::numeric)
      returning id into pid;
      n_new := n_new + 1;
    else
      update supplier_products set
        name = trim(x->>'name'), brand = coalesce(x->>'brand', brand), pack_text = coalesce(x->>'pack_text', pack_text),
        pack_qty = coalesce((x->>'pack_qty')::numeric, pack_qty), pack_size = coalesce((x->>'pack_size')::numeric, pack_size),
        pack_unit = coalesce((select unit from units where unit = lower(x->>'pack_unit')), pack_unit),
        is_active = true
      where id = pid;
    end if;

    price := (x->>'price_cents')::int;
    eff := coalesce((x->>'effective_date')::date, p_effective);
    if price is not null then
      select price_cents into last_price from supplier_prices where product_id = pid order by effective_date desc, id desc limit 1;
      if last_price is distinct from price then
        insert into supplier_prices (restaurant_id, product_id, price_cents, effective_date, source, import_id, created_by)
        values (p_restaurant, pid, price, eff, p_source, imp, auth.uid());
        n_priced := n_priced + 1;
      end if;
    end if;
  end loop;

  update price_imports set rows_total = n_total, rows_priced = n_priced, rows_new = n_new,
         rows_unmapped = (select count(*) from supplier_products where restaurant_id = p_restaurant
                            and supplier_id = p_supplier and ingredient_id is null and is_active)
   where id = imp;

  return jsonb_build_object('import_id', imp, 'rows', n_total, 'prices_recorded', n_priced, 'new_products', n_new,
                            'unmapped_products', (select rows_unmapped from price_imports where id = imp));
end $$;

-- ─────────────────────────────────────────────────────────────
-- RLS for per-restaurant tables: members read, owner/manager edit
-- ─────────────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['restaurant_suppliers','supplier_products','price_imports','supplier_prices'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.can_read(restaurant_id))', t||'_read', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.can_edit_menu(restaurant_id)) with check (public.can_edit_menu(restaurant_id))', t||'_edit', t);
  end loop;
end $$;
create policy supplier_prices_no_update on public.supplier_prices as restrictive for update to authenticated using (public.is_platform_admin());

revoke execute on function public.import_supplier_prices(uuid, uuid, jsonb, text, text, date) from public, anon;
grant  execute on function public.import_supplier_prices(uuid, uuid, jsonb, text, text, date) to authenticated;
revoke execute on function public.item_default_usage(uuid, uuid) from public, anon;
