\set ON_ERROR_STOP 1
-- builder: draft from live, edit, publish, history/restore, signup, public layout
insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b2');
insert into restaurant_members (restaurant_id, user_id, role) select id, '00000000-0000-0000-0000-0000000000a1', 'owner' from restaurants;
update restaurants set is_published = true;
create temp table r as select id from restaurants; grant select on r to authenticated;
create temp table v0 as select menu_version from restaurants;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false) \g /dev/null
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1"}',false) \g /dev/null

\echo '== draft starts from live'
create temp table d as select get_menu_draft((select id from r)) g;
select g->>'has_draft' has_draft, jsonb_array_length(g->'doc'->'categories') cats,
       (select count(*) from jsonb_array_elements(g->'doc'->'categories') c, jsonb_array_elements(c->'items')) items from d;

\echo '== edit: move Dinners before Pizza, raise Rox Burger to $13, tag chicken, add Desserts w/ new item, drop Tater Kegs, layout neon'
create temp table e as
with doc as (select g->'doc' doc from d),
cats as (select c, ord from doc, jsonb_array_elements(doc->'categories') with ordinality x(c, ord)),
edited as (
  select jsonb_set(c, '{items}', coalesce((select jsonb_agg(
           case when i->>'slug' = 'rox-burger' then i || '{"price_cents":1300}'
                when i->>'slug' in ('chicken-sandwich','chicken-cordon-bleu') then i || '{"tags":["chicken"]}'
                else i end order by o)
           from jsonb_array_elements(c->'items') with ordinality y(i, o) where i->>'slug' <> 'tater-kegs'), '[]'::jsonb)) c,
         case c->>'slug' when 'dinners' then 45 else ord * 10 end sortkey
    from cats)
select jsonb_build_object('restaurant', (select doc->'restaurant' from doc),
  'layout', '{"theme":"neon","hero":{"default":"/tenants/on-the-rox/hero-burger.jpg","by_day":{"1":"/tenants/on-the-rox/hero-wings.jpg"}}}'::jsonb,
  'categories', (select jsonb_agg(c order by sortkey) from edited)
    || jsonb_build_array(jsonb_build_object('name','Desserts','items',jsonb_build_array(
         jsonb_build_object('name','Brownie Sundae','price_cents',700,'description','Warm brownie, vanilla ice cream'))))) doc;
select save_menu_draft((select id from r), (select doc from e))->>'ok' saved;
reset role;
\echo '== live untouched before publish'
select price_cents live_burger from menu_items where slug='rox-burger';
select (select menu_version from restaurants) = (select menu_version from v0) version_unchanged;
set role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1"}',false) \g /dev/null
select publish_menu_draft((select id from r), 'Dec price update')->>'ok' published;
reset role;
\echo '== live after publish'
select price_cents burger, (select is_active from menu_items where slug='tater-kegs') tater_active,
       (select array_to_string(tags, ',') from menu_items where slug='chicken-sandwich') chick_tags,
       (select slug from menu_items where name='Brownie Sundae') new_item,
       (select string_agg(name, ' > ' order by sort_order) from categories where is_active) section_order,
       (select layout->>'theme' from restaurants) theme,
       (select menu_version from restaurants) > (select menu_version from v0) version_bumped
  from menu_items where slug='rox-burger';
select (select count(*) from menu_drafts) drafts_left, (select count(*) from menu_publishes) publishes;
\echo '== public menu has layout + station, hides removed item'
set role anon;
select set_config('request.jwt.claims','{"role":"anon"}',false) \g /dev/null
select get_public_menu('on-the-rox')->'layout'->>'theme' theme,
       (select count(*) from jsonb_array_elements(get_public_menu('on-the-rox')->'categories') c, jsonb_array_elements(c->'items') i where i->>'slug'='tater-kegs') tater_listed;
reset role;

\echo '== restore the publish into a draft'
set role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1"}',false) \g /dev/null
select restore_menu_publish((select id from menu_publishes limit 1))->>'has_draft' restored;
select jsonb_array_length(menu_publish_history((select id from r))) history;

\echo '== other user: cannot read/edit this draft; can create their own restaurant'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b2',false) \g /dev/null
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000b2"}',false) \g /dev/null
do $$ begin perform get_menu_draft((select id from r)); raise exception 'should fail';
  exception when sqlstate '42501' then raise notice 'stranger refused ok'; end $$;
select count(*) visible_drafts from menu_drafts;
select create_restaurant('Joe''s Diner', null, 'Seymour', 'IN')->>'slug' new_slug;
select create_restaurant('Joe''s Diner')->>'slug' dup_slug;
select jsonb_array_length(my_restaurants()) mine;
select g->'doc'->'layout' new_layout, jsonb_array_length(g->'doc'->'categories') new_cats
  from (select get_menu_draft((select (x->>'id')::uuid from jsonb_array_elements(my_restaurants()) x limit 1)) g) z;
reset role;
