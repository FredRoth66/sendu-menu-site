-- sendu.menu — security advisor fixes
-- Pin search_path on every function, and stop exposing internal helpers over /rest/v1/rpc.
alter function public.orders_timestamps()                          set search_path = public;
alter function public.item_available_now(public.menu_items, text)  set search_path = public;
alter function public.can_edit_menu(uuid)                          set search_path = public;
alter function public.is_platform_admin()                          set search_path = public;
alter function public.can_read(uuid)                               set search_path = public;
alter function public.touch_updated_at()                           set search_path = public;
alter function public.assign_order_number()                        set search_path = public;
alter function public.money(int)                                   set search_path = public;

-- trigger functions: nobody needs to call these directly
revoke execute on function public.bump_menu_version()     from public, anon, authenticated;
revoke execute on function public.orders_status_change()  from public, anon, authenticated;
-- internal helpers used only inside the public API functions
revoke execute on function public.public_item_json(public.menu_items, text, boolean) from public, anon, authenticated;
revoke execute on function public.image_url(text)                                    from public, anon, authenticated;
-- RLS helper: signed-in users need it for policies; anonymous visitors don't
revoke execute on function public.member_role(uuid) from public, anon;
grant  execute on function public.member_role(uuid) to authenticated;
-- Intentionally public (the website API): get_public_menu, get_public_item, search_public_menu,
-- get_menu_version, quote_cart.
