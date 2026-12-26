// Shared ingredient and drink libraries (public.ingredient_library / public.drink_library).
// Loaded once per page and searched in the browser: both lists are a few hundred rows.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type IngredientKind =
  | "protein" | "cheese" | "produce" | "bread" | "crust" | "sauce" | "dressing" | "condiment" | "seasoning" | "topping" | "side" | "dish";
export type DrinkCategory =
  | "beer" | "seltzer" | "wine" | "whiskey" | "tequila" | "vodka" | "rum" | "gin" | "liqueur" | "cocktail" | "na";

export interface LibIngredient {
  name: string; kind: IngredientKind; allergens: string[]; contains: string[];
  diet: "vegan" | "vegetarian" | null; aliases: string[];
  /** Overhead stand-in picture for the plate builder, its size as a share of a dinner plate, and its layer. */
  image_url?: string | null; plate_size?: number | null; plate_layer?: number | null; plate_style?: "food" | "cup" | "dish" | null;
}
export interface RecipeIngredient { amount?: number; unit?: string; item: string }
export interface LibRecipe {
  source: "sendu" | "cocktaildb"; glass: string | null; method: string | null; ice: string | null;
  garnish: string | null; ingredients: RecipeIngredient[]; steps: string | null;
}
export interface LibDrink {
  name: string; category: DrinkCategory; style: string | null; maker: string | null; origin: string | null;
  /** our written spec first; a TheCocktailDB one too once that import runs */
  recipes?: LibRecipe[];
}

export const KIND_LABEL: Record<IngredientKind, string> = {
  protein: "Meat & seafood", cheese: "Cheese", produce: "Produce", bread: "Bread", crust: "Crust", sauce: "Sauce",
  dressing: "Dressing", condiment: "Condiment", seasoning: "Seasoning", topping: "Topping", side: "Side", dish: "Whole dish",
};
/** Every kind except whole dishes: what can go in "Comes with" and add-ons. */
export const INGREDIENT_KINDS = (Object.keys(KIND_LABEL) as IngredientKind[]).filter((k) => k !== "dish");
export const DRINK_LABEL: Record<DrinkCategory, string> = {
  beer: "Beer", seltzer: "Seltzers", wine: "Wine", whiskey: "Whiskey", tequila: "Tequila", vodka: "Vodka",
  rum: "Rum", gin: "Gin", liqueur: "Liqueurs", cocktail: "Cocktails & shots", na: "Soft drinks",
};
export const ALLERGEN_LABEL: Record<string, string> = {
  milk: "milk", egg: "egg", fish: "fish", shellfish: "shellfish", tree_nut: "tree nuts",
  peanut: "peanuts", wheat: "wheat", soy: "soy", sesame: "sesame",
};

/** Usual ways a drink is poured or sold, for one-tap sizes. The bar sets every price. */
export const POURS: Record<DrinkCategory, string[]> = {
  beer: ["Draft", "Bottle", "Can", "Pitcher"],
  seltzer: ["Can"],
  wine: ["Glass", "Bottle"],
  whiskey: ["Shot", "Double", "Neat", "Rocks"],
  tequila: ["Shot", "Double", "Rocks"],
  vodka: ["Shot", "Double", "Mixed"],
  rum: ["Shot", "Double", "Mixed"],
  gin: ["Shot", "Double", "Mixed"],
  liqueur: ["Shot", "Rocks"],
  cocktail: ["Regular", "Tall"],
  na: ["Regular", "Large"],
};

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

let cache: Promise<{ ingredients: LibIngredient[]; drinks: LibDrink[] }> | null = null;
function load() {
  if (!cache && supabase) {
    cache = Promise.all([
      supabase.from("ingredient_library").select("name,kind,allergens,contains,diet,aliases,image_url,plate_size,plate_layer,plate_style").order("name").limit(5000),
      supabase.from("drink_library").select("name,category,style,maker,origin").order("name").limit(5000),
      supabase.from("drink_recipes").select("source,glass,method,ice,garnish,ingredients,steps,drink:drink_library(name)").limit(5000),
    ]).then(([a, b, c]) => {
      const byName = new Map<string, LibRecipe[]>();
      for (const r of (c.data ?? []) as unknown as (LibRecipe & { drink: { name: string } | null })[]) {
        if (!r.drink) continue;
        const { drink, ...recipe } = r;
        byName.set(drink.name, [...(byName.get(drink.name) ?? []), recipe].sort((x, y) => Number(y.source === "sendu") - Number(x.source === "sendu")));
      }
      for (const d of (b.data ?? []) as LibDrink[]) d.recipes = byName.get(d.name);
      if (a.error || b.error) { cache = null; throw a.error ?? b.error; }
      return { ingredients: (a.data ?? []) as LibIngredient[], drinks: (b.data ?? []) as LibDrink[] };
    });
  }
  return cache;
}

/** Both libraries; empty until loaded (and if the visitor isn't signed in). */
export function useLibrary() {
  const [lib, setLib] = useState<{ ingredients: LibIngredient[]; drinks: LibDrink[] }>({ ingredients: [], drinks: [] });
  useEffect(() => {
    let live = true;
    load()?.then((l) => live && setLib(l)).catch(() => {});
    return () => { live = false; };
  }, []);
  return lib;
}

/** Best matches for what's typed: name starts with it, then a word starts with it, then aliases, then anywhere. */
export function searchIngredients(list: LibIngredient[], text: string, exclude: string[] = [], limit = 8, kinds?: IngredientKind[]) {
  const q = key(text);
  const skip = new Set(exclude.map(key));
  if (!q) return [];
  const scored: { i: LibIngredient; s: number }[] = [];
  for (const i of list) {
    if (skip.has(key(i.name)) || (kinds && !kinds.includes(i.kind))) continue;
    const n = key(i.name);
    const words = i.name.toLowerCase().split(/[^a-z0-9]+/).map(key);
    const s = n.startsWith(q) ? 0 : words.some((w) => w.startsWith(q)) ? 1
      : i.aliases.some((a) => key(a).startsWith(q)) ? 2 : n.includes(q) || i.aliases.some((a) => key(a).includes(q)) ? 3 : -1;
    if (s >= 0) scored.push({ i, s });
  }
  return scored.sort((a, b) => a.s - b.s || a.i.name.length - b.i.name.length).slice(0, limit).map((x) => x.i);
}

/** The library entry for a name the owner typed (by name or alias). */
export function findIngredient(list: LibIngredient[], name: string) {
  const k = key(name.replace(/^(no|hold|extra|add|sub:?)\s+/i, ""));
  return list.find((i) => key(i.name) === k) ?? list.find((i) => i.aliases.some((a) => key(a) === k));
}

/** Allergens the listed ingredients usually carry, and which ingredient brings each one. */
export function likelyAllergens(list: LibIngredient[], names: string[]) {
  const out = new Map<string, string[]>();
  for (const n of names) {
    const hit = findIngredient(list, n);
    for (const a of hit?.allergens ?? []) out.set(a, [...(out.get(a) ?? []), hit!.name]);
  }
  return [...out.entries()].map(([allergen, from]) => ({ allergen, from }));
}

export function searchDrinks(list: LibDrink[], text: string, category?: DrinkCategory | "all") {
  const q = key(text);
  return list.filter((d) =>
    (!category || category === "all" || d.category === category) &&
    (!q || key(d.name).includes(q) || key(d.style ?? "").includes(q) || key(d.maker ?? "").includes(q)));
}

/** One-line description for a drink picked from the library: "Light lager · USA". */
export function drinkBlurb(d: LibDrink) {
  const r = d.recipes?.[0];
  if (r) return recipeSummary(r);
  return [d.style, d.origin].filter(Boolean).join(" · ") || null;
}

/** "Blanco tequila, fresh lime juice, triple sec": what a cocktail is made of, for the menu line. */
export function recipeSummary(r: LibRecipe) {
  const skip = /^(ice|simple syrup|salt|sugar cube|hot water)$/i;
  const small = new Set(["dash", "dashes", "drop", "drops", "pinch", "tsp"]);
  let list = r.ingredients.filter((i) => !skip.test(i.item.trim()));
  if (list.length > 5) list = list.filter((i) => !small.has(i.unit ?? ""));
  const names = list.map((i) => i.item.replace(/\s*\(.*?\)\s*/g, "").trim()).filter(Boolean);
  // lower-case the start of each later item ("fresh lime juice"), but not names ("Angostura bitters")
  const generic = (n: string) => /^(fresh|white|dark|aged|blanco|reposado|light|sweet|dry|simple|club|tonic|ginger|lemon|lime|orange|cranberry|pineapple|grapefruit|tomato|coffee|honey|heavy|egg|mint|cola|cream|peach|sour|blue|black|citrus|vanilla|coconut|triple|energy|hot|iced|hard|pale|pickle|brown|maraschino|blackberry|banana|melon|watermelon|butterscotch|cinnamon|elderflower|passion|agave|grape|mineral|overproof|spiced|blended|rye|bourbon|vodka|gin|rum|tequila|whiskey|brandy|sparkling|red|lager|lemonade|grenadine|mulling|prepared|celery|olive|strawberries|jalapeño|sugar|orgeat|falernum|absinthe|amaretto|limoncello|sake|pisco|mezcal)\b/i.test(n);
  return names.map((n, i) => (i > 0 && generic(n) ? n.charAt(0).toLowerCase() + n.slice(1) : n)).join(", ") || null;
}

/** "2 oz", "3 dashes", "Top with" */
export function measure(i: RecipeIngredient) {
  if (i.amount === undefined) return i.unit === "top" ? "Top with" : i.unit ? i.unit.charAt(0).toUpperCase() + i.unit.slice(1) : "";
  const n = i.amount === 0.25 ? "¼" : i.amount === 0.5 ? "½" : i.amount === 0.75 ? "¾"
    : Number.isInteger(i.amount) ? String(i.amount) : String(i.amount).replace(/\.25$/, "¼").replace(/\.5$/, "½").replace(/\.75$/, "¾");
  return i.unit ? `${n} ${i.unit}` : n;
}

export const METHOD_LABEL: Record<string, string> = {
  build: "Build", shake: "Shake", stir: "Stir", blend: "Blend", muddle: "Muddle", layer: "Layer", bomb: "Drop", pour: "Pour",
};
