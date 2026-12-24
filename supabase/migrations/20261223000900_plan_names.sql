-- Plan names now match the public tiers: free (menu builder + print), ordering, delivery.
-- Old names: menu -> free, full_house -> delivery.
alter table public.restaurants drop constraint if exists restaurants_plan_check;
update public.restaurants set plan = case plan when 'menu' then 'free' when 'full_house' then 'delivery' else plan end;
alter table public.restaurants alter column plan set default 'free';
alter table public.restaurants add constraint restaurants_plan_check check (plan in ('free','ordering','delivery'));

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
  if s in ('api','builder','staff','kitchen','driver','start','print','admin','login','www','app','themes','templates','pricing','signup') then s := s || '-menu'; end if;
  while exists (select 1 from restaurants where slug = s) loop
    n := n + 1; s := public._slugify(coalesce(nullif(trim(p_slug), ''), p_name)) || '-' || n;
  end loop;
  insert into restaurants (slug, name, address, is_published, ordering_enabled, plan, layout)
  values (s, trim(p_name), jsonb_strip_nulls(jsonb_build_object('city', nullif(trim(p_city), ''), 'state', nullif(trim(p_state), ''))),
          false, false, 'free', jsonb_build_object('theme', 'classic'))
  returning id into rid;
  insert into restaurant_members (restaurant_id, user_id, role) values (rid, uid, 'owner');
  return jsonb_build_object('restaurant_id', rid, 'slug', s);
end $$;
