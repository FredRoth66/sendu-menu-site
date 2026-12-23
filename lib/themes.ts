import type { CSSProperties } from "react";

// Pre-made menu themes. One theme drives the online menu, the builder preview and the printed menu.
export type ThemeId =
  | "classic" | "neon" | "diner" | "chalkboard" | "firegrill" | "cantina" | "seafood"
  | "italian" | "family" | "coffee" | "bbq" | "german" | "breakfast" | "chinese"
  // custom themes, each owned by one restaurant
  | "rox";

export interface ThemeTokens {
  id: ThemeId;
  label: string;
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
  card: { bg: string; border: string; style: "glow" | "rule" | "solid" | "dashed" | "double" | "stripe"; radius: number };
  chip: { on: string; onText: string; off: string; offText: string };
  /** decorative band across the top of the page */
  band?: string;
  /** Custom theme: only the restaurant with this slug can use it. Templates leave this unset. */
  exclusiveTo?: string;
}

const checker = "repeating-conic-gradient(#d62828 0% 25%, #ffffff 0% 50%) 0 0 / 28px 28px";
const tricolore = "linear-gradient(90deg, #008c45 0 33.3%, #f4f5f0 33.3% 66.6%, #cd212a 66.6%)";
// Bavarian blue-and-white diamonds
const raute = "repeating-linear-gradient(60deg, rgba(28,111,196,.9) 0 10px, transparent 10px 20px), repeating-linear-gradient(-60deg, rgba(28,111,196,.9) 0 10px, #fff 10px 20px)";
const gingham = "repeating-linear-gradient(90deg, rgba(232,93,63,.55) 0 12px, transparent 12px 24px), repeating-linear-gradient(0deg, rgba(232,93,63,.55) 0 12px, #fff 12px 24px)";
const rail = "repeating-linear-gradient(90deg, #f28c28 0 60px, #2a7f8f 60px 120px)";
// gold lattice on lacquer red
const lattice = "repeating-linear-gradient(90deg, #f2c14e 0 4px, transparent 4px 16px), repeating-linear-gradient(0deg, #f2c14e 0 4px, #8e1b1b 4px 16px)";
const papel = "repeating-linear-gradient(90deg, #e63946 0 40px, #f4a261 40px 80px, #2a9d8f 80px 120px, #e9c46a 120px 160px, #8338ec 160px 200px)";

export const THEMES: Record<ThemeId, ThemeTokens> = {
  classic: {
    id: "classic", label: "Classic", blurb: "Clean and light. Works for anything.", dark: false,
    page: "#faf7f2", text: "#171717", muted: "#57534e", accents: ["#171717", "#171717"], price: "#171717",
    heading: { font: "var(--font-serif)", transform: "none", tracking: "0", size: 1.9, glow: false },
    card: { bg: "transparent", border: "#171717", style: "rule", radius: 0 },
    chip: { on: "#171717", onText: "#fff", off: "#fff", offText: "#404040" },
  },
  neon: {
    id: "neon", label: "Neon Bar", blurb: "Dark with glowing signs. Bars and grills.", dark: true,
    page: "radial-gradient(ellipse at 50% 0%, rgba(255,60,172,.12), transparent 55%), #0b0710",
    text: "#f7f3f8", muted: "#b3a7b8", accents: ["#ff3cac", "#ffb020"], price: "#ffd166",
    heading: { font: "var(--font-display)", transform: "uppercase", tracking: "0.02em", size: 1.9, glow: true },
    card: { bg: "rgba(0,0,0,.4)", border: "accent", style: "glow", radius: 16 },
    chip: { on: "#ff3cac", onText: "#fff", off: "rgba(255,255,255,.1)", offText: "#f7f3f8" },
  },
  diner: {
    id: "diner", label: "50s Diner", blurb: "Red, white and chrome. Checkerboard and cursive.", dark: false,
    page: "#fdf6e3", text: "#1d1d1f", muted: "#5b5b5f", accents: ["#d62828", "#1b998b"], price: "#d62828",
    heading: { font: "var(--font-script)", transform: "none", tracking: "0", size: 2.1, glow: false },
    card: { bg: "#ffffff", border: "accent", style: "solid", radius: 18 },
    chip: { on: "#d62828", onText: "#fff", off: "#fff", offText: "#1d1d1f" },
    band: checker,
  },
  chalkboard: {
    id: "chalkboard", label: "Chalkboard", blurb: "Hand-written look on slate. Cafes and pubs.", dark: true,
    page: "radial-gradient(circle at 20% 10%, rgba(255,255,255,.06), transparent 40%), radial-gradient(circle at 80% 60%, rgba(255,255,255,.05), transparent 45%), #2b2f2a",
    text: "#f1f1e8", muted: "#c9c9bd", accents: ["#f2e394", "#f4a6a6"], price: "#f2e394",
    heading: { font: "var(--font-marker)", transform: "none", tracking: "0.01em", size: 2, glow: false },
    card: { bg: "transparent", border: "accent", style: "dashed", radius: 10 },
    chip: { on: "#f2e394", onText: "#2b2f2a", off: "rgba(255,255,255,.08)", offText: "#f1f1e8" },
  },
  firegrill: {
    id: "firegrill", label: "Fire Grill", blurb: "Charred dark with ember orange. Steak and BBQ.", dark: true,
    page: "radial-gradient(ellipse at 50% 0%, rgba(255,107,26,.22), transparent 55%), #140c08",
    text: "#fbeee4", muted: "#c7a995", accents: ["#ff6b1a", "#ffb703"], price: "#ffb703",
    heading: { font: "var(--font-slab)", transform: "uppercase", tracking: "0.03em", size: 1.7, glow: false },
    card: { bg: "rgba(255,255,255,.03)", border: "accent", style: "solid", radius: 6 },
    chip: { on: "#ff6b1a", onText: "#140c08", off: "rgba(255,255,255,.08)", offText: "#fbeee4" },
  },
  cantina: {
    id: "cantina", label: "Cantina", blurb: "Bright and festive. Mexican and Tex-Mex.", dark: false,
    page: "#fff4e0", text: "#2d1e12", muted: "#6b5442", accents: ["#e63946", "#2a9d8f"], price: "#e63946",
    heading: { font: "var(--font-bungee)", transform: "uppercase", tracking: "0", size: 1.6, glow: false },
    card: { bg: "#ffffff", border: "accent", style: "stripe", radius: 14 },
    chip: { on: "#2a9d8f", onText: "#fff", off: "#fff", offText: "#2d1e12" },
    band: papel,
  },
  seafood: {
    id: "seafood", label: "Seafood Shack", blurb: "Navy and coral, coastal and crisp.", dark: false,
    page: "linear-gradient(180deg, #e8f3f9, #f7fbfd 40%)", text: "#0b2a3c", muted: "#4a6576", accents: ["#0b3954", "#ff5a5f"], price: "#087e8b",
    heading: { font: "var(--font-serif)", transform: "none", tracking: "0", size: 1.9, glow: false },
    card: { bg: "#ffffff", border: "accent", style: "double", radius: 12 },
    chip: { on: "#0b3954", onText: "#fff", off: "#fff", offText: "#0b3954" },
  },
  italian: {
    id: "italian", label: "Italian", blurb: "Trattoria cream with the tricolore. Pizza and pasta.", dark: false,
    page: "#fbf6ec", text: "#2b2118", muted: "#6b5a4a", accents: ["#a4161a", "#2d6a4f"], price: "#a4161a",
    heading: { font: "var(--font-elegant)", transform: "none", tracking: "0.01em", size: 2.2, glow: false },
    card: { bg: "transparent", border: "accent", style: "rule", radius: 0 },
    chip: { on: "#2d6a4f", onText: "#fff", off: "#fff", offText: "#2b2118" },
    band: tricolore,
  },
  family: {
    id: "family", label: "Family Diner", blurb: "Warm, friendly and easy to read. Everyday dining.", dark: false,
    page: "#fffaf3", text: "#22303a", muted: "#5d6b75", accents: ["#2a7f8f", "#f28c28"], price: "#d9480f",
    heading: { font: "var(--font-round)", transform: "none", tracking: "0", size: 1.8, glow: false },
    card: { bg: "#ffffff", border: "accent", style: "stripe", radius: 20 },
    chip: { on: "#2a7f8f", onText: "#fff", off: "#fff", offText: "#22303a" },
    band: rail,
  },
  coffee: {
    id: "coffee", label: "Coffee House", blurb: "Espresso browns on cream. Cafes and bakeries.", dark: false,
    page: "linear-gradient(180deg, #f3e9dc, #faf5ee 45%)", text: "#3b2a20", muted: "#7a6252", accents: ["#5c3d2e", "#b07d4f"], price: "#5c3d2e",
    heading: { font: "var(--font-elegant)", transform: "none", tracking: "0.02em", size: 2.1, glow: false },
    card: { bg: "rgba(255,255,255,.55)", border: "accent", style: "double", radius: 4 },
    chip: { on: "#5c3d2e", onText: "#f3e9dc", off: "rgba(255,255,255,.7)", offText: "#3b2a20" },
  },
  bbq: {
    id: "bbq", label: "Barbecue", blurb: "Butcher paper and smokehouse red. Ribs and brisket.", dark: false,
    page: "radial-gradient(circle at 30% 20%, rgba(255,255,255,.25), transparent 50%), #d9bf94",
    text: "#2a1a10", muted: "#5a4130", accents: ["#9b2226", "#2a1a10"], price: "#9b2226",
    heading: { font: "var(--font-western)", transform: "uppercase", tracking: "0.02em", size: 1.7, glow: false },
    card: { bg: "rgba(255,250,240,.35)", border: "accent", style: "solid", radius: 4 },
    chip: { on: "#9b2226", onText: "#fff", off: "rgba(255,250,240,.6)", offText: "#2a1a10" },
  },
  german: {
    id: "german", label: "German", blurb: "Beer-hall blackletter with Bavarian blue. Brats and schnitzel.", dark: false,
    page: "#f6f1e4", text: "#1f2328", muted: "#545b63", accents: ["#1c4f8c", "#7a2e1d"], price: "#1c4f8c",
    heading: { font: "var(--font-gothic)", transform: "none", tracking: "0.01em", size: 2.2, glow: false },
    card: { bg: "#fffdf7", border: "accent", style: "double", radius: 6 },
    chip: { on: "#1c4f8c", onText: "#fff", off: "#fff", offText: "#1f2328" },
    band: raute,
  },
  breakfast: {
    id: "breakfast", label: "Breakfast", blurb: "Sunny yellow and gingham. Pancakes and eggs.", dark: false,
    page: "#fff8dc", text: "#33261a", muted: "#6e5a44", accents: ["#e85d3f", "#e0a100"], price: "#c2410c",
    heading: { font: "var(--font-round)", transform: "none", tracking: "0", size: 1.9, glow: false },
    card: { bg: "#ffffff", border: "accent", style: "dashed", radius: 18 },
    chip: { on: "#e85d3f", onText: "#fff", off: "#fff", offText: "#33261a" },
    band: gingham,
  },
  chinese: {
    id: "chinese", label: "Chinese", blurb: "Lacquer red and gold. Chinese and Asian kitchens.", dark: true,
    page: "radial-gradient(ellipse at 50% 0%, rgba(242,193,78,.18), transparent 55%), #5c0b0e",
    text: "#fff4dc", muted: "#e9c9a0", accents: ["#f2c14e", "#ff9f80"], price: "#f2c14e",
    heading: { font: "var(--font-brush)", transform: "none", tracking: "0.02em", size: 2.2, glow: false },
    card: { bg: "rgba(0,0,0,.18)", border: "accent", style: "double", radius: 6 },
    chip: { on: "#f2c14e", onText: "#5c0b0e", off: "rgba(255,255,255,.08)", offText: "#fff4dc" },
    band: lattice,
  },
  rox: {
    id: "rox", label: "On The Rox", blurb: "Custom theme: cyan and magenta neon on black.", dark: true,
    page: "#07070d", text: "#f5f5f5", muted: "#a3a3a3", accents: ["#38bdf8", "#e879f9"], price: "#a5f3fc",
    heading: { font: "var(--font-display)", transform: "uppercase", tracking: "0.02em", size: 1.9, glow: true },
    card: { bg: "rgba(0,0,0,.4)", border: "accent", style: "glow", radius: 16 },
    chip: { on: "#22d3ee", onText: "#000", off: "rgba(255,255,255,.1)", offText: "#e5e5e5" },
    exclusiveTo: "on-the-rox",
  },
};

/** Templates anyone can pick (custom themes left out). */
export const THEME_LIST = Object.values(THEMES).filter((t) => !t.exclusiveTo);

/** What a restaurant can pick: its own custom themes first, then every template. */
export const themesFor = (slug?: string) => [
  ...Object.values(THEMES).filter((t) => t.exclusiveTo && t.exclusiveTo === slug),
  ...THEME_LIST,
];

/** Resolve a theme for a restaurant. A custom theme only renders for its owner; anyone else gets Classic. */
export function themeFor(id?: string, slug?: string): ThemeTokens {
  const t = THEMES[(id as ThemeId) ?? "classic"] ?? THEMES.classic;
  return t.exclusiveTo && t.exclusiveTo !== slug ? THEMES.classic : t;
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
  }
}

export function headingStyle(t: ThemeTokens, i: number, scale = 1): CSSProperties {
  const color = t.accents[i % 2];
  return {
    fontFamily: t.heading.font, textTransform: t.heading.transform, letterSpacing: t.heading.tracking,
    fontSize: `${t.heading.size * scale}em`, lineHeight: 1.05, color,
    textShadow: t.heading.glow ? `0 0 12px ${color}99` : undefined, fontWeight: 700,
  };
}
