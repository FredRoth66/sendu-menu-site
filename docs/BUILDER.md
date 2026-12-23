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

| Theme | Description |
|---|---|
| `classic` | Clean and light. |
| `neon` | Neon Bar. |
| `diner` | 50s Diner: checkerboard and cursive. |
| `chalkboard` | Slate background with marker lettering. |
| `firegrill` | Charred dark with ember orange. |
| `cantina` | Mexican: bright, with papel-picado stripes. |
| `seafood` | Seafood Shack: navy and coral. |

- One theme drives the online menu, the builder preview and the printed menu.
- "Light paper" printing of a dark theme keeps the theme's accent colors on white to save ink.
- **Templates vs custom themes:** every theme without `exclusiveTo` is a template that anyone can pick. A custom
  theme sets `exclusiveTo: "<restaurant slug>"`. Only that restaurant sees it in the builder, and `themeFor(id, slug)`
  renders Classic for anyone else who tries to use it. On The Rox's cyan and magenta neon is the custom theme `rox`.
  The Neon Bar template uses a different palette.
- `/themes` is a public gallery of the templates, shown on a generic sample menu (`lib/sample-menu.ts`) for the website
  and for print. It never uses a real restaurant's menu. `themes` is a reserved slug.
- To add a theme, add a `ThemeTokens` entry to `lib/themes.ts`, and a font to `lib/fonts.ts` if it needs one.

## Logo

- `layout.logo`, uploaded in Look & print.
- Banner priority at the top of the menu: hero banner for the day → logo → our default sign: just "Menu" in the theme lettering. The restaurant's
  name is shown in the page footer.
- The printed menu uses the logo first, then the default banner.
