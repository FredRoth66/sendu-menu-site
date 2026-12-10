-- sendu.menu — triggers, inventory deduction, ordering functions, RLS

-- ─────────────────────────────────────────────────────────────
-- Auth helpers
-- ─────────────────────────────────────────────────────────────
create or replace function public.is_platform_admin() returns boolean
language sql stable as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'platform_admin', false)
$$;

create or replace function public.member_role(p_restaurant uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from public.restaurant_members
  where restaurant_id = p_restaurant and user_id = auth.uid()
$$;

create or replace function public.can_read(p_restaurant uuid) returns boolean
language sql stable as $$
  select public.is_platform_admin() or public.member_role(p_restaurant) is not null
$$;

create or replace function public.can_edit_menu(p_restaurant uuid) returns boolean
language sql stable as $$
  select public.is_platform_admin() or public.member_role(p_restaurant) in ('owner','manager')
$$;

-- ─────────────────────────────────────────────────────────────
-- Menu change tracking (cache busting + webhooks)
-- ─────────────────────────────────────────────────────────────
create or replace function public.bump_menu_version() returns trigger
language plpgsql security definer set search_path = public as $$
declare rid uuid := coalesce(new.restaurant_id, old.restaurant_id);
begin
  update public.restaurants
     set menu_version = menu_version + 1, menu_updated_at = now()
   where id = rid;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['categories','menu_items','item_variants','item_images','modifier_groups',
                           'modifier_options','item_modifier_groups','recipe_lines','modifier_option_ingredients','ingredients']
  loop
    execute format('create trigger %I after insert or update or delete on public.%I
                    for each row execute function public.bump_menu_version()', 'bump_menu_' || t, t);
  end loop;
end $$;

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger touch_menu_items before update on public.menu_items
  for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Order numbers: per-restaurant sequence
-- ─────────────────────────────────────────────────────────────
create or replace function public.assign_order_number() returns trigger
language plpgsql as $$
begin
  if new.order_number is null then
    perform pg_advisory_xact_lock(hashtext(new.restaurant_id::text));
    select coalesce(max(order_number), 1000) + 1 into new.order_number
      from public.orders where restaurant_id = new.restaurant_id;
  end if;
  return new;
end $$;
alter table public.orders alter column order_number drop not null;
create trigger orders_number before insert on public.orders
  for each row execute function public.assign_order_number();

-- ─────────────────────────────────────────────────────────────
-- Inventory: deduct on payment, give back on cancel
-- ─────────────────────────────────────────────────────────────
create or replace function public.order_ingredient_usage(p_order_id uuid)
returns table (ingredient_id uuid, quantity numeric)
language sql stable security definer set search_path = public as $$
  with oi as (
    select oi.id, oi.item_id, oi.variant_id, oi.quantity, v.name as variant_name,
           coalesce(v.portion_multiplier, 1) as mult
      from order_items oi
      left join item_variants v on v.id = oi.variant_id
     where oi.order_id = p_order_id
  ), usage as (
    -- base recipe
    select r.ingredient_id,
           r.quantity * (case when r.variant_id is null and r.scales_with_variant then oi.mult else 1 end) * oi.quantity as q
      from oi join recipe_lines r
        on r.item_id = oi.item_id and (r.variant_id is null or r.variant_id = oi.variant_id)
    union all
    -- chosen modifiers (toppings, sides, sauces, removals)
    select moi.ingredient_id,
           moi.quantity * (case when moi.only_variant_name is null then oi.mult else 1 end) * oi.quantity
      from oi
      join order_item_modifiers m  on m.order_item_id = oi.id
      join modifier_option_ingredients moi on moi.option_id = m.option_id
     where moi.only_variant_name is null or moi.only_variant_name = oi.variant_name
    union all
    -- combo pickers: option linked to another item's recipe (Sample Platter)
    select r.ingredient_id, r.quantity * mo.linked_portion * oi.quantity
      from oi
      join order_item_modifiers m on m.order_item_id = oi.id
      join modifier_options mo    on mo.id = m.option_id and mo.linked_item_id is not null
      join recipe_lines r         on r.item_id = mo.linked_item_id and r.variant_id is null
  )
  select u.ingredient_id, sum(u.q)::numeric(12,3)
    from usage u join ingredients i on i.id = u.ingredient_id and i.is_tracked
   group by u.ingredient_id
  having sum(u.q) <> 0
$$;

create or replace function public.deduct_inventory_for_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  select restaurant_id into rid from orders where id = p_order_id and inventory_deducted_at is null for update;
  if rid is null then return; end if;  -- already deducted or unknown
  insert into inventory_transactions (restaurant_id, ingredient_id, quantity_delta, reason, order_id)
  select rid, u.ingredient_id, -u.quantity, 'order', p_order_id
    from public.order_ingredient_usage(p_order_id) u;
  update orders set inventory_deducted_at = now() where id = p_order_id;
end $$;

create or replace function public.restock_cancelled_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from inventory_transactions where order_id = p_order_id and reason = 'order_cancel') then
    return;
  end if;
  insert into inventory_transactions (restaurant_id, ingredient_id, quantity_delta, reason, order_id, note)
  select restaurant_id, ingredient_id, -sum(quantity_delta), 'order_cancel', p_order_id, 'auto restock on cancel'
    from inventory_transactions
   where order_id = p_order_id and reason = 'order'
   group by restaurant_id, ingredient_id;
end $$;

create or replace function public.orders_status_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return null;
  end if;
  if new.status in ('paid','in_kitchen','ready','completed') and new.inventory_deducted_at is null then
    perform public.deduct_inventory_for_order(new.id);
  elsif new.status = 'cancelled' and new.inventory_deducted_at is not null then
    perform public.restock_cancelled_order(new.id);
  end if;
  -- 'refunded' intentionally does NOT restock: the food was made.
  return null;
end $$;

create trigger orders_status_inventory after insert or update of status on public.orders
  for each row execute function public.orders_status_change();

create or replace function public.orders_timestamps() returns trigger language plpgsql as $$
begin
  if new.status = 'paid'      and new.paid_at is null      then new.paid_at := now(); end if;
  if new.status = 'ready'     and new.ready_at is null     then new.ready_at := now(); end if;
  if new.status = 'completed' and new.completed_at is null then new.completed_at := now(); end if;
  return new;
end $$;
create trigger orders_ts before insert or update of status on public.orders
  for each row execute function public.orders_timestamps();

-- ─────────────────────────────────────────────────────────────
-- Availability + server-side pricing (never trust client prices)
-- ─────────────────────────────────────────────────────────────
create or replace function public.item_available_now(m public.menu_items, p_tz text) returns boolean
language sql stable as $$
  select m.is_active
     and (m.available_days is null
          or extract(dow from (now() at time zone p_tz))::smallint = any (m.available_days))
     and (m.available_from is null or (now() at time zone p_tz)::time >= m.available_from)
     and (m.available_until is null or (now() at time zone p_tz)::time <  m.available_until)
$$;

-- p_cart: [{ "item_id": uuid, "variant_id": uuid|null, "quantity": int,
--            "option_ids": [uuid...], "instructions": text }]
create or replace function public.quote_cart(p_restaurant_id uuid, p_cart jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r        restaurants;
  line     jsonb;
  m        menu_items;
  v        item_variants;
  idx      int := 0;
  qty      int;
  opt_ids  uuid[];
  unit     int;
  lines    jsonb := '[]'::jsonb;
  errors   jsonb := '[]'::jsonb;
  subtotal int := 0;
  g        record;
  cnt      int;
  bad      int;
  has_variants boolean;
begin
  select * into r from restaurants where id = p_restaurant_id;
  if r.id is null then
    return jsonb_build_object('errors', jsonb_build_array('restaurant not found'));
  end if;

  for line in select * from jsonb_array_elements(coalesce(p_cart, '[]'::jsonb)) loop
    idx := idx + 1;
    qty := greatest(coalesce((line->>'quantity')::int, 1), 1);
    opt_ids := coalesce(array(select jsonb_array_elements_text(line->'option_ids')::uuid), '{}');

    select * into m from menu_items where id = (line->>'item_id')::uuid and restaurant_id = r.id;
    if m.id is null then
      errors := errors || to_jsonb(format('line %s: item not found', idx)); continue;
    end if;
    if not m.is_orderable or m.price_cents is null and not exists (select 1 from item_variants where item_id = m.id) then
      errors := errors || to_jsonb(format('line %s: %s is not orderable online', idx, m.name)); continue;
    end if;
    if not public.item_available_now(m, r.timezone) then
      errors := errors || to_jsonb(format('line %s: %s is not available right now', idx, m.name)); continue;
    end if;
    if r.auto_86 and not coalesce((select in_stock from item_stock_status where item_id = m.id), true) then
      errors := errors || to_jsonb(format('line %s: %s is sold out', idx, m.name)); continue;
    end if;

    has_variants := exists (select 1 from item_variants where item_id = m.id);
    v := null;
    if has_variants then
      select * into v from item_variants where id = (line->>'variant_id')::uuid and item_id = m.id;
      if v.id is null then
        errors := errors || to_jsonb(format('line %s: choose a size for %s', idx, m.name)); continue;
      end if;
    end if;

    -- every option must belong to a group attached to this item
    select count(*) into bad from unnest(opt_ids) o
     where not exists (select 1 from modifier_options mo
                         join item_modifier_groups img on img.group_id = mo.group_id and img.item_id = m.id
                        where mo.id = o and mo.is_active);
    if bad > 0 then
      errors := errors || to_jsonb(format('line %s: invalid option for %s', idx, m.name)); continue;
    end if;

    -- min/max per group
    for g in select mg.name, coalesce(img.min_override, mg.min_select) as mn,
                    coalesce(img.max_override, mg.max_select) as mx, mg.id
               from item_modifier_groups img join modifier_groups mg on mg.id = img.group_id
              where img.item_id = m.id loop
      select count(*) into cnt from modifier_options where group_id = g.id and id = any (opt_ids);
      if cnt < g.mn then
        errors := errors || to_jsonb(format('line %s: %s needs at least %s %s', idx, m.name, g.mn, g.name));
      elsif g.mx is not null and cnt > g.mx then
        errors := errors || to_jsonb(format('line %s: %s allows at most %s %s', idx, m.name, g.mx, g.name));
      end if;
    end loop;

    unit := coalesce(v.price_cents, m.price_cents)
          + coalesce((select sum(price_delta_cents) from modifier_options where id = any (opt_ids)), 0);
    subtotal := subtotal + unit * qty;

    lines := lines || jsonb_build_object(
      'item_id', m.id, 'item_name', m.name,
      'variant_id', v.id, 'variant_name', v.name,
      'quantity', qty, 'unit_price_cents', unit, 'line_total_cents', unit * qty,
      'instructions', line->>'instructions',
      'options', coalesce((select jsonb_agg(jsonb_build_object(
                     'option_id', mo.id, 'group', mg.name, 'name', mo.name,
                     'price_delta_cents', mo.price_delta_cents) order by mg.sort_order, mo.sort_order)
                   from modifier_options mo join modifier_groups mg on mg.id = mo.group_id
                  where mo.id = any (opt_ids)), '[]'::jsonb));
  end loop;

  if idx = 0 then errors := errors || to_jsonb('cart is empty'::text); end if;

  return jsonb_build_object(
    'lines', lines,
    'subtotal_cents', subtotal,
    'tax_cents', round(subtotal * r.tax_rate_bps / 10000.0)::int,
    'total_cents', subtotal + round(subtotal * r.tax_rate_bps / 10000.0)::int,
    'errors', errors);
end $$;

-- Creates a PENDING order from a cart. Called server-side (service role) by the checkout
-- route, which then creates the Stripe PaymentIntent; the Stripe webhook flips status → 'paid',
-- which deducts inventory.
create or replace function public.create_order(
  p_slug text, p_cart jsonb, p_customer jsonb default '{}'::jsonb,
  p_channel text default 'online', p_location_code text default null, p_tip_cents int default 0
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r restaurants; q jsonb; o_id uuid; o_num int; line jsonb; oi_id uuid; opt jsonb;
begin
  select * into r from restaurants where slug = p_slug;
  if r.id is null or not r.is_published or not r.ordering_enabled then
    raise exception 'online ordering is not enabled for %', p_slug using errcode = 'P0001';
  end if;

  q := public.quote_cart(r.id, p_cart);
  if jsonb_array_length(q->'errors') > 0 then
    return jsonb_build_object('ok', false, 'errors', q->'errors');
  end if;

  insert into orders (restaurant_id, channel, location_code, customer_name, customer_phone, customer_email,
                      notes, subtotal_cents, tax_cents, tip_cents, total_cents)
  values (r.id, p_channel, p_location_code, p_customer->>'name', p_customer->>'phone', p_customer->>'email',
          p_customer->>'notes', (q->>'subtotal_cents')::int, (q->>'tax_cents')::int, greatest(p_tip_cents,0),
          (q->>'total_cents')::int + greatest(p_tip_cents,0))
  returning id, order_number into o_id, o_num;

  for line in select * from jsonb_array_elements(q->'lines') loop
    insert into order_items (restaurant_id, order_id, item_id, variant_id, item_name, variant_name,
                             unit_price_cents, quantity, line_total_cents, special_instructions)
    values (r.id, o_id, (line->>'item_id')::uuid, nullif(line->>'variant_id','')::uuid, line->>'item_name',
            line->>'variant_name', (line->>'unit_price_cents')::int, (line->>'quantity')::int,
            (line->>'line_total_cents')::int, line->>'instructions')
    returning id into oi_id;
    for opt in select * from jsonb_array_elements(line->'options') loop
      insert into order_item_modifiers (restaurant_id, order_item_id, option_id, group_name, option_name, price_delta_cents)
      values (r.id, oi_id, (opt->>'option_id')::uuid, opt->>'group', opt->>'name', (opt->>'price_delta_cents')::int);
    end loop;
  end loop;

  return jsonb_build_object('ok', true, 'order_id', o_id, 'order_number', o_num,
                            'total_cents', (q->>'total_cents')::int + greatest(p_tip_cents,0));
end $$;

-- ─────────────────────────────────────────────────────────────
-- RLS
-- Anonymous visitors get NOTHING from tables directly — public menu data flows only through
-- the security-definer API functions (next migration), which hide costs/notes/stock counts.
-- ─────────────────────────────────────────────────────────────
alter table public.restaurants enable row level security;
alter table public.restaurant_members enable row level security;
alter table public.app_config enable row level security;

create policy restaurants_read on public.restaurants for select to authenticated using (public.can_read(id));
create policy restaurants_write on public.restaurants for update to authenticated
  using (public.is_platform_admin() or public.member_role(id) = 'owner');
create policy restaurants_admin on public.restaurants for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

create policy members_read on public.restaurant_members for select to authenticated using (public.can_read(restaurant_id));
create policy members_manage on public.restaurant_members for all to authenticated
  using (public.is_platform_admin() or public.member_role(restaurant_id) = 'owner')
  with check (public.is_platform_admin() or public.member_role(restaurant_id) = 'owner');

create policy app_config_admin on public.app_config for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- menu + recipe tables: any member reads, owner/manager edits
do $$
declare t text;
begin
  foreach t in array array['categories','menu_items','item_variants','item_images','modifier_groups','modifier_options',
                           'item_modifier_groups','ingredients','recipe_lines','modifier_option_ingredients','webhooks']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.can_read(restaurant_id))', t||'_read', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.can_edit_menu(restaurant_id)) with check (public.can_edit_menu(restaurant_id))', t||'_edit', t);
  end loop;
  -- operational tables: any member (incl. staff) reads and writes
  foreach t in array array['orders','order_items','order_item_modifiers','inventory_transactions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.can_read(restaurant_id)) with check (public.can_read(restaurant_id))', t||'_member', t);
  end loop;
end $$;

-- Ledger is append-only for everyone but platform admin
create policy inventory_no_update on public.inventory_transactions as restrictive for update to authenticated using (public.is_platform_admin());
create policy inventory_no_delete on public.inventory_transactions as restrictive for delete to authenticated using (public.is_platform_admin());

revoke execute on function public.create_order(text, jsonb, jsonb, text, text, int) from public, anon, authenticated;
revoke execute on function public.deduct_inventory_for_order(uuid) from public, anon, authenticated;
revoke execute on function public.restock_cancelled_order(uuid) from public, anon, authenticated;
revoke execute on function public.order_ingredient_usage(uuid) from public, anon, authenticated;
grant execute on function public.quote_cart(uuid, jsonb) to anon, authenticated;
