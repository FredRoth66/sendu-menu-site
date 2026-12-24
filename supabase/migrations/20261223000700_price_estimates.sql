-- sendu.menu — shared price estimates built from everyone's price lists
--
-- Every restaurant's own prices stay private to it (RLS on supplier_products / supplier_prices). These functions
-- only ever hand back an ESTIMATE: an average of other restaurants' latest prices for the same or a similar item,
-- per base unit (oz, fl oz, each), rounded, preferring restaurants in the same state. They never return who priced it,
-- how many did, or any single row. A restaurant's own price always replaces the estimate once entered.
--
-- Matching, best first:
--   1. same item: same supplier + same item number (Sysco SUPC, Sam's item #…)
--   2. similar items: similar product name (trigram) in the same unit family, any supplier
-- Region: restaurants in the caller's state if any priced it, otherwise every area.

-- lower-case, letters/digits only, single spaces: "Fries 3/8\" Shoestring" → "fries 3 8 shoestring"
create or replace function public._norm_item(p text) returns text
language sql immutable set search_path = public as $$
  select trim(regexp_replace(regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]+', ' ', 'g'), '\s+', ' ', 'g'))
$$;

-- Latest price of every active product, as cents per base unit. Internal: never granted to users.
create or replace function public._market_prices()
returns table (restaurant_id uuid, state text, supplier_id uuid, sku text, norm_name text, name text, brand text,
               pack_text text, pack_qty numeric, pack_size numeric, pack_unit text, dimension text,
               base_units numeric, price_cents integer, per_base_cents numeric)
language sql stable security definer set search_path = public, extensions as $$
  with latest as (
    select distinct on (sp.product_id) sp.product_id, sp.price_cents
      from supplier_prices sp
     order by sp.product_id, sp.effective_date desc, sp.id desc
  )
  select p.restaurant_id, upper(nullif(r.address->>'state', '')), p.supplier_id, nullif(trim(p.supplier_sku), ''),
         public._norm_item(p.name), p.name, p.brand, p.pack_text, p.pack_qty, p.pack_size, p.pack_unit, u.dimension,
         p.pack_qty * p.pack_size * u.to_base, l.price_cents,
         l.price_cents / nullif(p.pack_qty * p.pack_size * u.to_base, 0)
    from supplier_products p
    join latest l on l.product_id = p.id
    join units u on u.unit = p.pack_unit
    join restaurants r on r.id = p.restaurant_id
   where p.is_active and p.pack_size is not null and l.price_cents > 0
$$;

-- Round an estimate so it reads as one: nearest 5¢ under $10, nearest 25¢ above.
create or replace function public._round_estimate(c numeric) returns integer
language sql immutable as $$
  select case when c is null then null
              when c < 1000 then (round(c / 5) * 5)::int
              else (round(c / 25) * 25)::int end
$$;

-- Estimate for one product as the caller would buy it (their pack size).
create or replace function public.price_estimate(
  p_restaurant uuid, p_supplier uuid, p_sku text, p_name text,
  p_pack_qty numeric, p_pack_size numeric, p_pack_unit text
) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  my_state text; dim text; my_base numeric; per numeric; basis text; area text;
begin
  if not public.can_read(p_restaurant) then raise exception 'not allowed' using errcode = '42501'; end if;
  select upper(nullif(address->>'state', '')) into my_state from restaurants where id = p_restaurant;
  select u.dimension, coalesce(p_pack_qty, 1) * p_pack_size * u.to_base into dim, my_base
    from units u where u.unit = lower(p_pack_unit);
  if dim is null or coalesce(my_base, 0) <= 0 then return null; end if;

  -- 1. same supplier item number, 2. similar name; each tried in-state first, then everywhere
  with m as (select * from public._market_prices() where restaurant_id <> p_restaurant and dimension = dim),
  tiers as (
    select 1 as tier, (state is not distinct from my_state) as local, per_base_cents from m
     where p_sku is not null and nullif(trim(p_sku), '') is not null and supplier_id = p_supplier and sku = trim(p_sku)
    union all
    select 2, (state is not distinct from my_state), per_base_cents from m
     where extensions.similarity(norm_name, public._norm_item(p_name)) >= 0.5
  ),
  pick as (
    select tier, local from tiers group by tier, local order by tier, local desc limit 1
  )
  select avg(t.per_base_cents), max(p.tier), bool_or(p.local)
    into per, basis, area
    from tiers t join pick p on p.tier = t.tier and p.local = t.local;

  if per is null then return null; end if;
  return jsonb_build_object(
    'estimate_cents', public._round_estimate(per * my_base),
    'basis', case basis when '1' then 'same item' else 'similar items' end,
    'area', case when area = 'true' and my_state is not null then my_state else 'all areas' end,
    'is_estimate', true
  );
end $$;

-- Estimates for every product of mine that has no price of my own yet (reference shelf prices count as "not mine").
create or replace function public.my_price_estimates(p_restaurant uuid)
returns table (product_id uuid, name text, pack_text text, estimate_cents integer, basis text, area text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.can_read(p_restaurant) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select p.id, p.name, p.pack_text, (e->>'estimate_cents')::int, e->>'basis', e->>'area'
    from supplier_products p
    cross join lateral public.price_estimate(p_restaurant, p.supplier_id, p.supplier_sku, p.name,
                                             p.pack_qty, p.pack_size, p.pack_unit) e
   where p.restaurant_id = p_restaurant and p.is_active
     and not exists (select 1 from supplier_prices sp where sp.product_id = p.id and sp.source <> 'reference')
     and e is not null;
end $$;

-- The shared catalog: items other restaurants have entered, so a new customer can add them instead of typing.
-- Returns what the item IS (supplier, item #, name, brand, pack) plus an estimate. Never who has it.
create or replace function public.catalog_search(p_restaurant uuid, p_q text, p_supplier uuid default null, p_limit int default 25)
returns table (supplier_id uuid, supplier_name text, sku text, name text, brand text, pack_text text,
               pack_qty numeric, pack_size numeric, pack_unit text, estimate_cents integer, area text)
language plpgsql stable security definer set search_path = public, extensions as $$
#variable_conflict use_column
declare my_state text; q text := public._norm_item(p_q);
begin
  if not public.can_read(p_restaurant) then raise exception 'not allowed' using errcode = '42501'; end if;
  if length(q) < 2 then return; end if;
  select upper(nullif(address->>'state', '')) into my_state from restaurants where id = p_restaurant;
  return query
  with m as (
    select * from public._market_prices()
     where restaurant_id <> p_restaurant
       and (p_supplier is null or supplier_id = p_supplier)
       and (norm_name like '%' || q || '%' or extensions.similarity(norm_name, q) >= 0.35 or sku = trim(p_q))
  ),
  grouped as (
    -- one row per item: same supplier + item # (or same name when there's no item #) + same pack
    select m.supplier_id, m.sku, min(m.name) as name, min(m.brand) as brand, min(m.pack_text) as pack_text,
           m.pack_qty, m.pack_size, m.pack_unit,
           coalesce(avg(m.price_cents) filter (where m.state is not distinct from my_state), avg(m.price_cents)) as avg_cents,
           bool_or(m.state is not distinct from my_state) as local,
           max(extensions.similarity(m.norm_name, q)) as score
      from m
     group by m.supplier_id, m.sku, case when m.sku is null then m.norm_name end, m.pack_qty, m.pack_size, m.pack_unit
  )
  select g.supplier_id, s.name, g.sku, g.name, g.brand, g.pack_text, g.pack_qty, g.pack_size, g.pack_unit,
         public._round_estimate(g.avg_cents),
         case when g.local and my_state is not null then my_state else 'all areas' end
    from grouped g join suppliers s on s.id = g.supplier_id
   order by g.score desc, g.name
   limit greatest(1, least(coalesce(p_limit, 25), 100));
end $$;

revoke execute on function public._market_prices() from public, anon, authenticated;
revoke execute on function public._norm_item(text) from public, anon;
revoke execute on function public._round_estimate(numeric) from public, anon;
revoke execute on function public.price_estimate(uuid, uuid, text, text, numeric, numeric, text) from public, anon;
revoke execute on function public.my_price_estimates(uuid) from public, anon;
revoke execute on function public.catalog_search(uuid, text, uuid, int) from public, anon;
grant execute on function public.price_estimate(uuid, uuid, text, text, numeric, numeric, text) to authenticated;
grant execute on function public.my_price_estimates(uuid) to authenticated;
grant execute on function public.catalog_search(uuid, text, uuid, int) to authenticated;
