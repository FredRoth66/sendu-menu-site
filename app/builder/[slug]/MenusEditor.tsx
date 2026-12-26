"use client";

// Builder "Menus" tab: split the menu into several (Breakfast, Lunch, Dinner, Brunch, Late Night…),
// choose which sections each one shows, and when it's on. Plus the line that goes at the bottom of
// every menu and printout (raw-meat advisory, allergy note).
import type { DraftDoc, Layout } from "@/lib/menu-view";
import { scheduleLabel, unassignedSections, type MenuDef, type MenuSchedule } from "@/lib/menus";

type SetDoc = (fn: (d: DraftDoc) => DraftDoc) => void;

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ADVISORY =
  "Consuming raw or undercooked meats, poultry, seafood, shellfish or eggs may increase your risk of foodborne illness. Please tell your server about any food allergies.";
const SUGGESTED = ["Breakfast", "Lunch", "Dinner", "Brunch", "Happy Hour", "Late Night", "Drinks", "Dessert", "Kids", "Catering"];

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `m-${Math.random().toString(36).slice(2)}`);

export function MenusEditor({ doc, setDoc }: { doc: DraftDoc; setDoc: SetDoc }) {
  const L: Layout = doc.layout ?? {};
  const menus = L.menus ?? [];
  const sections = doc.categories;
  const setL = (fn: (l: Layout) => Layout) => setDoc((d) => ({ ...d, layout: fn({ ...(d.layout ?? {}) }) }));
  const setMenus = (fn: (m: MenuDef[]) => MenuDef[]) => setL((l) => {
    const next = fn([...(l.menus ?? [])]);
    return { ...l, menus: next.length ? next : undefined };
  });
  const updMenu = (i: number, patch: Partial<MenuDef>) => setMenus((m) => { m[i] = { ...m[i], ...patch }; return m; });
  const orphans = unassignedSections(menus, sections.filter((s) => s.is_active).map((s) => s.id));

  function addMenu(name: string) {
    setMenus((m) => [...m, { id: newId(), name, sections: m.length ? [] : sections.map((s) => s.id) }]);
  }

  return (
    <div className="space-y-4 text-sm">
      <p className="px-1 text-xs text-neutral-500">
        One menu suits most places. Add more for breakfast, lunch, dinner, brunch, late night or drinks. Each menu shows the
        sections you pick, so an item can be on several menus but is only entered once.
      </p>

      {menus.length === 0 ? (
        <button onClick={() => { addMenu("Main Menu"); }} className="w-full rounded-xl border-2 border-dashed border-neutral-300 p-4 font-semibold text-pink-600">
          + Split into several menus
        </button>
      ) : (
        <>
          <div>
            <span className="font-bold">Customers switch menus with</span>
            <div className="mt-1 flex gap-2">
              {(["tabs", "tiles"] as const).map((v) => (
                <button key={v} onClick={() => setL((l) => ({ ...l, menuNav: v }))}
                  className={`rounded-lg px-3 py-1.5 ${(L.menuNav ?? "tabs") === v ? "bg-neutral-900 text-white" : "bg-neutral-100"}`}>
                  {v === "tabs" ? "Tabs" : "Photo tiles"}
                </button>
              ))}
            </div>
          </div>

          {menus.map((m, i) => (
            <MenuCard key={m.id} m={m} first={i === 0} doc={doc}
              onChange={(patch) => updMenu(i, patch)}
              onMove={(by) => setMenus((list) => { const j = i + by; if (j < 0 || j >= list.length) return list; [list[i], list[j]] = [list[j], list[i]]; return list; })}
              onRemove={() => window.confirm(`Remove the "${m.name}" menu? Its sections and items stay.`) && setMenus((list) => list.filter((_, k) => k !== i))} />
          ))}

          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED.filter((n) => !menus.some((m) => m.name.toLowerCase() === n.toLowerCase())).slice(0, 6).map((n) => (
              <button key={n} onClick={() => addMenu(n)} className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-semibold">+ {n}</button>
            ))}
            <button onClick={() => addMenu("New menu")} className="rounded-full bg-pink-50 px-3 py-1 text-xs font-semibold text-pink-700">+ Other menu</button>
          </div>

          {orphans.length > 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Not on any menu, so customers won&apos;t see them: {orphans.map((id) => sections.find((s) => s.id === id)?.name || "Untitled").join(", ")}
            </p>
          )}
        </>
      )}

      <label className="block">
        <span className="font-bold">Note at the bottom of every menu</span>
        <span className="block text-xs text-neutral-500">Shown online and on the printed menu. Most health departments require the raw-meat advisory.</span>
        <textarea value={L.notice ?? ""} rows={3} onChange={(e) => setL((l) => ({ ...l, notice: e.target.value || undefined }))}
          placeholder={ADVISORY} className="mt-1 w-full rounded border border-neutral-200 px-2 py-1.5" />
        {!L.notice && (
          <button onClick={() => setL((l) => ({ ...l, notice: ADVISORY }))} className="text-xs text-pink-600">Use the standard advisory</button>
        )}
      </label>
    </div>
  );
}

function MenuCard({ m, first, doc, onChange, onMove, onRemove }: {
  m: MenuDef; first: boolean; doc: DraftDoc;
  onChange: (patch: Partial<MenuDef>) => void; onMove: (by: number) => void; onRemove: () => void;
}) {
  const mode: "always" | "times" | "dates" = !m.schedule ? "always" : m.schedule.dates?.length ? "dates" : "times";
  const s = m.schedule ?? {};
  const setS = (patch: Partial<MenuSchedule>) => onChange({ schedule: { ...s, ...patch } });
  // keep the menu's sections in the same order as the Menu tab
  const toggleSection = (id: string, on: boolean) => {
    const set = new Set(m.sections);
    if (on) set.add(id); else set.delete(id);
    onChange({ sections: doc.categories.map((c) => c.id).filter((x) => set.has(x)) });
  };

  return (
    <div className="rounded-xl border border-neutral-200">
      <div className="flex items-center gap-1 border-b border-neutral-100 p-2">
        <input value={m.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="Menu name"
          className="min-w-0 flex-1 rounded px-1 py-1 font-semibold outline-none focus:bg-neutral-50" />
        <button aria-label="Move up" onClick={() => onMove(-1)} className="rounded px-1.5 py-1 text-neutral-500 hover:bg-neutral-100">↑</button>
        <button aria-label="Move down" onClick={() => onMove(1)} className="rounded px-1.5 py-1 text-neutral-500 hover:bg-neutral-100">↓</button>
        <button onClick={onRemove} className="px-1.5 text-xs text-red-600">Remove</button>
      </div>
      <div className="space-y-3 p-2">
        <div>
          <span className="text-xs font-semibold text-neutral-500">Sections on this menu</span>
          <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1">
            {doc.categories.map((c) => (
              <label key={c.id} className={`flex items-center gap-1.5 text-xs ${c.is_active ? "" : "opacity-50"}`}>
                <input type="checkbox" className="accent-pink-600" checked={m.sections.includes(c.id)} onChange={(e) => toggleSection(c.id, e.target.checked)} />
                <span className="truncate">{c.name || "Untitled section"}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold text-neutral-500">When it&apos;s on</span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {([["always", "Everyday menu"], ["times", "Certain days & times"], ["dates", "Event dates"]] as const).map(([v, label]) => (
              <button key={v} onClick={() => onChange({ schedule: v === "always" ? undefined : v === "dates" ? { dates: s.dates?.length ? s.dates : [new Date().toISOString().slice(0, 10)] } : { days: s.days, from: s.from ?? "11:00", until: s.until ?? "14:00" } })}
                className={`rounded-lg px-2.5 py-1 text-xs ${mode === v ? "bg-neutral-900 text-white" : "bg-neutral-100"}`}>{label}</button>
            ))}
          </div>
          {mode === "always" && (
            <p className="mt-1 text-xs text-neutral-500">
              {first ? "Shown whenever no other menu is on." : "Customers can always pick it. The first everyday menu is the one that opens."}
            </p>
          )}
          {mode === "times" && (
            <div className="mt-2 space-y-2">
              <div className="flex flex-wrap gap-1">
                {DAYS.map((d, n) => {
                  const on = s.days?.includes(n) ?? false;
                  return (
                    <button key={d} onClick={() => setS({ days: on ? (s.days ?? []).filter((x) => x !== n) : [...(s.days ?? []), n].sort() })}
                      className={`w-10 rounded py-1 text-xs ${on ? "bg-pink-600 text-white" : "bg-neutral-100"}`}>{d}</button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 text-xs">
                <input type="time" value={s.from ?? ""} onChange={(e) => setS({ from: e.target.value })} className="rounded border border-neutral-200 px-2 py-1" />
                to
                <input type="time" value={s.until ?? ""} onChange={(e) => setS({ until: e.target.value })} className="rounded border border-neutral-200 px-2 py-1" />
              </div>
              <p className="text-xs text-neutral-500">{scheduleLabel(s)}{!s.days?.length ? " (no days picked = every day)" : ""}. An end time earlier than the start runs past midnight.</p>
            </div>
          )}
          {mode === "dates" && (
            <div className="mt-2 space-y-1.5">
              {(s.dates ?? []).map((d, n) => (
                <div key={n} className="flex items-center gap-2 text-xs">
                  <input type="date" value={d} onChange={(e) => setS({ dates: (s.dates ?? []).map((x, k) => (k === n ? e.target.value : x)) })}
                    className="rounded border border-neutral-200 px-2 py-1" />
                  <button onClick={() => setS({ dates: (s.dates ?? []).filter((_, k) => k !== n) })} className="text-neutral-400">✕</button>
                </div>
              ))}
              <button onClick={() => setS({ dates: [...(s.dates ?? []), new Date().toISOString().slice(0, 10)] })} className="text-xs text-pink-600">+ Add a date</button>
              <div className="flex items-center gap-2 text-xs text-neutral-500">
                Hours (optional)
                <input type="time" value={s.from ?? ""} onChange={(e) => setS({ from: e.target.value || undefined })} className="rounded border border-neutral-200 px-2 py-1" />
                to
                <input type="time" value={s.until ?? ""} onChange={(e) => setS({ until: e.target.value || undefined })} className="rounded border border-neutral-200 px-2 py-1" />
              </div>
              <p className="text-xs text-neutral-500">On these dates this menu opens first.</p>
            </div>
          )}
        </div>

        <input value={m.note ?? ""} onChange={(e) => onChange({ note: e.target.value || undefined })}
          placeholder={scheduleLabel(m.schedule) ? `Line under the name (default: ${scheduleLabel(m.schedule)})` : "Line under the name (optional)"}
          className="w-full rounded border border-neutral-200 px-2 py-1.5 text-xs" />
      </div>
    </div>
  );
}
