-- Invites: add someone by email before they have an account. When that email signs up, they're
-- added to the restaurant with the invited role. role 'platform_admin' (restaurant_id null) also
-- sets the app_metadata flag that is_platform_admin() reads.
create table if not exists public.restaurant_invites (
  id            uuid primary key default gen_random_uuid(),
  email         text not null check (email = lower(trim(email))),
  restaurant_id uuid references public.restaurants(id) on delete cascade,
  role          text not null check (role in ('owner','manager','staff','platform_admin')),
  invited_by    uuid,
  accepted_at   timestamptz,
  created_at    timestamptz not null default now(),
  check ((role = 'platform_admin') = (restaurant_id is null))
);
create unique index if not exists restaurant_invites_uq
  on public.restaurant_invites (email, coalesce(restaurant_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table public.restaurant_invites enable row level security;
-- owners see and manage their own restaurant's invites; platform admin sees all
create policy restaurant_invites_owner on public.restaurant_invites for all to authenticated
  using (public.is_platform_admin() or (restaurant_id is not null and public.member_role(restaurant_id) = 'owner'))
  with check (public.is_platform_admin() or (restaurant_id is not null and role <> 'platform_admin' and public.member_role(restaurant_id) = 'owner'));

create or replace function public._apply_invites(p_user uuid, p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare inv record;
begin
  for inv in select * from restaurant_invites where email = lower(trim(p_email)) and accepted_at is null loop
    if inv.role = 'platform_admin' then
      update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"platform_admin"}'::jsonb
       where id = p_user;
    else
      insert into restaurant_members (restaurant_id, user_id, role) values (inv.restaurant_id, p_user, inv.role)
      on conflict (restaurant_id, user_id) do update set role = excluded.role;
    end if;
    update restaurant_invites set accepted_at = now() where id = inv.id;
  end loop;
end $$;

create or replace function public._on_auth_user_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public._apply_invites(new.id, new.email);
  return new;
end $$;

drop trigger if exists on_auth_user_created_apply_invites on auth.users;
create trigger on_auth_user_created_apply_invites after insert on auth.users
  for each row execute function public._on_auth_user_created();

revoke execute on function public._apply_invites(uuid, text) from public, anon, authenticated;
revoke execute on function public._on_auth_user_created() from public, anon, authenticated;

-- platform admins see every restaurant in the builder list (role 'admin' where not a member)
create or replace function public.my_restaurants() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'slug', r.slug, 'name', r.name,
                                               'role', coalesce(m.role, 'admin'),
                                               'plan', r.plan, 'is_published', r.is_published) order by r.name), '[]'::jsonb)
    from restaurants r
    left join restaurant_members m on m.restaurant_id = r.id and m.user_id = auth.uid()
   where m.user_id is not null or public.is_platform_admin()
$$;
