\set ON_ERROR_STOP 1
-- item editor: comes-with checklist, add-ons, photos; unchanged lists leave seeded groups alone
insert into app_config (key, value) values ('storage_public_base', 'https://x.supabase.co/storage/v1/object/public')
  on conflict (key) do update set value = excluded.value;
-- (the migration classifies existing groups; the seed loads after migrations here, so repeat it)
update modifier_groups g set kind = 'removal' where kind = 'choice' and exists (select 1 from modifier_options o where o.group_id = g.id)
   and not exists (select 1 from modifier_options o where o.group_id = g.id and o.name !~* '^(no|hold)\s');
update modifier_groups set kind = 'addon' where kind = 'choice' and (slug ~* 'add-?ons?' or name ~* '^add-?ons?$');
\echo '== seeded groups classified'
select slug, kind from modifier_groups where slug in ('hold-toppings','burger-add-ons','wing-sauce') or kind <> 'choice' order by slug limit 6;
create temp table r as select id from restaurants;
\echo '== export shows comes_with / add_ons for the Rox Burger'
select i->'comes_with' comes_with, i->'add_ons' add_ons, jsonb_array_length(i->'options') other_options
  from jsonb_array_elements(export_menu_doc((select id from r))->'categories') c, jsonb_array_elements(c->'items') i
 where i->>'slug' = 'rox-burger';

\echo '== draft: burger unchanged; chicken sandwich gets new list + add-on + photo; new item with everything'
create temp table d as select export_menu_doc((select id from r)) doc;
update d set doc = jsonb_set(doc, '{categories}', (
  select jsonb_agg(case when c->>'slug' = 'sandwiches' then jsonb_set(c, '{items}', (
      select jsonb_agg(case when i->>'slug' = 'chicken-sandwich'
                            then i || '{"comes_with":["Lettuce","Tomato","Mayo"],"add_ons":[{"name":"Cheese","price_cents":100}],
                                       "images":["https://x.supabase.co/storage/v1/object/public/menu-images/rid/items/chix.jpg"]}'::jsonb
                            else i end order by o) from jsonb_array_elements(c->'items') with ordinality y(i,o))
      || jsonb_build_array(jsonb_build_object('name','Patty Melt','price_cents',1300,'description','Rye, grilled onions, swiss',
            'comes_with', jsonb_build_array('Grilled Onions','Swiss','Thousand Island'),
            'add_ons', jsonb_build_array(jsonb_build_object('name','Bacon','price_cents',200)),
            'images', jsonb_build_array('https://cdn.example.com/melt.jpg'))))
    else c end order by n) from jsonb_array_elements(doc->'categories') with ordinality x(c,n)));
insert into menu_drafts (restaurant_id, doc, base_version) select (select id from r), doc, 1 from d;
create temp table burger_groups_before as select group_id from item_modifier_groups where item_id = (select id from menu_items where slug='rox-burger');
select publish_menu_draft((select id from r))->>'ok' published;

\echo '== burger: same groups as before (not rebuilt)'
select (select array_agg(group_id order by group_id) from item_modifier_groups where item_id = (select id from menu_items where slug='rox-burger'))
     = (select array_agg(group_id order by group_id) from burger_groups_before) unchanged;
\echo '== chicken sandwich + patty melt public JSON'
select i->>'name' item, g->>'name' grp, g->>'kind' kind, (select string_agg(o->>'name' || coalesce(' '||(o->>'price_display'),''), ', ') from jsonb_array_elements(g->'options') o) opts,
       (select string_agg(im->>'url', ' ') from jsonb_array_elements(i->'images') im) imgs
  from jsonb_array_elements(get_public_menu('on-the-rox')->'categories') c, jsonb_array_elements(c->'items') i, jsonb_array_elements(i->'modifier_groups') g
 where i->>'slug' in ('chicken-sandwich','patty-melt') order by 1, 2;
\echo '== hold-toppings still attached to burger (shared group untouched)'
select count(*) from item_modifier_groups img join modifier_groups g on g.id=img.group_id
 where g.slug='hold-toppings' and img.item_id = (select id from menu_items where slug='rox-burger');

\echo '== order a patty melt with no swiss + bacon; then remove the add-on list in a new draft'
update restaurants set ordering_enabled = true, is_published = true;
select q->>'subtotal_cents' sub, (select string_agg(o->>'name', ', ') from jsonb_array_elements(q->'lines'->0->'options') o) mods
  from (select quote_cart((select id from r), jsonb_build_array(jsonb_build_object('item_id',(select id from menu_items where slug='patty-melt'),
        'option_ids', (select jsonb_agg(o.id) from modifier_options o join modifier_groups g on g.id=o.group_id
                        where g.builder_item_id = (select id from menu_items where slug='patty-melt') and o.name in ('No Swiss','Bacon'))))) q) z;
update d set doc = export_menu_doc((select id from r));
update d set doc = jsonb_set(doc, '{categories}', (select jsonb_agg(case when c->>'slug'='sandwiches' then jsonb_set(c,'{items}',(
   select jsonb_agg(case when i->>'slug'='patty-melt' then i || '{"add_ons":[]}'::jsonb else i end order by o) from jsonb_array_elements(c->'items') with ordinality y(i,o))) else c end order by n)
   from jsonb_array_elements(doc->'categories') with ordinality x(c,n)));
insert into menu_drafts (restaurant_id, doc, base_version) select (select id from r), doc, 1 from d;
select publish_menu_draft((select id from r))->>'ok' republished;
select (select count(*) from jsonb_array_elements(i->'modifier_groups')) groups_left, i->'modifier_groups'->0->>'kind' kind
  from jsonb_array_elements(get_public_menu('on-the-rox')->'categories') c, jsonb_array_elements(c->'items') i where i->>'slug'='patty-melt';
