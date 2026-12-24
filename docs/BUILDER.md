# Menu builder (free tier)

| Page | What it is |
|---|---|
| `sendu.menu/builder` | Sign in or create a free account. Lists your menus; **Start a new menu** creates a restaurant. |
| `sendu.menu/builder/{slug}` | The builder: edit the draft and preview it, then publish. |
| `sendu.menu/{slug}` | The live menu, view only, until online ordering is turned on. |
| `sendu.menu/{slug}/print` | The live menu as Letter pages. Print it, or save it as a PDF. |

## Draft → preview → publish

- Every edit goes into a **draft**, which autosaves. Customers, the website widget and the print page keep showing the
  live menu until the owner clicks **Publish**.
- The preview shows the draft exactly as customers will see it. Owners can switch between **phone**, **desktop** and
  **printed menu** views, and pick **any day of the week** to check the hero banner and that day's special.
- Publishing:
  - applies the draft and bumps `menu_version`, so caches refresh and website webhooks fire;
  - saves a snapshot to **History**, so any earlier version can be loaded back into the draft and republished.
- Items or sections removed in the draft are **hidden**, never deleted, so order history and recipes stay intact.
- If the live menu changes while a draft is open (for example, staff 86 an item), the builder warns before publishing.

## Layout (`restaurants.layout`)

```json
{ "theme": "neon | classic",
  "tagline": "…",
  "hero": { "default": "url", "by_day": { "1": "url-for-monday", "5": "url-for-friday" } },
  "gallery": ["uploaded banner urls"],
  "filters": ["steak", "chicken", "fish", "wings", "vegetarian"],
  "print": { "pages": 2, "style": "dark | light", "footer": "…" } }
```

- **One home per item.** Every item sits in exactly one section. Customers use filter chips (Steak, Chicken, Fish…) to
  find things across sections, so nothing is listed twice. The printed menu lists each item once.
- **Shared choices print once.** When several items in a section share a choice (dressings, wing sauces, pizza
  toppings, dinner sides), it's listed once at the bottom of the section, like a paper menu. Removals such as
  "No onions", and steak temperatures, are left off the menu; customers still see them when they order.
- **Hero banner by day.** Banners uploaded in the builder go to Supabase Storage under `menu-images/{restaurant_id}/hero/`.
  On The Rox's four neon signs are static files in `public/tenants/on-the-rox/`:
  - Monday: wings
  - Thursday: pizza
  - Friday: steak
  - Every other day: burger

## Plans

- `restaurants.plan`: `menu` (free) → `ordering` → `full_house` (delivery).
- New accounts start on `menu` with ordering off.
- A free account can own up to 5 restaurants.

## Security fix included

`can_edit_menu()` returned NULL (not false) for people who weren't members. Every function check written as
`if not can_edit_menu(...)` therefore let non-members through. RLS policies were not affected.
Both `can_read` and `can_edit_menu` now return false.

## Item editor

Each item has:
- name
- price (or a price per size)
- description (optional)
- photo, uploaded to `menu-images/{restaurant_id}/items/`
- **Comes with:** the ingredients, typed as tags. Customers see each one as a checkbox, checked by default, and
  uncheck what they don't want. Tickets print "No Lettuce".
- **Add-ons:** paid extras, such as Bacon +$2.
- filter tags
- a daily or weekly special flag, with the days it runs

The data behind these:
- `modifier_groups.kind`:
  - `choice`: pick one or several
  - `removal`: comes with
  - `addon`: paid extras
- The builder manages one removal group and one add-on group per item (`builder_item_id`).
- Publishing rebuilds those groups only when the list actually changed. Seeded groups and their inventory links stay as they are.
- When a "comes with" ingredient matches a tracked ingredient in the item's recipe, removing it puts that portion back in stock.

## Themes (`lib/themes.ts`)

52 templates in 6 groups, plus custom themes. The builder and `/themes` filter them by group.

**Bars & Pubs**

| Theme | id | Look |
|---|---|---|
| Neon Bar | `neon` | Dark with glowing pink and amber signs. |
| Neon Lime | `neon-lime` | Electric green and violet on black. |
| Sports Bar | `sports` | Turf green and jersey stripes. Game day. |
| Game Night | `sports-night` | Scoreboard navy with stadium orange. |
| Chalkboard | `chalkboard` | Hand-written look on slate. Cafes and pubs. |
| Green Board | `chalkboard-green` | Schoolhouse green board with white chalk. |
| Irish Pub | `pub` | Dark wood, emerald and brass. |

**American**

| Theme | id | Look |
|---|---|---|
| Classic | `classic` | Clean and light. Works for anything. |
| Classic Night | `classic-night` | The classic look in black and warm white. |
| 50s Diner | `diner` | Red, white and chrome. Checkerboard and cursive. |
| Malt Shop | `diner-mint` | Mint and bubblegum pink soda-fountain look. |
| Family Diner | `family` | Warm, friendly and easy to read. |
| Hometown | `hometown` | Red, white and blue small-town Americana. |
| Burger Joint | `burger` | Ketchup and mustard, loud and hungry. |
| Smash Burger | `burger-smash` | Black and yellow street-food style. |
| Breakfast | `breakfast` | Sunny yellow and gingham. Pancakes and eggs. |
| Blue Plate | `breakfast-blue` | Blue gingham and butter yellow. Brunch spots. |

**Grill & BBQ**

| Theme | id | Look |
|---|---|---|
| Fire Grill | `firegrill` | Charred dark with ember orange. |
| Wood-Fired | `woodfired` | Brick red and ash grey. Ovens and flatbreads. |
| Barbecue | `bbq` | Butcher paper and smokehouse red. |
| Pitmaster | `pitmaster` | Black iron and sauce red. Ribs and brisket. |
| Smoke Shack | `smokeshack` | Weathered barn wood and rusty orange. |
| Hickory | `hickory` | Light pine boards with smoky brown ink. |
| Steakhouse | `steakhouse` | Oxblood and gold. Dinner-out elegance. |
| Chophouse | `chophouse` | Cream linen, black ink and a gold rule. |
| Mongolian Grill | `mongolian` | Charcoal and flame. Build-your-bowl grills. |
| Steppe | `khan` | Sky blue, saffron and red of the steppe. |

**International**

| Theme | id | Look |
|---|---|---|
| Italian | `italian` | Trattoria cream with the tricolore. |
| Osteria | `osteria` | Deep olive and wine by candlelight. |
| Cantina | `cantina` | Bright and festive. Mexican and Tex-Mex. |
| Mezcal Night | `mezcal` | Midnight teal with hot pink and marigold. |
| Chinese | `chinese` | Lacquer red and gold. |
| Jade Garden | `jade` | Rice paper white with jade and red. |
| Sushi Bar | `sushi` | Clean white, ink black and a red sun. |
| Omakase | `omakase` | Black lacquer and quiet gold. |
| German | `german` | Beer-hall blackletter with Bavarian blue. |
| Biergarten | `biergarten` | Hop green and lager gold. |

**Seafood**

| Theme | id | Look |
|---|---|---|
| Seafood Shack | `seafood` | Navy and coral, coastal and crisp. |
| Dockside | `dockside` | Deep harbor blue with rope and brass. |
| Lighthouse | `lighthouse` | Red and white stripes on coastal navy. |
| Lobster Shack | `lobster` | New England red, rope and weathered shingle. |
| Crab House | `crabhouse` | Brown paper, Old Bay yellow and crab red. |
| Oyster Bar | `oyster` | Slate grey, pearl and champagne. Raw bar elegant. |
| Fish Fry | `fishfry` | Paper-lined basket check. Friday fish fries. |
| Cajun Boil | `cajun` | Mardi Gras purple, green and gold. Crawfish boils. |
| Island Grill | `island` | Tiki bamboo, lagoon teal and mango. |

**Café & Bakery**

| Theme | id | Look |
|---|---|---|
| Coffee House | `coffee` | Espresso browns on cream. |
| Espresso Bar | `espresso` | Dark roast with crema and copper. |
| Bakery | `bakery` | Strawberry, pistachio and cream. |
| Pâtisserie | `patisserie` | French cream and sage with fine lettering. |
| Donut Shop | `donut` | Pink frosting and rainbow sprinkles. |
| Glazed | `donut-retro` | Retro chocolate, teal and honey glaze. |
- **Make it yours:** under the picker, owners can change background, text, heading and second colors, prices,
  small print, heading lettering, section style, corners and the top border pattern. Only their changes are stored
  (`layout.custom`) on top of the template (`layout.theme`). That combination lives in their own layout, so it is their
  theme and nobody else's. "Reset" drops the changes. Picking another template asks first, then starts over.
- One theme drives the online menu, the builder preview and the printed menu.
- "Light paper" printing of a dark theme keeps the theme's accent colors on white to save ink.
- **Templates vs custom themes:** every theme without `exclusiveTo` is a template that anyone can pick. A custom
  theme sets `exclusiveTo: "<restaurant slug>"`. Only that restaurant sees it in the builder, and `themeFor(id, slug)`
  renders Classic for anyone else who tries to use it. On The Rox's cyan and magenta neon is the custom theme `rox`.
  The Neon Bar template uses a different palette.
- `/themes` is a public gallery of the templates, shown on a generic sample menu (`lib/sample-menu.ts`) for the website
  and for print. It never uses a real restaurant's menu. `themes` is a reserved slug.
- To add a theme, add a `t({...})` entry to `LIST` in `lib/themes.ts` (pick a group), and a font to `lib/fonts.ts` if it
  needs one. Fonts are not preloaded, so a page only downloads the ones its theme uses.

## Logo

- `layout.logo`, uploaded in Look & print.
- Banner priority at the top of the menu: hero banner for the day → logo → our default sign: just "Menu" in the theme lettering. The restaurant's
  name is shown in the page footer.
- The printed menu uses the logo first, then the default banner.

## Shared price estimates (`20261223000700_price_estimates.sql`)

Every restaurant's price list is private. What gets shared is an **estimate**:

- `price_estimate(restaurant, supplier, sku, name, pack_qty, pack_size, pack_unit)`: the average of other restaurants'
  latest prices, worked out per oz, fl oz or each and scaled to the caller's pack.
  - Matching, best first: the same supplier and item number, then items with a similar name.
  - Restaurants in the caller's state come first; if none, every area counts.
  - One price is enough to make an estimate.
  - Rounded to 5¢ under $10 and to 25¢ above.
  - Returns only `estimate_cents`, `basis`, `area` and `is_estimate`: never who priced it or how many did.
- `my_price_estimates(restaurant)`: estimates for every product the restaurant hasn't priced itself. Once they enter
  their own cost, the estimate drops away.
- `catalog_search(restaurant, q)`: the shared catalog. It returns items others have entered (supplier, item #, name,
  brand, pack) with an estimate, so a new customer can add items instead of typing them.
- `_market_prices()` is internal and is not granted to users.
- Walmart and Sam's shelf prices count toward estimates from day one.
