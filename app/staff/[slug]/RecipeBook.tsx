"use client";

// Bartender's recipe book on the staff tablet: every drink spec in the shared library, searchable,
// plus a quick card for a menu item (tap "Recipe" on a drink tile). Specs come from
// public.drink_recipes; ours are written by sendu.menu, TheCocktailDB ones are credited.
import { useMemo, useState } from "react";
import { DRINK_LABEL, METHOD_LABEL, measure, useLibrary, type LibDrink, type LibRecipe } from "@/lib/library";

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** name → drink with a recipe, for matching menu items to specs */
export function useRecipeIndex() {
  const { drinks } = useLibrary();
  return useMemo(() => {
    const m = new Map<string, LibDrink>();
    for (const d of drinks) if (d.recipes?.length) m.set(key(d.name), d);
    return m;
  }, [drinks]);
}
export const findRecipe = (index: Map<string, LibDrink>, name: string) => index.get(key(name)) ?? null;

export function RecipeCard({ drink, recipe }: { drink: LibDrink; recipe: LibRecipe }) {
  const facts = [recipe.glass, recipe.method && METHOD_LABEL[recipe.method], recipe.ice && recipe.ice !== "Up" ? `${recipe.ice}` : recipe.ice === "Up" ? "Served up" : null]
    .filter(Boolean);
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-2xl font-bold">{drink.name}</h3>
        <p className="text-sm text-neutral-400">{facts.join(" · ")}</p>
      </div>
      <ul className="space-y-1">
        {recipe.ingredients.map((i, n) => (
          <li key={n} className="flex gap-3 text-lg">
            <span className="w-24 shrink-0 text-right font-semibold tabular-nums text-pink-300">{measure(i)}</span>
            <span>{i.item}</span>
          </li>
        ))}
      </ul>
      {recipe.steps && <p className="leading-relaxed text-neutral-200">{recipe.steps}</p>}
      {recipe.garnish && <p className="text-sm"><span className="text-neutral-400">Garnish: </span>{recipe.garnish.replace(/;\s*/g, ", ")}</p>}
      <p className="text-xs text-neutral-500">
        {recipe.source === "cocktaildb" ? "Recipe from TheCocktailDB" : "Standard spec from sendu.menu. Your bar's own pour wins."}
      </p>
    </div>
  );
}

export function RecipeSheet({ drink, onClose }: { drink: LibDrink; onClose: () => void }) {
  const [which, setWhich] = useState(0);
  const recipes = drink.recipes ?? [];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-label={`${drink.name} recipe`} onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-neutral-900 p-5 text-white sm:rounded-2xl">
        {recipes.length > 1 && (
          <div className="mb-3 flex gap-1">
            {recipes.map((r, i) => (
              <button key={r.source} onClick={() => setWhich(i)}
                className={`rounded-full px-3 py-1 text-xs ${i === which ? "bg-white text-black" : "bg-neutral-800"}`}>
                {r.source === "cocktaildb" ? "TheCocktailDB" : "sendu.menu"}
              </button>
            ))}
          </div>
        )}
        {recipes[which] && <RecipeCard drink={drink} recipe={recipes[which]} />}
        <button onClick={onClose} className="mt-5 w-full rounded-xl bg-neutral-800 py-3 font-semibold">Close</button>
      </div>
    </div>
  );
}

export function RecipeBook() {
  const { drinks } = useLibrary();
  const [text, setText] = useState("");
  const [open, setOpen] = useState<LibDrink | null>(null);
  const withRecipes = useMemo(() => drinks.filter((d) => d.recipes?.length), [drinks]);
  const q = key(text);
  const shown = withRecipes.filter((d) => !q || key(d.name).includes(q) || key(d.style ?? "").includes(q)
    || d.recipes!.some((r) => r.ingredients.some((i) => key(i.item).includes(q))));
  const groups = new Map<string, LibDrink[]>();
  for (const d of shown) {
    const g = d.style ?? DRINK_LABEL[d.category];
    groups.set(g, [...(groups.get(g) ?? []), d]);
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-neutral-800 p-3">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search drinks or what's in them (mule, tequila, mint…)"
          aria-label="Search recipes" className="w-full rounded-lg bg-neutral-800 p-3 outline-none focus:ring-2 focus:ring-pink-500" />
        <p className="mt-1 text-xs text-neutral-500">{withRecipes.length === 0 ? "Loading recipes…" : `${shown.length} of ${withRecipes.length} recipes`}</p>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        {[...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([g, list]) => (
          <section key={g}>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">{g}</h3>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
              {list.map((d) => (
                <button key={d.name} onClick={() => setOpen(d)} className="rounded-xl bg-neutral-900 p-3 text-left active:bg-neutral-700">
                  <span className="block font-semibold leading-tight">{d.name}</span>
                  <span className="line-clamp-1 text-xs text-neutral-400">{d.recipes![0].glass}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      {open && <RecipeSheet drink={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
