// One shape for rendering a menu, whether it comes from the live public API or from a builder draft.
// The renderer (components/menu/*) only ever sees MenuViewModel.
import type { PublicMenu } from "@/types/menu";
import type { ThemeCustom, ThemeId } from "@/lib/themes";

export type Theme = ThemeId;

import type { MenuDef } from "@/lib/menus";

export interface Layout {
  /** the template it started from */
  theme?: Theme;
  /** the owner's changes to that template; once set, this is their own theme */
  custom?: ThemeCustom | null;
  tagline?: string;
  /** Owner's logo (replaces the default "Menu" sign when there's no hero banner) */
  logo?: string;
  /** Hero banner image URLs: default + per weekday ("0" = Sunday … "6" = Saturday). */
  hero?: { default?: string; by_day?: Record<string, string> };
  /** Filter chips shown online, matched against item tags (e.g. steak, chicken, fish). */
  filters?: string[];
  /** Uploaded banner images the owner can pick from */
  gallery?: string[];
  /** Printed menu. `menu`: which menu to print (a menu id); default the first. */
  print?: { pages?: 1 | 2; style?: "dark" | "light"; footer?: string; menu?: string };
  /** Several menus (Breakfast, Dinner, Late Night…), each a list of sections, optionally on a schedule */
  menus?: MenuDef[];
  /** How customers switch menus: a row of tabs (default) or photo tiles */
  menuNav?: "tabs" | "tiles";
  /** A line at the bottom of every menu and printout: raw-meat advisory, allergy note, etc. */
  notice?: string;
}

export interface ViewItem {
  id: string;
  name: string;
  description: string | null;
  price: string | null;
  variants: { name: string; price: string }[];
  options: { name: string; choices: string }[];
  /** what it comes with (customer can remove) */
  comesWith: string[];
  /** paid extras */
  addOns: string | null;
  tags: string[];
  days: number[] | null;
  special: boolean;
  image?: string;
  /** all photos, primary first (shown in the item detail sheet) */
  images: string[];
  allergens: string[];
}

export interface ViewSection {
  id: string;
  name: string;
  description: string | null;
  items: ViewItem[];
  /** Choices shared by several items in the section (Dressings, Sauces, Toppings…), listed once. */
  notes: { name: string; choices: string }[];
}

export interface MenuViewModel {
  restaurant: { name: string; slug?: string; tagline: string | null; phone: string | null; address: Record<string, string>; timezone: string };
  layout: Layout;
  sections: ViewSection[];
  specials: ViewItem[];
}

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const DEFAULT_FILTERS = ["steak", "chicken", "fish", "wings", "vegetarian"];

export const money = (cents: number | null | undefined) => {
  if (cents === null || cents === undefined) return null;
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
};

function optionSummary(groups: { name: string; choices: { name: string; price_delta_cents: number }[] }[]) {
  // removals ("No onions", "Hold the cheese") clutter a menu; they still show when ordering
  const removal = /^(no|hold|light|easy|without)\b/i;
  return groups
    .filter((g) => g.choices.length > 0 && !/hold|remove|temperature/i.test(g.name) && !g.choices.every((c) => removal.test(c.name)))
    .map((g) => {
      const deltas = [...new Set(g.choices.map((c) => c.price_delta_cents))];
      const same = deltas.length === 1 && deltas[0] > 0 ? ` (+${money(deltas[0])} each)` : "";
      const names = g.choices
        .map((c) => (deltas.length > 1 && c.price_delta_cents > 0 ? `${c.name} +${money(c.price_delta_cents)}` : c.name))
        .join(", ");
      return { name: `${g.name}${same}`, choices: names };
    });
}

/** price_unit "market": the price changes daily. No price set = "Market Price" (and it can't be ordered online). */
export const MARKET = "market";

function priceLabel(price: number | null, unit: string | null, variants: { price_cents: number }[]) {
  if (variants.length === 1) return money(variants[0].price_cents);
  if (variants.length > 1) return null; // shown per size
  if (unit === MARKET) return price === null ? "Market Price" : `${money(price)} today`;
  if (price === null) return null;
  return `${money(price)}${unit ? ` ${unit}` : ""}`;
}

/** "Add bacon, fried egg or onions & peppers for $2" style line */
function addOnLabel(list: { name: string; price_cents: number }[]): string | null {
  const a = list.filter((x) => x.name.trim());
  if (!a.length) return null;
  const prices = [...new Set(a.map((x) => x.price_cents))];
  if (prices.length === 1) {
    const names = a.map((x) => x.name);
    const joined = names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}` : names[0];
    return `Add ${joined}${prices[0] > 0 ? ` for ${money(prices[0])}` : ""}`;
  }
  return `Add: ${a.map((x) => `${x.name}${x.price_cents > 0 ? ` +${money(x.price_cents)}` : ""}`).join(", ")}`;
}

/** Options that several items in a section share are listed once under the section, like a printed menu does. */
function withSharedNotes(sec: Omit<ViewSection, "notes">): ViewSection {
  const count = new Map<string, number>();
  for (const it of sec.items) for (const o of it.options) count.set(o.name, (count.get(o.name) ?? 0) + 1);
  const shared = new Set([...count].filter(([, n]) => n >= 2).map(([k]) => k));
  const notes: ViewSection["notes"] = [];
  for (const it of sec.items) for (const o of it.options) if (shared.has(o.name) && !notes.some((n) => n.name === o.name)) notes.push(o);
  return { ...sec, items: sec.items.map((it) => ({ ...it, options: it.options.filter((o) => !shared.has(o.name)) })), notes };
}

/** Live public menu → view model */
export function fromPublicMenu(menu: PublicMenu & { layout?: Layout }): MenuViewModel {
  const specials: ViewItem[] = [];
  const sections: ViewSection[] = [];
  for (const c of menu.categories) {
    const items: ViewItem[] = [];
    for (const m of c.items) {
      const v: ViewItem = {
        id: m.id,
        name: m.name,
        description: m.description,
        price: priceLabel(m.price_cents, m.price_unit, m.variants),
        variants: m.variants.length > 1 ? m.variants.map((x) => ({ name: x.name, price: money(x.price_cents)! })) : [],
        options: optionSummary(
          m.modifier_groups.filter((g) => (g.kind ?? "choice") === "choice")
            .map((g) => ({ name: g.name, choices: g.options.map((o) => ({ name: o.name, price_delta_cents: o.price_delta_cents })) })),
        ),
        comesWith: m.modifier_groups.filter((g) => g.kind === "removal")
          .flatMap((g) => g.options.map((o) => o.name.replace(/^(no|hold)\s+/i, ""))),
        addOns: addOnLabel(m.modifier_groups.filter((g) => g.kind === "addon")
          .flatMap((g) => g.options.map((o) => ({ name: o.name, price_cents: o.price_delta_cents })))),
        tags: m.tags ?? [],
        days: m.availability?.days ?? null,
        special: m.type === "special",
        image: m.images.find((i) => i.primary)?.url ?? m.images[0]?.url,
        images: [...m.images].sort((a, b) => Number(b.primary) - Number(a.primary)).map((i) => i.url),
        allergens: m.allergens ?? [],
      };
      (v.special ? specials : items).push(v);
    }
    if (items.length) sections.push(withSharedNotes({ id: c.id, name: c.name, description: c.description, items }));
  }
  return {
    restaurant: {
      name: menu.restaurant.name, slug: menu.restaurant.slug, tagline: menu.restaurant.tagline, phone: menu.restaurant.phone,
      address: menu.restaurant.address ?? {}, timezone: menu.restaurant.timezone,
    },
    layout: menu.layout ?? {},
    sections,
    specials,
  };
}

// ── builder draft document ───────────────────────────────────
export interface DraftVariant { id?: string; name: string; price_cents: number; is_default?: boolean }
export interface DraftItem {
  id: string; name: string; slug?: string; description: string | null;
  price_cents: number | null; price_unit: string | null; item_type: "standard" | "build_your_own" | "special";
  is_active: boolean; is_orderable: boolean; available_days: number[] | null; tags: string[];
  variants: DraftVariant[];
  /** what the item comes with; each becomes a checkbox the customer can uncheck */
  comes_with?: string[];
  /** paid extras */
  add_ons?: { name: string; price_cents: number }[];
  options?: { name: string; min: number; choices: { name: string; price_delta_cents: number }[] }[]; // read-only
  images?: string[];
}
export interface DraftSection {
  id: string; name: string; slug?: string; description: string | null; is_active: boolean;
  station: "kitchen" | "bar"; items: DraftItem[];
}
export interface DraftDoc {
  restaurant: { name: string; tagline: string | null; phone: string | null; address: Record<string, string>; slug: string; timezone: string };
  layout: Layout;
  categories: DraftSection[];
}

/** Builder draft → view model (hidden sections/items left out, like customers would see) */
export function fromDraft(doc: DraftDoc): MenuViewModel {
  const specials: ViewItem[] = [];
  const sections: ViewSection[] = [];
  for (const c of doc.categories) {
    if (c.is_active === false) continue;
    const items: ViewItem[] = [];
    for (const m of c.items) {
      if (m.is_active === false) continue;
      const v: ViewItem = {
        id: m.id,
        name: m.name || "Untitled item",
        description: m.description,
        price: priceLabel(m.price_cents, m.price_unit, m.variants),
        variants: m.variants.length > 1 ? m.variants.map((x) => ({ name: x.name, price: money(x.price_cents)! })) : [],
        options: optionSummary(m.options ?? []),
        comesWith: (m.comes_with ?? []).filter(Boolean),
        addOns: addOnLabel(m.add_ons ?? []),
        tags: m.tags ?? [],
        days: m.available_days && m.available_days.length ? m.available_days : null,
        special: m.item_type === "special",
        image: m.images?.[0],
        images: m.images ?? [],
        allergens: [],
      };
      (v.special ? specials : items).push(v);
    }
    if (items.length) sections.push(withSharedNotes({ id: c.id, name: c.name || "Untitled section", description: c.description, items }));
  }
  return {
    restaurant: {
      name: doc.restaurant.name, slug: doc.restaurant.slug, tagline: doc.restaurant.tagline, phone: doc.restaurant.phone,
      address: doc.restaurant.address ?? {}, timezone: doc.restaurant.timezone || "America/Indianapolis",
    },
    layout: doc.layout ?? {},
    sections,
    specials,
  };
}

/** Day of week (0-6) in the restaurant's time zone */
export function todayIn(tz: string, now = new Date()): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long" }).format(now);
  return Math.max(0, DAY_NAMES.indexOf(name));
}

export function heroFor(layout: Layout, day: number): string | undefined {
  return layout.hero?.by_day?.[String(day)] ?? layout.hero?.default;
}

export function specialsFor(model: MenuViewModel, day: number) {
  return model.specials.filter((s) => !s.days || s.days.includes(day));
}
