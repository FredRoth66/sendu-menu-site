# sendu.menu

Multi-tenant online menu / ordering platform (rebrand of yum.place). Built
separately from any one restaurant's site (like ontherox.bar) so it can be
sold to other area restaurants/bars.

## Status: infra shell only

This scaffold is intentionally minimal — Next.js + Tailwind + a placeholder
landing page. No multi-tenant schema yet; that gets designed conversationally
once we're ready to build the real thing (tenants, menus, items, live
availability, orders/tickets, etc.).

## Infra

- **Supabase:** create a project inside a fresh **Free-tier** org (dashboard →
  `+ New organization`, kept separate from `seymour_ink_proj` and
  `ontherox-bar`). Once it exists, add its URL/anon key to `.env.local`
  (copy `.env.example`).
- **Vercel:** new project, its own domain (sendu.menu).

## Next steps

1. `npm install`
2. Create the GitHub repo and push (`FredRoth66/sendu-menu-site` or similar)
3. Create the Supabase project in the new Free-tier org, wire up `.env.local`
4. Import into Vercel, point sendu.menu at it
5. Design the real multi-tenant schema when ready

## Backend

Menu/ordering database, public API and On The Rox seed: see [docs/BACKEND.md](docs/BACKEND.md) and [docs/API.md](docs/API.md).
