# sendu.menu public API (v1)

Base: `https://sendu.menu/api/v1/{restaurant-slug}` — On The Rox is `on-the-rox`.

Menu reads are public and CORS-open (`*`), so any website can fetch them from the browser or server. Prices are **integer cents**; every price also comes with a `price_display` string ready to print.

| Method | Path | What you get |
|---|---|---|
| GET | `/menu` | Full menu: restaurant info → categories → items (variants, option groups, images, ingredients, allergens, availability) |
| GET | `/items/{item-slug}` | One item + its category |
| GET | `/search?q=jalapeno` | Items matching name, description, category, tag **or ingredient** |
| GET | `/version` | `{ menu_version, updated_at }`; poll this cheaply and refetch `/menu` only when it changes |
| POST | `/quote` | `{ cart }` → server-priced lines, tax, total, `errors[]` |
| POST | `/orders` | `{ cart, customer, tip_cents?, location_code? }` → `{ order_id, order_number, total_cents, client_secret }` (Stripe) |

TypeScript types for every response: `types/menu.ts`.

## Item shape (abridged)

```json
{
  "slug": "build-your-own-pizza",
  "name": "Build Your Own Pizza",
  "type": "build_your_own",
  "price_display": "From $10",
  "orderable": true, "available_now": true, "in_stock": true,
  "availability": {},
  "images": [{ "url": "https://…/menu-images/…/pizza.webp", "alt": "Build Your Own Pizza", "primary": true }],
  "variants": [{ "id": "…", "name": "16\"", "price_cents": 1500, "price_display": "$15", "default": true },
               { "id": "…", "name": "10\"", "price_cents": 1000, "price_display": "$10" }],
  "modifier_groups": [
    { "slug": "pizza-meats", "name": "Meats", "min": 0, "max": null,
      "options": [{ "id": "…", "name": "Pepperoni", "price_delta_cents": 200, "price_display": "+$2", "allergens": [] }] }
  ],
  "ingredients": ["…"],
  "allergens": ["dairy", "gluten"]
}
```

- `availability.days` uses 0 = Sunday … 6 = Saturday (Monday wings = `[1]`). `available_now` is computed in the restaurant's timezone.
- Items with `orderable: false` (Tuesday Homestyle, etc.) are display-only; show "ask your server".
- `in_stock` goes false only when the restaurant turns on **auto-86** and a required ingredient hits zero.

## Cart line

```json
{ "item_id": "uuid", "variant_id": "uuid|null", "quantity": 2, "option_ids": ["uuid", "…"], "instructions": "extra crispy" }
```

The server ignores any client-side price. It checks sizes, required choices, min and max picks, the day and time, and sold-out items.

## Direct Supabase RPC (no Next.js hop)

The same data is available straight from Supabase with the publishable key:

```bash
curl -X POST "$SUPABASE_URL/rest/v1/rpc/get_public_menu" \
  -H "apikey: $PUBLISHABLE_KEY" -H "Content-Type: application/json" \
  -d '{"p_slug":"on-the-rox"}'
```

## Webhooks: push updates to websites

Add a row to `webhooks` (restaurant, `url`, events `{menu.updated}`). Within about a minute of any menu edit, the site receives one POST:

```json
{ "event": "menu.updated", "restaurant": "on-the-rox", "menu_version": 612, "updated_at": "…", "menu_url": "https://sendu.menu/api/v1/on-the-rox/menu" }
```

Verify `X-Sendu-Signature` = hex HMAC-SHA256 of the raw body using the webhook's `secret`, then revalidate. On ontherox.bar (Next.js) that is `revalidateTag('menu')`.
