// The plan tiers shown on the public site (home page teaser and /pricing comparison). Prices are per location.

import { THEME_LIST } from "@/lib/themes";

const TEMPLATES = String(THEME_LIST.length);

export type TierId = "free" | "ordering" | "delivery";
export type Cell = boolean | "soon" | string;

export const TIERS: {
  id: TierId; name: string; price: string; per?: string; blurb: string;
  cta: { label: string; href: string }; soon?: boolean; highlight?: boolean;
}[] = [
  { id: "free", name: "Free", price: "$0", per: "forever",
    blurb: "Build your menu, put it online and print it. No card needed.",
    cta: { label: "Build your menu free", href: "/builder" }, highlight: true },
  { id: "ordering", name: "Ordering", price: "$149", per: "/month",
    blurb: "Take orders and payments at the table, at the counter and online.",
    cta: { label: "Start free, upgrade later", href: "/builder" } },
  { id: "delivery", name: "Delivery", price: "$249", per: "/month",
    blurb: "Send orders out with local drivers, with DoorDash as backup.",
    cta: { label: "Coming soon", href: "/pricing#delivery" }, soon: true },
];

export const FEATURE_GROUPS: { group: string; rows: { label: string; note?: string; cells: Record<TierId, Cell> }[] }[] = [
  { group: "Your menu", rows: [
    { label: "Menu builder", note: "Sections, items, photos, add-ons and options", cells: { free: true, ordering: true, delivery: true } },
    { label: "Draft, preview, then publish", cells: { free: true, ordering: true, delivery: true } },
    { label: "Menu templates", note: "Start from any template, then make it yours", cells: { free: TEMPLATES, ordering: TEMPLATES, delivery: TEMPLATES } },
    { label: "Your logo or banner", cells: { free: true, ordering: true, delivery: true } },
    { label: "Daily specials that change by day", cells: { free: true, ordering: true, delivery: true } },
    { label: "Printable menu from the same data", cells: { free: true, ordering: true, delivery: true } },
  ] },
  { group: "Your customers", rows: [
    { label: "Your own menu page", note: "sendu.menu/your-name", cells: { free: true, ordering: true, delivery: true } },
    { label: "Share it on your own website", note: "A simple link, a button or the full menu embedded, styled your way", cells: { free: true, ordering: true, delivery: true } },
    { label: "Tap any item for photos and details", cells: { free: true, ordering: true, delivery: true } },
    { label: "Allergens and tags", cells: { free: true, ordering: true, delivery: true } },
    { label: "Order online, eat-in or carry-out", cells: { free: false, ordering: true, delivery: true } },
    { label: "Delivery orders", cells: { free: false, ordering: false, delivery: "soon" } },
  ] },
  { group: "Payments", rows: [
    { label: "Card payments", note: "4% card fee, paid by the customer", cells: { free: false, ordering: true, delivery: true } },
    { label: "Cash orders, no fee", cells: { free: false, ordering: true, delivery: true } },
    { label: "Stripe card readers at the counter", note: "Bought separately, shipped straight to you", cells: { free: false, ordering: true, delivery: true } },
  ] },
  { group: "Running the floor", rows: [
    { label: "Kitchen tickets", cells: { free: false, ordering: true, delivery: true } },
    { label: "Staff tablet app", note: "Runs on your own tablets or phones", cells: { free: false, ordering: true, delivery: true } },
    { label: "Tabs by person or table", cells: { free: false, ordering: true, delivery: true } },
    { label: "Local community drivers", cells: { free: false, ordering: false, delivery: "soon" } },
    { label: "DoorDash backup", cells: { free: false, ordering: false, delivery: "soon" } },
  ] },
  { group: "Costs and books", rows: [
    { label: "Supplier price estimates", note: "Shown until you enter your own costs", cells: { free: true, ordering: true, delivery: true } },
    { label: "Inventory tracking from orders", cells: { free: false, ordering: false, delivery: "soon" } },
    { label: "Plate costing", note: "What each dish costs you to make", cells: { free: false, ordering: false, delivery: "soon" } },
    { label: "Bookkeeping and invoicing", cells: { free: false, ordering: false, delivery: "soon" } },
  ] },
];

export const FAQ: { q: string; a: string }[] = [
  { q: "Is the free tier really free?", a: "Yes. The menu builder, your menu page and the printable menu cost nothing, and you don't need a card to sign up." },
  { q: "Can I switch tiers later?", a: "Yes. Your menu stays the same when you add ordering or delivery, so there's nothing to rebuild." },
  { q: "Who pays the card fee?", a: "The 4% card fee is added to the customer's total. Cash orders have no fee." },
  { q: "Where do the price estimates come from?", a: "From supplier price lists shared by restaurants in your area, averaged together. No one else ever sees what you pay." },
  { q: "Do I need to buy hardware?", a: "Not for the free tier. For ordering, staff use your own tablets or phones. Card readers come from Stripe, are bought separately and ship straight to you, or you can take tap-to-pay on a compatible phone." },
  { q: "Can I get a theme no one else has?", a: "Yes. Ask us about a custom theme made just for your restaurant." },
];

// Card readers listed on the pricing page. Sold and shipped by Stripe; prices are Stripe's.
export const EQUIPMENT: { name: string; use: string }[] = [
  { name: "Stripe Reader S700", use: "Handheld or countertop, with a touchscreen. Good for closing tabs at the bar." },
  { name: "BBPOS WisePOS E", use: "Countertop smart reader with a touchscreen." },
  { name: "Stripe Reader M2", use: "Small, low-cost reader that pairs with a phone or tablet." },
  { name: "Tap to Pay", use: "No reader at all: take contactless cards on a compatible iPhone or Android phone." },
];
