-- recipes load, every seed drink has one, staff_orderable shows up for staff-only items
do $$
declare n int; j jsonb; mid uuid; rid uuid;
begin
  select count(*) into n from drink_recipes where source = 'sendu' and verified;
  if n <> 151 then raise exception 'expected 151 recipes, got %', n; end if;
  select count(*) into n from drink_library d where d.category = 'cocktail' and d.maker = 'House'
     and not exists (select 1 from drink_recipes r where r.drink_id = d.id);
  if n <> 0 then raise exception '% house cocktails have no recipe', n; end if;
  select r.ingredients into j from drink_recipes r join drink_library d on d.id = r.drink_id where d.name = 'Margarita';
  if j->0->>'item' <> 'Blanco tequila' or (j->0->>'amount')::numeric <> 2 or j->0->>'unit' <> 'oz' then raise exception 'margarita parse %', j; end if;
  select r.ingredients into j from drink_recipes r join drink_library d on d.id = r.drink_id where d.name = 'Mojito';
  if j->4->>'unit' <> 'top' then raise exception 'mojito top %', j; end if;
  select category into strict j from (select to_jsonb(category) category from drink_library where name = 'Shirley Temple') x;
  if j #>> '{}' <> 'na' then raise exception 'shirley temple category %', j; end if;

  select m.id into mid from menu_items m limit 1;
  update menu_items set is_orderable = false, price_cents = 900 where id = mid;
  select public.public_item_json(m, 'America/Indiana/Indianapolis', false) into j from menu_items m where id = mid;
  if (j->>'orderable')::boolean or not (j->>'staff_orderable')::boolean then raise exception 'staff_orderable %', j; end if;
  update menu_items set price_cents = null where id = mid and not exists (select 1 from item_variants where item_id = mid);
  select public.public_item_json(m, 'America/Indiana/Indianapolis', false) into j from menu_items m where id = mid;
  if not exists (select 1 from item_variants where item_id = mid) and (j->>'staff_orderable')::boolean then raise exception 'unpriced should not be staff_orderable'; end if;
  raise notice 'recipes ok';
end $$;
