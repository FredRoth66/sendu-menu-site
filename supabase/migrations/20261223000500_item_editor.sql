-- sendu.menu — item editor (photos, "comes with" checklist, add-ons) + logo/themes in layout.
--
-- Modifier groups get a kind:
--   choice  : pick one/many (Pick your sauce, Size of side…)        → radio buttons / checkboxes
--   removal : what the item comes with; customer unchecks to remove → checkboxes, checked by default.
--             Options are stored as "No Lettuce" so tickets read right; the UI shows "Lettuce".
--   addon   : paid extras (Bacon +$2)                                → checkboxes
-- The builder edits removal + addon lists per item (draft: comes_with[], add_ons[{name,price_cents}]).
-- Publish only rebuilds them when they actually changed, so seeded groups (and their inventory links) stay put.

alter table public.modifier_groups
  add column if not exists kind text not null default 'choice' check (kind in ('choice','removal','addon')),
  add column if not exists builder_item_id uuid references public.menu_items(id) on delete cascade;

-- classify existing groups
update public.modifier_groups g set kind = 'removal'
 where kind = 'choice' and exists (select 1 from modifier_options o where o.group_id = g.id)
   and not exists (select 1 from modifier_options o where o.group_id = g.id and o.name !~* '^(no|hold)\s');
update public.modifier_groups set kind = 'addon'
 where kind = 'choice' and (slug ~* 'add-?ons?' or name ~* '^add-?ons?$');

create or replace function public.public_item_json(m public.menu_items, p_tz text, p_auto_86 boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', m.id,
    'slug', m.slug,
    'name', m.name,
    'description', m.description,
    'type', m.item_type,
    'price_cents', m.price_cents,
    'price_unit', m.price_unit,
    'price_display', case
        when (select count(*) from item_variants where item_id = m.id) = 1
          then public.money((select price_cents from item_variants where item_id = m.id))
        when exists (select 1 from item_variants where item_id = m.id)
          then 'From ' || public.money((select min(price_cents) from item_variants where item_id = m.id))
        when m.price_cents is null then null
        else public.money(m.price_cents) || coalesce(' ' || m.price_unit, '') end,
    'tags', to_jsonb(m.tags),
    'orderable', m.is_orderable and (m.price_cents is not null or exists (select 1 from item_variants where item_id = m.id)),
    'available_now', public.item_available_now(m, p_tz),
    'availability', jsonb_strip_nulls(jsonb_build_object(
        'days', to_jsonb(m.available_days), 'from', m.available_from, 'until', m.available_until)),
    'in_stock', not p_auto_86 or coalesce((select in_stock from item_stock_status where item_id = m.id), true),
    'images', coalesce((select jsonb_agg(jsonb_build_object(
                   'url', public.image_url(i.storage_path), 'alt', coalesce(i.alt, m.name), 'primary', i.is_primary)
                   order by i.is_primary desc, i.sort_order)
                 from item_images i where i.item_id = m.id), '[]'::jsonb),
    'variants', coalesce((select jsonb_agg(jsonb_build_object(
                   'id', v.id, 'name', v.name, 'price_cents', v.price_cents,
                   'price_display', public.money(v.price_cents), 'default', v.is_default) order by v.sort_order)
                 from item_variants v where v.item_id = m.id), '[]'::jsonb),
    'modifier_groups', coalesce((select jsonb_agg(jsonb_build_object(
                   'id', g.id, 'slug', g.slug, 'name', g.name, 'description', g.description, 'kind', g.kind,
                   'min', coalesce(img.min_override, g.min_select),
                   'max', coalesce(img.max_override, g.max_select),
                   'options', (select coalesce(jsonb_agg(jsonb_build_object(
                                  'id', o.id, 'name', o.name, 'price_delta_cents', o.price_delta_cents,
                                  'price_display', case when o.price_delta_cents > 0 then '+' || public.money(o.price_delta_cents) end,
                                  'default', o.is_default,
                                  'allergens', coalesce((select jsonb_agg(distinct a)
                                       from modifier_option_ingredients moi join ingredients ing on ing.id = moi.ingredient_id,
                                            unnest(ing.is_allergen) a
                                      where moi.option_id = o.id and moi.quantity > 0), '[]'::jsonb)
                                  ) order by o.sort_order), '[]'::jsonb)
                               from modifier_options o where o.group_id = g.id and o.is_active))
                   order by img.sort_order)
                 from item_modifier_groups img join modifier_groups g on g.id = img.group_id
                where img.item_id = m.id), '[]'::jsonb),
    'ingredients', coalesce((select jsonb_agg(distinct ing.name)
                 from recipe_lines r join ingredients ing on ing.id = r.ingredient_id
                where r.item_id = m.id and r.variant_id is null), '[]'::jsonb),
    'allergens', coalesce((select jsonb_agg(distinct a)
                 from recipe_lines r join ingredients ing on ing.id = r.ingredient_id,
                      unnest(ing.is_allergen) a
                where r.item_id = m.id), '[]'::jsonb),
    'updated_at', m.updated_at
  )
$$;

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
            'comes_with', coalesce((select jsonb_agg(regexp_replace(o.name, '^(no|hold)\s+', '', 'i') order by img.sort_order, o.sort_order)
                          from item_modifier_groups img join modifier_groups g on g.id = img.group_id and g.kind = 'removal'
                          join modifier_options o on o.group_id = g.id and o.is_active
                         where img.item_id = m.id), '[]'::jsonb),
            'add_ons', coalesce((select jsonb_agg(jsonb_build_object('name', o.name, 'price_cents', o.price_delta_cents)
                               order by img.sort_order, o.sort_order)
                          from item_modifier_groups img join modifier_groups g on g.id = img.group_id and g.kind = 'addon'
                          join modifier_options o on o.group_id = g.id and o.is_active
                         where img.item_id = m.id), '[]'::jsonb),
            'options', coalesce((select jsonb_agg(jsonb_build_object(
                            'name', g.name, 'min', coalesce(img.min_override, g.min_select),
                            'choices', (select coalesce(jsonb_agg(jsonb_build_object('name', o.name, 'price_delta_cents', o.price_delta_cents)
                                          order by o.sort_order), '[]'::jsonb)
                                          from modifier_options o where o.group_id = g.id and o.is_active))
                            order by img.sort_order)
                          from item_modifier_groups img join modifier_groups g on g.id = img.group_id and g.kind = 'choice'
                         where img.item_id = m.id), '[]'::jsonb),
            'images', coalesce((select jsonb_agg(public.image_url(i.storage_path) order by i.is_primary desc, i.sort_order)
                          from item_images i where i.item_id = m.id), '[]'::jsonb))
            order by m.sort_order, m.name)
          from menu_items m where m.category_id = c.id), '[]'::jsonb))
        order by c.sort_order)
      from categories c where c.restaurant_id = r.id), '[]'::jsonb))
  from restaurants r where r.id = p_restaurant
$$;

-- Rebuild an item's builder-managed group of one kind when the draft's list differs from what's attached.
create or replace function public._builder_sync_group(p_restaurant uuid, p_item uuid, p_kind text, p_desired jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare cur jsonb; g_id uuid; opt jsonb; n int := 0; o_id uuid; ing record;
begin
  -- what's attached now, as [{name, price_cents}] in order
  select coalesce(jsonb_agg(jsonb_build_object('name', o.name, 'price_cents', o.price_delta_cents) order by img.sort_order, o.sort_order), '[]'::jsonb)
    into cur
    from item_modifier_groups img join modifier_groups g on g.id = img.group_id and g.kind = p_kind
    join modifier_options o on o.group_id = g.id and o.is_active
   where img.item_id = p_item;
  if cur = p_desired then return; end if;

  -- detach every group of this kind from the item (shared groups stay intact for other items)
  delete from item_modifier_groups img using modifier_groups g
   where img.item_id = p_item and g.id = img.group_id and g.kind = p_kind;
  if jsonb_array_length(p_desired) = 0 then
    update modifier_options set is_active = false
     where group_id in (select id from modifier_groups where builder_item_id = p_item and kind = p_kind);
    return;
  end if;

  select id into g_id from modifier_groups where builder_item_id = p_item and kind = p_kind;
  if g_id is null then
    insert into modifier_groups (restaurant_id, name, slug, min_select, max_select, sort_order, kind, builder_item_id)
    values (p_restaurant, case p_kind when 'removal' then 'Comes with' else 'Add-ons' end,
            'b-' || p_item::text || '-' || p_kind, 0, null, case p_kind when 'removal' then 90 else 91 end, p_kind, p_item)
    returning id into g_id;
  end if;
  -- old options with order history can't be deleted; just switch them off
  update modifier_options set is_active = false where group_id = g_id;
  for opt in select * from jsonb_array_elements(p_desired) loop
    n := n + 1;
    insert into modifier_options (restaurant_id, group_id, name, price_delta_cents, sort_order, is_active)
    values (p_restaurant, g_id, opt->>'name', coalesce((opt->>'price_cents')::int, 0), n, true)
    on conflict (group_id, name) do update set price_delta_cents = excluded.price_delta_cents,
                                               sort_order = excluded.sort_order, is_active = true
    returning id into o_id;
    -- removal of a tracked ingredient in this item's recipe: put it back in stock
    if p_kind = 'removal' and not exists (select 1 from modifier_option_ingredients where option_id = o_id) then
      select r.ingredient_id, r.quantity into ing
        from recipe_lines r join ingredients i on i.id = r.ingredient_id
       where r.item_id = p_item and r.variant_id is null
         and lower(i.name) = lower(regexp_replace(opt->>'name', '^(no|hold)\s+', '', 'i'))
       limit 1;
      if ing.ingredient_id is not null then
        insert into modifier_option_ingredients (restaurant_id, option_id, ingredient_id, quantity)
        values (p_restaurant, o_id, ing.ingredient_id, -ing.quantity);
      end if;
    end if;
  end loop;
  insert into item_modifier_groups (restaurant_id, item_id, group_id, sort_order)
  values (p_restaurant, p_item, g_id, case p_kind when 'removal' then 90 else 91 end)
  on conflict (item_id, group_id) do nothing;
end $$;

create or replace function public._builder_sync_item_options(p_restaurant uuid, p_item uuid, it jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if jsonb_typeof(it->'comes_with') = 'array' then
    perform public._builder_sync_group(p_restaurant, p_item, 'removal',
      coalesce((select jsonb_agg(jsonb_build_object('name', 'No ' || trim(x), 'price_cents', 0) order by o)
                  from jsonb_array_elements_text(it->'comes_with') with ordinality t(x, o) where trim(x) <> ''), '[]'::jsonb));
  end if;
  if jsonb_typeof(it->'add_ons') = 'array' then
    perform public._builder_sync_group(p_restaurant, p_item, 'addon',
      coalesce((select jsonb_agg(jsonb_build_object('name', trim(a->>'name'), 'price_cents', coalesce((a->>'price_cents')::int, 0)) order by o)
                  from jsonb_array_elements(it->'add_ons') with ordinality t(a, o) where trim(coalesce(a->>'name', '')) <> ''), '[]'::jsonb));
  end if;
end $$;

-- Photos: draft keeps public URLs; images in our bucket are stored by path, anything else by full URL.
create or replace function public._builder_sync_item_images(p_restaurant uuid, p_item uuid, it jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare base text := (select value from app_config where key = 'storage_public_base') || '/menu-images/';
        paths text[]; p text; n int := 0;
begin
  if jsonb_typeof(it->'images') <> 'array' then return; end if;
  paths := array(select case when u like base || '%' then substr(u, length(base) + 1) else u end
                   from jsonb_array_elements_text(it->'images') u);
  delete from item_images where item_id = p_item and not (storage_path = any (paths));
  foreach p in array paths loop
    n := n + 1;
    if exists (select 1 from item_images where item_id = p_item and storage_path = p) then
      update item_images set sort_order = n, is_primary = (n = 1) where item_id = p_item and storage_path = p;
    else
      insert into item_images (restaurant_id, item_id, storage_path, is_primary, sort_order)
      values (p_restaurant, p_item, p, n = 1, n);
    end if;
  end loop;
end $$;

create or replace function public.publish_menu_draft(p_restaurant uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d menu_drafts; cat jsonb; it jsonb; va jsonb;
  c_id uuid; m_id uuid; v_id uuid; c_sort int := 0; m_sort int; v_sort int;
  keep_cats uuid[] := '{}'; keep_items uuid[] := '{}'; keep_vars uuid[]; v_slug text; n int; ver bigint;
begin
  if not (public.can_edit_menu(p_restaurant) or public.is_backend()) then raise exception 'not allowed' using errcode = '42501'; end if;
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
      -- builder-managed choices (comes-with checklist, add-ons) and photos
      perform public._builder_sync_item_options(p_restaurant, m_id, it);
      perform public._builder_sync_item_images(p_restaurant, m_id, it);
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


revoke execute on function public._builder_sync_group(uuid, uuid, text, jsonb) from public, anon, authenticated;
revoke execute on function public._builder_sync_item_options(uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public._builder_sync_item_images(uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.export_menu_doc(uuid) from public, anon, authenticated;
revoke execute on function public.public_item_json(public.menu_items, text, boolean) from public, anon, authenticated;
