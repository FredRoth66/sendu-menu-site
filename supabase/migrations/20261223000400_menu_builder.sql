-- sendu.menu — menu builder: draft → preview → publish, layouts, self-serve signup (free tier).
--
-- The owner edits a DRAFT document (JSON). Customers keep seeing the live menu until Publish.
-- Publish applies the draft to the live tables, bumps menu_version (cache + website webhooks),
-- and stores a snapshot so any earlier publish can be restored into the draft.
--
-- v1 builder edits: sections (name, order, description, show/hide, kitchen/bar), items (name, description,
-- price, sizes, section, order, show/hide, orderable, days, tags), and the layout (theme, hero banners by day,
-- filter chips, print settings). Options/modifiers and recipes are shown read-only and keep using import_menu.

-- Fix: these returned NULL (not false) for non-members, and `if not can_edit_menu(x)` treats NULL as
-- "don't raise", so permission checks in functions let strangers through. RLS was unaffected.
create or replace function public.can_read(p_restaurant uuid) returns boolean
language sql stable set search_path = public as $$
  select coalesce(public.is_platform_admin() or public.member_role(p_restaurant) is not null, false)
$$;
create or replace function public.can_edit_menu(p_restaurant uuid) returns boolean
language sql stable set search_path = public as $$
  select coalesce(public.is_platform_admin() or public.member_role(p_restaurant) in ('owner','manager'), false)
$$;

alter table public.restaurants
  add column if not exists layout jsonb not null default '{}'::jsonb;

create table public.menu_drafts (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  doc           jsonb not null,
  base_version  bigint not null,            -- live menu_version the draft started from
  updated_at    timestamptz not null default now(),
  updated_by    uuid references auth.users(id) on delete set null
);

create table public.menu_publishes (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  menu_version  bigint not null,
  doc           jsonb not null,
  note          text,
  published_at  timestamptz not null default now(),
  published_by  uuid references auth.users(id) on delete set null
);
create index on public.menu_publishes (restaurant_id, published_at desc);

alter table public.menu_drafts enable row level security;
alter table public.menu_publishes enable row level security;
create policy menu_drafts_read on public.menu_drafts for select to authenticated using (public.can_edit_menu(restaurant_id));
create policy menu_publishes_read on public.menu_publishes for select to authenticated using (public.can_edit_menu(restaurant_id));

create or replace function public._slugify(p text) returns text
language sql immutable set search_path = public as $$
  select coalesce(nullif(trim(both '-' from regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]+', '-', 'g')), ''), 'item')
$$;

-- ─────────────────────────────────────────────────────────────
-- Live menu → draft document
-- ─────────────────────────────────────────────────────────────
create or replace function public.export_menu_doc(p_restaurant uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'restaurant', jsonb_build_object('name', r.name, 'tagline', r.tagline, 'phone', r.phone, 'address', r.address,
                                     'slug', r.slug, 'timezone', r.timezone),
    'layout', r.layout,
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'slug', c.slug, 'description', c.description,
        'is_active', c.is_active, 'station', c.station,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', m.id, 'name', m.name, 'slug', m.slug, 'description', m.description,
            'price_cents', m.price_cents, 'price_unit', m.price_unit, 'item_type', m.item_type,
            'is_active', m.is_active, 'is_orderable', m.is_orderable,
            'available_days', to_jsonb(m.available_days), 'tags', to_jsonb(m.tags),
            'variants', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name,
                            'price_cents', v.price_cents, 'is_default', v.is_default) order by v.sort_order)
                          from item_variants v where v.item_id = m.id), '[]'::jsonb),
            -- read-only in v1 (shown in preview/print)
            'options', coalesce((select jsonb_agg(jsonb_build_object(
                            'name', g.name, 'min', coalesce(img.min_override, g.min_select),
                            'choices', (select coalesce(jsonb_agg(jsonb_build_object('name', o.name, 'price_delta_cents', o.price_delta_cents)
                                          order by o.sort_order), '[]'::jsonb)
                                          from modifier_options o where o.group_id = g.id and o.is_active))
                            order by img.sort_order)
                          from item_modifier_groups img join modifier_groups g on g.id = img.group_id
                         where img.item_id = m.id), '[]'::jsonb),
            'images', coalesce((select jsonb_agg(public.image_url(i.storage_path) order by i.is_primary desc, i.sort_order)
                          from item_images i where i.item_id = m.id), '[]'::jsonb))
            order by m.sort_order, m.name)
          from menu_items m where m.category_id = c.id), '[]'::jsonb))
        order by c.sort_order)
      from categories c where c.restaurant_id = r.id), '[]'::jsonb))
  from restaurants r where r.id = p_restaurant
$$;

-- The draft (or a fresh one from the live menu), plus whether live changed since the draft started.
create or replace function public.get_menu_draft(p_restaurant uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d menu_drafts; r restaurants;
begin
  if not public.can_edit_menu(p_restaurant) then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into r from restaurants where id = p_restaurant;
  select * into d from menu_drafts where restaurant_id = p_restaurant;
  return jsonb_build_object(
    'restaurant_id', r.id, 'slug', r.slug, 'plan', r.plan, 'is_published', r.is_published,
    'live_version', r.menu_version,
    'has_draft', d.restaurant_id is not null,
    'stale', d.restaurant_id is not null and d.base_version <> r.menu_version,
    'updated_at', d.updated_at,
    'doc', coalesce(d.doc, public.export_menu_doc(p_restaurant)));
end $$;

create or replace function public.save_menu_draft(p_restaurant uuid, p_doc jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if not public.can_edit_menu(p_restaurant) then raise exception 'not allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p_doc->'categories') <> 'array' then raise exception 'draft needs a categories array' using errcode = 'P0001'; end if;
  select menu_version into v from restaurants where id = p_restaurant;
  insert into menu_drafts (restaurant_id, doc, base_version, updated_at, updated_by)
  values (p_restaurant, p_doc, v, now(), auth.uid())
  on conflict (restaurant_id) do update set doc = excluded.doc, updated_at = now(), updated_by = auth.uid();
  return jsonb_build_object('ok', true, 'saved_at', now());
end $$;

create or replace function public.discard_menu_draft(p_restaurant uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_menu(p_restaurant) then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from menu_drafts where restaurant_id = p_restaurant;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Publish: apply the draft to the live menu
-- ─────────────────────────────────────────────────────────────
create or replace function public.publish_menu_draft(p_restaurant uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d menu_drafts; cat jsonb; it jsonb; va jsonb;
  c_id uuid; m_id uuid; v_id uuid; c_sort int := 0; m_sort int; v_sort int;
  keep_cats uuid[] := '{}'; keep_items uuid[] := '{}'; keep_vars uuid[]; v_slug text; n int; ver bigint;
begin
  if not public.can_edit_menu(p_restaurant) then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into d from menu_drafts where restaurant_id = p_restaurant for update;
  if d.restaurant_id is null then raise exception 'nothing to publish' using errcode = 'P0001'; end if;

  update restaurants set layout = coalesce(d.doc->'layout', layout),
                         name = coalesce(nullif(trim(d.doc->'restaurant'->>'name'), ''), name),
                         tagline = coalesce(d.doc->'restaurant'->>'tagline', tagline)
   where id = p_restaurant;

  for cat in select * from jsonb_array_elements(d.doc->'categories') loop
    c_sort := c_sort + 10;
    c_id := nullif(cat->>'id', '')::uuid;
    if c_id is not null and exists (select 1 from categories where id = c_id and restaurant_id = p_restaurant) then
      update categories set name = cat->>'name', description = nullif(cat->>'description', ''), sort_order = c_sort,
                            is_active = coalesce((cat->>'is_active')::boolean, true),
                            station = coalesce(cat->>'station', 'kitchen')
       where id = c_id;
    else
      v_slug := public._slugify(cat->>'name'); n := 1;
      while exists (select 1 from categories where restaurant_id = p_restaurant and categories.slug = v_slug) loop
        n := n + 1; v_slug := public._slugify(cat->>'name') || '-' || n;
      end loop;
      insert into categories (id, restaurant_id, name, slug, description, sort_order, is_active, station)
      values (coalesce(c_id, gen_random_uuid()), p_restaurant, cat->>'name', v_slug, nullif(cat->>'description', ''), c_sort,
              coalesce((cat->>'is_active')::boolean, true), coalesce(cat->>'station', 'kitchen'))
      returning id into c_id;
    end if;
    keep_cats := keep_cats || c_id;

    m_sort := 0;
    for it in select * from jsonb_array_elements(coalesce(cat->'items', '[]'::jsonb)) loop
      m_sort := m_sort + 10;
      m_id := nullif(it->>'id', '')::uuid;
      if m_id is not null and exists (select 1 from menu_items where id = m_id and restaurant_id = p_restaurant) then
        update menu_items set
          category_id = c_id, name = it->>'name', description = nullif(it->>'description', ''),
          price_cents = nullif(it->>'price_cents', '')::int, price_unit = nullif(it->>'price_unit', ''),
          item_type = coalesce(it->>'item_type', item_type),
          is_active = coalesce((it->>'is_active')::boolean, true),
          is_orderable = coalesce((it->>'is_orderable')::boolean, true),
          available_days = case when jsonb_typeof(it->'available_days') = 'array' and jsonb_array_length(it->'available_days') > 0
                                then array(select jsonb_array_elements_text(it->'available_days')::smallint) end,
          tags = coalesce(array(select jsonb_array_elements_text(coalesce(it->'tags', '[]'::jsonb))), '{}'),
          sort_order = m_sort, updated_at = now()
         where id = m_id;
      else
        v_slug := public._slugify(it->>'name'); n := 1;
        while exists (select 1 from menu_items where restaurant_id = p_restaurant and menu_items.slug = v_slug) loop
          n := n + 1; v_slug := public._slugify(it->>'name') || '-' || n;
        end loop;
        insert into menu_items (id, restaurant_id, category_id, name, slug, description, price_cents, price_unit, item_type,
                                is_active, is_orderable, available_days, tags, sort_order)
        values (coalesce(m_id, gen_random_uuid()), p_restaurant, c_id, it->>'name', v_slug, nullif(it->>'description', ''),
                nullif(it->>'price_cents', '')::int, nullif(it->>'price_unit', ''), coalesce(it->>'item_type', 'standard'),
                coalesce((it->>'is_active')::boolean, true), coalesce((it->>'is_orderable')::boolean, true),
                case when jsonb_typeof(it->'available_days') = 'array' and jsonb_array_length(it->'available_days') > 0
                     then array(select jsonb_array_elements_text(it->'available_days')::smallint) end,
                coalesce(array(select jsonb_array_elements_text(coalesce(it->'tags', '[]'::jsonb))), '{}'), m_sort)
        returning id into m_id;
      end if;
      keep_items := keep_items || m_id;

      -- sizes / variants
      keep_vars := '{}'; v_sort := 0;
      for va in select * from jsonb_array_elements(coalesce(it->'variants', '[]'::jsonb)) loop
        v_sort := v_sort + 10;
        v_id := nullif(va->>'id', '')::uuid;
        if v_id is not null and exists (select 1 from item_variants where id = v_id and item_id = m_id) then
          update item_variants set name = va->>'name', price_cents = (va->>'price_cents')::int,
                                   is_default = coalesce((va->>'is_default')::boolean, false), sort_order = v_sort
           where id = v_id;
        else
          insert into item_variants (id, restaurant_id, item_id, name, price_cents, is_default, sort_order)
          values (coalesce(v_id, gen_random_uuid()), p_restaurant, m_id, va->>'name', (va->>'price_cents')::int,
                  coalesce((va->>'is_default')::boolean, false), v_sort)
          returning id into v_id;
        end if;
        keep_vars := keep_vars || v_id;
      end loop;
      delete from item_variants where item_id = m_id and not (id = any (keep_vars));
    end loop;
  end loop;

  -- anything no longer in the draft is hidden (never deleted: order history + recipes stay intact)
  update categories set is_active = false where restaurant_id = p_restaurant and not (id = any (keep_cats));
  update menu_items set is_active = false where restaurant_id = p_restaurant and not (id = any (keep_items));

  select menu_version into ver from restaurants where id = p_restaurant;
  insert into menu_publishes (restaurant_id, menu_version, doc, note, published_by)
  values (p_restaurant, ver, public.export_menu_doc(p_restaurant), nullif(trim(p_note), ''), auth.uid());
  delete from menu_drafts where restaurant_id = p_restaurant;
  return jsonb_build_object('ok', true, 'menu_version', ver);
end $$;

create or replace function public.menu_publish_history(p_restaurant uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'menu_version', menu_version, 'note', note,
                                               'published_at', published_at) order by published_at desc), '[]'::jsonb)
    from (select * from menu_publishes where restaurant_id = p_restaurant order by published_at desc limit 30) p
   where public.can_edit_menu(p_restaurant)
$$;

-- Load an earlier publish into the draft (owner reviews it, then publishes).
create or replace function public.restore_menu_publish(p_publish uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p menu_publishes;
begin
  select * into p from menu_publishes where id = p_publish;
  if p.id is null or not public.can_edit_menu(p.restaurant_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  perform public.save_menu_draft(p.restaurant_id, p.doc);
  return public.get_menu_draft(p.restaurant_id);
end $$;

-- ─────────────────────────────────────────────────────────────
-- Free tier: anyone with an account can start a restaurant (unpublished until they publish)
-- ─────────────────────────────────────────────────────────────
create or replace function public.create_restaurant(p_name text, p_slug text default null, p_city text default null,
                                                    p_state text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s text; n int := 1; rid uuid;
begin
  if uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'restaurant name is required' using errcode = 'P0001'; end if;
  if (select count(*) from restaurant_members where user_id = uid and role = 'owner') >= 5 then
    raise exception 'limit of 5 restaurants per account; contact sendu.menu' using errcode = 'P0001';
  end if;
  s := public._slugify(coalesce(nullif(trim(p_slug), ''), p_name));
  if s in ('api','builder','staff','kitchen','driver','start','print','admin','login','www','app') then s := s || '-menu'; end if;
  while exists (select 1 from restaurants where slug = s) loop
    n := n + 1; s := public._slugify(coalesce(nullif(trim(p_slug), ''), p_name)) || '-' || n;
  end loop;
  insert into restaurants (slug, name, address, is_published, ordering_enabled, plan, layout)
  values (s, trim(p_name), jsonb_strip_nulls(jsonb_build_object('city', nullif(trim(p_city), ''), 'state', nullif(trim(p_state), ''))),
          false, false, 'menu', jsonb_build_object('theme', 'classic'))
  returning id into rid;
  insert into restaurant_members (restaurant_id, user_id, role) values (rid, uid, 'owner');
  return jsonb_build_object('restaurant_id', rid, 'slug', s);
end $$;

-- Restaurants this account can build.
create or replace function public.my_restaurants() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'slug', r.slug, 'name', r.name, 'role', m.role,
                                               'plan', r.plan, 'is_published', r.is_published) order by r.name), '[]'::jsonb)
    from restaurant_members m join restaurants r on r.id = m.restaurant_id
   where m.user_id = auth.uid()
$$;

-- Go live (free tier): publish the draft and make the menu public.
create or replace function public.set_menu_public(p_restaurant uuid, p_public boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_menu(p_restaurant) then raise exception 'not allowed' using errcode = '42501'; end if;
  update restaurants set is_published = p_public where id = p_restaurant;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Public menu now carries the layout (theme, hero banners, filters)
-- ─────────────────────────────────────────────────────────────
create or replace function public.get_public_menu(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'restaurant', jsonb_build_object(
        'slug', r.slug, 'name', r.name, 'tagline', r.tagline, 'timezone', r.timezone,
        'phone', r.phone, 'address', r.address, 'ordering_enabled', r.ordering_enabled),
    'layout', r.layout,
    'menu_version', r.menu_version,
    'updated_at', r.menu_updated_at,
    'generated_at', now(),
    'categories', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', c.id, 'slug', c.slug, 'name', c.name, 'description', c.description, 'station', c.station,
                 'items', coalesce((select jsonb_agg(public.public_item_json(m, r.timezone, r.auto_86) order by m.sort_order, m.name)
                                      from menu_items m where m.category_id = c.id and m.is_active), '[]'::jsonb))
               order by c.sort_order)
          from categories c where c.restaurant_id = r.id and c.is_active), '[]'::jsonb)
  )
  from restaurants r
  where r.slug = p_slug and r.is_published
$$;

-- layout changes must refresh caches / website webhooks too
create or replace function public.bump_menu_version_on_layout() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.layout is distinct from old.layout or new.name is distinct from old.name or new.tagline is distinct from old.tagline then
    new.menu_version := old.menu_version + 1;
    new.menu_updated_at := now();
  end if;
  return new;
end $$;
create trigger restaurants_layout_version before update on public.restaurants
  for each row execute function public.bump_menu_version_on_layout();

-- ─────────────────────────────────────────────────────────────
-- Grants
-- ─────────────────────────────────────────────────────────────
revoke execute on function public.export_menu_doc(uuid) from public, anon, authenticated;
revoke execute on function public.bump_menu_version_on_layout() from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['public.get_menu_draft(uuid)', 'public.save_menu_draft(uuid,jsonb)', 'public.discard_menu_draft(uuid)',
    'public.publish_menu_draft(uuid,text)', 'public.menu_publish_history(uuid)', 'public.restore_menu_publish(uuid)',
    'public.create_restaurant(text,text,text,text)', 'public.my_restaurants()', 'public.set_menu_public(uuid,boolean)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
