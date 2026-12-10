# sendu.menu

A standalone, multi-tenant menu and ordering backend. One Supabase database runs live menus for every restaurant, while each restaurant's own website pulls its menu through the public API. On The Rox is seeded as the first tenant.

## What's here

```
supabase/migrations/
  …0100_core_schema.sql     tenants, menu, variants, option groups, images, ingredients, recipes,
                            inventory ledger, orders, webhooks
  …0200_logic_and_rls.sql   menu_version bump, order numbers, inventory deduct/restock triggers,
                            quote_cart + create_order (server-side pricing), RLS
  …0300_public_api.sql      get_public_menu / get_public_item / search_public_menu / get_menu_version
  …0400_storage.sql         public 'menu-images' bucket, per-restaurant upload rights
  …0500_import_menu.sql     import_menu(json): onboard a restaurant from one JSON file
supabase/seed.sql           generated; app_config + On The Rox import + publish
seed/on-the-rox.json        THE menu: edit this, then `npm run seed:build`
app/api/v1/[slug]/…         public menu API + quote + orders (Stripe PaymentIntent)
app/api/stripe/webhook      payment → order 'paid' (DB deducts inventory)
app/api/cron/menu-webhooks  pushes signed `menu.updated` pings to subscribed websites
docs/API.md                 API reference for website builds
test/                       local Postgres harness (Supabase auth stub + order/RLS tests)
```

## How inventory works

- **Recipe lines** set what one serving of an item uses. Lines on a size (10" / 16") apply only to that size. Shared lines scale with the size's `portion_multiplier` (10" = 0.45).
- **Option ingredients** set what a choice adds or removes: Pepperoni +3 oz, "No Onions" −0.5 oz. They scale by size the same way. The crust options use per-size dough balls.
- **Combo pickers** such as the Sample Platter link each pick to an appetizer's recipe at half portion.
- When an order reaches `paid`, a trigger writes negative rows to the `inventory_transactions` ledger, once only. `cancelled` gives the stock back automatically. `refunded` does not, because the food was made.
- `ingredient_stock` shows each ingredient's on-hand, reorder flag and order-to-par quantity.
- `restaurants.auto_86` (off by default) marks items sold out and blocks them at checkout when a required ingredient hits zero. Turn it on after the first real stock count.

## Roles

`platform_admin` (JWT `app_metadata.role`) sees and edits all restaurants. **owner** and **manager** edit their own restaurant's menu. **staff** can read the menu and work orders and inventory, but cannot change prices. Anonymous visitors can't read any table directly; they only get the public RPC output, so costs, internal notes and stock counts never leave the database.

## Setup

1. ✅ Already applied to the `sendu menu` Supabase project (migrations 0100–0600 + On The Rox seed). For a fresh project: apply `supabase/migrations/*`, then run `supabase/seed.sql`.
2. Fill in `.env.local` (see `.env.example`). Keys are in Supabase → Project Settings → API.
3. `npm install && npm run dev`, then open `http://localhost:3000/api/v1/on-the-rox/menu`.
4. Vercel: the cron in `vercel.json` runs every minute, which needs a Pro team.

## Local test (no Supabase needed)

```bash
createdb sendu && psql -d sendu -f test/supabase_stub.sql
for f in supabase/migrations/*.sql; do [[ $f == *storage* ]] || psql -d sendu -f $f; done
psql -d sendu -f supabase/seed.sql -f test/order_test.sql -f test/rls_test.sql
```
