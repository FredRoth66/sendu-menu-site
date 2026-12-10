-- sendu.menu — bulk import a restaurant menu from JSON
-- Used for onboarding (seed/on-the-rox.json) and by the menu builder's "Import JSON" action.
-- p_replace = true wipes the restaurant's menu (categories, items, modifier groups, recipes)
-- but KEEPS ingredients (upserted by name) so inventory history survives a re-import.
--
-- Shape (see seed/on-the-rox.json for a full example):
-- { "restaurant": {slug,name,tagline,phone,timezone,address},
--   "ingredients": [{name,unit,category,allergens[],reorder_point,par_level,tracked}],
--   "categories": [{slug,name,description,
--       "items": [{slug,name,description,price,price_unit,type,orderable,days[],from,until,tags[],notes,
--                  "variants":[{name,price,multiplier,default,recipe:[[ingredient,qty],...]}],
--                  "recipe":[[ingredient,qty,{"optional":true,"scale":false}],...],
--                  "modifiers":[group_slug,...]}]}],
--   "modifier_groups": [{slug,name,description,min,max,
--       "options":[{name,price,default,linked_item,linked_portion,
--                   "ingredients":[[ingredient,qty,{"variant":"16\""}],...]}]}] }
-- Prices are in cents.

create or replace function public.import_menu(p_data jsonb, p_replace boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  rd jsonb := p_data->'restaurant';
  rid uuid;
  x jsonb; c jsonb; it jsonb; v jsonb; rl jsonb; g jsonb; o jsonb; oi jsonb;
  cat_id uuid; item_id uuid; var_id uuid; grp_id uuid; opt_id uuid;
  csort int := 0; isort int; vsort int; gsort int := 0; osort int; msort int;
  n_items int := 0; n_ing int := 0; n_groups int := 0;
begin
  if not (public.is_platform_admin() or current_user in ('postgres','service_role')) then
    raise exception 'import_menu: platform admin only';
  end if;

  insert into restaurants (slug, name, tagline, phone, timezone, address)
  values (rd->>'slug', rd->>'name', rd->>'tagline', rd->>'phone',
          coalesce(rd->>'timezone','America/Indianapolis'), coalesce(rd->'address','{}'::jsonb))
  on conflict (slug) do update set name = excluded.name, tagline = excluded.tagline,
       phone = excluded.phone, timezone = excluded.timezone, address = excluded.address
  returning id into rid;

  if exists (select 1 from menu_items where restaurant_id = rid) then
    if not p_replace then
      raise exception 'import_menu: % already has a menu (pass p_replace => true to overwrite)', rd->>'slug';
    end if;
    delete from item_modifier_groups where restaurant_id = rid;
    delete from modifier_groups where restaurant_id = rid;
    delete from menu_items where restaurant_id = rid;
    delete from categories where restaurant_id = rid;
  end if;

  -- ingredients (upsert by name)
  for x in select * from jsonb_array_elements(coalesce(p_data->'ingredients','[]')) loop
    insert into ingredients (restaurant_id, name, unit, category, is_allergen, reorder_point, par_level, is_tracked, cost_per_unit_cents)
    values (rid, x->>'name', x->>'unit', x->>'category',
            coalesce(array(select jsonb_array_elements_text(x->'allergens')), '{}'),
            (x->>'reorder_point')::numeric, (x->>'par_level')::numeric,
            coalesce((x->>'tracked')::boolean, true), (x->>'cost_cents')::numeric)
    on conflict (restaurant_id, name) do update
      set unit = excluded.unit, category = excluded.category, is_allergen = excluded.is_allergen;
    n_ing := n_ing + 1;
  end loop;

  -- categories, items, variants, recipes
  for c in select * from jsonb_array_elements(coalesce(p_data->'categories','[]')) loop
    csort := csort + 10; isort := 0;
    insert into categories (restaurant_id, name, slug, description, sort_order)
    values (rid, c->>'name', c->>'slug', c->>'description', csort) returning id into cat_id;

    for it in select * from jsonb_array_elements(coalesce(c->'items','[]')) loop
      isort := isort + 10; vsort := 0;
      insert into menu_items (restaurant_id, category_id, name, slug, description, price_cents, price_unit,
                              item_type, is_orderable, available_days, available_from, available_until,
                              tags, sort_order, internal_notes)
      values (rid, cat_id, it->>'name', it->>'slug', it->>'description', (it->>'price')::int, it->>'price_unit',
              coalesce(it->>'type','standard'), coalesce((it->>'orderable')::boolean, true),
              case when it ? 'days' then array(select jsonb_array_elements_text(it->'days')::smallint) end,
              (it->>'from')::time, (it->>'until')::time,
              coalesce(array(select jsonb_array_elements_text(it->'tags')), '{}'), isort, it->>'notes')
      returning id into item_id;
      n_items := n_items + 1;

      for v in select * from jsonb_array_elements(coalesce(it->'variants','[]')) loop
        vsort := vsort + 10;
        insert into item_variants (restaurant_id, item_id, name, price_cents, portion_multiplier, is_default, sort_order)
        values (rid, item_id, v->>'name', (v->>'price')::int, coalesce((v->>'multiplier')::numeric, 1),
                coalesce((v->>'default')::boolean, false), vsort)
        returning id into var_id;
        for rl in select * from jsonb_array_elements(coalesce(v->'recipe','[]')) loop
          insert into recipe_lines (restaurant_id, item_id, variant_id, ingredient_id, quantity, scales_with_variant, is_optional)
          select rid, item_id, var_id, i.id, (rl->>1)::numeric, false, coalesce((rl->2->>'optional')::boolean, false)
            from ingredients i where i.restaurant_id = rid and i.name = rl->>0;
          if not found then raise exception 'import_menu: unknown ingredient "%" in %', rl->>0, it->>'slug'; end if;
        end loop;
      end loop;

      for rl in select * from jsonb_array_elements(coalesce(it->'recipe','[]')) loop
        insert into recipe_lines (restaurant_id, item_id, ingredient_id, quantity, scales_with_variant, is_optional)
        select rid, item_id, i.id, (rl->>1)::numeric,
               coalesce((rl->2->>'scale')::boolean, true), coalesce((rl->2->>'optional')::boolean, false)
          from ingredients i where i.restaurant_id = rid and i.name = rl->>0;
        if not found then raise exception 'import_menu: unknown ingredient "%" in %', rl->>0, it->>'slug'; end if;
      end loop;
    end loop;
  end loop;

  -- modifier groups + options (after items so linked_item can resolve)
  for g in select * from jsonb_array_elements(coalesce(p_data->'modifier_groups','[]')) loop
    gsort := gsort + 10; osort := 0;
    insert into modifier_groups (restaurant_id, name, slug, description, min_select, max_select, sort_order)
    values (rid, g->>'name', g->>'slug', g->>'description', coalesce((g->>'min')::int, 0), (g->>'max')::int, gsort)
    returning id into grp_id;
    n_groups := n_groups + 1;

    for o in select * from jsonb_array_elements(coalesce(g->'options','[]')) loop
      osort := osort + 10;
      insert into modifier_options (restaurant_id, group_id, name, price_delta_cents, is_default, sort_order,
                                    linked_item_id, linked_portion)
      values (rid, grp_id, o->>'name', coalesce((o->>'price')::int, 0), coalesce((o->>'default')::boolean, false), osort,
              (select id from menu_items where restaurant_id = rid and slug = o->>'linked_item'),
              coalesce((o->>'linked_portion')::numeric, 1))
      returning id into opt_id;
      if o ? 'linked_item' and not exists (select 1 from modifier_options where id = opt_id and linked_item_id is not null) then
        raise exception 'import_menu: unknown linked_item "%"', o->>'linked_item';
      end if;
      for oi in select * from jsonb_array_elements(coalesce(o->'ingredients','[]')) loop
        insert into modifier_option_ingredients (restaurant_id, option_id, ingredient_id, quantity, only_variant_name)
        select rid, opt_id, i.id, (oi->>1)::numeric, oi->2->>'variant'
          from ingredients i where i.restaurant_id = rid and i.name = oi->>0;
        if not found then raise exception 'import_menu: unknown ingredient "%" in option %', oi->>0, o->>'name'; end if;
      end loop;
    end loop;
  end loop;

  -- attach groups to items
  for c in select * from jsonb_array_elements(coalesce(p_data->'categories','[]')) loop
    for it in select * from jsonb_array_elements(coalesce(c->'items','[]')) loop
      msort := 0;
      for x in select * from jsonb_array_elements(coalesce(it->'modifiers','[]')) loop
        msort := msort + 10;
        insert into item_modifier_groups (restaurant_id, item_id, group_id, sort_order)
        select rid, m.id, g2.id, msort
          from menu_items m, modifier_groups g2
         where m.restaurant_id = rid and m.slug = it->>'slug'
           and g2.restaurant_id = rid and g2.slug = x #>> '{}';
        if not found then raise exception 'import_menu: unknown modifier group "%" on %', x #>> '{}', it->>'slug'; end if;
      end loop;
    end loop;
  end loop;

  return jsonb_build_object('restaurant_id', rid, 'items', n_items, 'ingredients', n_ing, 'modifier_groups', n_groups);
end $$;

revoke execute on function public.import_menu(jsonb, boolean) from public, anon, authenticated;
