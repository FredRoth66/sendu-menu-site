-- sendu.menu — staff tablets, tabs, eat-in/carry-out, service fee, plans
--
-- Order sources:
--   phone  : customer orders from their own phone (QR/NFC/online). Always prepaid by card + service fee.
--   staff  : bartender/server sends from a tablet. No charge at send time; lands on the customer's tab.
-- Kitchen tickets carry: @staff tag (or @bar), order name, eat in / carry out, table.
-- Tabs: one OPEN tab per customer name per restaurant. Closed with card (service fee applies) or cash (no fee).

-- ─────────────────────────────────────────────────────────────
-- is_backend(): true only for the service-role key or a direct DB session.
-- (Inside SECURITY DEFINER functions current_user is the owner, so `current_user in
--  ('postgres','service_role')` was always true. That let any signed-in user call
--  import_supplier_prices for any restaurant. Fixed below.)
-- ─────────────────────────────────────────────────────────────
create or replace function public.is_backend() returns boolean
language sql stable set search_path = public as $$
  select coalesce(auth.jwt() ->> 'role', '') = 'service_role'
      or ((auth.jwt() ->> 'role') is null and session_user in ('postgres', 'supabase_admin'))
$$;

do $$
declare f text; body text;
begin
  foreach f in array array['public.import_supplier_prices(uuid,uuid,jsonb,text,text,date)', 'public.import_menu(jsonb,boolean)'] loop
    if to_regprocedure(f) is null then continue; end if;
    select pg_get_functiondef(to_regprocedure(f)) into body;
    body := replace(body, 'current_user in (''postgres'',''service_role'')', 'public.is_backend()');
    execute body;
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Restaurant settings: plan + service fee + staff idle timeout
-- ─────────────────────────────────────────────────────────────
alter table public.restaurants
  add column if not exists plan text not null default 'menu' check (plan in ('menu','ordering','full_house')),
  add column if not exists plan_price_cents integer,                       -- monthly subscription (null = plan default / comped)
  add column if not exists service_fee_bps integer not null default 400,   -- 400 = 4.00%, charged on card payments only
  add column if not exists service_fee_flat_cents integer not null default 0,
  add column if not exists staff_idle_minutes integer not null default 60; -- tablets sign staff out after this much inactivity

-- ─────────────────────────────────────────────────────────────
-- Staff profiles (one per signed-in person; tag shows on tickets as @tag)
-- ─────────────────────────────────────────────────────────────
create table public.staff_profiles (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id       uuid references auth.users(id) on delete set null,
  display_name  text not null,
  tag           text not null check (tag ~ '^[a-z0-9_]+$'),   -- 'jess' → @jess on tickets; 'bar' reserved for the shared bar login
  position      text not null default 'server' check (position in ('bartender','server','kitchen','manager')),
  is_active     boolean not null default true,
  last_active_at timestamptz,                                   -- signed-in tablets time out after restaurants.staff_idle_minutes
  created_at    timestamptz not null default now(),
  unique (restaurant_id, tag),
  unique (restaurant_id, user_id)
);

-- ─────────────────────────────────────────────────────────────
-- Tabs (open checks by customer name)
-- ─────────────────────────────────────────────────────────────
create table public.tabs (
  id                       uuid primary key default gen_random_uuid(),
  restaurant_id            uuid not null references public.restaurants(id) on delete cascade,
  name                     text not null,
  name_key                 text generated always as (lower(regexp_replace(trim(name), '\s+', ' ', 'g'))) stored,
  location_code            text,
  opened_by                uuid references public.staff_profiles(id) on delete set null,
  status                   text not null default 'open' check (status in ('open','closed','void')),
  payment_method           text check (payment_method in ('card','cash','comp')),
  subtotal_cents           integer not null default 0,
  tax_cents                integer not null default 0,
  service_fee_cents        integer not null default 0,
  tip_cents                integer not null default 0,
  total_cents              integer not null default 0,
  stripe_payment_intent_id text unique,
  closed_by                uuid references public.staff_profiles(id) on delete set null,
  opened_at                timestamptz not null default now(),
  closed_at                timestamptz
);
create unique index tabs_one_open_per_name on public.tabs (restaurant_id, name_key) where status = 'open';

-- ─────────────────────────────────────────────────────────────
-- Orders: source, eat-in/carry-out, order name, staff, tab, fee
-- ─────────────────────────────────────────────────────────────
alter table public.orders
  add column if not exists source            text not null default 'phone' check (source in ('phone','staff')),
  add column if not exists service_type      text not null default 'dine_in' check (service_type in ('dine_in','carry_out')),
  add column if not exists order_name        text,
  add column if not exists staff_id          uuid references public.staff_profiles(id) on delete set null,
  add column if not exists tab_id            uuid references public.tabs(id) on delete set null,
  add column if not exists service_fee_cents integer not null default 0,
  add column if not exists payment_method    text check (payment_method in ('card','cash','tab','comp'));
create index if not exists orders_tab_idx on public.orders (tab_id);

-- Service fee on a card amount (bill incl. tax, excluding tip)
create or replace function public.service_fee_for(p_restaurant uuid, p_amount_cents int) returns int
language sql stable set search_path = public as $$
  select case when p_amount_cents <= 0 then 0
              else round(p_amount_cents * r.service_fee_bps / 10000.0)::int + r.service_fee_flat_cents end
    from restaurants r where r.id = p_restaurant
$$;

-- ─────────────────────────────────────────────────────────────
-- quote_cart: now also returns service_fee_cents and card_total_cents
-- ─────────────────────────────────────────────────────────────
create or replace function public.quote_cart(p_restaurant_id uuid, p_cart jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r restaurants; line jsonb; m menu_items; v item_variants;
  idx int := 0; qty int; opt_ids uuid[]; unit int;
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

    unit := coalesce(v.price_cents, m.price_cents)
          + coalesce((select sum(price_delta_cents) from modifier_options where id = any (opt_ids)), 0);
    subtotal := subtotal + unit * qty;

    lines := lines || jsonb_build_object(
      'item_id', m.id, 'item_name', m.name, 'variant_id', v.id, 'variant_name', v.name,
      'quantity', qty, 'unit_price_cents', unit, 'line_total_cents', unit * qty,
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
    'total_cents', subtotal + tax,                 -- cash / tab amount
    'service_fee_cents', fee,                      -- added when paid by card
    'service_fee_label', 'Service fee (' || trim(to_char(r.service_fee_bps / 100.0, 'FM990.##')) || '%)',
    'card_total_cents', subtotal + tax + fee,
    'errors', errors);
end $$;

-- Internal: write order lines from a quote
create or replace function public.insert_order_lines(p_restaurant uuid, p_order uuid, p_quote jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare line jsonb; oi_id uuid; opt jsonb;
begin
  for line in select * from jsonb_array_elements(p_quote->'lines') loop
    insert into order_items (restaurant_id, order_id, item_id, variant_id, item_name, variant_name,
                             unit_price_cents, quantity, line_total_cents, special_instructions)
    values (p_restaurant, p_order, (line->>'item_id')::uuid, nullif(line->>'variant_id','')::uuid, line->>'item_name',
            line->>'variant_name', (line->>'unit_price_cents')::int, (line->>'quantity')::int,
            (line->>'line_total_cents')::int, line->>'instructions')
    returning id into oi_id;
    for opt in select * from jsonb_array_elements(line->'options') loop
      insert into order_item_modifiers (restaurant_id, order_item_id, option_id, group_name, option_name, price_delta_cents)
      values (p_restaurant, oi_id, (opt->>'option_id')::uuid, opt->>'group', opt->>'name', (opt->>'price_delta_cents')::int);
    end loop;
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Phone orders: prepaid by card, service fee included.
-- p_customer: {name, phone, email?, notes?}; p_service_type: dine_in | carry_out
-- ─────────────────────────────────────────────────────────────
drop function if exists public.create_order(text, jsonb, jsonb, text, text, int);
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

  q := public.quote_cart(r.id, p_cart);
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

  perform public.insert_order_lines(r.id, o_id, q);

  return jsonb_build_object('ok', true, 'order_id', o_id, 'order_number', o_num,
                            'subtotal_cents', (q->>'subtotal_cents')::int, 'tax_cents', (q->>'tax_cents')::int,
                            'service_fee_cents', (q->>'service_fee_cents')::int, 'tip_cents', tip,
                            'total_cents', (q->>'card_total_cents')::int + tip);
end $$;


-- ─────────────────────────────────────────────────────────────
-- Staff sessions on shared tablets: sign in → active until idle for staff_idle_minutes (default 60).
-- Every staff action refreshes the timer. The tablet app also signs out locally on the same timer.
-- ─────────────────────────────────────────────────────────────
create or replace function public.staff_sign_in(p_restaurant_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sp staff_profiles; mins int;
begin
  update staff_profiles set last_active_at = now()
   where restaurant_id = p_restaurant_id and user_id = auth.uid() and is_active
  returning * into sp;
  if sp.id is null then
    raise exception 'this account is not set up as staff for this restaurant' using errcode = '42501';
  end if;
  select staff_idle_minutes into mins from restaurants where id = p_restaurant_id;
  return jsonb_build_object('staff_id', sp.id, 'name', sp.display_name, 'tag', '@' || sp.tag,
                            'position', sp.position, 'idle_minutes', mins);
end $$;

-- Returns the caller's staff profile if their session is still active (and refreshes it); otherwise raises.
create or replace function public.active_staff(p_restaurant_id uuid) returns public.staff_profiles
language plpgsql security definer set search_path = public as $$
declare sp staff_profiles; mins int;
begin
  select staff_idle_minutes into mins from restaurants where id = p_restaurant_id;
  select * into sp from staff_profiles
   where restaurant_id = p_restaurant_id and user_id = auth.uid() and is_active;
  if sp.id is null then
    raise exception 'not signed in as staff for this restaurant' using errcode = '42501';
  end if;
  if sp.last_active_at is null or sp.last_active_at < now() - make_interval(mins => mins) then
    raise exception 'signed out after % minutes idle; sign in again', mins using errcode = '28000';
  end if;
  update staff_profiles set last_active_at = now() where id = sp.id;
  return sp;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Staff orders from the tablet: no charge; goes straight to the kitchen and onto the name's tab.
-- Caller must be a signed-in staff member of the restaurant.
-- ─────────────────────────────────────────────────────────────
create or replace function public.create_staff_order(
  p_restaurant_id uuid, p_cart jsonb, p_order_name text,
  p_service_type text default 'dine_in', p_location_code text default null, p_notes text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sp staff_profiles; q jsonb; t_id uuid; o_id uuid; o_num int; nm text := trim(coalesce(p_order_name, ''));
begin
  sp := public.active_staff(p_restaurant_id);
  if nm = '' then
    return jsonb_build_object('ok', false, 'errors', jsonb_build_array('order name is required'));
  end if;

  q := public.quote_cart(p_restaurant_id, p_cart);
  if jsonb_array_length(q->'errors') > 0 then
    return jsonb_build_object('ok', false, 'errors', q->'errors');
  end if;

  -- find or open the tab for this name
  select id into t_id from tabs
   where restaurant_id = p_restaurant_id and status = 'open'
     and name_key = lower(regexp_replace(nm, '\s+', ' ', 'g'));
  if t_id is null then
    insert into tabs (restaurant_id, name, location_code, opened_by)
    values (p_restaurant_id, nm, p_location_code, sp.id) returning id into t_id;
  end if;

  insert into orders (restaurant_id, source, channel, status, service_type, location_code, order_name,
                      customer_name, notes, staff_id, tab_id, payment_method,
                      subtotal_cents, tax_cents, total_cents)
  values (p_restaurant_id, 'staff', 'counter', 'pending', coalesce(p_service_type, 'dine_in'), p_location_code, nm,
          nm, p_notes, sp.id, t_id, 'tab',
          (q->>'subtotal_cents')::int, (q->>'tax_cents')::int, (q->>'total_cents')::int)
  returning id, order_number into o_id, o_num;

  perform public.insert_order_lines(p_restaurant_id, o_id, q);
  -- lines exist now: fire to the kitchen (status trigger deducts inventory once)
  update orders set status = 'in_kitchen' where id = o_id;

  return jsonb_build_object('ok', true, 'order_id', o_id, 'order_number', o_num, 'tab_id', t_id,
                            'ticket', jsonb_build_object('staff', '@' || sp.tag, 'name', nm,
                                                         'service_type', coalesce(p_service_type, 'dine_in'),
                                                         'table', p_location_code));
end $$;

-- ─────────────────────────────────────────────────────────────
-- Tab totals for checkout: shows the cash amount and the card amount (with service fee)
-- ─────────────────────────────────────────────────────────────
create or replace function public.tab_summary(p_tab_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'tab_id', t.id, 'name', t.name, 'status', t.status, 'opened_at', t.opened_at,
    'orders', coalesce((select jsonb_agg(jsonb_build_object('order_number', o.order_number, 'staff', '@' || sp.tag,
                         'subtotal_cents', o.subtotal_cents, 'created_at', o.created_at) order by o.created_at)
                        from orders o left join staff_profiles sp on sp.id = o.staff_id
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

-- Close a tab. Cash/comp close immediately. Card: the checkout route creates the Stripe charge for
-- card_total + tip, and the Stripe webhook calls this with 'card' once the payment succeeds.
create or replace function public.close_tab(p_tab_id uuid, p_method text, p_tip_cents int default 0,
                                            p_stripe_payment_intent_id text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t tabs; s jsonb; sp_id uuid; fee int; tip int := greatest(coalesce(p_tip_cents,0),0);
begin
  select * into t from tabs where id = p_tab_id for update;
  if t.id is null then raise exception 'tab not found'; end if;
  if not public.is_backend() then
    sp_id := (public.active_staff(t.restaurant_id)).id;
  end if;
  if t.status <> 'open' then
    return jsonb_build_object('ok', false, 'errors', jsonb_build_array('tab is already ' || t.status));
  end if;

  s := public.tab_summary(p_tab_id);
  fee := case when p_method = 'card' then (s->>'service_fee_cents')::int else 0 end;

  update tabs set status = 'closed', payment_method = p_method, closed_by = sp_id, closed_at = now(),
                  subtotal_cents = (s->>'subtotal_cents')::int, tax_cents = (s->>'tax_cents')::int,
                  service_fee_cents = fee, tip_cents = tip,
                  total_cents = (s->>'cash_total_cents')::int + fee + tip,
                  stripe_payment_intent_id = p_stripe_payment_intent_id
   where id = p_tab_id;
  update orders set status = case when status in ('in_kitchen','ready') then 'completed' else status end,
                    payment_method = p_method
   where tab_id = p_tab_id and status <> 'cancelled';

  return jsonb_build_object('ok', true, 'method', p_method, 'service_fee_cents', fee, 'tip_cents', tip,
                            'total_cents', (s->>'cash_total_cents')::int + fee + tip);
end $$;

-- ─────────────────────────────────────────────────────────────
-- Kitchen tickets (kitchen screen + printer). Header: @staff · NAME · EAT IN/CARRY OUT · table
-- ─────────────────────────────────────────────────────────────
create view public.kitchen_tickets with (security_invoker = true) as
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
                 from order_items oi where oi.order_id = o.id), '[]'::jsonb) as lines
  from public.orders o
  left join public.staff_profiles sp on sp.id = o.staff_id
 where o.status in ('paid','in_kitchen','ready');

-- ─────────────────────────────────────────────────────────────
-- RLS + grants
-- ─────────────────────────────────────────────────────────────
alter table public.staff_profiles enable row level security;
alter table public.tabs enable row level security;
create policy staff_profiles_read on public.staff_profiles for select to authenticated using (public.can_read(restaurant_id));
create policy staff_profiles_manage on public.staff_profiles for all to authenticated
  using (public.can_edit_menu(restaurant_id)) with check (public.can_edit_menu(restaurant_id));
create policy tabs_read on public.tabs for select to authenticated using (public.can_read(restaurant_id));
-- tabs change only through create_staff_order / close_tab

revoke execute on function public.create_order(text, jsonb, jsonb, text, text, int) from public, anon, authenticated;
revoke execute on function public.insert_order_lines(uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.create_staff_order(uuid, jsonb, text, text, text, text) from public, anon;
grant  execute on function public.create_staff_order(uuid, jsonb, text, text, text, text) to authenticated;
revoke execute on function public.tab_summary(uuid) from public, anon;
grant  execute on function public.tab_summary(uuid) to authenticated;
revoke execute on function public.close_tab(uuid, text, int, text) from public, anon;
grant  execute on function public.close_tab(uuid, text, int, text) to authenticated;
revoke all on public.kitchen_tickets from public, anon;
grant select on public.kitchen_tickets to authenticated;
revoke execute on function public.service_fee_for(uuid, int) from public, anon;
revoke execute on function public.staff_sign_in(uuid) from public, anon;
grant  execute on function public.staff_sign_in(uuid) to authenticated;
revoke execute on function public.active_staff(uuid) from public, anon, authenticated;

-- On The Rox: 4% service fee, Menu plan (live menu only) for now
update public.restaurants set service_fee_bps = 400, service_fee_flat_cents = 0, plan = 'menu'
 where slug = 'on-the-rox';
