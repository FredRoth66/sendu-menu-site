-- sendu.menu — core schema
-- Multi-tenant: every row carries restaurant_id so RLS stays one simple rule per table.
-- Money is integer cents. Ingredient quantities are numeric in the ingredient's own unit.

-- ─────────────────────────────────────────────────────────────
-- Tenants
-- ─────────────────────────────────────────────────────────────
create table public.restaurants (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name              text not null,
  tagline           text,
  timezone          text not null default 'America/Indianapolis',
  phone             text,
  address           jsonb not null default '{}'::jsonb,
  is_published      boolean not null default false,   -- menu visible via public API
  ordering_enabled  boolean not null default false,   -- live ordering on/off (menu-only until kitchen is ready)
  tax_rate_bps      integer not null default 700,     -- 700 = 7.00% (Indiana)
  auto_86           boolean not null default false,   -- hide/block items when a tracked ingredient hits 0 (turn on after first stock count)
  allowed_origins   text[] not null default '{}',     -- extra CORS origins for websites that embed/query this menu
  menu_version      bigint not null default 1,        -- bumps on any menu change; drives cache + webhooks
  menu_updated_at   timestamptz not null default now(),
  settings          jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now()
);

create table public.restaurant_members (
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  role          text not null check (role in ('owner','manager','staff')),
  created_at    timestamptz not null default now(),
  primary key (restaurant_id, user_id)
);

-- Platform-wide config (e.g. storage base URL used to build image URLs in API output)
create table public.app_config (
  key   text primary key,
  value text not null
);

-- ─────────────────────────────────────────────────────────────
-- Menu
-- ─────────────────────────────────────────────────────────────
create table public.categories (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name          text not null,
  slug          text not null,
  description   text,
  sort_order    integer not null default 0,
  is_active     boolean not null default true,
  unique (restaurant_id, slug)
);

create table public.menu_items (
  id               uuid primary key default gen_random_uuid(),
  restaurant_id    uuid not null references public.restaurants(id) on delete cascade,
  category_id      uuid references public.categories(id) on delete set null,
  name             text not null,
  slug             text not null,
  description      text,
  price_cents      integer check (price_cents >= 0),  -- null = price varies / ask server (not orderable online)
  price_unit       text,                              -- e.g. 'each' for per-wing specials
  item_type        text not null default 'standard' check (item_type in ('standard','build_your_own','special')),
  is_active        boolean not null default true,      -- shown on menu
  is_orderable     boolean not null default true,      -- can be added to an online order
  available_days   smallint[],                         -- 0=Sun..6=Sat; null = every day
  available_from   time,
  available_until  time,
  tags             text[] not null default '{}',
  sort_order       integer not null default 0,
  internal_notes   text,                               -- never exposed by the public API
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (restaurant_id, slug)
);
create index on public.menu_items (restaurant_id, category_id, sort_order);

-- Sizes / versions of an item with their own price (10" vs 16" pizza).
-- portion_multiplier scales shared recipe lines and modifier ingredients (toppings) for that size.
create table public.item_variants (
  id                 uuid primary key default gen_random_uuid(),
  restaurant_id      uuid not null references public.restaurants(id) on delete cascade,
  item_id            uuid not null references public.menu_items(id) on delete cascade,
  name               text not null,
  price_cents        integer not null check (price_cents >= 0),
  portion_multiplier numeric(6,3) not null default 1 check (portion_multiplier > 0),
  is_default         boolean not null default false,
  sort_order         integer not null default 0,
  unique (item_id, name)
);

create table public.item_images (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  item_id       uuid not null references public.menu_items(id) on delete cascade,
  storage_path  text not null,          -- path inside the 'menu-images' bucket: {restaurant_id}/{item_id}/{file}
  alt           text,
  is_primary    boolean not null default false,
  sort_order    integer not null default 0
);

-- Reusable option groups ("Wing Sauce", "Pick Your Cheese", "Dinner Side")
create table public.modifier_groups (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name          text not null,
  slug          text not null,
  description   text,
  min_select    integer not null default 0 check (min_select >= 0),
  max_select    integer check (max_select is null or max_select >= min_select), -- null = unlimited
  sort_order    integer not null default 0,
  unique (restaurant_id, slug)
);

create table public.modifier_options (
  id                uuid primary key default gen_random_uuid(),
  restaurant_id     uuid not null references public.restaurants(id) on delete cascade,
  group_id          uuid not null references public.modifier_groups(id) on delete cascade,
  name              text not null,
  price_delta_cents integer not null default 0,
  is_default        boolean not null default false,
  is_active         boolean not null default true,
  sort_order        integer not null default 0,
  -- For combo pickers (Sample Platter): picking this option pulls the linked item's recipe
  -- at linked_portion size for inventory purposes.
  linked_item_id    uuid references public.menu_items(id) on delete set null,
  linked_portion    numeric(6,3) not null default 1,
  unique (group_id, name)
);

create table public.item_modifier_groups (
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  item_id       uuid not null references public.menu_items(id) on delete cascade,
  group_id      uuid not null references public.modifier_groups(id) on delete cascade,
  sort_order    integer not null default 0,
  min_override  integer,
  max_override  integer,
  primary key (item_id, group_id)
);

-- ─────────────────────────────────────────────────────────────
-- Ingredients, recipes, inventory
-- ─────────────────────────────────────────────────────────────
create table public.ingredients (
  id                  uuid primary key default gen_random_uuid(),
  restaurant_id       uuid not null references public.restaurants(id) on delete cascade,
  name                text not null,
  unit                text not null check (unit in ('oz','fl_oz','lb','each','slice','portion','cup')),
  category            text,                     -- protein, dairy, produce, bread, sauce, frozen, dry...
  cost_per_unit_cents numeric(10,3),
  reorder_point       numeric(12,3),            -- alert when stock falls to/below this
  par_level           numeric(12,3),            -- target stock after a delivery
  is_tracked          boolean not null default true,
  is_allergen         text[] not null default '{}',  -- e.g. {dairy,gluten}; exposed on public API
  created_at          timestamptz not null default now(),
  unique (restaurant_id, name)
);

-- What one serving of an item uses.
-- variant_id null  → applies to every variant, scaled by variant.portion_multiplier when scales_with_variant
-- variant_id set   → applies only to that variant, unscaled
create table public.recipe_lines (
  id                  uuid primary key default gen_random_uuid(),
  restaurant_id       uuid not null references public.restaurants(id) on delete cascade,
  item_id             uuid not null references public.menu_items(id) on delete cascade,
  variant_id          uuid references public.item_variants(id) on delete cascade,
  ingredient_id       uuid not null references public.ingredients(id) on delete restrict,
  quantity            numeric(10,3) not null,
  scales_with_variant boolean not null default true,
  is_optional         boolean not null default false,   -- garnish etc.; doesn't 86 the item when out
  needs_review        boolean not null default true     -- seeded estimates; kitchen should confirm
);
create index on public.recipe_lines (item_id);

-- What choosing an option adds (+) or removes (−), per base serving.
-- only_variant_name null → scaled by the ordered variant's portion_multiplier (toppings on a 10" vs 16")
-- only_variant_name set  → applies only when the ordered variant has that name, unscaled
--                          (e.g. Crust option: '16"' uses a 16" dough ball, '10"' uses a 10" ball)
create table public.modifier_option_ingredients (
  id                uuid primary key default gen_random_uuid(),
  restaurant_id     uuid not null references public.restaurants(id) on delete cascade,
  option_id         uuid not null references public.modifier_options(id) on delete cascade,
  ingredient_id     uuid not null references public.ingredients(id) on delete restrict,
  quantity          numeric(10,3) not null,
  only_variant_name text,
  needs_review  boolean not null default true
);

-- Append-only ledger. Stock on hand = sum(quantity_delta).
create table public.inventory_transactions (
  id             bigint generated always as identity primary key,
  restaurant_id  uuid not null references public.restaurants(id) on delete cascade,
  ingredient_id  uuid not null references public.ingredients(id) on delete cascade,
  quantity_delta numeric(12,3) not null,
  reason         text not null check (reason in ('receive','order','order_cancel','waste','count','adjust')),
  order_id       uuid,
  note           text,
  created_by     uuid,
  created_at     timestamptz not null default now()
);
create index on public.inventory_transactions (ingredient_id);
create index on public.inventory_transactions (order_id);

create view public.ingredient_stock with (security_invoker = true) as
select i.id as ingredient_id, i.restaurant_id, i.name, i.unit, i.category,
       coalesce(sum(t.quantity_delta), 0)::numeric(12,3) as on_hand,
       i.reorder_point, i.par_level,
       (i.reorder_point is not null and coalesce(sum(t.quantity_delta),0) <= i.reorder_point) as needs_reorder,
       greatest(coalesce(i.par_level,0) - coalesce(sum(t.quantity_delta),0), 0)::numeric(12,3) as order_qty_to_par
from public.ingredients i
left join public.inventory_transactions t on t.ingredient_id = i.id
group by i.id;

-- Item is 86'd when any tracked, non-optional base ingredient is at/below zero.
create view public.item_stock_status with (security_invoker = true) as
select m.id as item_id, m.restaurant_id,
       coalesce(bool_and(s.on_hand > 0) filter (where i.is_tracked and not r.is_optional), true) as in_stock,
       array_agg(distinct i.name) filter (where i.is_tracked and not r.is_optional and s.on_hand <= 0) as out_ingredients
from public.menu_items m
left join public.recipe_lines r on r.item_id = m.id and r.variant_id is null
left join public.ingredients i on i.id = r.ingredient_id
left join public.ingredient_stock s on s.ingredient_id = i.id
group by m.id;

-- ─────────────────────────────────────────────────────────────
-- Orders (prices snapshotted at order time)
-- ─────────────────────────────────────────────────────────────
create table public.orders (
  id                        uuid primary key default gen_random_uuid(),
  restaurant_id             uuid not null references public.restaurants(id) on delete restrict,
  order_number              integer not null,
  status                    text not null default 'pending'
                            check (status in ('pending','paid','in_kitchen','ready','completed','cancelled','refunded')),
  channel                   text not null default 'online' check (channel in ('online','table','counter','catering')),
  location_code             text,          -- QR/NFC table code
  customer_name             text,
  customer_phone            text,
  customer_email            text,
  notes                     text,
  subtotal_cents            integer not null default 0,
  tax_cents                 integer not null default 0,
  tip_cents                 integer not null default 0,
  total_cents               integer not null default 0,
  stripe_payment_intent_id  text unique,
  inventory_deducted_at     timestamptz,
  created_at                timestamptz not null default now(),
  paid_at                   timestamptz,
  ready_at                  timestamptz,
  completed_at              timestamptz,
  unique (restaurant_id, order_number)
);
create index on public.orders (restaurant_id, status, created_at desc);

create table public.order_items (
  id                    uuid primary key default gen_random_uuid(),
  restaurant_id         uuid not null references public.restaurants(id) on delete restrict,
  order_id              uuid not null references public.orders(id) on delete cascade,
  item_id               uuid references public.menu_items(id) on delete set null,
  variant_id            uuid references public.item_variants(id) on delete set null,
  item_name             text not null,
  variant_name          text,
  unit_price_cents      integer not null,   -- item/variant price + modifier deltas
  quantity              integer not null check (quantity > 0),
  line_total_cents      integer not null,
  special_instructions  text
);
create index on public.order_items (order_id);

create table public.order_item_modifiers (
  id                uuid primary key default gen_random_uuid(),
  restaurant_id     uuid not null references public.restaurants(id) on delete restrict,
  order_item_id     uuid not null references public.order_items(id) on delete cascade,
  option_id         uuid references public.modifier_options(id) on delete set null,
  group_name        text not null,
  option_name       text not null,
  price_delta_cents integer not null default 0
);

-- ─────────────────────────────────────────────────────────────
-- Website integrations: webhooks fired when menu_version moves
-- ─────────────────────────────────────────────────────────────
create table public.webhooks (
  id                 uuid primary key default gen_random_uuid(),
  restaurant_id      uuid not null references public.restaurants(id) on delete cascade,
  url                text not null check (url ~ '^https://'),
  secret             text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  events             text[] not null default '{menu.updated}',
  is_active          boolean not null default true,
  last_sent_version  bigint not null default 0,
  last_status        integer,
  last_sent_at       timestamptz
);
