-- sendu.menu — delivery: the restaurant's own (community) drivers first, DoorDash Drive as the fallback.
--
-- Flow
--   1. Customer picks Delivery, gives an address, and prepays: food + tax + delivery fee + 4% service fee + tip.
--      Alcohol (bar-station items) can't go out for delivery.
--   2. Once paid, the delivery is OFFERED to the restaurant's on-shift drivers (driver page, no account needed).
--   3. First driver to tap Accept gets it. If nobody accepts within local_offer_minutes, it goes to DoorDash
--      (dispatch_mode = 'local_first'). 'local_only' never falls back; 'doordash_only' skips local drivers.
--   4. Staff can assign a driver or send to DoorDash by hand at any time.
--   5. Local drivers earn driver_pay_cents per run + the customer's tip. Staff mark runs paid out at end of night.

-- ─────────────────────────────────────────────────────────────
-- Settings
-- ─────────────────────────────────────────────────────────────
alter table public.restaurants
  add column if not exists delivery_enabled     boolean not null default false,
  add column if not exists delivery_fee_cents   integer not null default 0 check (delivery_fee_cents >= 0),
  add column if not exists driver_pay_cents     integer not null default 0 check (driver_pay_cents >= 0),
  add column if not exists dispatch_mode        text not null default 'local_first'
                                                check (dispatch_mode in ('local_first','local_only','doordash_only')),
  add column if not exists local_offer_minutes  integer not null default 5 check (local_offer_minutes between 1 and 60),
  add column if not exists delivery_radius_miles numeric(5,1) not null default 5;

alter table public.orders drop constraint if exists orders_service_type_check;
alter table public.orders add constraint orders_service_type_check
  check (service_type in ('dine_in','carry_out','delivery'));
alter table public.orders add column if not exists delivery_fee_cents integer not null default 0;

-- ─────────────────────────────────────────────────────────────
-- Drivers (community drivers; they use a private link, no login)
-- ─────────────────────────────────────────────────────────────
create table public.drivers (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name          text not null,
  phone         text,
  token_hash    text not null unique,          -- sha256 of the driver's link token; the token itself is never stored
  is_active     boolean not null default true,
  on_shift      boolean not null default false,
  shift_ends_at timestamptz,                   -- clocked in until then (4h from clock-in; extended while their page is open)
  last_seen_at  timestamptz,
  created_at    timestamptz not null default now()
);

create table public.deliveries (
  id                 uuid primary key default gen_random_uuid(),
  restaurant_id      uuid not null references public.restaurants(id) on delete cascade,
  order_id           uuid not null unique references public.orders(id) on delete cascade,
  status             text not null default 'awaiting_payment' check (status in (
                       'awaiting_payment',   -- order not paid yet
                       'offered',            -- waiting for a local driver to accept
                       'needs_doordash',     -- queued for DoorDash dispatch
                       'dispatching',        -- DoorDash call in progress
                       'assigned',           -- a local driver or a Dasher has it
                       'picked_up',
                       'delivered',
                       'cancelled',
                       'needs_attention')),  -- nobody available / DoorDash failed: staff must act
  provider           text check (provider in ('local','doordash')),
  driver_id          uuid references public.drivers(id) on delete set null,
  dropoff            jsonb not null,         -- {name, phone, street, unit, city, state, zip, instructions}
  delivery_fee_cents integer not null default 0,
  driver_pay_cents   integer not null default 0,
  driver_tip_cents   integer not null default 0,
  offered_at         timestamptz,
  offer_expires_at   timestamptz,
  accepted_at        timestamptz,
  picked_up_at       timestamptz,
  delivered_at       timestamptz,
  cancelled_at       timestamptz,
  external_id        text unique,           -- DoorDash external_delivery_id
  doordash_fee_cents integer,
  tracking_url       text,
  dasher_name        text,
  last_event         text,
  attention_reason   text,
  paid_out_at        timestamptz,           -- local driver paid for this run
  created_at         timestamptz not null default now()
);
create index on public.deliveries (restaurant_id, status);

-- ─────────────────────────────────────────────────────────────
-- Totals include the delivery fee
-- ─────────────────────────────────────────────────────────────
create or replace function public.recalc_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sub int; rate int;
begin
  select coalesce(sum(line_total_cents), 0)::int into sub
    from order_items where order_id = p_order_id and voided_at is null;
  select r.tax_rate_bps into rate from orders o join restaurants r on r.id = o.restaurant_id where o.id = p_order_id;
  update orders set subtotal_cents = sub,
                    tax_cents = round(sub * rate / 10000.0)::int,
                    total_cents = sub + round(sub * rate / 10000.0)::int + delivery_fee_cents + tip_cents + service_fee_cents
   where id = p_order_id;
end $$;

-- Local drivers available right now: clocked in (on their driver page, or by the bartender) and not out on a run.
-- A clock-in lasts 4 hours; keeping the driver page open keeps extending it, so nobody stays "available" all week.
create or replace function public.available_driver_count(p_restaurant uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from drivers
   where restaurant_id = p_restaurant and is_active and on_shift
     and shift_ends_at > now()
     -- a driver already out on a run isn't free
     and not exists (select 1 from deliveries x where x.driver_id = drivers.id and x.status in ('assigned','picked_up'))
$$;

-- Can this restaurant deliver right now, and who would bring it?
create or replace function public.delivery_status_now(p_restaurant uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'local_drivers_available', n,
    'enabled', r.delivery_enabled and r.ordering_enabled
               and (r.dispatch_mode <> 'local_only' or n > 0),
    'by', case when r.dispatch_mode = 'doordash_only' then 'doordash'
               when n > 0 then 'local'
               when r.dispatch_mode = 'local_only' then null
               else 'doordash' end)
  from restaurants r, lateral (select public.available_driver_count(r.id) as n) a
  where r.id = p_restaurant
$$;

-- Public: is delivery offered right now, what does it cost, and is a local driver around?
create or replace function public.get_delivery_settings(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('fee_cents', r.delivery_fee_cents, 'radius_miles', r.delivery_radius_miles,
                            'alcohol_allowed', false)
         || public.delivery_status_now(r.id)
    from restaurants r where r.slug = p_slug and r.is_published
$$;

-- Quote with the service type applied (delivery fee, alcohol check). Used by checkout.
create or replace function public.quote_order(p_slug text, p_cart jsonb, p_service_type text default 'dine_in')
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r restaurants; q jsonb; dfee int := 0; fee int; base int;
begin
  select * into r from restaurants where slug = p_slug and is_published;
  if r.id is null then return jsonb_build_object('errors', jsonb_build_array('menu not found')); end if;
  q := public.quote_cart(r.id, p_cart, false);
  if p_service_type = 'delivery' then
    if not coalesce((public.delivery_status_now(r.id)->>'enabled')::boolean, false) then
      q := jsonb_set(q, '{errors}', (q->'errors') || to_jsonb('delivery is not available right now'::text));
    end if;
    if exists (select 1 from jsonb_array_elements(q->'lines') l where l->>'station' = 'bar') then
      q := jsonb_set(q, '{errors}', (q->'errors') || to_jsonb('drinks from the bar can''t be delivered; remove them for delivery'::text));
    end if;
    dfee := r.delivery_fee_cents;
  end if;
  base := (q->>'subtotal_cents')::int + (q->>'tax_cents')::int + dfee;
  fee := public.service_fee_for(r.id, base);
  return q || jsonb_build_object('service_type', p_service_type, 'delivery_fee_cents', dfee,
                                 'total_cents', base, 'service_fee_cents', fee, 'card_total_cents', base + fee);
end $$;
grant execute on function public.quote_order(text, jsonb, text) to anon, authenticated;
grant execute on function public.get_delivery_settings(text) to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- Phone orders, now with delivery. p_customer.address = {street, unit, city, state, zip, instructions}
-- ─────────────────────────────────────────────────────────────
create or replace function public.create_order(
  p_slug text, p_cart jsonb, p_customer jsonb default '{}'::jsonb,
  p_service_type text default 'dine_in', p_location_code text default null, p_tip_cents int default 0
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r restaurants; q jsonb; o_id uuid; o_num int; tip int := greatest(coalesce(p_tip_cents,0),0);
        addr jsonb := coalesce(p_customer->'address', '{}'::jsonb); st text := coalesce(p_service_type, 'dine_in');
begin
  select * into r from restaurants where slug = p_slug;
  if r.id is null or not r.is_published or not r.ordering_enabled then
    raise exception 'online ordering is not enabled for %', p_slug using errcode = 'P0001';
  end if;
  if coalesce(trim(p_customer->>'name'), '') = '' then
    return jsonb_build_object('ok', false, 'errors', jsonb_build_array('order name is required'));
  end if;
  if st = 'delivery' and (coalesce(trim(addr->>'street'), '') = '' or coalesce(trim(addr->>'zip'), '') = ''
                          or coalesce(trim(p_customer->>'phone'), '') = '') then
    return jsonb_build_object('ok', false, 'errors', jsonb_build_array('delivery needs a street address, ZIP and phone'));
  end if;

  q := public.quote_order(p_slug, p_cart, st);
  if jsonb_array_length(q->'errors') > 0 then
    return jsonb_build_object('ok', false, 'errors', q->'errors');
  end if;

  insert into orders (restaurant_id, source, channel, service_type, location_code, order_name,
                      customer_name, customer_phone, customer_email, notes, payment_method,
                      subtotal_cents, tax_cents, delivery_fee_cents, service_fee_cents, tip_cents, total_cents)
  values (r.id, 'phone', case when p_location_code is not null then 'table' else 'online' end,
          st, p_location_code, trim(p_customer->>'name'),
          trim(p_customer->>'name'), p_customer->>'phone', p_customer->>'email', p_customer->>'notes', 'card',
          (q->>'subtotal_cents')::int, (q->>'tax_cents')::int, (q->>'delivery_fee_cents')::int,
          (q->>'service_fee_cents')::int, tip, (q->>'card_total_cents')::int + tip)
  returning id, order_number into o_id, o_num;

  perform public.insert_order_lines(r.id, o_id, q, null);

  if st = 'delivery' then
    insert into deliveries (restaurant_id, order_id, dropoff, delivery_fee_cents, driver_pay_cents, driver_tip_cents)
    values (r.id, o_id,
            jsonb_build_object('name', trim(p_customer->>'name'), 'phone', p_customer->>'phone',
                               'street', trim(addr->>'street'), 'unit', nullif(trim(addr->>'unit'), ''),
                               'city', coalesce(nullif(trim(addr->>'city'), ''), r.address->>'city'),
                               'state', coalesce(nullif(trim(addr->>'state'), ''), r.address->>'state'),
                               'zip', trim(addr->>'zip'), 'instructions', nullif(trim(addr->>'instructions'), '')),
            (q->>'delivery_fee_cents')::int, r.driver_pay_cents, tip);
  end if;

  return jsonb_build_object('ok', true, 'order_id', o_id, 'order_number', o_num,
                            'subtotal_cents', (q->>'subtotal_cents')::int, 'tax_cents', (q->>'tax_cents')::int,
                            'delivery_fee_cents', (q->>'delivery_fee_cents')::int,
                            'service_fee_cents', (q->>'service_fee_cents')::int, 'tip_cents', tip,
                            'total_cents', (q->>'card_total_cents')::int + tip);
end $$;
revoke execute on function public.create_order(text, jsonb, jsonb, text, text, int) from public, anon, authenticated;

-- When a delivery order is paid, offer it (or queue it for DoorDash).
create or replace function public.deliveries_on_order_paid() returns trigger
language plpgsql security definer set search_path = public as $$
declare r restaurants;
begin
  if new.service_type <> 'delivery' or new.status is not distinct from old.status then return null; end if;
  if new.status = 'paid' then
    select * into r from restaurants where id = new.restaurant_id;
    -- local drivers available → offer to them first; none (local_first) → straight to DoorDash, no waiting
    update deliveries
       set status = case when r.dispatch_mode = 'doordash_only' then 'needs_doordash'
                         when r.dispatch_mode = 'local_first' and public.available_driver_count(r.id) = 0 then 'needs_doordash'
                         else 'offered' end,
           offered_at = now(),
           offer_expires_at = case when r.dispatch_mode = 'local_first'
                                   then now() + make_interval(mins => r.local_offer_minutes) end
     where order_id = new.id and status = 'awaiting_payment';
  elsif new.status in ('cancelled','refunded') then
    update deliveries set status = 'cancelled', cancelled_at = now()
     where order_id = new.id and status not in ('delivered','cancelled');
  end if;
  return null;
end $$;
create trigger orders_delivery_paid after update of status on public.orders
  for each row execute function public.deliveries_on_order_paid();

-- ─────────────────────────────────────────────────────────────
-- Driver side (called from the driver's link; the token is the credential)
-- ─────────────────────────────────────────────────────────────
create or replace function public._driver_by_token(p_token text) returns public.drivers
language plpgsql security definer set search_path = public as $$
declare d drivers;
begin
  select * into d from drivers
   where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') and is_active;
  if d.id is null then raise exception 'this driver link is not valid' using errcode = '28000'; end if;
  update drivers set last_seen_at = now(),
                     shift_ends_at = case when on_shift and shift_ends_at > now()
                                         then greatest(shift_ends_at, now() + interval '30 minutes') else shift_ends_at end
   where id = d.id returning * into d;
  return d;
end $$;

create or replace function public._delivery_json(dl public.deliveries, p_full boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', dl.id, 'status', dl.status, 'provider', dl.provider,
    'order_number', o.order_number, 'kitchen_status', o.status,
    'items', (select coalesce(sum(quantity), 0) from order_items where order_id = o.id and voided_at is null),
    'city', dl.dropoff->>'city', 'zip', dl.dropoff->>'zip',
    'pay_cents', dl.driver_pay_cents, 'tip_cents', dl.driver_tip_cents,
    'offered_at', dl.offered_at, 'offer_expires_at', dl.offer_expires_at,
    'accepted_at', dl.accepted_at, 'picked_up_at', dl.picked_up_at, 'delivered_at', dl.delivered_at)
  || case when p_full then jsonb_build_object(
       'customer', dl.dropoff->>'name', 'phone', dl.dropoff->>'phone',
       'street', dl.dropoff->>'street', 'unit', dl.dropoff->>'unit', 'state', dl.dropoff->>'state',
       'instructions', dl.dropoff->>'instructions') else '{}'::jsonb end
  from orders o where o.id = dl.order_id
$$;

create or replace function public.driver_board(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d drivers; r restaurants;
begin
  d := public._driver_by_token(p_token);
  select * into r from restaurants where id = d.restaurant_id;
  return jsonb_build_object(
    'driver', jsonb_build_object('name', d.name, 'on_shift', d.on_shift and d.shift_ends_at > now(),
                                 'shift_ends_at', d.shift_ends_at),
    'drivers_available', public.available_driver_count(d.restaurant_id),
    'restaurant', jsonb_build_object('name', r.name, 'phone', r.phone, 'address', r.address),
    -- open offers: area only until accepted
    'offers', case when d.on_shift and d.shift_ends_at > now() then coalesce((select jsonb_agg(public._delivery_json(x, false) order by x.offered_at)
                 from deliveries x where x.restaurant_id = d.restaurant_id and x.status in ('offered','needs_doordash')), '[]'::jsonb)
               else '[]'::jsonb end,
    'mine', coalesce((select jsonb_agg(public._delivery_json(x, true) order by x.accepted_at)
               from deliveries x where x.driver_id = d.id and x.status in ('assigned','picked_up')), '[]'::jsonb),
    'unpaid', (select jsonb_build_object('runs', count(*), 'cents', coalesce(sum(driver_pay_cents + driver_tip_cents), 0))
                 from deliveries x where x.driver_id = d.id and x.status = 'delivered' and x.paid_out_at is null));
end $$;

create or replace function public.driver_set_shift(p_token text, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d drivers;
begin
  d := public._driver_by_token(p_token);
  update drivers set on_shift = p_on,
                     shift_ends_at = case when p_on then now() + interval '4 hours' end
   where id = d.id;
  return public.driver_board(p_token);
end $$;

create or replace function public.driver_accept(p_token text, p_delivery uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d drivers; got uuid;
begin
  d := public._driver_by_token(p_token);
  if not (d.on_shift and d.shift_ends_at > now()) then
    raise exception 'clock in first' using errcode = 'P0001';
  end if;
  update deliveries set status = 'assigned', provider = 'local', driver_id = d.id, accepted_at = now()
   where id = p_delivery and restaurant_id = d.restaurant_id and status in ('offered','needs_doordash')
  returning id into got;
  if got is null then
    raise exception 'someone else already took this one' using errcode = 'P0001';
  end if;
  return public.driver_board(p_token);
end $$;

create or replace function public.driver_update(p_token text, p_delivery uuid, p_status text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d drivers; dl deliveries;
begin
  d := public._driver_by_token(p_token);
  select * into dl from deliveries where id = p_delivery and driver_id = d.id for update;
  if dl.id is null then raise exception 'not your delivery' using errcode = '42501'; end if;
  if p_status = 'picked_up' and dl.status = 'assigned' then
    update deliveries set status = 'picked_up', picked_up_at = now() where id = dl.id;
  elsif p_status = 'delivered' and dl.status in ('assigned','picked_up') then
    update deliveries set status = 'delivered', delivered_at = now(),
                          picked_up_at = coalesce(picked_up_at, now()) where id = dl.id;
    update orders set status = 'completed' where id = dl.order_id and status in ('paid','in_kitchen','ready');
  elsif p_status = 'release' and dl.status = 'assigned' then
    -- driver can't make it: put it back on offer (DoorDash timer restarts)
    update deliveries set status = 'offered', provider = null, driver_id = null, accepted_at = null,
                          offered_at = now(),
                          offer_expires_at = (select case when dispatch_mode = 'local_first'
                                                          then now() + make_interval(mins => local_offer_minutes) end
                                                from restaurants where id = dl.restaurant_id)
     where id = dl.id;
  else
    raise exception 'can''t change % to %', dl.status, p_status using errcode = 'P0001';
  end if;
  return public.driver_board(p_token);
end $$;

-- ─────────────────────────────────────────────────────────────
-- Staff side
-- ─────────────────────────────────────────────────────────────
-- Add a driver; returns the private link token ONCE (text it to them).
create or replace function public.create_driver(p_restaurant_id uuid, p_name text, p_phone text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare tok text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); d_id uuid;
begin
  if not (public.can_edit_menu(p_restaurant_id) or public.member_role(p_restaurant_id) is not null) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform public.active_staff(p_restaurant_id);
  insert into drivers (restaurant_id, name, phone, token_hash)
  values (p_restaurant_id, trim(p_name), nullif(trim(p_phone), ''), encode(sha256(convert_to(tok, 'UTF8')), 'hex'))
  returning id into d_id;
  return jsonb_build_object('driver_id', d_id, 'token', tok);
end $$;

-- New link for a driver (old link stops working).
create or replace function public.reset_driver_link(p_driver uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare tok text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); rid uuid;
begin
  select restaurant_id into rid from drivers where id = p_driver;
  perform public.active_staff(rid);
  update drivers set token_hash = encode(sha256(convert_to(tok, 'UTF8')), 'hex') where id = p_driver;
  return jsonb_build_object('driver_id', p_driver, 'token', tok);
end $$;

create or replace function public.delivery_board(p_restaurant_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'active', coalesce((select jsonb_agg(public._delivery_json(x, true)
                 || jsonb_build_object('driver', coalesce(dr.name, x.dasher_name), 'tracking_url', x.tracking_url,
                                       'last_event', x.last_event, 'attention_reason', x.attention_reason,
                                       'order_total_cents', o.total_cents)
                 order by x.created_at)
               from deliveries x join orders o on o.id = x.order_id
               left join drivers dr on dr.id = x.driver_id
              where x.restaurant_id = p_restaurant_id
                and x.status not in ('awaiting_payment','delivered','cancelled')), '[]'::jsonb),
    'drivers', coalesce((select jsonb_agg(jsonb_build_object(
                 'id', dr.id, 'name', dr.name, 'phone', dr.phone, 'on_shift', dr.on_shift, 'last_seen_at', dr.last_seen_at,
                 'shift_ends_at', dr.shift_ends_at,
                 'available', dr.on_shift and dr.shift_ends_at > now()
                              and not exists (select 1 from deliveries x where x.driver_id = dr.id and x.status in ('assigned','picked_up')),
                 'on_run', exists (select 1 from deliveries x where x.driver_id = dr.id and x.status in ('assigned','picked_up')),
                 'unpaid_runs', (select count(*) from deliveries x where x.driver_id = dr.id and x.status = 'delivered' and x.paid_out_at is null),
                 'unpaid_cents', (select coalesce(sum(driver_pay_cents + driver_tip_cents), 0) from deliveries x
                                   where x.driver_id = dr.id and x.status = 'delivered' and x.paid_out_at is null))
                 order by dr.on_shift desc, dr.name)
               from drivers dr where dr.restaurant_id = p_restaurant_id and dr.is_active), '[]'::jsonb),
    'now', public.delivery_status_now(p_restaurant_id),
    'settings', (select jsonb_build_object('enabled', delivery_enabled, 'fee_cents', delivery_fee_cents,
                   'driver_pay_cents', driver_pay_cents, 'dispatch_mode', dispatch_mode,
                   'local_offer_minutes', local_offer_minutes) from restaurants where id = p_restaurant_id))
  where public.can_read(p_restaurant_id)
$$;

create or replace function public.staff_assign_driver(p_delivery uuid, p_driver uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare dl deliveries;
begin
  select * into dl from deliveries where id = p_delivery for update;
  if dl.id is null then raise exception 'delivery not found'; end if;
  perform public.active_staff(dl.restaurant_id);
  if dl.status not in ('offered','needs_doordash','needs_attention','assigned') or dl.provider = 'doordash' then
    raise exception 'this delivery can''t be reassigned now (%)', dl.status using errcode = 'P0001';
  end if;
  if not exists (select 1 from drivers where id = p_driver and restaurant_id = dl.restaurant_id and is_active) then
    raise exception 'driver not found' using errcode = 'P0001';
  end if;
  update deliveries set status = 'assigned', provider = 'local', driver_id = p_driver, accepted_at = now(),
                        attention_reason = null
   where id = dl.id;
  return public.delivery_board(dl.restaurant_id);
end $$;

-- Queue for DoorDash now (the app's dispatch route makes the call).
create or replace function public.staff_send_to_doordash(p_delivery uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare dl deliveries;
begin
  select * into dl from deliveries where id = p_delivery for update;
  if dl.id is null then raise exception 'delivery not found'; end if;
  perform public.active_staff(dl.restaurant_id);
  if dl.status not in ('offered','needs_attention','assigned') or dl.provider = 'doordash' then
    raise exception 'can''t send to DoorDash from %', dl.status using errcode = 'P0001';
  end if;
  update deliveries set status = 'needs_doordash', provider = null, driver_id = null, attention_reason = null
   where id = dl.id;
  return public.delivery_board(dl.restaurant_id);
end $$;

-- Bartender clocks a driver in/out (for drivers sitting at the bar without their page open).
create or replace function public.staff_set_driver_shift(p_driver uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  select restaurant_id into rid from drivers where id = p_driver;
  if rid is null then raise exception 'driver not found'; end if;
  perform public.active_staff(rid);
  update drivers set on_shift = p_on, shift_ends_at = case when p_on then now() + interval '4 hours' end
   where id = p_driver;
  return public.delivery_board(rid);
end $$;

create or replace function public.staff_mark_driver_paid(p_driver uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare rid uuid; n int; cents int;
begin
  select restaurant_id into rid from drivers where id = p_driver;
  perform public.active_staff(rid);
  with paid as (
    update deliveries set paid_out_at = now()
     where driver_id = p_driver and status = 'delivered' and paid_out_at is null
    returning driver_pay_cents + driver_tip_cents as c)
  select count(*), coalesce(sum(c), 0) into n, cents from paid;
  return jsonb_build_object('runs', n, 'cents', cents);
end $$;

-- Backend (dispatch cron): expire local offers, claim deliveries to send to DoorDash.
create or replace function public.claim_doordash_dispatches() returns setof jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_backend() then raise exception 'backend only' using errcode = '42501'; end if;
  -- local offers that nobody took
  update deliveries x set status = case when r.dispatch_mode = 'local_only' then 'needs_attention' else 'needs_doordash' end,
                          attention_reason = case when r.dispatch_mode = 'local_only' then 'no local driver accepted' end
    from restaurants r
   where r.id = x.restaurant_id and x.status = 'offered' and x.offer_expires_at is not null and x.offer_expires_at < now();
  return query
    with claimed as (
      update deliveries set status = 'dispatching', external_id = coalesce(external_id, 'sendu-' || id::text)
       where status = 'needs_doordash'
      returning *)
    select jsonb_build_object(
      'delivery_id', c.id, 'external_id', c.external_id, 'dropoff', c.dropoff, 'tip_cents', c.driver_tip_cents,
      'order_number', o.order_number, 'order_value_cents', o.subtotal_cents + o.tax_cents,
      'restaurant', jsonb_build_object('name', r.name, 'phone', r.phone, 'address', r.address))
      from claimed c join orders o on o.id = c.order_id join restaurants r on r.id = c.restaurant_id;
end $$;

-- Kitchen "Ready" shows on the driver's screen via orders.status; nothing extra needed.

-- ─────────────────────────────────────────────────────────────
-- RLS + grants
-- ─────────────────────────────────────────────────────────────
alter table public.drivers enable row level security;
alter table public.deliveries enable row level security;
create policy drivers_read on public.drivers for select to authenticated using (public.can_read(restaurant_id));
create policy drivers_manage on public.drivers for update to authenticated
  using (public.can_edit_menu(restaurant_id)) with check (public.can_edit_menu(restaurant_id));  -- managers: rename / deactivate
create policy deliveries_read on public.deliveries for select to authenticated using (public.can_read(restaurant_id));
revoke update (token_hash, restaurant_id) on public.drivers from authenticated;

revoke execute on function public._driver_by_token(text) from public, anon, authenticated;
revoke execute on function public.available_driver_count(uuid) from public, anon, authenticated;
revoke execute on function public.delivery_status_now(uuid) from public, anon, authenticated;
revoke execute on function public._delivery_json(public.deliveries, boolean) from public, anon, authenticated;
revoke execute on function public.claim_doordash_dispatches() from public, anon, authenticated;
grant execute on function public.claim_doordash_dispatches() to service_role;
revoke execute on function public.deliveries_on_order_paid() from public, anon, authenticated;
-- driver link functions: the token is the credential
grant execute on function public.driver_board(text) to anon, authenticated;
grant execute on function public.driver_set_shift(text, boolean) to anon, authenticated;
grant execute on function public.driver_accept(text, uuid) to anon, authenticated;
grant execute on function public.driver_update(text, uuid, text) to anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['public.create_driver(uuid,text,text)', 'public.reset_driver_link(uuid)',
    'public.delivery_board(uuid)', 'public.staff_assign_driver(uuid,uuid)', 'public.staff_send_to_doordash(uuid)',
    'public.staff_mark_driver_paid(uuid)', 'public.staff_set_driver_shift(uuid,boolean)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
