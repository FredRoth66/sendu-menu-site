# On The Rox menu (custom theme `rox`)

The menu at sendu.menu/on-the-rox matches the ontherox.bar website:

1. **Banner:** the same wood-plank wall (`public/tenants/on-the-rox/wood.jpg`, cut from the website art) with the
   neon sign in the middle. Only the white-ROX signs are used, swapped by the day's special through `layout.hero.by_day`
   (burger by default, wings Monday, pizza Thursday, steak Friday). Beside the sign, like the website:
   - **Bar Time** clock (Seymour time + 15 minutes, the house joke), "Closing @ …", and a tap-to-open weekly hours
     list with upcoming exceptions;
   - the **Daily Special** chalkboard tile, which opens the latest published chalkboard photo.
2. **Daily special ad:** when today's special has a photo, it shows as a big ad with the plated picture, name,
   description and a price badge. Upload the photo on the special in the builder. With no photo it falls back to
   the plain special card.
3. **Menu:** the neon theme on the website's brick wall (`brick.jpg`).

## Live hours and chalkboard

`lib/tenants/on-the-rox.ts` reads `business_hours`, `hours_overrides` and `chalkboard_photos` from the website's
own Supabase project, read-only, with its public anon key. That way staff only update them in the website admin.
It revalidates every 60 seconds and uses the same 6 am day-rollover rule as the website.

It needs these two environment variables on the sendu-menu-site Vercel project, copied from the ontherox-bar-site
project's `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`:

- `ROX_SITE_SUPABASE_URL`
- `ROX_SITE_SUPABASE_ANON_KEY`

Without them the clock and chalkboard teaser still show, but with no closing time, hours list or chalkboard photo.
