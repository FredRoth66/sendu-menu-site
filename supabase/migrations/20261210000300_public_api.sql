-- sendu.menu — public read API
-- Websites (ontherox.bar, etc.) get the full menu as one JSON document, either through the
-- Next.js routes (/api/v1/...) or directly via Supabase RPC with the publishable key:
--   POST {SUPABASE_URL}/rest/v1/rpc/get_public_menu   {"p_slug":"on-the-rox"}
-- Only published restaurants are returned. Costs, internal notes and stock counts never leave the DB.

create or replace function public.money(p_cents int) returns text
language sql immutable as $$
  select case when p_cents is null then null
              when p_cents % 100 = 0 then '$' || (p_cents / 100)::text
              else '$' || to_char(p_cents / 100.0, 'FM999990.00') end
$$;

create or replace function public.image_url(p_path text) returns text
language sql stable security definer set search_path = public as $$
  select case when p_path ~ '^https?://' then p_path
              else (select value from app_config where key = 'storage_public_base') || '/menu-images/' || p_path end
$$;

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
                   'id', g.id, 'slug', g.slug, 'name', g.name, 'description', g.description,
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

create or replace function public.get_public_menu(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'restaurant', jsonb_build_object(
        'slug', r.slug, 'name', r.name, 'tagline', r.tagline, 'timezone', r.timezone,
        'phone', r.phone, 'address', r.address, 'ordering_enabled', r.ordering_enabled),
    'menu_version', r.menu_version,
    'updated_at', r.menu_updated_at,
    'generated_at', now(),
    'categories', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', c.id, 'slug', c.slug, 'name', c.name, 'description', c.description,
                 'items', coalesce((select jsonb_agg(public.public_item_json(m, r.timezone, r.auto_86) order by m.sort_order, m.name)
                                      from menu_items m where m.category_id = c.id and m.is_active), '[]'::jsonb))
               order by c.sort_order)
          from categories c where c.restaurant_id = r.id and c.is_active), '[]'::jsonb)
  )
  from restaurants r
  where r.slug = p_slug and r.is_published
$$;

create or replace function public.get_public_item(p_slug text, p_item_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.public_item_json(m, r.timezone, r.auto_86)
           || jsonb_build_object('category', jsonb_build_object('slug', c.slug, 'name', c.name))
    from restaurants r
    join menu_items m on m.restaurant_id = r.id and m.slug = p_item_slug and m.is_active
    left join categories c on c.id = m.category_id
   where r.slug = p_slug and r.is_published
$$;

-- Matches name, description, tags, ingredient names, category ("jalapeno", "pizza", "chicken")
create or replace function public.search_public_menu(p_slug text, p_q text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.public_item_json(m, r.timezone, r.auto_86) order by m.name), '[]'::jsonb)
    from restaurants r
    join menu_items m on m.restaurant_id = r.id and m.is_active
    left join categories c on c.id = m.category_id
   where r.slug = p_slug and r.is_published and length(trim(p_q)) > 0
     and (m.name ilike '%' || p_q || '%'
          or m.description ilike '%' || p_q || '%'
          or c.name ilike '%' || p_q || '%'
          or exists (select 1 from unnest(m.tags) t where t ilike '%' || p_q || '%')
          or exists (select 1 from recipe_lines rl join ingredients i on i.id = rl.ingredient_id
                      where rl.item_id = m.id and i.name ilike '%' || p_q || '%'))
$$;

-- Lightweight check so websites can poll cheaply and only refetch when the menu changed
create or replace function public.get_menu_version(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('menu_version', menu_version, 'updated_at', menu_updated_at)
    from restaurants where slug = p_slug and is_published
$$;

grant execute on function public.get_public_menu(text), public.get_public_item(text, text),
                          public.search_public_menu(text, text), public.get_menu_version(text)
  to anon, authenticated;
