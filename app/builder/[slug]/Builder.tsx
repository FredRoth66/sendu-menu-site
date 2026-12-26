"use client";

// sendu.menu builder: edit a DRAFT, see it exactly as customers will (phone / desktop / printed),
// then Publish. Customers keep seeing the live menu until then. Drafts autosave.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { MenuView } from "@/components/menu/MenuView";
import { PrintMenu } from "@/components/menu/PrintMenu";
import { MenusEditor } from "./MenusEditor";
import { themesFor } from "@/lib/themes";
import { ThemePicker } from "@/components/menu/ThemePicker";
import { ThemeCustomizer } from "@/components/menu/ThemeCustomizer";
import { SharePanel } from "@/components/menu/SharePanel";
import { PlateBuilder, autoPlate, platingFile } from "@/components/menu/PlateBuilder";
import { menuFontVars } from "@/lib/fonts";
import {
  ALLERGEN_LABEL, DRINK_LABEL, INGREDIENT_KINDS, KIND_LABEL, POURS, drinkBlurb, likelyAllergens, searchDrinks, searchIngredients, useLibrary,
  type DrinkCategory, type LibDrink, type LibIngredient,
} from "@/lib/library";
import {
  DAY_NAMES, DEFAULT_FILTERS, fromDraft, money, todayIn,
  type DraftDoc, type DraftItem, type DraftSection, type Layout,
} from "@/lib/menu-view";

type Info = {
  restaurant_id: string; slug: string; plan: string; is_published: boolean; live_version: number;
  has_draft: boolean; stale: boolean; updated_at: string | null; doc: DraftDoc;
};
type Save = "saved" | "dirty" | "saving" | "error";
type Mode = "phone" | "desktop" | "print";
type History = { id: string; menu_version: number; note: string | null; published_at: string }[];

const uid = () => crypto.randomUUID();
const blankItem = (): DraftItem => ({
  id: uid(), name: "", description: null, price_cents: null, price_unit: null, item_type: "standard",
  is_active: true, is_orderable: true, available_days: null, tags: [], variants: [], comes_with: [], add_ons: [], images: [],
});

/** Upload a picture to the restaurant's folder in the menu-images bucket; returns its public URL. */
async function uploadImage(restaurantId: string, folder: string, file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("That file isn't an image.");
  if (file.size > 8 * 1024 * 1024) throw new Error("Images must be under 8 MB.");
  const path = `${restaurantId}/${folder}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.]+/g, "-")}`;
  const { error } = await supabase!.storage.from("menu-images").upload(path, file, { cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return supabase!.storage.from("menu-images").getPublicUrl(path).data.publicUrl;
}

export function Builder({ slug }: { slug: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [doc, setDocState] = useState<DraftDoc | null>(null);
  const [save, setSave] = useState<Save>("saved");
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"menu" | "menus" | "look">("menu");
  const [previewMenu, setPreviewMenu] = useState<string | undefined>(undefined);
  const [mode, setMode] = useState<Mode>("phone");
  const [day, setDay] = useState(() => new Date().getDay());
  const [publishing, setPublishing] = useState(false);
  const [note, setNote] = useState("");
  const [showPublish, setShowPublish] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [history, setHistory] = useState<History | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const dirtyRef = useRef(false);

  // ── load ───────────────────────────────────────────────────
  const load = useCallback(async () => {
    const { data: mine, error: e1 } = await supabase!.rpc("my_restaurants");
    if (e1) return setError(e1.message);
    const r = (mine as { id: string; slug: string }[]).find((x) => x.slug === slug);
    if (!r) return setError("This account can't edit that menu.");
    const { data, error: e2 } = await supabase!.rpc("get_menu_draft", { p_restaurant: r.id });
    if (e2) return setError(e2.message);
    const i = data as Info;
    setInfo(i);
    setDocState(i.doc);
    setDay(todayIn(i.doc.restaurant.timezone || "America/Indianapolis"));
    dirtyRef.current = false;
    setSave("saved");
  }, [slug]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state is set after await
    load();
  }, [load]);

  // ── autosave (1.2s after the last change) ──────────────────
  const setDoc = useCallback((fn: (d: DraftDoc) => DraftDoc) => {
    setDocState((d) => (d ? fn(structuredClone(d)) : d));
    dirtyRef.current = true;
    setSave("dirty");
  }, []);

  useEffect(() => {
    if (!doc || !info || !dirtyRef.current) return;
    const t = setTimeout(async () => {
      setSave("saving");
      const { error: e } = await supabase!.rpc("save_menu_draft", { p_restaurant: info.restaurant_id, p_doc: doc });
      if (e) { setSave("error"); setError(e.message); return; }
      dirtyRef.current = false;
      setSave("saved");
      setInfo((i) => (i ? { ...i, has_draft: true } : i));
    }, 1200);
    return () => clearTimeout(t);
  }, [doc, info]);

  const model = useMemo(() => (doc ? fromDraft(doc) : null), [doc]);

  async function publish() {
    if (!info || !doc) return;
    setPublishing(true);
    // make sure the latest edits are saved first
    const { error: e1 } = await supabase!.rpc("save_menu_draft", { p_restaurant: info.restaurant_id, p_doc: doc });
    const { error: e2 } = e1 ? { error: e1 } : await supabase!.rpc("publish_menu_draft", { p_restaurant: info.restaurant_id, p_note: note });
    if (!e2 && !info.is_published) await supabase!.rpc("set_menu_public", { p_restaurant: info.restaurant_id, p_public: true });
    setPublishing(false);
    if (e2) return setError(e2.message);
    setShowPublish(false);
    setNote("");
    setFlash("Published. Your live menu is updated.");
    setTimeout(() => setFlash(null), 3000);
    load();
  }

  async function discard() {
    if (!info || !window.confirm("Throw away this draft and start over from the live menu?")) return;
    const { error: e } = await supabase!.rpc("discard_menu_draft", { p_restaurant: info.restaurant_id });
    if (e) return setError(e.message);
    load();
  }

  async function openHistory() {
    if (!info) return;
    const { data, error: e } = await supabase!.rpc("menu_publish_history", { p_restaurant: info.restaurant_id });
    if (e) return setError(e.message);
    setHistory(data as History);
  }

  async function restore(id: string) {
    const { data, error: e } = await supabase!.rpc("restore_menu_publish", { p_publish: id });
    if (e) return setError(e.message);
    setHistory(null);
    const i = data as Info;
    setInfo(i);
    setDocState(i.doc);
    setFlash("Loaded into your draft. Check it, then Publish to make it live.");
    setTimeout(() => setFlash(null), 4000);
  }

  if (!supabase) return null;
  if (!doc || !info || !model)
    return <main className="flex min-h-screen items-center justify-center bg-neutral-100 text-neutral-500">{error ?? "Loading your menu…"}</main>;

  return (
    <main className="flex h-screen flex-col bg-neutral-100 text-neutral-900">
      {/* top bar */}
      <header className="flex flex-wrap items-center gap-3 border-b border-neutral-200 bg-white px-4 py-2">
        <Link href="/builder" className="text-sm text-neutral-500">← Menus</Link>
        <h1 className="text-lg font-bold">{doc.restaurant.name}</h1>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${info.has_draft || save !== "saved" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
          {save === "saving" ? "Saving…" : save === "dirty" ? "Unsaved changes" : save === "error" ? "Not saved" : info.has_draft ? "Draft saved, not live yet" : "Matches the live menu"}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {info.is_published && (
            <a href={`/${info.slug}`} target="_blank" rel="noreferrer" className="rounded-lg px-3 py-2 text-sm text-neutral-600 hover:bg-neutral-100">View live ↗</a>
          )}
          <button onClick={() => setShowShare(true)} className="rounded-lg px-3 py-2 text-sm text-neutral-600 hover:bg-neutral-100">Share</button>
          <button onClick={openHistory} className="rounded-lg px-3 py-2 text-sm text-neutral-600 hover:bg-neutral-100">History</button>
          {info.has_draft && <button onClick={discard} className="rounded-lg px-3 py-2 text-sm text-neutral-600 hover:bg-neutral-100">Discard draft</button>}
          <button
            onClick={() => setShowPublish(true)} disabled={!info.has_draft && save === "saved"}
            className="rounded-lg bg-pink-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
          >
            {info.is_published ? "Publish" : "Publish & go live"}
          </button>
        </div>
      </header>

      {error && (
        <div className="flex items-center gap-3 bg-red-50 px-4 py-2 text-sm text-red-700">
          {error} <button onClick={() => setError(null)} className="ml-auto underline">dismiss</button>
        </div>
      )}
      {info.stale && (
        <div className="bg-amber-50 px-4 py-2 text-sm text-amber-800">
          The live menu changed after you started this draft. Publishing will replace those changes with your draft.
          <button onClick={discard} className="ml-2 underline">Start over from live</button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {/* editor */}
        <aside className="flex w-[440px] shrink-0 flex-col border-r border-neutral-200 bg-white">
          <div className="flex border-b border-neutral-200">
            {(["menu", "menus", "look"] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)}
                className={`flex-1 py-3 text-sm font-semibold ${tab === t ? "border-b-2 border-pink-600 text-pink-600" : "text-neutral-500"}`}>
                {t === "menu" ? "Items" : t === "menus" ? "Menus" : "Look & print"}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            {tab === "menu" ? <MenuEditor doc={doc} setDoc={setDoc} restaurantId={info.restaurant_id} onError={setError} />
              : tab === "menus" ? <MenusEditor doc={doc} setDoc={setDoc} />
              : <LookEditor doc={doc} setDoc={setDoc} restaurantId={info.restaurant_id} onError={setError} />}
          </div>
        </aside>

        {/* preview */}
        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2 border-b border-neutral-200 bg-white px-4 py-2 text-sm">
            <span className="font-semibold text-neutral-500">Preview</span>
            {(["phone", "desktop", "print"] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)}
                className={`rounded-lg px-3 py-1.5 capitalize ${mode === m ? "bg-neutral-900 text-white" : "bg-neutral-100"}`}>
                {m === "print" ? "Printed menu" : m}
              </button>
            ))}
            {(doc.layout.menus?.length ?? 0) > 1 && (
              <label className="ml-3 flex items-center gap-2 text-neutral-500">
                menu
                <select value={previewMenu ?? ""} onChange={(e) => setPreviewMenu(e.target.value || undefined)} className="rounded-lg border border-neutral-200 px-2 py-1">
                  <option value="">{mode === "print" ? "the one set to print" : "whichever is on now"}</option>
                  {doc.layout.menus!.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </label>
            )}
            {mode !== "print" && (
              <label className="ml-3 flex items-center gap-2 text-neutral-500">
                as on
                <select value={day} onChange={(e) => setDay(Number(e.target.value))} className="rounded-lg border border-neutral-200 px-2 py-1">
                  {DAY_NAMES.map((d, i) => <option key={d} value={i}>{d}</option>)}
                </select>
              </label>
            )}
            {mode === "print" && (
              <div className="ml-auto flex gap-2">
                <button onClick={() => window.print()} className="rounded-lg bg-neutral-900 px-3 py-1.5 font-semibold text-white">Print / save PDF</button>
                <a href="https://seymour.ink" target="_blank" rel="noreferrer" className="rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white">
                  Order printed menus from Seymour.ink
                </a>
              </div>
            )}
          </div>
          <div className="flex-1 overflow-auto bg-neutral-200 p-6">
            {mode === "phone" && (
              <div className="mx-auto h-[780px] w-[390px] overflow-y-auto rounded-[36px] border-[10px] border-neutral-900 shadow-2xl">
                <MenuView model={model} day={day} compact menuId={previewMenu} />
              </div>
            )}
            {mode === "desktop" && (
              <div className="mx-auto max-w-6xl overflow-hidden rounded-xl shadow-2xl">
                <MenuView model={model} day={day} menuId={previewMenu} />
              </div>
            )}
            {mode === "print" && <PrintMenu model={model} scale={0.62} menuId={previewMenu} />}
          </div>
        </section>
      </div>

      {/* publish dialog */}
      {showShare && (
        <Dialog title="Share your menu" onClose={() => setShowShare(false)}>
          <SharePanel slug={info.slug} isPublished={info.is_published} />
        </Dialog>
      )}
      {showPublish && (
        <Dialog title={info.is_published ? "Publish your changes?" : "Publish and go live?"} onClose={() => setShowPublish(false)}>
          <p className="text-sm text-neutral-600">
            {info.is_published
              ? "Customers, your website menu and the printed-menu page switch to this version right away. You can roll back from History."
              : `Your menu goes live at sendu.menu/${info.slug}.`}
          </p>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for history (optional): e.g. December prices"
            className="w-full rounded-lg border border-neutral-200 p-2 text-sm" />
          <button onClick={publish} disabled={publishing} className="w-full rounded-lg bg-pink-600 py-3 font-bold text-white disabled:opacity-50">
            {publishing ? "Publishing…" : "Publish"}
          </button>
        </Dialog>
      )}

      {history && (
        <Dialog title="Publish history" onClose={() => setHistory(null)}>
          {history.length === 0 && <p className="text-sm text-neutral-500">Nothing published from the builder yet.</p>}
          <ul className="max-h-96 divide-y divide-neutral-100 overflow-y-auto">
            {history.map((h) => (
              <li key={h.id} className="flex items-center gap-3 py-2 text-sm">
                <div className="flex-1">
                  <div className="font-semibold">{new Date(h.published_at).toLocaleString()}</div>
                  <div className="text-neutral-500">{h.note ?? "No note"}</div>
                </div>
                <button onClick={() => restore(h.id)} className="rounded-lg bg-neutral-100 px-3 py-1.5">Load into draft</button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}

      {flash && <div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-emerald-600 px-5 py-2 font-semibold text-white shadow-lg">{flash}</div>}
    </main>
  );
}

// ── Menu tab ────────────────────────────────────────────────
type SetDoc = (fn: (d: DraftDoc) => DraftDoc) => void;

function move<T>(arr: T[], i: number, by: number) {
  const j = i + by;
  if (j < 0 || j >= arr.length) return arr;
  const a = [...arr];
  [a[i], a[j]] = [a[j], a[i]];
  return a;
}

export function MenuEditor({ doc, setDoc, restaurantId, onError }: { doc: DraftDoc; setDoc: SetDoc; restaurantId: string; onError: (m: string) => void }) {
  const [open, setOpen] = useState<string | null>(doc.categories[0]?.id ?? null);
  const [drinksFor, setDrinksFor] = useState<number | null>(null);
  const lib = useLibrary();
  const filters = doc.layout.filters ?? DEFAULT_FILTERS;
  // every ingredient name used anywhere on the menu, for quick re-use
  const known = useMemo(
    () => [...new Set(doc.categories.flatMap((c) => c.items.flatMap((i) => i.comes_with ?? [])))].sort(),
    [doc.categories],
  );

  const upd = (ci: number, fn: (s: DraftSection) => DraftSection) =>
    setDoc((d) => { d.categories[ci] = fn(d.categories[ci]); return d; });

  // items with no photo that the library can plate: offered as one click, never required
  const plateable = useMemo(() => doc.categories.flatMap((c, ci) => c.station === "bar" ? [] : c.items.flatMap((it, ii) =>
    !it.images?.length && it.name && autoPlate(it, c.description, lib.ingredients) ? [{ ci, ii, id: it.id }] : [])),
  [doc.categories, lib.ingredients]);
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  async function makeAll() {
    const list = plateable;
    setBulk({ done: 0, total: list.length });
    for (const [n, x] of list.entries()) {
      const c = doc.categories[x.ci], it = c?.items[x.ii];
      const plating = it && autoPlate(it, c.description, lib.ingredients);
      if (plating) {
        try {
          const url = await uploadImage(restaurantId, "standin", await platingFile(plating, it.name));
          setDoc((d) => {
            for (const sec of d.categories) for (const i of sec.items) if (i.id === x.id && !i.images?.length) i.images = [url];
            return d;
          });
        } catch (e) { onError(e instanceof Error ? e.message : "Couldn't save a stand-in photo."); break; }
      }
      setBulk({ done: n + 1, total: list.length });
    }
    setBulk(null);
  }

  return (
    <div className="space-y-3">
      {(plateable.length > 0 || bulk) && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-pink-50 p-3 text-sm text-pink-950 ring-1 ring-pink-200">
          <span className="min-w-0 flex-1">
            {bulk ? `Making stand-in photos… ${bulk.done} of ${bulk.total}` :
              `${plateable.length} item${plateable.length === 1 ? " has" : "s have"} no photo yet. We can make stand-in pictures from what they come with, marked “Illustration”, until you add real ones.`}
          </span>
          {!bulk && <button onClick={makeAll} className="rounded-lg bg-pink-600 px-3 py-1.5 text-sm font-semibold text-white">Make stand-in photos</button>}
        </div>
      )}
      <p className="px-1 text-xs text-neutral-500">
        Each item lives in one section. Tags like {filters.slice(0, 3).join(", ")} let customers filter across sections, so
        nothing needs to be listed twice.
      </p>
      {doc.categories.map((s, ci) => (
        <div key={s.id} className={`rounded-xl border ${s.is_active ? "border-neutral-200" : "border-dashed border-neutral-300 opacity-60"}`}>
          <div className="flex items-center gap-1 p-2">
            <button onClick={() => setOpen(open === s.id ? null : s.id)} className="w-6 text-neutral-400">{open === s.id ? "▾" : "▸"}</button>
            <input value={s.name} onChange={(e) => upd(ci, (x) => ({ ...x, name: e.target.value }))}
              placeholder="Section name" className="min-w-0 flex-1 rounded px-1 py-1 font-semibold outline-none focus:bg-neutral-50" />
            <span className="text-xs text-neutral-400">{s.items.filter((i) => i.is_active).length}</span>
            <IconBtn label="Move up" onClick={() => setDoc((d) => ({ ...d, categories: move(d.categories, ci, -1) }))}>↑</IconBtn>
            <IconBtn label="Move down" onClick={() => setDoc((d) => ({ ...d, categories: move(d.categories, ci, 1) }))}>↓</IconBtn>
          </div>
          {open === s.id && (
            <div className="space-y-2 border-t border-neutral-100 p-2">
              <input value={s.description ?? ""} onChange={(e) => upd(ci, (x) => ({ ...x, description: e.target.value || null }))}
                placeholder="Section note (e.g. Dinners served with salad and choice of 1 side)"
                className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm" />
              <div className="flex flex-wrap gap-2 text-xs">
                <Toggle on={s.is_active} onChange={(v) => upd(ci, (x) => ({ ...x, is_active: v }))} label="Shown on menu" />
                <select value={s.station} onChange={(e) => upd(ci, (x) => ({ ...x, station: e.target.value as "kitchen" | "bar" }))}
                  className="rounded border border-neutral-200 px-2 py-1">
                  <option value="kitchen">Food (prints in kitchen)</option>
                  <option value="bar">Bar drinks (goes to tab)</option>
                </select>
                <button onClick={() => window.confirm(`Remove the "${s.name}" section and its items from the menu?`) &&
                  setDoc((d) => ({ ...d, categories: d.categories.filter((_, i) => i !== ci) }))}
                  className="ml-auto text-red-600">Remove section</button>
              </div>
              {s.items.map((it, ii) => (
                <ItemEditor key={it.id} item={it} sections={doc.categories} sectionIndex={ci} filters={filters}
                  known={known} lib={lib} restaurantId={restaurantId} onError={onError}
                  onChange={(fn) => upd(ci, (x) => { x.items[ii] = fn(x.items[ii]); return x; })}
                  onMove={(by) => upd(ci, (x) => ({ ...x, items: move(x.items, ii, by) }))}
                  onRemove={() => upd(ci, (x) => ({ ...x, items: x.items.filter((_, k) => k !== ii) }))}
                  onSection={(to) => setDoc((d) => {
                    const [moved] = d.categories[ci].items.splice(ii, 1);
                    d.categories[to].items.push(moved);
                    return d;
                  })}
                />
              ))}
              <div className="flex gap-2">
                <button onClick={() => upd(ci, (x) => ({ ...x, items: [...x.items, blankItem()] }))}
                  className="flex-1 rounded-lg border border-dashed border-neutral-300 py-2 text-sm text-neutral-600">+ Add item</button>
                {s.station === "bar" && (
                  <button onClick={() => setDrinksFor(ci)}
                    className="flex-1 rounded-lg border border-dashed border-pink-300 py-2 text-sm font-medium text-pink-700">+ Pick drinks from the list</button>
                )}
              </div>
            </div>
          )}
        </div>
      ))}
      <button
        onClick={() => {
          const id = uid();
          setDoc((d) => ({ ...d, categories: [...d.categories, { id, name: "New section", description: null, is_active: true, station: "kitchen", items: [] }] }));
          setOpen(id);
        }}
        className="w-full rounded-xl border-2 border-dashed border-neutral-300 py-3 font-semibold text-neutral-600">
        + Add section
      </button>
      {drinksFor !== null && doc.categories[drinksFor] && (
        <DrinkPicker drinks={lib.drinks} section={doc.categories[drinksFor]} onClose={() => setDrinksFor(null)}
          onAdd={(picked) => {
            upd(drinksFor, (x) => ({ ...x, items: [...x.items, ...picked.map(drinkItem)] }));
            setDrinksFor(null);
          }} />
      )}
    </div>
  );
}

/** A menu item made from a library drink: staff ring it up; it isn't ordered online. The bar sets the price. */
function drinkItem(d: LibDrink): DraftItem {
  return { ...blankItem(), name: d.name, description: drinkBlurb(d), is_orderable: false };
}

/** Pick drinks for a bar section: by type, with search, many at once. */
function DrinkPicker({ drinks, section, onAdd, onClose }: {
  drinks: LibDrink[]; section: DraftSection; onAdd: (d: LibDrink[]) => void; onClose: () => void;
}) {
  const [cat, setCat] = useState<DrinkCategory | "all">("beer");
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<LibDrink[]>([]);
  const have = new Set(section.items.map((i) => i.name.toLowerCase()));
  const shown = searchDrinks(drinks, text, text ? "all" : cat);
  const isOn = (d: LibDrink) => picked.some((p) => p.name === d.name);
  return (
    <Dialog title={`Add drinks to ${section.name || "this section"}`} onClose={onClose}>
      <p className="text-xs text-neutral-600">
        Pick what you pour. Each one becomes an item your bartenders and servers can ring up. They aren&rsquo;t ordered
        online. Add your prices after.
      </p>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search all drinks (Tito’s, IPA, reposado…)"
        className="w-full rounded border border-neutral-400 px-2 py-1.5 text-sm text-neutral-900" aria-label="Search drinks" />
      {!text && (
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Drink type">
          {(Object.keys(DRINK_LABEL) as DrinkCategory[]).map((c) => (
            <button key={c} role="tab" aria-selected={cat === c} onClick={() => setCat(c)}
              className={`rounded-full px-2.5 py-1 text-xs ${cat === c ? "bg-neutral-900 text-white" : "bg-neutral-100 text-neutral-700"}`}>
              {DRINK_LABEL[c]}
            </button>
          ))}
        </div>
      )}
      <div className="max-h-72 space-y-0.5 overflow-y-auto rounded border border-neutral-200 p-1">
        {drinks.length === 0 && <p className="p-2 text-xs text-neutral-500">Loading the drink list…</p>}
        {shown.map((d) => {
          const already = have.has(d.name.toLowerCase());
          return (
            <label key={d.name} className={`flex items-center gap-2 rounded px-2 py-1.5 text-sm ${already ? "opacity-50" : "hover:bg-neutral-50"}`}>
              <input type="checkbox" disabled={already} checked={isOn(d)} className="accent-pink-600"
                onChange={(e) => setPicked(e.target.checked ? [...picked, d] : picked.filter((p) => p.name !== d.name))} />
              <span className="min-w-0 flex-1">
                <span className="font-medium text-neutral-900">{d.name}</span>
                <span className="ml-2 text-xs text-neutral-500">{drinkBlurb(d)}{already ? " · already on this menu" : ""}</span>
              </span>
            </label>
          );
        })}
        {drinks.length > 0 && shown.length === 0 && (
          <p className="p-2 text-xs text-neutral-500">Not in the list. Close this and use “+ Add item” to type it in.</p>
        )}
      </div>
      <div className="flex items-center justify-between">
        <span className="text-xs text-neutral-600">{picked.length} picked</span>
        <button disabled={!picked.length} onClick={() => onAdd(picked)}
          className="rounded-lg bg-pink-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
          Add {picked.length || ""} drink{picked.length === 1 ? "" : "s"}
        </button>
      </div>
    </Dialog>
  );
}

function ItemEditor({
  item, sections, sectionIndex, filters, known, lib, restaurantId, onError, onChange, onMove, onRemove, onSection,
}: {
  item: DraftItem; sections: DraftSection[]; sectionIndex: number; filters: string[];
  known: string[]; lib: { ingredients: LibIngredient[]; drinks: LibDrink[] }; restaurantId: string; onError: (m: string) => void;
  onChange: (fn: (i: DraftItem) => DraftItem) => void; onMove: (by: number) => void; onRemove: () => void; onSection: (to: number) => void;
}) {
  const [open, setOpen] = useState(!item.name);
  const [plating, setPlating] = useState(false);
  const set = (patch: Partial<DraftItem>) => onChange((i) => ({ ...i, ...patch }));
  const sized = item.variants.length > 0;
  const price = sized ? item.variants.map((v) => money(v.price_cents)).join(" / ") : money(item.price_cents) ?? "no price";
  const bar = sections[sectionIndex]?.station === "bar";
  const drink = bar ? lib.drinks.find((d) => d.name.toLowerCase() === item.name.trim().toLowerCase()) : undefined;
  const pours = drink ? POURS[drink.category] : bar ? ["Shot", "Double", "Bottle", "Glass"] : [];
  const needsPrice = item.price_unit !== "market" && (sized ? item.variants.some((v) => !v.price_cents) : item.price_cents === null);

  return (
    <div className={`rounded-lg bg-neutral-50 ${item.is_active ? "" : "opacity-50"}`}>
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-2 py-2 text-left text-sm">
        <span className="min-w-0 flex-1 truncate font-medium">{item.name || <i className="text-neutral-400">New item</i>}</span>
        {item.item_type === "special" && <span className="rounded bg-amber-100 px-1.5 text-[10px] font-bold text-amber-800">SPECIAL</span>}
        {!item.is_active && <span className="text-[10px] text-neutral-500">hidden</span>}
        {!item.is_orderable && <span className="text-[10px] text-neutral-500">staff only</span>}
        {needsPrice && item.name && <span className="rounded bg-red-50 px-1.5 text-[10px] font-semibold text-red-700">needs a price</span>}
        <span className="text-neutral-500">{price}</span>
      </button>
      {open && (
        <div className="space-y-2 border-t border-neutral-200 p-2 text-sm">
          <input autoFocus={!item.name} value={item.name} onChange={(e) => set({ name: e.target.value })} placeholder="Item name"
            className="w-full rounded border border-neutral-200 px-2 py-1.5 font-medium" />
          {/* selling price, or a price per size */}
          {!sized ? (
            <div className="flex items-center gap-2">
              <PriceInput cents={item.price_cents} onChange={(c) => set({ price_cents: c })} />
              {item.price_unit === "market" ? (
                <span className="text-xs text-neutral-500">{item.price_cents === null ? "Shows “Market Price”" : "Today’s price"}</span>
              ) : (
                <input value={item.price_unit ?? ""} onChange={(e) => set({ price_unit: e.target.value || null })} placeholder="unit (each)"
                  className="w-24 rounded border border-neutral-200 px-2 py-1.5" />
              )}
              <label className="flex items-center gap-1 text-xs text-neutral-600" title="The price changes daily. Leave the price empty to show “Market Price”; set today’s price to take online orders.">
                <input type="checkbox" checked={item.price_unit === "market"} onChange={(e) => set({ price_unit: e.target.checked ? "market" : null })} />
                Market price
              </label>
              <button onClick={() => set({ variants: [{ name: "Small", price_cents: item.price_cents ?? 0, is_default: true }, { name: "Large", price_cents: item.price_cents ?? 0 }], price_cents: null })}
                className="ml-auto text-xs text-pink-600">Use sizes instead</button>
            </div>
          ) : null}
          {!sized && pours.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1 text-xs">
              <span className="text-neutral-600">Sold as:</span>
              {pours.map((p) => (
                <button key={p} onClick={() => set({ variants: [{ name: p, price_cents: item.price_cents ?? 0, is_default: true }], price_cents: null })}
                  className="rounded-full bg-white px-2 py-0.5 ring-1 ring-neutral-300">{p}</button>
              ))}
              <span className="text-neutral-500">(adds sizes; price each one)</span>
            </div>
          ) : null}
          {!sized ? null : (
            <div className="space-y-1">
              {item.variants.map((v, vi) => (
                <div key={v.id ?? vi} className="flex items-center gap-2">
                  <input value={v.name} onChange={(e) => onChange((i) => { i.variants[vi] = { ...i.variants[vi], name: e.target.value }; return i; })}
                    placeholder='Size (e.g. 16")' className="w-32 rounded border border-neutral-200 px-2 py-1.5" />
                  <PriceInput cents={v.price_cents} onChange={(c) => onChange((i) => { i.variants[vi] = { ...i.variants[vi], price_cents: c ?? 0 }; return i; })} />
                  <button onClick={() => onChange((i) => { i.variants.splice(vi, 1); return i; })} className="text-neutral-400">✕</button>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => onChange((i) => { i.variants.push({ name: "", price_cents: 0 }); return i; })} className="text-xs text-pink-600">+ Add size</button>
                {pours.filter((p) => !item.variants.some((v) => v.name.toLowerCase() === p.toLowerCase())).map((p) => (
                  <button key={p} onClick={() => onChange((i) => { i.variants.push({ name: p, price_cents: 0 }); return i; })}
                    className="rounded-full bg-white px-2 py-0.5 text-xs ring-1 ring-neutral-300">+ {p}</button>
                ))}
              </div>
            </div>
          )}

          <textarea value={item.description ?? ""} onChange={(e) => set({ description: e.target.value || null })} rows={2}
            placeholder="Description (optional: what's on it, how it's made)" className="w-full rounded border border-neutral-200 px-2 py-1.5" />

          <PhotoField images={item.images ?? []} restaurantId={restaurantId} onError={onError} onChange={(images) => set({ images })} />
          {!bar && (
            <button onClick={() => setPlating(true)} className="text-xs text-pink-700">
              {(item.images ?? []).some((u) => u.includes("/standin/")) ? "Redo the stand-in photo" : "Make a stand-in photo from the library"}
            </button>
          )}
          {plating && (
            <PlateBuilder item={item} sectionNote={sections[sectionIndex]?.description} lib={lib.ingredients} onClose={() => setPlating(false)}
              onSave={async (file) => {
                const url = await uploadImage(restaurantId, "standin", file);
                // a new stand-in replaces the old one; real photos stay first
                onChange((i) => ({ ...i, images: [...(i.images ?? []).filter((u) => !u.includes("/standin/")), url] }));
              }} />
          )}

          {!bar && <ComesWithField list={item.comes_with ?? []} known={known} lib={lib.ingredients} onChange={(comes_with) => set({ comes_with })} />}

          {!bar && <AddOnsField list={item.add_ons ?? []} lib={lib.ingredients} onChange={(add_ons) => set({ add_ons })} />}

          {/* tags */}
          <div className="flex flex-wrap gap-1">
            {filters.map((t) => {
              const on = item.tags.includes(t);
              return (
                <button key={t} onClick={() => set({ tags: on ? item.tags.filter((x) => x !== t) : [...item.tags, t] })}
                  className={`rounded-full px-2.5 py-0.5 text-xs capitalize ${on ? "bg-neutral-900 text-white" : "bg-white ring-1 ring-neutral-200"}`}>
                  {t}
                </button>
              );
            })}
          </div>

          {/* daily special */}
          <div className="space-y-1">
            <Toggle on={item.item_type === "special"} label="Daily / weekly special"
              onChange={(v) => set({ item_type: v ? "special" : "standard", available_days: v ? item.available_days ?? [] : null })} />
            {item.item_type === "special" && (
              <div className="flex gap-1">
                {DAY_NAMES.map((d, di) => {
                  const on = item.available_days?.includes(di);
                  return (
                    <button key={d} onClick={() => set({ available_days: on ? item.available_days!.filter((x) => x !== di) : [...(item.available_days ?? []), di].sort() })}
                      className={`flex-1 rounded py-1 text-xs ${on ? "bg-amber-500 text-white" : "bg-white ring-1 ring-neutral-200"}`}>
                      {d.slice(0, 2)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <Toggle on={item.is_active} onChange={(v) => set({ is_active: v })} label="Shown" />
            <Toggle on={item.is_orderable} onChange={(v) => set({ is_orderable: v })} label="Orderable online (staff can always ring it up)" />
            <select value={sectionIndex} onChange={(e) => onSection(Number(e.target.value))} className="rounded border border-neutral-200 px-1 py-1">
              {sections.map((s, i) => <option key={s.id} value={i}>{i === sectionIndex ? "In: " : "Move to: "}{s.name}</option>)}
            </select>
          </div>

          {item.options && item.options.length > 0 && (
            <div className="rounded bg-white p-2 text-xs text-neutral-500">
              <b>Other choices</b> (edited in the ordering setup):{" "}
              {item.options.map((o) => `${o.name} (${o.choices.length})`).join(" · ")}
            </div>
          )}

          <div className="flex items-center gap-1">
            <IconBtn label="Move up" onClick={() => onMove(-1)}>↑</IconBtn>
            <IconBtn label="Move down" onClick={() => onMove(1)}>↓</IconBtn>
            <button onClick={() => window.confirm(`Remove "${item.name || "this item"}" from the menu?`) && onRemove()}
              className="ml-auto text-xs text-red-600">Remove item</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Look & print tab ─────────────────────────────────────────
export function LookEditor({ doc, setDoc, restaurantId, onError }: { doc: DraftDoc; setDoc: SetDoc; restaurantId: string; onError: (m: string) => void }) {
  const L = useMemo(() => doc.layout ?? {}, [doc.layout]);
  const setL = (fn: (l: Layout) => Layout) => setDoc((d) => ({ ...d, layout: fn({ ...(d.layout ?? {}) }) }));
  const [uploading, setUploading] = useState(false);
  const gallery = useMemo(() => {
    const s = new Set<string>();
    if (L.hero?.default) s.add(L.hero.default);
    Object.values(L.hero?.by_day ?? {}).forEach((u) => s.add(u));
    (L.gallery ?? []).forEach((u) => s.add(u));
    return [...s];
  }, [L]);

  async function upload(file: File) {
    setUploading(true);
    try {
      const url = await uploadImage(restaurantId, "hero", file);
      setL((l) => ({ ...l, gallery: [...(l.gallery ?? []), url], hero: { ...l.hero, default: l.hero?.default ?? url } }));
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className={`${menuFontVars} space-y-6 text-sm`}>
      <div>
        <div className="mb-2 flex items-baseline justify-between"><h3 className="font-bold">Theme</h3><a href="/themes" target="_blank" rel="noreferrer" className="text-xs text-pink-600 hover:underline">See every template with a sample menu ↗</a></div>
        <ThemePicker themes={themesFor(doc.restaurant.slug)} value={L.theme ?? "classic"} customized={!!L.custom}
          onChange={(id) => {
            if (id === (L.theme ?? "classic")) return;
            // switching templates starts over; ask first if they've made it their own
            if (L.custom && !window.confirm("Switch templates? Your color and lettering changes will be cleared.")) return;
            setL((l) => ({ ...l, theme: id, custom: null }));
          }} cols="grid-cols-2" />
      </div>

      <ThemeCustomizer templateId={L.theme ?? "classic"} custom={L.custom}
        onChange={(c) => setL((l) => ({ ...l, custom: c && Object.keys(c).length ? c : null }))} />

      <div>
        <h3 className="font-bold">Logo</h3>
        <p className="mb-2 text-xs text-neutral-500">Shown at the top of your menu when there&apos;s no banner. Without one we show a &quot;Menu&quot; sign in your theme.</p>
        <div className="flex items-center gap-3">
          {L.logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- tenant image
            <img src={L.logo} alt="Logo" className="h-16 w-auto max-w-[160px] rounded bg-neutral-100 object-contain p-1" />
          ) : (
            <div className="flex h-16 w-28 items-center justify-center rounded bg-neutral-100 text-xs text-neutral-400">Default sign</div>
          )}
          <label className="cursor-pointer rounded-lg bg-neutral-900 px-3 py-2 text-xs font-semibold text-white">
            {L.logo ? "Replace" : "Upload logo"}
            <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try { const url = await uploadImage(restaurantId, "logo", f); setL((l) => ({ ...l, logo: url })); }
              catch (err) { onError(err instanceof Error ? err.message : String(err)); }
            }} />
          </label>
          {L.logo && <button onClick={() => setL((l) => ({ ...l, logo: undefined }))} className="text-xs text-red-600">Remove</button>}
        </div>
      </div>

      <label className="block">
        <span className="font-bold">Tagline</span>
        <input value={L.tagline ?? ""} onChange={(e) => setL((l) => ({ ...l, tagline: e.target.value || undefined }))}
          placeholder="Great food. Cold drinks. Good times." className="mt-1 w-full rounded border border-neutral-200 px-2 py-1.5" />
      </label>

      <div>
        <h3 className="font-bold">Hero banner (optional)</h3>
        <p className="mb-2 text-xs text-neutral-500">A big picture across the top. Pick a default and swap it on days with a special.</p>
        <div className="mb-2 flex flex-wrap gap-2">
          {gallery.map((u) => (
            // eslint-disable-next-line @next/next/no-img-element -- tenant image
            <img key={u} src={u} alt="" className={`h-16 w-20 rounded object-cover ring-2 ${L.hero?.default === u ? "ring-pink-500" : "ring-transparent"}`}
              onClick={() => setL((l) => ({ ...l, hero: { ...l.hero, default: u } }))} title="Use as default" />
          ))}
          <label className="flex h-16 w-20 cursor-pointer items-center justify-center rounded border-2 border-dashed border-neutral-300 text-center text-xs text-neutral-500">
            {uploading ? "Uploading…" : "+ Upload"}
            <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
        </div>
        <div className="space-y-1">
          {DAY_NAMES.map((d, di) => (
            <div key={d} className="flex items-center gap-2">
              <span className="w-24 text-neutral-600">{d}</span>
              <select value={L.hero?.by_day?.[String(di)] ?? ""} className="min-w-0 flex-1 rounded border border-neutral-200 px-1 py-1"
                onChange={(e) => setL((l) => {
                  const by = { ...(l.hero?.by_day ?? {}) };
                  if (e.target.value) by[String(di)] = e.target.value; else delete by[String(di)];
                  return { ...l, hero: { ...l.hero, by_day: by } };
                })}>
                <option value="">Default banner</option>
                {gallery.map((u, gi) => <option key={u} value={u}>{u.split("/").pop()?.replace(/^\d+-/, "") ?? `Image ${gi + 1}`}</option>)}
              </select>
            </div>
          ))}
        </div>
      </div>

      <label className="block">
        <span className="font-bold">Filter chips</span>
        <span className="block text-xs text-neutral-500">Comma separated. Tag items with these in the Menu tab.</span>
        <input defaultValue={(L.filters ?? DEFAULT_FILTERS).join(", ")}
          onBlur={(e) => setL((l) => ({ ...l, filters: e.target.value.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean) }))}
          className="mt-1 w-full rounded border border-neutral-200 px-2 py-1.5" />
      </label>

      <div>
        <h3 className="mb-2 font-bold">Printed menu</h3>
        <div className="flex flex-wrap gap-2">
          {([1, 2] as const).map((n) => (
            <button key={n} onClick={() => setL((l) => ({ ...l, print: { ...l.print, pages: n } }))}
              className={`rounded-lg px-3 py-1.5 ${(L.print?.pages ?? 2) === n ? "bg-neutral-900 text-white" : "bg-neutral-100"}`}>
              {n === 1 ? "1 page" : "2 pages (front & back)"}
            </button>
          ))}
          {(["dark", "light"] as const).map((s) => (
            <button key={s} onClick={() => setL((l) => ({ ...l, print: { ...l.print, style: s } }))}
              className={`rounded-lg px-3 py-1.5 capitalize ${(L.print?.style ?? (L.theme === "neon" ? "dark" : "light")) === s ? "bg-neutral-900 text-white" : "bg-neutral-100"}`}>
              {s} paper
            </button>
          ))}
        </div>
        {(L.menus?.length ?? 0) > 1 && (
          <label className="mt-2 flex items-center gap-2 text-xs">
            Menu to print
            <select value={L.print?.menu ?? L.menus![0].id} onChange={(e) => setL((l) => ({ ...l, print: { ...l.print, menu: e.target.value } }))}
              className="rounded border border-neutral-200 px-2 py-1">
              {L.menus!.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        )}
        <input value={L.print?.footer ?? ""} onChange={(e) => setL((l) => ({ ...l, print: { ...l.print, footer: e.target.value || undefined } }))}
          placeholder="Footer line on the printed menu" className="mt-2 w-full rounded border border-neutral-200 px-2 py-1.5" />
      </div>
    </div>
  );
}

// ── item fields ──────────────────────────────────────────────
function PhotoField({ images, restaurantId, onError, onChange }: { images: string[]; restaurantId: string; onError: (m: string) => void; onChange: (v: string[]) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center gap-2">
      {images.map((u) => (
        <div key={u} className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element -- tenant photo */}
          <img src={u} alt="" className="h-14 w-14 rounded object-cover" />
          {u.includes("/standin/") && <span className="absolute inset-x-0 bottom-0 rounded-b bg-black/60 text-center text-[8px] font-semibold text-white">Illustration</span>}
          <button onClick={() => onChange(images.filter((x) => x !== u))} aria-label="Remove photo"
            className="absolute -right-1 -top-1 h-5 w-5 rounded-full bg-black text-[10px] text-white">✕</button>
        </div>
      ))}
      <label className="flex h-14 cursor-pointer items-center rounded border-2 border-dashed border-neutral-300 px-3 text-xs text-neutral-500">
        {busy ? "Uploading…" : images.length ? "+ Photo" : "+ Add a photo"}
        <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          // a real photo goes ahead of any stand-in, so it becomes the one customers see
          try { const url = await uploadImage(restaurantId, "items", f); onChange([...images.filter((u) => !u.includes("/standin/")), url, ...images.filter((u) => u.includes("/standin/"))]); }
          catch (err) { onError(err instanceof Error ? err.message : String(err)); }
          finally { setBusy(false); }
        }} />
      </label>
    </div>
  );
}

/** Ingredients the item comes with. Customers get a checkbox for each and can uncheck what they don't want. */
function ComesWithField({ list, known, lib, onChange }: { list: string[]; known: string[]; lib: LibIngredient[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState("");
  const fromLib = searchIngredients(lib, text, [...list, ...known], 8, INGREDIENT_KINDS);
  const allergens = likelyAllergens(lib, list);
  const add = (raw: string) => {
    const names = raw.split(",").map((x) => x.trim()).filter(Boolean)
      .map((x) => x.charAt(0).toUpperCase() + x.slice(1))
      .filter((x) => !list.some((y) => y.toLowerCase() === x.toLowerCase()));
    if (names.length) onChange([...list, ...names]);
    setText("");
  };
  const suggestions = known.filter((k) => !list.includes(k) && (!text || k.toLowerCase().includes(text.toLowerCase()))).slice(0, 8);
  return (
    <div className="rounded border border-neutral-200 bg-white p-2">
      <div className="mb-1 text-xs font-semibold">Comes with <span className="font-normal text-neutral-500">(customers can uncheck any of these)</span></div>
      <div className="flex flex-wrap gap-1">
        {list.map((x, i) => (
          <span key={x} className="flex items-center gap-1 rounded-full bg-neutral-900 py-0.5 pl-2.5 pr-1 text-xs text-white">
            ✓ {x}
            <button onClick={() => onChange(list.filter((_, k) => k !== i))} className="rounded-full px-1 text-neutral-400 hover:text-white" aria-label={`Remove ${x}`}>✕</button>
          </span>
        ))}
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={list.length ? "add more…" : "lettuce, tomato, onion, cheese…"}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(text); } }}
          onBlur={() => text.trim() && add(text)}
          className="min-w-[8rem] flex-1 px-1 py-0.5 text-xs outline-none" />
      </div>
      {(suggestions.length > 0 || fromLib.length > 0) && (
        <div className="mt-1 flex flex-wrap gap-1">
          {suggestions.map((k) => (
            <button key={k} onClick={() => { onChange([...list, k]); setText(""); }} className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-700">+ {k}</button>
          ))}
          {fromLib.map((k) => (
            <button key={k.name} onClick={() => { onChange([...list, k.name]); setText(""); }} title={KIND_LABEL[k.kind]}
              className="rounded-full bg-pink-50 px-2 py-0.5 text-[11px] text-pink-800 ring-1 ring-pink-200">
              + {k.name} <span className="text-pink-600/70">{KIND_LABEL[k.kind].toLowerCase()}</span>
            </button>
          ))}
        </div>
      )}
      {allergens.length > 0 && (
        <p className="mt-1.5 text-[11px] text-neutral-600">
          <b>Usually contains</b> {allergens.map((a) => `${ALLERGEN_LABEL[a.allergen] ?? a.allergen} (${a.from.join(", ")})`).join("; ")}.
          {" "}Check your own recipes.
        </p>
      )}
    </div>
  );
}

function AddOnsField({ list, lib, onChange }: { list: { name: string; price_cents: number }[]; lib: LibIngredient[]; onChange: (v: { name: string; price_cents: number }[]) => void }) {
  const listId = `addons-${useId().replace(/:/g, "")}`;
  return (
    <div className="rounded border border-neutral-200 bg-white p-2">
      <datalist id={listId}>{lib.map((i) => <option key={i.name} value={i.name} />)}</datalist>
      <div className="mb-1 text-xs font-semibold">Add-ons <span className="font-normal text-neutral-500">(paid extras like bacon or extra cheese)</span></div>
      {list.map((a, i) => (
        <div key={i} className="mb-1 flex items-center gap-2">
          <input value={a.name} onChange={(e) => onChange(list.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))}
            placeholder="Bacon" list={listId} className="min-w-0 flex-1 rounded border border-neutral-200 px-2 py-1 text-xs" />
          <PriceInput cents={a.price_cents} onChange={(c) => onChange(list.map((x, k) => (k === i ? { ...x, price_cents: c ?? 0 } : x)))} />
          <button onClick={() => onChange(list.filter((_, k) => k !== i))} className="text-neutral-400" aria-label="Remove add-on">✕</button>
        </div>
      ))}
      <button onClick={() => onChange([...list, { name: "", price_cents: list[list.length - 1]?.price_cents ?? 100 }])} className="text-xs text-pink-600">+ Add-on</button>
    </div>
  );
}

// ── bits ─────────────────────────────────────────────────────
function PriceInput({ cents, onChange }: { cents: number | null; onChange: (c: number | null) => void }) {
  const [text, setText] = useState(cents === null ? "" : (cents / 100).toFixed(2));
  return (
    <div className="flex items-center rounded border border-neutral-200 bg-white">
      <span className="pl-2 text-neutral-400">$</span>
      <input inputMode="decimal" value={text} placeholder="0.00"
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          onChange(e.target.value.trim() === "" ? null : Number.isFinite(n) ? Math.round(n * 100) : cents);
        }}
        onBlur={() => setText(cents === null ? "" : (cents / 100).toFixed(2))}
        className="w-20 px-1 py-1.5 outline-none" />
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5 text-xs">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="accent-pink-600" />
      {label}
    </label>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return <button aria-label={label} title={label} onClick={onClick} className="rounded px-1.5 py-1 text-neutral-500 hover:bg-neutral-100">{children}</button>;
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md space-y-3 rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">{title}</h3>
          <button onClick={onClose} className="text-neutral-400">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}
