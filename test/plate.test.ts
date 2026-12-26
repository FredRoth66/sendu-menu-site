// Checks the automatic plate layout against the shared library seed lists.  npx -y tsx test/plate.test.ts
import { readFileSync } from "node:fs";
import { autoPlate } from "../components/menu/PlateBuilder";
import type { LibIngredient } from "../lib/library";

const split = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
const slug = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const art = new Map<string, { size: number; layer: number; style: string }>();
for (const l of readFileSync("supabase/seed/plate_art.txt", "utf8").split("\n")) {
  if (!l.trim() || l.startsWith("#")) continue;
  const [n, , size, layer, style] = l.split("|").map((x) => x.trim());
  art.set(n, { size: Number(size), layer: Number(layer), style });
}
const lib: LibIngredient[] = [];
for (const l of readFileSync("supabase/seed/ingredient_library.txt", "utf8").split("\n")) {
  if (!l.trim() || l.startsWith("#")) continue;
  const [name, kind, al, co, diet, ali] = [...l.split("|").map((x) => x.trim()), "", "", "", "", ""];
  lib.push({ name, kind: kind as LibIngredient["kind"], allergens: split(al), contains: split(co), diet: (diet || null) as LibIngredient["diet"], aliases: split(ali) });
}
const dishes: Record<string, string[]> = {
  Cheeseburger: ["burger", "hamburger"], "Pork Tenderloin Sandwich": ["tenderloin sandwich"], "Cheese Pizza": ["pizza"], "Pepperoni Pizza": [],
  "Corn on the Cob": ["corn cob"], "Baked Sweet Potato": ["sweet potato"],
};
for (const [n, al] of Object.entries(dishes)) lib.push({ name: n, kind: n.includes("Corn") || n.includes("Sweet") ? "side" : "dish", allergens: [], contains: [], diet: null, aliases: al });
for (const i of lib) {
  const a = art.get(i.name);
  if (a && a.style !== "base") Object.assign(i, { image_url: `/library/${slug(i.name)}.webp`, plate_size: a.size, plate_layer: a.layer, plate_style: a.style });
}

let bad = 0;
const check = (label: string, ok: boolean, got?: unknown) => { console.log(ok ? "ok  " : "FAIL", label, ok ? "" : JSON.stringify(got)); if (!ok) bad++; };
const names = (p: ReturnType<typeof autoPlate>) => p?.pieces.map((x) => x.name) ?? [];

const steak = autoPlate({ name: "Ribeye Dinner", description: "Served with corn on the cob and a baked sweet potato" }, null, lib);
check("ribeye dinner: plate with ribeye, corn, sweet potato", steak?.base === "plate" &&
  ["Ribeye", "Corn on the Cob", "Baked Sweet Potato"].every((n) => names(steak).includes(n)) && !names(steak).includes("Baked Potato"), names(steak));
const burger = autoPlate({ name: "Rox Burger", comes_with: ["Lettuce", "Tomato", "Pickles"] }, "Burgers come with fries", lib);
check("burger: basket, burger first, fries", burger?.base === "basket" && names(burger)[0] === "Cheeseburger" && names(burger).includes("French Fries"), names(burger));
const fish = autoPlate({ name: "Walleye Basket", description: "with tartar sauce and coleslaw" }, null, lib);
check("walleye basket: basket, lemon and tartar", fish?.base === "basket" && names(fish).includes("Lemon") && names(fish).includes("Tartar Sauce") && names(fish).includes("Coleslaw"), names(fish));
const pizza = autoPlate({ name: "Large Pepperoni Pizza" }, null, lib);
check("pizza: on the tray, one pepperoni pizza", pizza?.base === "board" && names(pizza)[0] === "Pepperoni Pizza" && names(pizza).length === 1, names(pizza));
check("no match: nothing made", autoPlate({ name: "Mystery Special" }, null, lib) === null);
const wings = autoPlate({ name: "Wings (10)", comes_with: ["Ranch", "Celery"] }, null, lib);
check("wings: basket with ranch", wings?.base === "basket" && names(wings).includes("Ranch"), names(wings));
lib.push({ name: "Hot Beef Sandwich", kind: "dish", allergens: [], contains: [], diet: null, aliases: ["hot beef"], image_url: "/library/hot-beef-sandwich.webp", plate_size: 0.7, plate_layer: 2, plate_style: "dish" });
const hotBeef = autoPlate({ name: "Hot Beef Sandwich" }, null, lib);
check("hot beef: on a plate, not a basket", hotBeef?.base === "plate" && names(hotBeef)[0] === "Hot Beef Sandwich", hotBeef);
if (bad) process.exit(1);
