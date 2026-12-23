-- sendu.menu — bar tabs: drinks on tabs per person or table, edit/void/move/merge, open-price items.
--
-- • categories.station: 'kitchen' (default) or 'bar'. Bar lines never print in the kitchen.
-- • A staff send can mix food and drinks: food goes to the kitchen ticket, drinks go straight onto the tab.
-- • Custom (open-price) lines for staff only, e.g. "Bud Light $4" before the drink list is loaded.
-- • Tab lines can be voided (with reason + who), re-quantitied, moved to another tab; tabs can be merged,
--   renamed or moved to a table. Order totals and inventory follow every edit.

alter table public.categories
  add column if not exists station text not null default 'kitchen' check (station in ('kitchen','bar'));

alter table public.order_items
  add column if not exists station     text not null default 'kitchen' check (station in ('kitchen','bar')),
  add column if not exists voided_at   timestamptz,
  add column if not exists void_reason text,
  add column if not exists voided_by   uuid references public.staff_profiles(id) on delete set null,
  add column if not exists added_by    uuid references public.staff_profiles(id) on delete set null,
  add column if not exists created_at  timestamptz not null default now();

alter table public.inventory_transactions drop constraint if exists inventory_transactions_reason_check;
alter table public.inventory_transactions add constraint inventory_transactions_reason_check
  check (reason in ('receive','order','order_cancel','waste','count','adjust','void'));

-- ─────────────────────────────────────────────────────────────
-- Inventory: voided lines don't count; edits reconcile the ledger.
-- ─────────────────────────────────────────────────────────────
create or replace function public.order_ingredient_usage(p_order_id uuid)
returns table (ingredient_id uuid, quantity numeric)
language sql stable security definer set search_path = public as $$
  with oi as (
    select oi.id, oi.item_id, oi.variant_id, oi.quantity, v.name as variant_name,
           coalesce(v.portion_multiplier, 1) as mult
      from order_items oi
      left join item_variants v on v.id = oi.variant_id
     where oi.order_id = p_order_id and oi.voided_at is null
  ), usage as (
    select r.ingredient_id,
           r.quantity * (case when r.variant_id is null and r.scales_with_variant then oi.mult else 1 end) * oi.quantity as q
      from oi join recipe_lines r
        on r.item_id = oi.item_id and (r.variant_id is null or r.variant_id = oi.variant_id)
    union all
    select moi.ingredient_id,
           moi.quantity * (case when moi.only_variant_name is null then oi.mult else 1 end) * oi.quantity
      from oi
      join order_item_modifiers m  on m.order_item_id = oi.id
      join modifier_option_ingredients moi on moi.option_id = m.option_id
     where moi.only_variant_name is null or moi.only_variant_name = oi.variant_name
    union all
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

-- Bring an already-deducted order's ledger in line with its current (non-voided) lines.
create or replace function public.reconcile_order_inventory(p_order_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  select restaurant_id into rid from orders where id = p_order_id and inventory_deducted_at is not null for update;
  if rid is null then return; end if;
  insert into inventory_transactions (restaurant_id, ingredient_id, quantity_delta, reason, order_id, note)
  select rid, x.ingredient_id, x.delta, 'void', p_order_id, p_note
    from (
      select coalesce(t.ingredient_id, u.ingredient_id) as ingredient_id,
             (-coalesce(u.quantity, 0)) - coalesce(t.booked, 0) as delta
        from (select ingredient_id, sum(quantity_delta) as booked from inventory_transactions
               where order_id = p_order_id and reason in ('order','void') group by ingredient_id) t
        full join public.order_ingredient_usage(p_order_id) u on u.ingredient_id = t.ingredient_id
    ) x
   where x.delta <> 0;
end $$;

-- Cancelling restocks whatever is still booked (order + later edits).
create or replace function public.restock_cancelled_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from inventory_transactions where order_id = p_order_id and reason = 'order_cancel') then
    return;
  end if;
  insert into inventory_transactions (restaurant_id, ingredient_id, quantity_delta, reason, order_id, note)
  select restaurant_id, ingredient_id, -sum(quantity_delta), 'order_cancel', p_order_id, 'auto restock on cancel'
    from inventory_transactions
   where order_id = p_order_id and reason in ('order','void')
   group by restaurant_id, ingredient_id
  having sum(quantity_delta) <> 0;
end $$;

-- Re-total an order from its non-voided lines (tax per order, like at send time).
create or replace function public.recalc_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sub int; rate int;
begin
  select coalesce(sum(line_total_cents), 0)::int into sub
    from order_items where order_id = p_order_id and voided_at is null;
  select r.tax_rate_bps into rate from orders o join restaurants r on r.id = o.restaurant_id where o.id = p_order_id;
  update orders set subtotal_cents = sub,
                    tax_cents = round(sub * rate / 10000.0)::int,
                    total_cents = sub + round(sub * rate / 10000.0)::int + tip_cents + service_fee_cents
   where id = p_order_id;
end $$;

-- ─────────────────────────────────────────────────────────────
-- quote_cart: + station per line; staff may add custom open-price lines
--   custom line: {"custom_name": "Bud Light", "custom_price_cents": 400, "quantity": 2, "station": "bar"}
-- ─────────────────────────────────────────────────────────────
drop function if exists public.quote_cart(uuid, jsonb);
create or replace function public.quote_cart(p_restaurant_id uuid, p_cart jsonb, p_allow_custom boolean default false)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r restaurants; line jsonb; m menu_items; v item_variants;
  idx int := 0; qty int; opt_ids uuid[]; unit int; st text;
  lines jsonb := '[]'::jsonb; errors jsonb := '[]'::jsonb; subtotal int := 0;
  g record; cnt int; bad int; has_variants boolean; tax int; fee int;
begin
  select * into r from restaurants where id = p_restaurant_id;
  if r.id is null then
    return jsonb_build_object('errors', jsonb_build_array('restaurant not found'));
  end if;

  for line in select * from jsonb_array_elements(coalesce(p_cart, '[]'::jsonb)) loop
    idx := idx + 1;
    qty := greatest(coalesce((line->>'quantity')::int, 1), 1);

    -- custom / open-price line (staff only)
    if line ? 'custom_name' then
      if not p_allow_custom then
        errors := errors || to_jsonb(format('line %s: custom items are staff-only', idx)); continue;
      end if;
      unit := (line->>'custom_price_cents')::int;
      if coalesce(trim(line->>'custom_name'), '') = '' or unit is null or unit < 0 then
        errors := errors || to_jsonb(format('line %s: custom item needs a name and a price', idx)); continue;
      end if;
      st := case when line->>'station' = 'kitchen' then 'kitchen' else 'bar' end;
      subtotal := subtotal + unit * qty;
      lines := lines || jsonb_build_object(
        'item_id', null, 'item_name', trim(line->>'custom_name'), 'variant_id', null, 'variant_name', null,
        'quantity', qty, 'unit_price_cents', unit, 'line_total_cents', unit * qty, 'station', st,
        'instructions', line->>'instructions', 'options', '[]'::jsonb);
      continue;
    end if;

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

    select count(*) into bad from unnest(opt_ids) o
     where not exists (select 1 from modifier_options mo
                         join item_modifier_groups img on img.group_id = mo.group_id and img.item_id = m.id
                        where mo.id = o and mo.is_active);
    if bad > 0 then
      errors := errors || to_jsonb(format('line %s: invalid option for %s', idx, m.name)); continue;
    end if;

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

    select coalesce(c.station, 'kitchen') into st from categories c where c.id = m.category_id;
    st := coalesce(st, 'kitchen');
    unit := coalesce(v.price_cents, m.price_cents)
          + coalesce((select sum(price_delta_cents) from modifier_options where id = any (opt_ids)), 0);
    subtotal := subtotal + unit * qty;

    lines := lines || jsonb_build_object(
      'item_id', m.id, 'item_name', m.name, 'variant_id', v.id, 'variant_name', v.name,
      'quantity', qty, 'unit_price_cents', unit, 'line_total_cents', unit * qty, 'station', st,
      'instructions', line->>'instructions',
      'options', coalesce((select jsonb_agg(jsonb_build_object(
                     'option_id', mo.id, 'group', mg.name, 'name', mo.name,
                     'price_delta_cents', mo.price_delta_cents) order by mg.sort_order, mo.sort_order)
                   from modifier_options mo join modifier_groups mg on mg.id = mo.group_id
                  where mo.id = any (opt_ids)), '[]'::jsonb));
  end loop;

  if idx = 0 then errors := errors || to_jsonb('cart is empty'::text); end if;

  tax := round(subtotal * r.tax_rate_bps / 10000.0)::int;
  fee := public.service_fee_for(r.id, subtotal + tax);
  return jsonb_build_object(
    'lines', lines,
    'subtotal_cents', subtotal,
    'tax_cents', tax,
    'total_cents', subtotal + tax,
    'service_fee_cents', fee,
    'service_fee_label', 'Service fee (' || trim(to_char(r.service_fee_bps / 100.0, 'FM990.##')) || '%)',
    'card_total_cents', subtotal + tax + fee,
    'errors', errors);
end $$;
grant execute on function public.quote_cart(uuid, jsonb, boolean) to anon, authenticated;

create or replace function public.insert_order_lines(p_restaurant uuid, p_order uuid, p_quote jsonb,
                                                     p_staff uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare line jsonb; oi_id uuid; opt jsonb;
begin
  for line in select * from jsonb_array_elements(p_quote->'lines') loop
    insert into order_items (restaurant_id, order_id, item_id, variant_id, item_name, variant_name,
                             unit_price_cents, quantity, line_total_cents, special_instructions, station, added_by)
    values (p_restaurant, p_order, nullif(line->>'item_id','')::uuid, nullif(line->>'variant_id','')::uuid,
            line->>'item_name', line->>'variant_name', (line->>'unit_price_cents')::int, (line->>'quantity')::int,
            (line->>'line_total_cents')::int, line->>'instructions', coalesce(line->>'station','kitchen'), p_staff)
    returning id into oi_id;
    for opt in select * from jsonb_array_elements(line->'options') loop
      insert into order_item_modifiers (restaurant_id, order_item_id, option_id, group_name, option_name, price_delta_cents)
      values (p_restaurant, oi_id, (opt->>'option_id')::uuid, opt->>'group', opt->>'name', (opt->>'price_delta_cents')::int);
    end loop;
  end loop;
end $$;
drop function if exists public.insert_order_lines(uuid, uuid, jsonb);

-- create_order (phone): unchanged behaviour, just the new insert_order_lines / quote_cart signatures.
create or replace function public.create_order(
  p_slug text, p_cart jsonb, p_customer jsonb default '{}'::jsonb,
  p_service_type text default 'dine_in', p_location_code text default null, p_tip_cents int default 0
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r restaurants; q jsonb; o_id uuid; o_num int; tip int := greatest(coalesce(p_tip_cents,0),0);
begin
  select * into r from restaurants where slug = p_slug;
  if r.id is null or not r.is_published or not r.ordering_enabled then
    raise exception 'online ordering is not enabled for %', p_slug using errcode = 'P0001';
  end if;
  if coalesce(trim(p_customer->>'name'), '') = '' then
    return jsonb_build_object('ok', false, 'errors', jsonb_build_array('order name is required'));
  end if;

  q := public.quote_cart(r.id, p_cart, false);
  if jsonb_array_length(q->'errors') > 0 then
    return jsonb_build_object('ok', false, 'errors', q->'errors');
  end if;

  insert into orders (restaurant_id, source, channel, service_type, location_code, order_name,
                      customer_name, customer_phone, customer_email, notes, payment_method,
                      subtotal_cents, tax_cents, service_fee_cents, tip_cents, total_cents)
  values (r.id, 'phone', case when p_location_code is not null then 'table' else 'online' end,
          coalesce(p_service_type, 'dine_in'), p_location_code, trim(p_customer->>'name'),
          trim(p_customer->>'name'), p_customer->>'phone', p_customer->>'email', p_customer->>'notes', 'card',
          (q->>'subtotal_cents')::int, (q->>'tax_cents')::int, (q->>'service_fee_cents')::int, tip,
          (q->>'card_total_cents')::int + tip)
  returning id, order_number into o_id, o_num;

  perform public.insert_order_lines(r.id, o_id, q, null);

  return jsonb_build_object('ok', true, 'order_id', o_id, 'order_number', o_num,
                            'subtotal_cents', (q->>'subtotal_cents')::int, 'tax_cents', (q->>'tax_cents')::int,
                            'service_fee_cents', (q->>'service_fee_cents')::int, 'tip_cents', tip,
                            'total_cents', (q->>'card_total_cents')::int + tip);
end $$;
revoke execute on function public.create_order(text, jsonb, jsonb, text, text, int) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- Staff send: onto a tab picked by id, or found/opened by name. Food → kitchen; drinks → straight to tab.
-- ─────────────────────────────────────────────────────────────
drop function if exists public.create_staff_order(uuid, jsonb, text, text, text, text);
create or replace function public.create_staff_order(
  p_restaurant_id uuid, p_cart jsonb, p_order_name text default null,
  p_service_type text default 'dine_in', p_location_code text default null, p_notes text default null,
  p_tab_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sp staff_profiles; q jsonb; t tabs; o_id uuid; o_num int; nm text; has_kitchen boolean;
begin
  sp := public.active_staff(p_restaurant_id);

  if p_tab_id is not null then
    select * into t from tabs where id = p_tab_id and restaurant_id = p_restaurant_id and status = 'open';
    if t.id is null then
      return jsonb_build_object('ok', false, 'errors', jsonb_build_array('that tab is closed or missing'));
    end if;
    nm := t.name;
  else
    nm := trim(coalesce(p_order_name, ''));
    if nm = '' then
      return jsonb_build_object('ok', false, 'errors', jsonb_build_array('order name is required'));
    end if;
  end if;

  q := public.quote_cart(p_restaurant_id, p_cart, true);
  if jsonb_array_length(q->'errors') > 0 then
    return jsonb_build_object('ok', false, 'errors', q->'errors');
  end if;

  if t.id is null then
    select * into t from tabs
     where restaurant_id = p_restaurant_id and status = 'open'
       and name_key = lower(regexp_replace(nm, '\s+', ' ', 'g'));
    if t.id is null then
      insert into tabs (restaurant_id, name, location_code, opened_by)
      values (p_restaurant_id, nm, nullif(trim(p_location_code), ''), sp.id) returning * into t;
    elsif t.location_code is null and nullif(trim(p_location_code), '') is not null then
      update tabs set location_code = trim(p_location_code) where id = t.id;
    end if;
  end if;

  insert into orders (restaurant_id, source, channel, status, service_type, location_code, order_name,
                      customer_name, notes, staff_id, tab_id, payment_method,
                      subtotal_cents, tax_cents, total_cents)
  values (p_restaurant_id, 'staff', 'counter', 'pending', coalesce(p_service_type, 'dine_in'),
          coalesce(nullif(trim(p_location_code), ''), t.location_code), nm,
          nm, p_notes, sp.id, t.id, 'tab',
          (q->>'subtotal_cents')::int, (q->>'tax_cents')::int, (q->>'total_cents')::int)
  returning id, order_number into o_id, o_num;

  perform public.insert_order_lines(p_restaurant_id, o_id, q, sp.id);

  has_kitchen := exists (select 1 from order_items where order_id = o_id and station = 'kitchen');
  -- food: fire to the kitchen; drinks only: served on the spot. Either way the trigger deducts inventory once.
  update orders set status = case when has_kitchen then 'in_kitchen' else 'completed' end where id = o_id;

  return jsonb_build_object('ok', true, 'order_id', o_id, 'order_number', o_num, 'tab_id', t.id,
                            'to_kitchen', has_kitchen,
                            'ticket', jsonb_build_object('staff', '@' || sp.tag, 'name', nm,
                                                         'service_type', coalesce(p_service_type, 'dine_in'),
                                                         'table', coalesce(nullif(trim(p_location_code), ''), t.location_code)));
end $$;
revoke execute on function public.create_staff_order(uuid, jsonb, text, text, text, text, uuid) from public, anon;
grant  execute on function public.create_staff_order(uuid, jsonb, text, text, text, text, uuid) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Tab edits (all logged with the staff member; all keep totals + inventory right)
-- ─────────────────────────────────────────────────────────────
create or replace function public._tab_line_for_edit(p_order_item_id uuid, out oi order_items, out o orders, out sp staff_profiles)
language plpgsql security definer set search_path = public as $$
begin
  select * into oi from order_items where id = p_order_item_id for update;
  if oi.id is null then raise exception 'line not found'; end if;
  select * into o from orders where id = oi.order_id;
  sp := public.active_staff(o.restaurant_id);
  if o.tab_id is null or not exists (select 1 from tabs where id = o.tab_id and status = 'open') then
    raise exception 'only lines on an open tab can be changed' using errcode = 'P0001';
  end if;
  if oi.voided_at is not null then raise exception 'line is already voided' using errcode = 'P0001'; end if;
end $$;

-- Void a line (mistake, comp, spilled, walked…). Restocks its ingredients.
create or replace function public.void_tab_item(p_order_item_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x record;
begin
  if coalesce(trim(p_reason), '') = '' then raise exception 'a reason is required' using errcode = 'P0001'; end if;
  select * into x from public._tab_line_for_edit(p_order_item_id);
  update order_items set voided_at = now(), void_reason = trim(p_reason), voided_by = (x.sp).id
   where id = p_order_item_id;
  perform public.recalc_order((x.o).id);
  perform public.reconcile_order_inventory((x.o).id, 'void: ' || trim(p_reason));
  return public.tab_summary((x.o).tab_id);
end $$;

-- Change quantity (0 = void with reason 'qty 0').
create or replace function public.set_tab_item_qty(p_order_item_id uuid, p_quantity int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x record;
begin
  if p_quantity is null or p_quantity < 0 then raise exception 'bad quantity' using errcode = 'P0001'; end if;
  if p_quantity = 0 then return public.void_tab_item(p_order_item_id, 'removed'); end if;
  select * into x from public._tab_line_for_edit(p_order_item_id);
  update order_items set quantity = p_quantity, line_total_cents = unit_price_cents * p_quantity
   where id = p_order_item_id;
  perform public.recalc_order((x.o).id);
  perform public.reconcile_order_inventory((x.o).id, 'qty change');
  return public.tab_summary((x.o).tab_id);
end $$;

-- Move one line to another open tab (wrong person, splitting a round).
create or replace function public.move_tab_item(p_order_item_id uuid, p_to_tab uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x record; dest tabs; new_order uuid;
begin
  select * into x from public._tab_line_for_edit(p_order_item_id);
  select * into dest from tabs where id = p_to_tab and restaurant_id = (x.o).restaurant_id and status = 'open';
  if dest.id is null then raise exception 'destination tab is closed or missing' using errcode = 'P0001'; end if;
  if dest.id = (x.o).tab_id then return public.tab_summary(dest.id); end if;

  -- a carrier order on the destination tab (already served; inventory already counted on the source order)
  insert into orders (restaurant_id, source, channel, status, service_type, location_code, order_name, customer_name,
                      staff_id, tab_id, payment_method, notes, inventory_deducted_at)
  values ((x.o).restaurant_id, 'staff', 'counter', 'completed', (x.o).service_type, dest.location_code, dest.name,
          dest.name, (x.sp).id, dest.id, 'tab', 'moved from ' || (select name from tabs where id = (x.o).tab_id), now())
  returning id into new_order;

  update order_items set order_id = new_order where id = p_order_item_id;
  -- move the inventory booking with the line
  perform public.reconcile_order_inventory((x.o).id, 'line moved out');
  insert into inventory_transactions (restaurant_id, ingredient_id, quantity_delta, reason, order_id, note)
  select (x.o).restaurant_id, u.ingredient_id, -u.quantity, 'order', new_order, 'line moved in'
    from public.order_ingredient_usage(new_order) u;
  perform public.recalc_order((x.o).id);
  perform public.recalc_order(new_order);
  return public.tab_summary(dest.id);
end $$;

-- Merge one tab into another (e.g. a table wants one check). The source tab is voided.
create or replace function public.merge_tabs(p_from uuid, p_into uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a tabs; b tabs; sp staff_profiles;
begin
  select * into a from tabs where id = p_from for update;
  select * into b from tabs where id = p_into for update;
  if a.id is null or b.id is null or a.restaurant_id <> b.restaurant_id or a.status <> 'open' or b.status <> 'open' or a.id = b.id then
    raise exception 'both tabs must be different, open, and at the same restaurant' using errcode = 'P0001';
  end if;
  sp := public.active_staff(a.restaurant_id);
  update orders set tab_id = b.id where tab_id = a.id;
  update tabs set status = 'void', closed_at = now(), closed_by = sp.id where id = a.id;
  return public.tab_summary(b.id);
end $$;

-- Rename a tab or set its table.
create or replace function public.update_tab(p_tab_id uuid, p_name text default null, p_location_code text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare t tabs;
begin
  select * into t from tabs where id = p_tab_id;
  if t.id is null or t.status <> 'open' then raise exception 'tab is closed or missing' using errcode = 'P0001'; end if;
  perform public.active_staff(t.restaurant_id);
  update tabs set name = coalesce(nullif(trim(p_name), ''), name),
                  location_code = case when p_location_code is null then location_code
                                       else nullif(trim(p_location_code), '') end
   where id = p_tab_id;
  return public.tab_summary(p_tab_id);
end $$;

-- Open an empty tab (name and/or table) before anything is ordered.
create or replace function public.open_tab(p_restaurant_id uuid, p_name text, p_location_code text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare sp staff_profiles; t tabs; nm text := trim(coalesce(p_name, ''));
begin
  sp := public.active_staff(p_restaurant_id);
  if nm = '' then nm := 'Table ' || coalesce(nullif(trim(p_location_code), ''), '?'); end if;
  select * into t from tabs where restaurant_id = p_restaurant_id and status = 'open'
     and name_key = lower(regexp_replace(nm, '\s+', ' ', 'g'));
  if t.id is null then
    insert into tabs (restaurant_id, name, location_code, opened_by)
    values (p_restaurant_id, nm, nullif(trim(p_location_code), ''), sp.id) returning * into t;
  end if;
  return public.tab_summary(t.id);
end $$;

-- ─────────────────────────────────────────────────────────────
-- Read side: tab detail with every line, and the open-tabs board with running totals
-- ─────────────────────────────────────────────────────────────
create or replace function public.tab_summary(p_tab_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'tab_id', t.id, 'name', t.name, 'table', t.location_code, 'status', t.status, 'opened_at', t.opened_at,
    'orders', coalesce((select jsonb_agg(jsonb_build_object('order_number', o.order_number, 'staff', '@' || sp.tag,
                         'subtotal_cents', o.subtotal_cents, 'created_at', o.created_at) order by o.created_at)
                        from orders o left join staff_profiles sp on sp.id = o.staff_id
                       where o.tab_id = t.id and o.status <> 'cancelled'), '[]'::jsonb),
    'lines', coalesce((select jsonb_agg(jsonb_build_object(
                         'id', oi.id, 'order_number', o.order_number, 'name', oi.item_name, 'size', oi.variant_name,
                         'mods', (select coalesce(jsonb_agg(m.option_name order by m.group_name), '[]'::jsonb)
                                    from order_item_modifiers m where m.order_item_id = oi.id),
                         'qty', oi.quantity, 'unit_cents', oi.unit_price_cents, 'total_cents', oi.line_total_cents,
                         'station', oi.station, 'note', oi.special_instructions,
                         'added_at', oi.created_at, 'added_by', '@' || ab.tag,
                         'voided', oi.voided_at is not null, 'void_reason', oi.void_reason, 'voided_by', '@' || vb.tag)
                         order by oi.created_at, oi.id)
                       from orders o join order_items oi on oi.order_id = o.id
                       left join staff_profiles ab on ab.id = oi.added_by
                       left join staff_profiles vb on vb.id = oi.voided_by
                      where o.tab_id = t.id and o.status <> 'cancelled'), '[]'::jsonb),
    'subtotal_cents', s.sub, 'tax_cents', s.tax,
    'cash_total_cents', s.sub + s.tax,
    'service_fee_cents', public.service_fee_for(t.restaurant_id, s.sub + s.tax),
    'card_total_cents', s.sub + s.tax + public.service_fee_for(t.restaurant_id, s.sub + s.tax))
  from tabs t,
       lateral (select coalesce(sum(subtotal_cents),0)::int as sub, coalesce(sum(tax_cents),0)::int as tax
                  from orders where tab_id = t.id and status <> 'cancelled') s
  where t.id = p_tab_id
    and (public.can_read(t.restaurant_id) or public.is_backend())
$$;

create or replace function public.open_tabs(p_restaurant_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', t.id, 'name', t.name, 'table', t.location_code, 'opened_at', t.opened_at,
           'items', s.items, 'drinks', s.drinks,
           'cash_total_cents', s.sub + s.tax,
           'card_total_cents', s.sub + s.tax + public.service_fee_for(t.restaurant_id, s.sub + s.tax),
           'last_added_at', s.last_at)
         order by t.location_code nulls last, t.name), '[]'::jsonb)
    from tabs t,
         lateral (select coalesce(sum(o.subtotal_cents),0)::int as sub, coalesce(sum(o.tax_cents),0)::int as tax,
                         (select coalesce(sum(oi.quantity),0) from orders o2 join order_items oi on oi.order_id = o2.id
                           where o2.tab_id = t.id and o2.status <> 'cancelled' and oi.voided_at is null)::int as items,
                         (select coalesce(sum(oi.quantity),0) from orders o2 join order_items oi on oi.order_id = o2.id
                           where o2.tab_id = t.id and o2.status <> 'cancelled' and oi.voided_at is null
                             and oi.station = 'bar')::int as drinks,
                         (select max(oi.created_at) from orders o2 join order_items oi on oi.order_id = o2.id
                           where o2.tab_id = t.id) as last_at
                    from orders o where o.tab_id = t.id and o.status <> 'cancelled') s
   where t.restaurant_id = p_restaurant_id and t.status = 'open'
     and public.can_read(p_restaurant_id)
$$;

-- Kitchen tickets: only kitchen lines that aren't voided.
create or replace view public.kitchen_tickets with (security_invoker = true) as
select o.id as order_id, o.restaurant_id, o.order_number, o.status, o.created_at,
       coalesce('@' || sp.tag, case when o.source = 'phone' then '@phone' else '@bar' end) as staff_tag,
       o.order_name, o.service_type, o.location_code as table_code, o.source, o.notes,
       (o.payment_method = 'card' and o.status <> 'pending') as prepaid,
       concat_ws(' · ', coalesce('@' || sp.tag, case when o.source = 'phone' then '@phone' else '@bar' end),
                 upper(o.order_name),
                 case o.service_type when 'carry_out' then 'CARRY OUT' else 'EAT IN' end,
                 'Table ' || o.location_code) as ticket_header,
       coalesce((select jsonb_agg(jsonb_build_object(
                   'qty', oi.quantity, 'item', oi.item_name, 'size', oi.variant_name,
                   'mods', (select coalesce(jsonb_agg(m.option_name order by m.group_name), '[]'::jsonb)
                              from order_item_modifiers m where m.order_item_id = oi.id),
                   'note', oi.special_instructions) order by oi.id)
                 from order_items oi where oi.order_id = o.id and oi.station = 'kitchen' and oi.voided_at is null),
                '[]'::jsonb) as lines
  from public.orders o
  left join public.staff_profiles sp on sp.id = o.staff_id
 where o.status in ('paid','in_kitchen','ready')
   and exists (select 1 from public.order_items k where k.order_id = o.id and k.station = 'kitchen' and k.voided_at is null);

-- ─────────────────────────────────────────────────────────────
-- Grants
-- ─────────────────────────────────────────────────────────────
revoke execute on function public.insert_order_lines(uuid, uuid, jsonb, uuid) from public, anon, authenticated;
revoke execute on function public.reconcile_order_inventory(uuid, text) from public, anon, authenticated;
revoke execute on function public.recalc_order(uuid) from public, anon, authenticated;
revoke execute on function public._tab_line_for_edit(uuid) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'public.void_tab_item(uuid,text)', 'public.set_tab_item_qty(uuid,int)', 'public.move_tab_item(uuid,uuid)',
    'public.merge_tabs(uuid,uuid)', 'public.update_tab(uuid,text,text)', 'public.open_tab(uuid,text,text)',
    'public.open_tabs(uuid)', 'public.tab_summary(uuid)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on public.kitchen_tickets from public, anon;
grant select on public.kitchen_tickets to authenticated;
