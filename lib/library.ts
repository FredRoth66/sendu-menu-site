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
export interface LibDrink { name: string; category: DrinkCategory; style: string | null; maker: string | null; origin: string | null }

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
    ]).then(([a, b]) => {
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
  return [d.style, d.origin].filter(Boolean).join(" · ") || null;
}
