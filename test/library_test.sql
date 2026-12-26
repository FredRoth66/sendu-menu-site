\set ON_ERROR_STOP 1
select count(*) as verified_entries from ingredient_library where verified;
select name, allergens, contains, diet from ingredient_library where name in ('Ranch','Pesto','Marinara','Cauliflower Crust','Imitation Crab') order by name;
-- hidden onion: everything that contains onion
select count(*) as has_onion from ingredient_library where 'onion' = any(contains);
-- an owner adds a new name: unverified, visible to them only
do $$
declare rid uuid; uid uuid := gen_random_uuid(); other uuid := gen_random_uuid(); r ingredient_library; n int;
begin
  select id into rid from restaurants limit 1;
  insert into auth.users (id, email) values (uid, 'owner@test'), (other, 'other@test');
  insert into restaurant_members (restaurant_id, user_id, role) values (rid, uid, 'owner');
  perform set_config('request.jwt.claim.sub', uid::text, true);
  set local role authenticated;
  r := library_add(rid, 'Smitty''s Blend', 'sauce');
  assert r.verified = false and r.added_by = rid, 'new entry is unverified and tagged';
  r := library_add(rid, 'ranch', 'dressing');
  assert r.verified and r.name = 'Ranch', 'existing name returns the library entry, no duplicate';
  select count(*) into n from ingredient_library where name = 'Smitty''s Blend';
  assert n = 1, 'owner sees their own addition';
  begin insert into ingredient_library (name, kind) values ('Junk', 'sauce'); raise exception 'insert should fail';
  exception when insufficient_privilege then null; end;
  reset role;
  perform set_config('request.jwt.claim.sub', other::text, true);
  set local role authenticated;
  select count(*) into n from ingredient_library where name = 'Smitty''s Blend';
  assert n = 0, 'other restaurants do not see unverified names';
  begin perform library_add(rid, 'Nope', 'sauce'); raise exception 'should be refused';
  exception when insufficient_privilege then null; end;
  reset role;
  raise notice 'library tests passed';
end $$;
select category, count(*) from drink_library group by 1 order by 1;
select count(*) as ingredients_total from ingredient_library where verified;
-- staff can ring up an item that is off for online ordering; online checkout still can't
do $$
declare rid uuid; it uuid; q jsonb;
begin
  select id into rid from restaurants limit 1;
  select id into it from menu_items where restaurant_id = rid and price_cents is not null
     and not exists (select 1 from item_modifier_groups g where g.item_id = menu_items.id) limit 1;
  update menu_items set is_orderable = false, available_days = null, available_from = null, available_until = null where id = it;
  q := quote_cart(rid, jsonb_build_array(jsonb_build_object('item_id', it)), true);
  assert jsonb_array_length(q->'errors') = 0, 'staff quote should pass: ' || (q->'errors')::text;
  q := quote_cart(rid, jsonb_build_array(jsonb_build_object('item_id', it)), false);
  assert jsonb_array_length(q->'errors') = 1, 'online quote should refuse';
  raise notice 'staff-only item tests passed';
end $$;
