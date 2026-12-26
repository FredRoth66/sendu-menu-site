import type { CSSProperties } from "react";

// Pre-made menu themes. One theme drives the online menu, the builder preview and the printed menu.
// Templates are open to every restaurant; a custom theme (exclusiveTo) belongs to one restaurant only.
export type ThemeId = string;

export const THEME_GROUPS = ["Fine Dining", "Bars & Pubs", "American", "Grill & BBQ", "International", "Seafood", "Café & Bakery"] as const;
export type ThemeGroup = (typeof THEME_GROUPS)[number] | "Custom";

export type CardStyle = "glow" | "rule" | "solid" | "dashed" | "double" | "stripe" | "divider";

export interface ThemeTokens {
  id: ThemeId;
  label: string;
  group: ThemeGroup;
  blurb: string;
  dark: boolean;
  /** page background (CSS background value) */
  page: string;
  text: string;
  muted: string;
  /** section accents, alternated */
  accents: [string, string];
  price: string;
  heading: { font: string; transform: "uppercase" | "none"; tracking: string; size: number; glow: boolean };
  card: { bg: string; border: string; style: CardStyle; radius: number };
  chip: { on: string; onText: string; off: string; offText: string };
  /** decorative band across the top of the page */
  band?: string;
  /** Custom theme: only the restaurant with this slug can use it. Templates leave this unset. */
  exclusiveTo?: string;
  /** Background behind the hero banner (website-style full-width banner instead of a blurred copy of the sign). */
  heroBackdrop?: string;
  /** Item names: font, all caps and letter spacing (default: the body font, normal case). */
  items?: { font?: string; upper?: boolean; tracking?: string };
  /** Font for descriptions and small text (default: the site's body font). */
  bodyFont?: string;
  /** Center section headings and descriptions. */
  center?: boolean;
  /** "stack": full-width sections with items in a grid (fine dining). Default: sections flow in two columns. */
  layout?: "flow" | "stack";
  /** Dotted line between an item name and its price (default on). */
  leader?: boolean;
  /** Fade sections and items in as they scroll into view (online only, off for reduced motion and print). */
  reveal?: boolean;
}

// ── fonts (CSS variables from lib/fonts.ts) ──
const F = {
  display: "var(--font-display)", serif: "var(--font-serif)", script: "var(--font-script)", marker: "var(--font-marker)",
  slab: "var(--font-slab)", bungee: "var(--font-bungee)", elegant: "var(--font-elegant)", round: "var(--font-round)",
  western: "var(--font-western)", gothic: "var(--font-gothic)", brush: "var(--font-brush)", bebas: "var(--font-bebas)",
  lobster: "var(--font-lobster)", abril: "var(--font-abril)", shrikhand: "var(--font-shrikhand)",
  classic: "var(--font-classic)", times: '"Times New Roman", Times, Georgia, serif',
};

// ── decorative bands ──
const B = {
  checker: "repeating-conic-gradient(#d62828 0% 25%, #ffffff 0% 50%) 0 0 / 28px 28px",
  checkerMint: "repeating-conic-gradient(#ff7aa2 0% 25%, #ffffff 0% 50%) 0 0 / 28px 28px",
  checkerBlack: "repeating-conic-gradient(#111111 0% 25%, #ffffff 0% 50%) 0 0 / 28px 28px",
  tricolore: "linear-gradient(90deg, #008c45 0 33.3%, #f4f5f0 33.3% 66.6%, #cd212a 66.6%)",
  raute: "repeating-linear-gradient(60deg, rgba(28,111,196,.9) 0 10px, transparent 10px 20px), repeating-linear-gradient(-60deg, rgba(28,111,196,.9) 0 10px, #fff 10px 20px)",
  gingham: "repeating-linear-gradient(90deg, rgba(232,93,63,.55) 0 12px, transparent 12px 24px), repeating-linear-gradient(0deg, rgba(232,93,63,.55) 0 12px, #fff 12px 24px)",
  ginghamBlue: "repeating-linear-gradient(90deg, rgba(59,111,182,.5) 0 12px, transparent 12px 24px), repeating-linear-gradient(0deg, rgba(59,111,182,.5) 0 12px, #fff 12px 24px)",
  rail: "repeating-linear-gradient(90deg, #f28c28 0 60px, #2a7f8f 60px 120px)",
  americana: "repeating-linear-gradient(90deg, #b22234 0 30px, #ffffff 30px 60px, #1f3a68 60px 90px)",
  lattice: "repeating-linear-gradient(90deg, #f2c14e 0 4px, transparent 4px 16px), repeating-linear-gradient(0deg, #f2c14e 0 4px, #8e1b1b 4px 16px)",
  jade: "repeating-linear-gradient(90deg, #1f7a5a 0 4px, transparent 4px 16px), repeating-linear-gradient(0deg, #1f7a5a 0 4px, #f6f3ea 4px 16px)",
  papel: "repeating-linear-gradient(90deg, #e63946 0 40px, #f4a261 40px 80px, #2a9d8f 80px 120px, #e9c46a 120px 160px, #8338ec 160px 200px)",
  papelNight: "repeating-linear-gradient(90deg, #ff4d8d 0 40px, #ffd23f 40px 80px, #3ee0c0 80px 120px, #9b5de5 120px 160px)",
  jersey: "repeating-linear-gradient(90deg, #ffffff 0 14px, #14532d 14px 28px)",
  scoreboard: "repeating-linear-gradient(90deg, #ff7a00 0 6px, transparent 6px 12px), #0b1a33",
  sprinkles: "repeating-linear-gradient(90deg, #ff5fa2 0 8px, #fff 8px 12px, #3ec7f0 12px 20px, #fff 20px 24px, #ffd23f 24px 32px, #fff 32px 36px, #7ed957 36px 44px, #fff 44px 48px)",
  sprinklesRetro: "repeating-linear-gradient(90deg, #e9a23b 0 8px, #fff5e6 8px 12px, #2aa198 12px 20px, #fff5e6 20px 24px, #d9534f 24px 32px, #fff5e6 32px 36px)",
  condiments: "repeating-linear-gradient(90deg, #d62828 0 50px, #f7c600 50px 100px)",
  hazard: "repeating-linear-gradient(45deg, #f7c600 0 14px, #111 14px 28px)",
  bamboo: "repeating-linear-gradient(90deg, #7a9a3a 0 34px, #55722a 34px 37px)",
  gold: "linear-gradient(90deg, transparent, #c9a54a 20%, #f0d78a 50%, #c9a54a 80%, transparent)",
  flame: "linear-gradient(90deg, #7a1d00, #ff6b1a 30%, #ffc23d 50%, #ff6b1a 70%, #7a1d00)",
  steppe: "repeating-linear-gradient(90deg, #1d4e89 0 22px, #f2b134 22px 30px, #c0392b 30px 38px, #f2b134 38px 46px)",
  rope: "repeating-linear-gradient(60deg, #c9a46a 0 6px, #9c7a44 6px 12px)",
  waves: "radial-gradient(circle at 10px -4px, transparent 12px, #0b3954 13px) 0 0 / 20px 14px repeat-x, #e8f3f9",
  pastry: "repeating-linear-gradient(90deg, #f6c6d0 0 30px, #fff 30px 36px, #cfe8d8 36px 66px, #fff 66px 72px)",
  sage: "linear-gradient(90deg, #8aa38b, #b9c9b0 50%, #8aa38b)",
  hops: "repeating-linear-gradient(90deg, #2e5e2a 0 24px, #c8a43a 24px 30px)",
  shamrock: "repeating-linear-gradient(90deg, #116530 0 30px, #f2c14e 30px 34px)",
  ember: "linear-gradient(90deg, #2b0d05, #ff4d00 50%, #2b0d05)",
  lighthouse: "repeating-linear-gradient(90deg, #c1272d 0 26px, #ffffff 26px 52px)",
  lobsterRope: "repeating-linear-gradient(60deg, #d8452e 0 6px, #f3e3c3 6px 12px)",
  oldBay: "repeating-linear-gradient(90deg, #f2c230 0 34px, #1b4f8a 34px 40px, #c8102e 40px 46px, #1b4f8a 46px 52px)",
  pearl: "linear-gradient(90deg, #cfd8dc, #ffffff 30%, #e8e1f0 50%, #ffffff 70%, #cfd8dc)",
  basket: "repeating-linear-gradient(90deg, rgba(20,60,120,.75) 0 10px, transparent 10px 20px), repeating-linear-gradient(0deg, rgba(20,60,120,.75) 0 10px, #fff 10px 20px)",
  mardiGras: "repeating-linear-gradient(90deg, #5b2a86 0 30px, #1e8a4c 30px 60px, #f2c230 60px 90px)",
  tiki: "repeating-linear-gradient(90deg, #8a5a2b 0 22px, #c48a4a 22px 26px, #2bb3a3 26px 30px, #c48a4a 30px 34px)",
};

// ── page textures ──
const wood = (c: string) => `repeating-linear-gradient(0deg, rgba(0,0,0,.10) 0 2px, transparent 2px 11px), repeating-linear-gradient(90deg, rgba(255,255,255,.03) 0 1px, transparent 1px 90px), ${c}`;
const glowTop = (rgba: string, c: string) => `radial-gradient(ellipse at 50% 0%, ${rgba}, transparent 55%), ${c}`;
const slate = (c: string) => `radial-gradient(circle at 20% 10%, rgba(255,255,255,.06), transparent 40%), radial-gradient(circle at 80% 60%, rgba(255,255,255,.05), transparent 45%), ${c}`;
const paper = (c: string) => `radial-gradient(circle at 30% 20%, rgba(255,255,255,.25), transparent 50%), ${c}`;

type Opts = {
  id: string; label: string; group: ThemeGroup; blurb: string; dark: boolean;
  page: string; text: string; muted: string; accents: [string, string]; price?: string;
  font: string; upper?: boolean; tracking?: string; size?: number; glow?: boolean;
  card: CardStyle; radius?: number; cardBg?: string; border?: string;
  chipOn?: string; chipText?: string; band?: string; exclusiveTo?: string;
  items?: ThemeTokens["items"]; bodyFont?: string; center?: boolean; layout?: "flow" | "stack"; leader?: boolean; reveal?: boolean;
};
function t(o: Opts): ThemeTokens {
  return {
    id: o.id, label: o.label, group: o.group, blurb: o.blurb, dark: o.dark,
    page: o.page, text: o.text, muted: o.muted, accents: o.accents, price: o.price ?? o.accents[0],
    heading: { font: o.font, transform: o.upper ? "uppercase" : "none", tracking: o.tracking ?? "0", size: o.size ?? 1.9, glow: !!o.glow },
    card: { bg: o.cardBg ?? (o.dark ? "rgba(255,255,255,.04)" : "#ffffff"), border: o.border ?? "accent", style: o.card, radius: o.radius ?? 12 },
    chip: {
      on: o.chipOn ?? o.accents[0], onText: o.chipText ?? "#ffffff",
      off: o.dark ? "rgba(255,255,255,.08)" : "#ffffff", offText: o.text,
    },
    band: o.band, exclusiveTo: o.exclusiveTo,
    items: o.items, bodyFont: o.bodyFont, center: o.center, layout: o.layout, leader: o.leader, reveal: o.reveal,
  };
}

/** Shared settings for the Fine Dining family: stacked sections, item grid, centered headings, divider lines, reveal. */
const FINE = { card: "divider" as const, radius: 0, cardBg: "transparent", center: true, layout: "stack" as const, leader: false, reveal: true, upper: true };

const LIST: ThemeTokens[] = [
  // ───────────── Fine Dining ─────────────
  t({ id: "prime", label: "Prime", group: "Fine Dining", blurb: "Black, cream and one deep crimson line. Classic steakhouse.", dark: true,
      ...FINE, page: "#111111", text: "#f5f0e6", muted: "rgba(245,240,230,.72)", accents: ["#f5f0e6", "#f5f0e6"], price: "#f5f0e6", border: "#a93439",
      font: F.display, tracking: "0.12em", size: 1.7, chipOn: "#a93439", chipText: "#f5f0e6",
      bodyFont: F.times, items: { font: F.times, upper: true, tracking: "0.18em" } }),
  t({ id: "prime-ivory", label: "Prime Ivory", group: "Fine Dining", blurb: "The same steakhouse look on ivory linen.", dark: false,
      ...FINE, page: "#f5f0e6", text: "#141210", muted: "#5b544b", accents: ["#141210", "#141210"], price: "#141210", border: "#a93439",
      font: F.display, tracking: "0.12em", size: 1.7, chipOn: "#141210", chipText: "#f5f0e6",
      bodyFont: F.times, items: { font: F.times, upper: true, tracking: "0.18em" } }),
  t({ id: "supper-club", label: "Supper Club", group: "Fine Dining", blurb: "Bottle green and brass. Martinis and a piano.", dark: true,
      ...FINE, page: glowTop("rgba(201,165,74,.10)", "#0f2019"), text: "#efe6d2", muted: "rgba(239,230,210,.7)", accents: ["#c9a54a", "#c9a54a"], price: "#e3c77a", border: "#c9a54a",
      font: F.classic, tracking: "0.14em", size: 1.6, chipOn: "#c9a54a", chipText: "#0f2019",
      items: { font: F.classic, upper: true, tracking: "0.12em" } }),
  t({ id: "velvet", label: "Velvet", group: "Fine Dining", blurb: "Burgundy and champagne with elegant italics.", dark: true,
      ...FINE, upper: false, page: glowTop("rgba(240,215,160,.10)", "#2a0d14"), text: "#f6ead8", muted: "rgba(246,234,216,.7)", accents: ["#ecd3a0", "#ecd3a0"], price: "#ecd3a0", border: "#ecd3a0",
      font: F.elegant, tracking: "0.02em", size: 2.3, chipOn: "#ecd3a0", chipText: "#2a0d14",
      items: { font: F.elegant, upper: true, tracking: "0.14em" } }),
  t({ id: "black-tie", label: "Black Tie", group: "Fine Dining", blurb: "Pure black and white. Engraved capitals.", dark: true,
      ...FINE, page: "#050505", text: "#ffffff", muted: "rgba(255,255,255,.66)", accents: ["#ffffff", "#ffffff"], price: "#ffffff", border: "#ffffff",
      font: F.classic, tracking: "0.22em", size: 1.5, chipOn: "#ffffff", chipText: "#050505",
      items: { font: F.classic, upper: true, tracking: "0.16em" } }),
  t({ id: "cellar", label: "Cellar", group: "Fine Dining", blurb: "Charcoal and wine red on parchment-cream type.", dark: true,
      ...FINE, upper: false, page: "#1c1a19", text: "#ede4d3", muted: "rgba(237,228,211,.7)", accents: ["#ede4d3", "#ede4d3"], price: "#d9a6a0", border: "#8c2f39",
      font: F.serif, tracking: "0.01em", size: 2, chipOn: "#8c2f39", chipText: "#ede4d3",
      bodyFont: F.times, items: { font: F.times, upper: true, tracking: "0.14em" } }),
  // ───────────── Bars & Pubs ─────────────
  t({ id: "neon", label: "Neon Bar", group: "Bars & Pubs", blurb: "Dark with glowing pink and amber signs.", dark: true,
      page: glowTop("rgba(255,60,172,.12)", "#0b0710"), text: "#f7f3f8", muted: "#b3a7b8", accents: ["#ff3cac", "#ffb020"], price: "#ffd166",
      font: F.display, upper: true, tracking: "0.02em", glow: true, card: "glow", radius: 16, cardBg: "rgba(0,0,0,.4)" }),
  t({ id: "neon-lime", label: "Neon Lime", group: "Bars & Pubs", blurb: "Electric green and violet on black.", dark: true,
      page: glowTop("rgba(124,255,79,.10)", "#07090a"), text: "#f1f7ef", muted: "#a5b3a1", accents: ["#7cff4f", "#b388ff"], price: "#d4ff7a",
      font: F.bebas, upper: true, tracking: "0.04em", size: 2.2, glow: true, card: "glow", radius: 8, cardBg: "rgba(0,0,0,.45)", chipText: "#07090a" }),
  t({ id: "sports", label: "Sports Bar", group: "Bars & Pubs", blurb: "Turf green and jersey stripes. Game day.", dark: true,
      page: `repeating-linear-gradient(0deg, rgba(255,255,255,.05) 0 2px, transparent 2px 80px), #0f3d22`,
      text: "#f4f8f2", muted: "#b9cdb9", accents: ["#ffffff", "#ffc94a"], price: "#ffc94a",
      font: F.bebas, upper: true, tracking: "0.05em", size: 2.3, card: "solid", radius: 6, cardBg: "rgba(0,0,0,.25)", chipOn: "#ffc94a", chipText: "#0f3d22", band: B.jersey }),
  t({ id: "sports-night", label: "Game Night", group: "Bars & Pubs", blurb: "Scoreboard navy with stadium orange.", dark: true,
      page: glowTop("rgba(255,122,0,.14)", "#0b1a33"), text: "#eef3fb", muted: "#9fb1cc", accents: ["#ff7a00", "#5ec2ff"], price: "#ffb257",
      font: F.bungee, upper: true, size: 1.6, card: "stripe", radius: 6, cardBg: "rgba(255,255,255,.05)", band: B.scoreboard }),
  t({ id: "chalkboard", label: "Chalkboard", group: "Bars & Pubs", blurb: "Hand-written look on slate. Cafes and pubs.", dark: true,
      page: slate("#2b2f2a"), text: "#f1f1e8", muted: "#c9c9bd", accents: ["#f2e394", "#f4a6a6"], price: "#f2e394",
      font: F.marker, tracking: "0.01em", size: 2, card: "dashed", radius: 10, cardBg: "transparent", chipText: "#2b2f2a" }),
  t({ id: "chalkboard-green", label: "Green Board", group: "Bars & Pubs", blurb: "Schoolhouse green board with white chalk.", dark: true,
      page: slate("#23402f"), text: "#f4f6ef", muted: "#c3cfc0", accents: ["#ffffff", "#9ee6ff"], price: "#ffffff",
      font: F.marker, size: 2, card: "dashed", radius: 4, cardBg: "transparent", chipText: "#23402f" }),
  t({ id: "pub", label: "Irish Pub", group: "Bars & Pubs", blurb: "Dark wood, emerald and brass.", dark: true,
      page: wood("#2a1c12"), text: "#f6eedc", muted: "#cdbb9a", accents: ["#4cc27a", "#e3b54a"], price: "#e3b54a",
      font: F.elegant, size: 2.2, card: "double", radius: 4, cardBg: "rgba(0,0,0,.22)", chipText: "#1a120b", band: B.shamrock }),

  // ───────────── American ─────────────
  t({ id: "classic", label: "Classic", group: "American", blurb: "Clean and light. Works for anything.", dark: false,
      page: "#faf7f2", text: "#171717", muted: "#57534e", accents: ["#171717", "#171717"],
      font: F.serif, card: "rule", radius: 0, cardBg: "transparent", border: "#171717" }),
  t({ id: "classic-night", label: "Classic Night", group: "American", blurb: "The classic look in black and warm white.", dark: true,
      page: "#121212", text: "#f3efe8", muted: "#a8a29e", accents: ["#f3efe8", "#d6b98c"], price: "#d6b98c",
      font: F.serif, card: "rule", radius: 0, cardBg: "transparent", chipText: "#121212" }),
  t({ id: "diner", label: "50s Diner", group: "American", blurb: "Red, white and chrome. Checkerboard and cursive.", dark: false,
      page: "#fdf6e3", text: "#1d1d1f", muted: "#5b5b5f", accents: ["#d62828", "#1b998b"],
      font: F.script, size: 2.1, card: "solid", radius: 18, band: B.checker }),
  t({ id: "diner-mint", label: "Malt Shop", group: "American", blurb: "Mint and bubblegum pink soda-fountain look.", dark: false,
      page: "#effaf5", text: "#20323a", muted: "#58707a", accents: ["#ff5f8f", "#18a999"],
      font: F.lobster, size: 2.1, card: "solid", radius: 22, band: B.checkerMint }),
  t({ id: "family", label: "Family Diner", group: "American", blurb: "Warm, friendly and easy to read.", dark: false,
      page: "#fffaf3", text: "#22303a", muted: "#5d6b75", accents: ["#2a7f8f", "#f28c28"], price: "#d9480f",
      font: F.round, size: 1.8, card: "stripe", radius: 20, band: B.rail }),
  t({ id: "hometown", label: "Hometown", group: "American", blurb: "Red, white and blue small-town Americana.", dark: false,
      page: "#fbf8f1", text: "#1c2a44", muted: "#56607a", accents: ["#b22234", "#1f3a68"],
      font: F.slab, upper: true, size: 1.6, card: "double", radius: 8, band: B.americana }),
  t({ id: "burger", label: "Burger Joint", group: "American", blurb: "Ketchup and mustard, loud and hungry.", dark: false,
      page: "#fff6df", text: "#2a1a0f", muted: "#6b5640", accents: ["#d62828", "#e0a800"], price: "#d62828",
      font: F.shrikhand, size: 2, card: "solid", radius: 14, band: B.condiments }),
  t({ id: "burger-smash", label: "Smash Burger", group: "American", blurb: "Black and yellow street-food style.", dark: true,
      page: "#111111", text: "#fafafa", muted: "#b5b5b5", accents: ["#f7c600", "#ff4d2e"], price: "#f7c600",
      font: F.bungee, upper: true, size: 1.6, card: "solid", radius: 4, cardBg: "#1b1b1b", chipText: "#111111", band: B.hazard }),
  t({ id: "breakfast", label: "Breakfast", group: "American", blurb: "Sunny yellow and gingham. Pancakes and eggs.", dark: false,
      page: "#fff8dc", text: "#33261a", muted: "#6e5a44", accents: ["#e85d3f", "#e0a100"], price: "#c2410c",
      font: F.round, card: "dashed", radius: 18, band: B.gingham }),
  t({ id: "breakfast-blue", label: "Blue Plate", group: "American", blurb: "Blue gingham and butter yellow. Brunch spots.", dark: false,
      page: "#f5f8fc", text: "#1f2d44", muted: "#5a6a82", accents: ["#3b6fb6", "#e8a317"], price: "#2b5797",
      font: F.lobster, size: 2, card: "dashed", radius: 16, band: B.ginghamBlue }),

  // ───────────── Grill & BBQ ─────────────
  t({ id: "firegrill", label: "Fire Grill", group: "Grill & BBQ", blurb: "Charred dark with ember orange.", dark: true,
      page: glowTop("rgba(255,107,26,.22)", "#140c08"), text: "#fbeee4", muted: "#c7a995", accents: ["#ff6b1a", "#ffb703"], price: "#ffb703",
      font: F.slab, upper: true, tracking: "0.03em", size: 1.7, card: "solid", radius: 6, cardBg: "rgba(255,255,255,.03)", chipText: "#140c08" }),
  t({ id: "woodfired", label: "Wood-Fired", group: "Grill & BBQ", blurb: "Brick red and ash grey. Ovens and flatbreads.", dark: false,
      page: "#efe9e2", text: "#2c2420", muted: "#6c605a", accents: ["#a63d2a", "#4f5b62"],
      font: F.display, upper: true, tracking: "0.04em", size: 1.8, card: "stripe", radius: 4, band: B.ember }),
  t({ id: "bbq", label: "Barbecue", group: "Grill & BBQ", blurb: "Butcher paper and smokehouse red.", dark: false,
      page: paper("#d9bf94"), text: "#2a1a10", muted: "#5a4130", accents: ["#9b2226", "#2a1a10"],
      font: F.western, upper: true, tracking: "0.02em", size: 1.7, card: "solid", radius: 4, cardBg: "rgba(255,250,240,.35)" }),
  t({ id: "pitmaster", label: "Pitmaster", group: "Grill & BBQ", blurb: "Black iron and sauce red. Ribs and brisket.", dark: true,
      page: glowTop("rgba(155,34,38,.25)", "#151110"), text: "#f5ece4", muted: "#bfae9f", accents: ["#e04a3f", "#e9b872"], price: "#e9b872",
      font: F.western, upper: true, size: 1.7, card: "double", radius: 2, cardBg: "rgba(255,255,255,.03)" }),
  t({ id: "smokeshack", label: "Smoke Shack", group: "Grill & BBQ", blurb: "Weathered barn wood and rusty orange.", dark: true,
      page: wood("#3a261a"), text: "#f7ecdd", muted: "#cfb79b", accents: ["#ff8c42", "#f2d16b"], price: "#f2d16b",
      font: F.western, upper: true, size: 1.6, card: "dashed", radius: 4, cardBg: "rgba(0,0,0,.2)", chipText: "#2a1a10" }),
  t({ id: "hickory", label: "Hickory", group: "Grill & BBQ", blurb: "Light pine boards with smoky brown ink.", dark: false,
      page: wood("#e9d3a8"), text: "#2d1f12", muted: "#654c33", accents: ["#7a3b17", "#355e3b"],
      font: F.slab, upper: true, size: 1.6, card: "solid", radius: 4, cardBg: "rgba(255,250,240,.55)" }),
  t({ id: "steakhouse", label: "Steakhouse", group: "Grill & BBQ", blurb: "Oxblood and gold. Dinner-out elegance.", dark: true,
      page: glowTop("rgba(201,165,74,.12)", "#1a0f0f"), text: "#f6eee2", muted: "#bba98f", accents: ["#d8b768", "#c96a5a"], price: "#d8b768",
      font: F.abril, size: 2, card: "rule", radius: 0, cardBg: "transparent", chipText: "#1a0f0f", band: B.gold }),
  t({ id: "chophouse", label: "Chophouse", group: "Grill & BBQ", blurb: "Cream linen, black ink and a gold rule.", dark: false,
      page: "#f7f2e8", text: "#1a1714", muted: "#5d554b", accents: ["#1a1714", "#9a7a2f"], price: "#1a1714",
      font: F.abril, size: 2, card: "double", radius: 0, border: "#1a1714", band: B.gold }),
  t({ id: "mongolian", label: "Mongolian Grill", group: "Grill & BBQ", blurb: "Charcoal and flame. Build-your-bowl grills.", dark: true,
      page: glowTop("rgba(255,107,26,.20)", "#18130f"), text: "#fbf0e4", muted: "#c9b19a", accents: ["#ff7a1a", "#e8c36a"], price: "#ffb04a",
      font: F.brush, size: 2.3, card: "solid", radius: 8, cardBg: "rgba(255,255,255,.03)", chipText: "#18130f", band: B.flame }),
  t({ id: "khan", label: "Steppe", group: "Grill & BBQ", blurb: "Sky blue, saffron and red of the steppe.", dark: false,
      page: "#f4f1e8", text: "#1b2a3d", muted: "#566476", accents: ["#1d4e89", "#c0392b"],
      font: F.brush, size: 2.3, card: "stripe", radius: 8, band: B.steppe }),

  // ───────────── International ─────────────
  t({ id: "italian", label: "Italian", group: "International", blurb: "Trattoria cream with the tricolore.", dark: false,
      page: "#fbf6ec", text: "#2b2118", muted: "#6b5a4a", accents: ["#a4161a", "#2d6a4f"],
      font: F.elegant, tracking: "0.01em", size: 2.2, card: "rule", radius: 0, cardBg: "transparent", chipOn: "#2d6a4f", band: B.tricolore }),
  t({ id: "osteria", label: "Osteria", group: "International", blurb: "Deep olive and wine by candlelight.", dark: true,
      page: glowTop("rgba(214,170,90,.12)", "#1d2118"), text: "#f3ecdc", muted: "#bfb79f", accents: ["#e0b860", "#c0554f"], price: "#e0b860",
      font: F.elegant, size: 2.2, card: "double", radius: 2, cardBg: "transparent", chipText: "#1d2118" }),
  t({ id: "cantina", label: "Cantina", group: "International", blurb: "Bright and festive. Mexican and Tex-Mex.", dark: false,
      page: "#fff4e0", text: "#2d1e12", muted: "#6b5442", accents: ["#e63946", "#2a9d8f"],
      font: F.bungee, upper: true, size: 1.6, card: "stripe", radius: 14, chipOn: "#2a9d8f", band: B.papel }),
  t({ id: "mezcal", label: "Mezcal Night", group: "International", blurb: "Midnight teal with hot pink and marigold.", dark: true,
      page: glowTop("rgba(255,77,141,.14)", "#0d2328"), text: "#f6f1e9", muted: "#a9c0c1", accents: ["#ff4d8d", "#ffd23f"], price: "#ffd23f",
      font: F.shrikhand, size: 2, card: "stripe", radius: 12, cardBg: "rgba(255,255,255,.05)", band: B.papelNight }),
  t({ id: "chinese", label: "Chinese", group: "International", blurb: "Lacquer red and gold.", dark: true,
      page: glowTop("rgba(242,193,78,.18)", "#5c0b0e"), text: "#fff4dc", muted: "#e9c9a0", accents: ["#f2c14e", "#ff9f80"], price: "#f2c14e",
      font: F.brush, tracking: "0.02em", size: 2.2, card: "double", radius: 6, cardBg: "rgba(0,0,0,.18)", chipText: "#5c0b0e", band: B.lattice }),
  t({ id: "jade", label: "Jade Garden", group: "International", blurb: "Rice paper white with jade and red.", dark: false,
      page: "#f6f3ea", text: "#1f2a26", muted: "#5b6a63", accents: ["#1f7a5a", "#b3261e"],
      font: F.brush, size: 2.2, card: "double", radius: 4, band: B.jade }),
  t({ id: "sushi", label: "Sushi Bar", group: "International", blurb: "Clean white, ink black and a red sun.", dark: false,
      page: "#fbfaf7", text: "#141414", muted: "#5f5f5f", accents: ["#141414", "#c8102e"], price: "#c8102e",
      font: F.brush, size: 2.2, card: "rule", radius: 0, cardBg: "transparent", band: B.bamboo }),
  t({ id: "omakase", label: "Omakase", group: "International", blurb: "Black lacquer and quiet gold.", dark: true,
      page: "#0e0e0e", text: "#f2eee6", muted: "#a39e93", accents: ["#cfae62", "#e0574a"], price: "#cfae62",
      font: F.elegant, upper: true, tracking: "0.12em", size: 1.7, card: "rule", radius: 0, cardBg: "transparent", chipText: "#0e0e0e", band: B.gold }),
  t({ id: "german", label: "German", group: "International", blurb: "Beer-hall blackletter with Bavarian blue.", dark: false,
      page: "#f6f1e4", text: "#1f2328", muted: "#545b63", accents: ["#1c4f8c", "#7a2e1d"],
      font: F.gothic, tracking: "0.01em", size: 2.2, card: "double", radius: 6, cardBg: "#fffdf7", band: B.raute }),
  t({ id: "biergarten", label: "Biergarten", group: "International", blurb: "Hop green and lager gold.", dark: true,
      page: wood("#1f2a1b"), text: "#f4efdc", muted: "#c3c2a3", accents: ["#e9c349", "#9fd36b"], price: "#e9c349",
      font: F.gothic, size: 2.2, card: "solid", radius: 6, cardBg: "rgba(0,0,0,.22)", chipText: "#1f2a1b", band: B.hops }),

  // ───────────── Seafood ─────────────
  t({ id: "seafood", label: "Seafood Shack", group: "Seafood", blurb: "Navy and coral, coastal and crisp.", dark: false,
      page: "linear-gradient(180deg, #e8f3f9, #f7fbfd 40%)", text: "#0b2a3c", muted: "#4a6576", accents: ["#0b3954", "#ff5a5f"], price: "#087e8b",
      font: F.serif, card: "double", radius: 12, band: B.waves }),
  t({ id: "dockside", label: "Dockside", group: "Seafood", blurb: "Deep harbor blue with rope and brass.", dark: true,
      page: glowTop("rgba(94,194,255,.10)", "#0a1f30"), text: "#eef5f8", muted: "#9db4c2", accents: ["#e8b45a", "#6fd3e0"], price: "#e8b45a",
      font: F.slab, upper: true, size: 1.6, card: "dashed", radius: 8, cardBg: "rgba(255,255,255,.04)", chipText: "#0a1f30", band: B.rope }),

  t({ id: "lighthouse", label: "Lighthouse", group: "Seafood", blurb: "Red and white stripes on coastal navy.", dark: false,
      page: "#f8f6f1", text: "#12233a", muted: "#4d5b6e", accents: ["#c1272d", "#12233a"],
      font: F.display, upper: true, tracking: "0.04em", size: 1.8, card: "stripe", radius: 6, band: B.lighthouse }),
  t({ id: "lobster", label: "Lobster Shack", group: "Seafood", blurb: "New England red, rope and weathered shingle.", dark: false,
      page: "#f3eee4", text: "#2b2420", muted: "#665b52", accents: ["#c8371f", "#2f5d7c"],
      font: F.slab, upper: true, size: 1.6, card: "solid", radius: 4, band: B.lobsterRope }),
  t({ id: "crabhouse", label: "Crab House", group: "Seafood", blurb: "Brown paper, Old Bay yellow and crab red.", dark: false,
      page: paper("#d8c29a"), text: "#231a12", muted: "#5a4834", accents: ["#c8102e", "#1b4f8a"],
      font: F.bungee, upper: true, size: 1.5, card: "dashed", radius: 6, cardBg: "rgba(255,250,240,.45)", band: B.oldBay }),
  t({ id: "oyster", label: "Oyster Bar", group: "Seafood", blurb: "Slate grey, pearl and champagne. Raw bar elegant.", dark: true,
      page: glowTop("rgba(232,225,240,.10)", "#1d2328"), text: "#f1f2f0", muted: "#a9b2b7", accents: ["#e8dcc0", "#9fc6c9"], price: "#e8dcc0",
      font: F.elegant, upper: true, tracking: "0.12em", size: 1.7, card: "rule", radius: 0, cardBg: "transparent", chipText: "#1d2328", band: B.pearl }),
  t({ id: "fishfry", label: "Fish Fry", group: "Seafood", blurb: "Paper-lined basket check. Friday fish fries.", dark: false,
      page: "#fbfaf5", text: "#1a2433", muted: "#556174", accents: ["#143c78", "#e0761b"],
      font: F.lobster, size: 2.1, card: "solid", radius: 14, band: B.basket }),
  t({ id: "cajun", label: "Cajun Boil", group: "Seafood", blurb: "Mardi Gras purple, green and gold. Crawfish boils.", dark: true,
      page: glowTop("rgba(242,194,48,.14)", "#1c1226"), text: "#f7f1e6", muted: "#c3b6cf", accents: ["#f2c230", "#4cc47a"], price: "#f2c230",
      font: F.western, upper: true, size: 1.6, card: "double", radius: 6, cardBg: "rgba(255,255,255,.04)", chipText: "#1c1226", band: B.mardiGras }),
  t({ id: "island", label: "Island Grill", group: "Seafood", blurb: "Tiki bamboo, lagoon teal and mango.", dark: false,
      page: "linear-gradient(180deg, #e3f7f3, #fffaf0 45%)", text: "#1d2f2c", muted: "#55706b", accents: ["#ff7a3d", "#139a8a"],
      font: F.shrikhand, size: 1.9, card: "stripe", radius: 18, band: B.tiki }),

  // ───────────── Café & Bakery ─────────────
  t({ id: "coffee", label: "Coffee House", group: "Café & Bakery", blurb: "Espresso browns on cream.", dark: false,
      page: "linear-gradient(180deg, #f3e9dc, #faf5ee 45%)", text: "#3b2a20", muted: "#7a6252", accents: ["#5c3d2e", "#b07d4f"],
      font: F.elegant, tracking: "0.02em", size: 2.1, card: "double", radius: 4, cardBg: "rgba(255,255,255,.55)" }),
  t({ id: "espresso", label: "Espresso Bar", group: "Café & Bakery", blurb: "Dark roast with crema and copper.", dark: true,
      page: glowTop("rgba(201,140,80,.15)", "#1e1410"), text: "#f4e9dc", muted: "#c1a993", accents: ["#d9a066", "#e8d3b0"], price: "#d9a066",
      font: F.serif, size: 1.9, card: "rule", radius: 0, cardBg: "transparent", chipText: "#1e1410" }),
  t({ id: "bakery", label: "Bakery", group: "Café & Bakery", blurb: "Strawberry, pistachio and cream.", dark: false,
      page: "#fff7f4", text: "#3a2a2a", muted: "#7a6363", accents: ["#d9577a", "#5f9e7a"],
      font: F.script, size: 2, card: "solid", radius: 24, band: B.pastry }),
  t({ id: "patisserie", label: "Pâtisserie", group: "Café & Bakery", blurb: "French cream and sage with fine lettering.", dark: false,
      page: "#f8f5ee", text: "#2f3b30", muted: "#6a756a", accents: ["#5f7a60", "#b88a5a"],
      font: F.elegant, upper: true, tracking: "0.14em", size: 1.6, card: "rule", radius: 0, cardBg: "transparent", band: B.sage }),
  t({ id: "donut", label: "Donut Shop", group: "Café & Bakery", blurb: "Pink frosting and rainbow sprinkles.", dark: false,
      page: "#fff1f6", text: "#3b2433", muted: "#7a5a6c", accents: ["#ff4f9a", "#8a5a3c"], price: "#e23d86",
      font: F.shrikhand, size: 2, card: "solid", radius: 28, band: B.sprinkles }),
  t({ id: "donut-retro", label: "Glazed", group: "Café & Bakery", blurb: "Retro chocolate, teal and honey glaze.", dark: false,
      page: "#fff5e6", text: "#3a2416", muted: "#7a5a44", accents: ["#7a4421", "#1f9a8f"], price: "#c56a1b",
      font: F.lobster, size: 2.1, card: "stripe", radius: 20, band: B.sprinklesRetro }),

  // ───────────── Custom (one restaurant each) ─────────────
  {
    id: "rox", label: "On The Rox", group: "Custom", blurb: "Custom theme: cyan and magenta neon on the brick wall from ontherox.bar.", dark: true,
    page: "radial-gradient(ellipse at 50% 30%, rgba(0,0,0,0), rgba(0,0,0,.7) 90%), linear-gradient(rgba(0,0,0,.12), rgba(0,0,0,.12)), url(/tenants/on-the-rox/brick.jpg) center top / 64vw auto repeat, #07070d", text: "#f5f5f5", muted: "#a3a3a3", accents: ["#38bdf8", "#e879f9"], price: "#a5f3fc",
    heading: { font: "var(--font-display)", transform: "uppercase", tracking: "0.02em", size: 1.9, glow: true },
    card: { bg: "rgba(5,5,10,.72)", border: "accent", style: "glow", radius: 16 },
    chip: { on: "#22d3ee", onText: "#000", off: "rgba(0,0,0,.55)", offText: "#e5e5e5" },
    exclusiveTo: "on-the-rox",
    // the same wood-plank wall as the ontherox.bar banner
    heroBackdrop: "url(/tenants/on-the-rox/wood.jpg) center / auto 100% repeat-x, #1a0f0a",
  },
];

export const THEMES: Record<ThemeId, ThemeTokens> = Object.fromEntries(LIST.map((x) => [x.id, x]));

/** Templates anyone can pick (custom themes left out). */
export const THEME_LIST = LIST.filter((x) => !x.exclusiveTo);

/** What a restaurant can pick: its own custom themes first, then every template. */
export const themesFor = (slug?: string) => [
  ...LIST.filter((x) => x.exclusiveTo && x.exclusiveTo === slug),
  ...THEME_LIST,
];

/**
 * An owner's changes on top of a template. Saved in the restaurant's own layout, so once they customize, the result
 * is their theme: no other restaurant has it. Only the fields they changed are stored.
 */
export interface ThemeCustom {
  page?: string;
  text?: string;
  muted?: string;
  accents?: [string, string];
  price?: string;
  font?: string;
  card?: CardStyle;
  radius?: number;
  /** null hides the template's band */
  band?: string | null;
}

export const FONT_CHOICES: { label: string; value: string }[] = [
  { label: "Bold condensed", value: F.display }, { label: "Tall sports", value: F.bebas },
  { label: "Classic serif", value: F.serif }, { label: "Elegant serif", value: F.elegant },
  { label: "Fat serif", value: F.abril }, { label: "Slab", value: F.slab },
  { label: "Engraved capitals", value: F.classic },
  { label: "Western", value: F.western }, { label: "Blackletter", value: F.gothic },
  { label: "Retro script", value: F.script }, { label: "Diner script", value: F.lobster },
  { label: "Chunky script", value: F.shrikhand }, { label: "Chalk marker", value: F.marker },
  { label: "Brush", value: F.brush }, { label: "Rounded", value: F.round }, { label: "Blocky", value: F.bungee },
];

export const CARD_CHOICES: { label: string; value: CardStyle }[] = [
  { label: "Line on top", value: "rule" }, { label: "Solid box", value: "solid" }, { label: "Double line", value: "double" },
  { label: "Dashed", value: "dashed" }, { label: "Color strip", value: "stripe" }, { label: "Glow", value: "glow" },
  { label: "Center line", value: "divider" },
];

const HEX = /^#[0-9a-f]{6}$/i;
/** Perceived brightness 0–1 of a #rrggbb colour */
export function lightness(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}
const inkOn = (hex: string) => (HEX.test(hex) && lightness(hex) > 0.6 ? "#111111" : "#ffffff");

export function applyCustom(base: ThemeTokens, c?: ThemeCustom | null): ThemeTokens {
  if (!c || Object.keys(c).length === 0) return base;
  const dark = c.page && HEX.test(c.page) ? lightness(c.page) < 0.45 : base.dark;
  const text = c.text ?? base.text;
  const accents = c.accents ?? base.accents;
  const chipOn = c.accents ? accents[0] : base.chip.on;
  return {
    ...base,
    dark,
    page: c.page ?? base.page,
    text,
    muted: c.muted ?? (c.text ? `${text}b3` : base.muted),
    accents,
    price: c.price ?? (c.accents ? accents[0] : base.price),
    heading: { ...base.heading, font: c.font ?? base.heading.font },
    card: {
      ...base.card,
      style: c.card ?? base.card.style,
      radius: c.radius ?? base.card.radius,
      bg: c.page && dark !== base.dark ? (dark ? "rgba(255,255,255,.04)" : "#ffffff") : base.card.bg,
    },
    chip: {
      on: chipOn, onText: c.accents ? inkOn(chipOn) : base.chip.onText,
      off: dark ? "rgba(255,255,255,.08)" : "#ffffff", offText: text,
    },
    band: c.band === null ? undefined : c.band ?? base.band,
  };
}

/**
 * Resolve the theme a restaurant's menu renders with: the template (a custom theme only for its owner; anyone else
 * gets Classic), then the owner's own changes on top.
 */
export function themeFor(id?: string, slug?: string, custom?: ThemeCustom | null): ThemeTokens {
  const x = THEMES[id ?? "classic"] ?? THEMES.classic;
  return applyCustom(x.exclusiveTo && x.exclusiveTo !== slug ? THEMES.classic : x, custom);
}

/** Inline styles for a section card in this theme */
export function cardStyle(t: ThemeTokens, i: number): CSSProperties {
  const accent = t.accents[i % 2];
  const border = t.card.border === "accent" ? accent : t.card.border;
  const base: CSSProperties = { background: t.card.bg, borderRadius: t.card.radius };
  switch (t.card.style) {
    case "glow":
      return { ...base, border: `2px solid ${border}`, boxShadow: `0 0 18px ${border}40, inset 0 0 14px ${border}1f`, padding: 20 };
    case "rule":
      return { ...base, borderTop: `2px solid ${border}`, paddingTop: 14 };
    case "solid":
      return { ...base, border: `3px solid ${border}`, boxShadow: t.dark ? "none" : `6px 6px 0 ${t.accents[(i + 1) % 2]}33`, padding: 20 };
    case "dashed":
      return { ...base, border: `2px dashed ${border}99`, padding: 20 };
    case "double":
      return { ...base, border: `4px double ${border}`, padding: 20 };
    case "stripe":
      return { ...base, borderTop: `8px solid ${border}`, boxShadow: "0 2px 10px rgba(0,0,0,.06)", padding: 20 };
    case "divider":
      // a short centered line above every section after the first (fine dining)
      return { ...base, background: i === 0 ? base.background : `linear-gradient(${border}, ${border}) top center / 12rem 1.5px no-repeat, ${base.background}`, paddingTop: i === 0 ? 0 : 40 };
  }
}

export function headingStyle(t: ThemeTokens, i: number, scale = 1): CSSProperties {
  const color = t.accents[i % 2];
  return {
    fontFamily: t.heading.font, textTransform: t.heading.transform, letterSpacing: t.heading.tracking,
    fontSize: `${t.heading.size * scale}em`, lineHeight: 1.05, color, textAlign: t.center ? "center" : undefined,
    textShadow: t.heading.glow ? `0 0 12px ${color}99` : undefined, fontWeight: 700,
  };
}

/** Item-name style for a theme (fine dining uses spaced capitals). */
export function itemNameStyle(t: ThemeTokens): CSSProperties {
  if (!t.items) return {};
  return { fontFamily: t.items.font, textTransform: t.items.upper ? "uppercase" : undefined, letterSpacing: t.items.tracking };
}
