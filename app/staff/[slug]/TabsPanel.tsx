"use client";

// Open tabs: track, edit and total drinks (and food) per person or per table.
// One tap on a drink adds it to the selected tab immediately: no ticket, nothing prints.
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { MenuItem, PublicMenu } from "@/types/menu";

type BoardTab = {
  id: string; name: string; table: string | null; opened_at: string;
  items: number; drinks: number; cash_total_cents: number; card_total_cents: number; last_added_at: string | null;
};
type Line = {
  id: string; order_number: number; name: string; size: string | null; mods: string[];
  qty: number; unit_cents: number; total_cents: number; station: "kitchen" | "bar"; note: string | null;
  added_at: string; added_by: string | null; voided: boolean; void_reason: string | null; voided_by: string | null;
};
type TabDetail = {
  tab_id: string; name: string; table: string | null; lines: Line[];
  subtotal_cents: number; tax_cents: number; cash_total_cents: number;
  service_fee_cents: number; card_total_cents: number;
};
type RpcError = { code?: string; message: string };
type Sheet =
  | { kind: "new" }
  | { kind: "edit" }
  | { kind: "custom" }
  | { kind: "void"; line: Line }
  | { kind: "move"; line: Line }
  | { kind: "merge" }
  | null;

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const VOID_REASONS = ["Rang in wrong", "Comp", "Spilled / remade", "Customer changed mind", "Walked out"];
type Recent = { name: string; price_cents: number };

export function TabsPanel({
  slug, menu, restaurantId, barCategoryIds, onError,
}: {
  slug: string; menu: PublicMenu; restaurantId: string; barCategoryIds: Set<string>;
  onError: (e: RpcError) => void;
}) {
  const [board, setBoard] = useState<BoardTab[]>([]);
  const [selected, setSelected] = useState<TabDetail | null>(null);
  const [tableView, setTableView] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const [barCat, setBarCat] = useState<string | null>(null);
  const [recents, setRecents] = useState<Recent[]>([]);
  const [flash, setFlash] = useState<string | null>(null);

  const recentsKey = `sendu-recent-drinks-${slug}`;
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of saved quick keys
      setRecents(JSON.parse(localStorage.getItem(recentsKey) ?? "[]"));
    } catch {
      /* storage unavailable */
    }
  }, [recentsKey]);

  const barCategories = useMemo(
    () => menu.categories.filter((c) => barCategoryIds.has(c.id)),
    [menu.categories, barCategoryIds],
  );
  const activeBarCat = barCategories.find((c) => c.id === barCat) ?? barCategories[0];

  // ── data ───────────────────────────────────────────────────
  const loadBoard = useCallback(async () => {
    const { data, error } = await supabase!.rpc("open_tabs", { p_restaurant_id: restaurantId });
    if (error) return onError(error);
    setBoard((data as BoardTab[]) ?? []);
  }, [restaurantId, onError]);

  const openTab = useCallback(
    async (id: string) => {
      const { data, error } = await supabase!.rpc("tab_summary", { p_tab_id: id });
      if (error) return onError(error);
      setSelected(data as TabDetail);
      setTableView(null);
    },
    [onError],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state is set after await
    loadBoard();
    const t = setInterval(loadBoard, 10_000); // other tablets add to tabs too
    return () => clearInterval(t);
  }, [loadBoard]);

  /** Run a tab RPC that returns the updated tab detail. */
  async function act(fn: string, args: Record<string, unknown>, done?: string) {
    setBusy(true);
    const { data, error } = await supabase!.rpc(fn, args);
    setBusy(false);
    setSheet(null);
    if (error) return onError(error);
    if (data && (data as TabDetail).tab_id) setSelected(data as TabDetail);
    if (done) {
      setFlash(done);
      setTimeout(() => setFlash(null), 1800);
    }
    loadBoard();
  }

  async function addToTab(line: Record<string, unknown>, label: string) {
    if (!selected) return;
    setBusy(true);
    const { data, error } = await supabase!.rpc("create_staff_order", {
      p_restaurant_id: restaurantId, p_cart: [line], p_tab_id: selected.tab_id,
    });
    setBusy(false);
    if (error) return onError(error);
    if (!data.ok) return onError({ message: (data.errors as string[]).join(" ") });
    setFlash(`+ ${label}`);
    setTimeout(() => setFlash(null), 1500);
    await openTab(selected.tab_id);
    loadBoard();
  }

  function tapDrink(item: MenuItem) {
    if (!(item.staff_orderable ?? item.orderable) || !item.in_stock) return;
    const variant = item.variants.find((v) => v.default) ?? item.variants[0];
    addToTab(
      {
        item_id: item.id, variant_id: variant?.id ?? null, quantity: 1,
        option_ids: item.modifier_groups.flatMap((g) => g.options.filter((o) => o.default).map((o) => o.id)),
      },
      item.name,
    );
  }

  function addCustom(r: Recent, qty = 1) {
    addToTab({ custom_name: r.name, custom_price_cents: r.price_cents, quantity: qty, station: "bar" }, r.name);
    const next = [r, ...recents.filter((x) => x.name.toLowerCase() !== r.name.toLowerCase())].slice(0, 16);
    setRecents(next);
    try {
      localStorage.setItem(recentsKey, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  }

  async function closeCash() {
    if (!selected) return;
    setBusy(true);
    const { error } = await supabase!.rpc("close_tab", { p_tab_id: selected.tab_id, p_method: "cash" });
    setBusy(false);
    if (error) return onError(error);
    setSelected(null);
    loadBoard();
  }

  // ── board grouped by table ─────────────────────────────────
  const groups = useMemo(() => {
    const m = new Map<string, BoardTab[]>();
    for (const t of board) {
      const k = t.table ?? "";
      m.set(k, [...(m.get(k) ?? []), t]);
    }
    return [...m.entries()].sort(([a], [b]) =>
      a === "" ? 1 : b === "" ? -1 : a.localeCompare(b, undefined, { numeric: true }),
    );
  }, [board]);

  const live = selected ? board.find((b) => b.id === selected.tab_id) : null;

  return (
    <div className="relative flex min-h-0 flex-1">
      {/* ── board ── */}
      <section className="flex w-80 shrink-0 flex-col border-r border-neutral-800">
        <button onClick={() => setSheet({ kind: "new" })} className="m-3 rounded-xl bg-pink-600 py-3 font-bold">
          + New tab
        </button>
        <div className="flex-1 space-y-4 overflow-y-auto px-3 pb-3">
          {board.length === 0 && <p className="text-sm text-neutral-500">No open tabs.</p>}
          {groups.map(([table, tabs]) => {
            const tableCash = tabs.reduce((s, t) => s + t.cash_total_cents, 0);
            return (
              <div key={table || "bar"}>
                <button
                  disabled={!table}
                  onClick={() => { setTableView(table); setSelected(null); }}
                  className="mb-1 flex w-full items-baseline justify-between px-1 text-xs uppercase tracking-wider text-neutral-400"
                >
                  <span>{table ? `Table ${table}` : "At the bar"}</span>
                  {table && <span>{money(tableCash)} · {tabs.length} {tabs.length === 1 ? "tab" : "tabs"}</span>}
                </button>
                <div className="space-y-1">
                  {tabs.map((t) => (
                    <button
                      key={t.id} onClick={() => openTab(t.id)}
                      className={`flex w-full items-center justify-between rounded-xl p-3 text-left ${selected?.tab_id === t.id ? "bg-pink-600" : "bg-neutral-900"}`}
                    >
                      <span>
                        <span className="block text-lg font-bold leading-tight">{t.name}</span>
                        <span className="text-xs text-neutral-300">
                          {t.drinks} drinks · {t.items - t.drinks} food · since {time(t.opened_at)}
                        </span>
                      </span>
                      <span className="text-lg font-semibold">{money(t.cash_total_cents)}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── table total view ── */}
      {tableView && !selected && (
        <TableTotal
          table={tableView}
          tabs={board.filter((t) => t.table === tableView)}
          onOpen={openTab}
          onCombine={async (into, others) => {
            for (const o of others) {
              const { error } = await supabase!.rpc("merge_tabs", { p_from: o.id, p_into: into.id });
              if (error) return onError(error);
            }
            await act("update_tab", { p_tab_id: into.id, p_name: `Table ${tableView}` }, "Combined into one check");
          }}
        />
      )}

      {!selected && !tableView && (
        <p className="flex-1 p-6 text-neutral-500">Pick a tab or a table, or start a new tab.</p>
      )}

      {/* ── tab detail ── */}
      {selected && (
        <div className="flex min-w-0 flex-1">
          <section className="flex min-w-0 flex-1 flex-col">
            <header className="flex items-center gap-2 border-b border-neutral-800 p-3">
              <button onClick={() => setSheet({ kind: "edit" })} className="text-left">
                <div className="text-2xl font-bold leading-tight">{selected.name}</div>
                <div className="text-xs text-neutral-400">{selected.table ? `Table ${selected.table}` : "No table"} · tap to edit</div>
              </button>
              <button onClick={() => setSheet({ kind: "merge" })} className="ml-auto rounded-lg bg-neutral-800 px-3 py-2 text-sm">
                Merge into…
              </button>
            </header>

            {/* quick drinks */}
            <div className="border-b border-neutral-800 p-2">
              {barCategories.length > 0 && (
                <div className="mb-2 flex gap-2 overflow-x-auto">
                  {barCategories.map((c) => (
                    <button
                      key={c.id} onClick={() => setBarCat(c.id)}
                      className={`whitespace-nowrap rounded-full px-3 py-1 text-sm ${c.id === activeBarCat?.id ? "bg-white text-black" : "bg-neutral-800"}`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 lg:grid-cols-5">
                {activeBarCat?.items.map((item) => (
                  <button
                    key={item.id} disabled={busy || !(item.staff_orderable ?? item.orderable) || !item.in_stock} onClick={() => tapDrink(item)}
                    className="min-h-14 rounded-lg bg-indigo-950 p-2 text-left text-sm active:bg-indigo-800 disabled:opacity-40"
                  >
                    <span className="block font-semibold leading-tight">{item.name}</span>
                    <span className="text-xs text-indigo-300">{item.price_display}</span>
                  </button>
                ))}
                {recents.map((r) => (
                  <button
                    key={r.name} disabled={busy} onClick={() => addCustom(r)}
                    className="min-h-14 rounded-lg bg-neutral-800 p-2 text-left text-sm active:bg-neutral-600 disabled:opacity-40"
                  >
                    <span className="block font-semibold leading-tight">{r.name}</span>
                    <span className="text-xs text-neutral-400">{money(r.price_cents)}</span>
                  </button>
                ))}
                <button onClick={() => setSheet({ kind: "custom" })} className="min-h-14 rounded-lg border border-dashed border-neutral-600 p-2 text-sm">
                  + Custom drink
                </button>
              </div>
            </div>

            {/* lines */}
            <ul className="flex-1 divide-y divide-neutral-900 overflow-y-auto">
              {selected.lines.length === 0 && <li className="p-4 text-sm text-neutral-500">Nothing on this tab yet.</li>}
              {selected.lines.map((l) => (
                <li key={l.id} className={`flex items-center gap-2 px-3 py-2 ${l.voided ? "opacity-40" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className={`font-semibold ${l.voided ? "line-through" : ""}`}>
                      {l.station === "kitchen" ? "🍔 " : ""}{l.name}{l.size ? ` (${l.size})` : ""}
                    </div>
                    <div className="truncate text-xs text-neutral-400">
                      {[l.mods.join(", "), `${time(l.added_at)} ${l.added_by ?? ""}`,
                        l.voided ? `VOID ${l.void_reason} ${l.voided_by ?? ""}` : null].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  {!l.voided && (
                    <>
                      <div className="flex items-center rounded-lg bg-neutral-900">
                        <button disabled={busy} onClick={() => act("set_tab_item_qty", { p_order_item_id: l.id, p_quantity: l.qty - 1 })} className="px-3 py-2 text-lg">−</button>
                        <span className="w-6 text-center font-bold">{l.qty}</span>
                        <button disabled={busy} onClick={() => act("set_tab_item_qty", { p_order_item_id: l.id, p_quantity: l.qty + 1 })} className="px-3 py-2 text-lg">+</button>
                      </div>
                      <span className="w-16 text-right">{money(l.total_cents)}</span>
                      <button onClick={() => setSheet({ kind: "move", line: l })} className="rounded-lg bg-neutral-800 px-2 py-2 text-xs">Move</button>
                      <button onClick={() => setSheet({ kind: "void", line: l })} className="rounded-lg bg-red-950 px-2 py-2 text-xs text-red-300">Void</button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {/* totals */}
          <aside className="flex w-72 shrink-0 flex-col gap-3 border-l border-neutral-800 p-4">
            <Row label="Subtotal" value={money(selected.subtotal_cents)} />
            <Row label="Tax" value={money(selected.tax_cents)} />
            <div className="rounded-xl bg-neutral-900 p-4">
              <div className="text-xs uppercase text-neutral-400">Cash</div>
              <div className="text-3xl font-bold">{money(selected.cash_total_cents)}</div>
            </div>
            <div className="rounded-xl bg-neutral-900 p-4">
              <div className="text-xs uppercase text-neutral-400">Card (incl. {money(selected.service_fee_cents)} fee)</div>
              <div className="text-3xl font-bold">{money(selected.card_total_cents)}</div>
            </div>
            {live && <p className="text-xs text-neutral-500">{live.drinks} drinks · {live.items - live.drinks} food</p>}
            <div className="mt-auto space-y-2">
              <button onClick={closeCash} disabled={busy || selected.cash_total_cents === 0} className="w-full rounded-xl bg-emerald-600 py-4 text-lg font-bold disabled:opacity-40">
                Paid cash · close
              </button>
              <button disabled className="w-full rounded-xl bg-neutral-800 py-4 font-bold opacity-50">
                Card on reader (after the Stripe switch)
              </button>
            </div>
          </aside>
        </div>
      )}

      {flash && (
        <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-emerald-600 px-5 py-2 font-semibold shadow-lg">
          {flash}
        </div>
      )}

      {/* ── sheets ── */}
      {sheet?.kind === "new" && (
        <NameTableSheet
          title="New tab" submit="Open tab" busy={busy} onClose={() => setSheet(null)}
          onSubmit={async (name, table) => {
            setBusy(true);
            const { data, error } = await supabase!.rpc("open_tab", { p_restaurant_id: restaurantId, p_name: name, p_location_code: table });
            setBusy(false);
            setSheet(null);
            if (error) return onError(error);
            setSelected(data as TabDetail);
            setTableView(null);
            loadBoard();
          }}
        />
      )}
      {sheet?.kind === "edit" && selected && (
        <NameTableSheet
          title="Edit tab" submit="Save" busy={busy} initialName={selected.name} initialTable={selected.table ?? ""}
          onClose={() => setSheet(null)}
          onSubmit={(name, table) => act("update_tab", { p_tab_id: selected.tab_id, p_name: name, p_location_code: table })}
        />
      )}
      {sheet?.kind === "custom" && (
        <CustomSheet busy={busy} onClose={() => setSheet(null)} onAdd={(r, qty) => { setSheet(null); addCustom(r, qty); }} />
      )}
      {sheet?.kind === "void" && (
        <Modal title={`Void ${sheet.line.qty}× ${sheet.line.name}?`} onClose={() => setSheet(null)}>
          <div className="grid grid-cols-2 gap-2">
            {VOID_REASONS.map((r) => (
              <button key={r} disabled={busy} onClick={() => act("void_tab_item", { p_order_item_id: sheet.line.id, p_reason: r }, "Voided")}
                className="rounded-lg bg-red-950 p-3 text-left text-red-200">
                {r}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {sheet?.kind === "move" && selected && (
        <PickTabSheet
          title={`Move ${sheet.line.qty}× ${sheet.line.name} to…`} tabs={board.filter((t) => t.id !== selected.tab_id)}
          onClose={() => setSheet(null)}
          onPick={(t) => act("move_tab_item", { p_order_item_id: sheet.line.id, p_to_tab: t.id }, `Moved to ${t.name}`)}
        />
      )}
      {sheet?.kind === "merge" && selected && (
        <PickTabSheet
          title={`Merge ${selected.name} into…`} tabs={board.filter((t) => t.id !== selected.tab_id)}
          onClose={() => setSheet(null)}
          onPick={(t) => act("merge_tabs", { p_from: selected.tab_id, p_into: t.id }, `Merged into ${t.name}`)}
        />
      )}
    </div>
  );
}

// ── pieces ───────────────────────────────────────────────────
function TableTotal({
  table, tabs, onOpen, onCombine,
}: {
  table: string; tabs: BoardTab[]; onOpen: (id: string) => void;
  onCombine: (into: BoardTab, others: BoardTab[]) => void;
}) {
  const cash = tabs.reduce((s, t) => s + t.cash_total_cents, 0);
  const card = tabs.reduce((s, t) => s + t.card_total_cents, 0);
  return (
    <section className="flex-1 space-y-4 overflow-y-auto p-6">
      <h2 className="text-3xl font-bold">Table {table}</h2>
      <ul className="max-w-md space-y-2">
        {tabs.map((t) => (
          <li key={t.id}>
            <button onClick={() => onOpen(t.id)} className="flex w-full justify-between rounded-xl bg-neutral-900 p-3">
              <span className="font-semibold">{t.name}</span>
              <span>{money(t.cash_total_cents)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="grid max-w-md grid-cols-2 gap-3">
        <div className="rounded-xl bg-neutral-900 p-4">
          <div className="text-xs uppercase text-neutral-400">Table cash</div>
          <div className="text-2xl font-bold">{money(cash)}</div>
        </div>
        <div className="rounded-xl bg-neutral-900 p-4">
          <div className="text-xs uppercase text-neutral-400">Table card</div>
          <div className="text-2xl font-bold">{money(card)}</div>
        </div>
      </div>
      {tabs.length > 1 && (
        <button onClick={() => onCombine(tabs[0], tabs.slice(1))} className="w-full max-w-md rounded-xl bg-pink-600 py-3 font-bold">
          Combine into one check
        </button>
      )}
      <p className="max-w-md text-xs text-neutral-500">Separate checks: open each name and close it on its own.</p>
    </section>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-neutral-900 p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">{title}</h3>
          <button onClick={onClose} className="text-neutral-400">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function NameTableSheet({
  title, submit, busy, initialName = "", initialTable = "", onClose, onSubmit,
}: {
  title: string; submit: string; busy: boolean; initialName?: string; initialTable?: string;
  onClose: () => void; onSubmit: (name: string, table: string) => void;
}) {
  const [name, setName] = useState(initialName);
  const [table, setTable] = useState(initialTable);
  return (
    <Modal title={title} onClose={onClose}>
      <input autoFocus placeholder="Name (Mike, Blue shirt…)" value={name} onChange={(e) => setName(e.target.value)}
        className="w-full rounded-lg bg-neutral-800 p-3 text-lg outline-none" />
      <input placeholder="Table / seat (optional)" value={table} onChange={(e) => setTable(e.target.value)}
        className="w-full rounded-lg bg-neutral-800 p-3 outline-none" />
      <button disabled={busy || (!name.trim() && !table.trim())} onClick={() => onSubmit(name, table)}
        className="w-full rounded-xl bg-pink-600 py-3 font-bold disabled:opacity-40">
        {submit}
      </button>
    </Modal>
  );
}

function CustomSheet({ busy, onClose, onAdd }: { busy: boolean; onClose: () => void; onAdd: (r: Recent, qty: number) => void }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState(1);
  const cents = Math.round(Number(price) * 100);
  return (
    <Modal title="Custom drink" onClose={onClose}>
      <input autoFocus placeholder="Drink (Bud Light, Jack & Coke…)" value={name} onChange={(e) => setName(e.target.value)}
        className="w-full rounded-lg bg-neutral-800 p-3 text-lg outline-none" />
      <div className="flex gap-2">
        <input inputMode="decimal" placeholder="Price $" value={price} onChange={(e) => setPrice(e.target.value)}
          className="flex-1 rounded-lg bg-neutral-800 p-3 text-lg outline-none" />
        <div className="flex items-center rounded-lg bg-neutral-800">
          <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-4 py-3 text-lg">−</button>
          <span className="w-6 text-center font-bold">{qty}</span>
          <button onClick={() => setQty((q) => q + 1)} className="px-4 py-3 text-lg">+</button>
        </div>
      </div>
      <p className="text-xs text-neutral-500">Saved as a quick key on this tablet.</p>
      <button disabled={busy || !name.trim() || !(cents >= 0) || price === ""} onClick={() => onAdd({ name: name.trim(), price_cents: cents }, qty)}
        className="w-full rounded-xl bg-pink-600 py-3 font-bold disabled:opacity-40">
        Add {qty > 1 ? `${qty} ` : ""}to tab
      </button>
    </Modal>
  );
}

function PickTabSheet({ title, tabs, onClose, onPick }: { title: string; tabs: BoardTab[]; onClose: () => void; onPick: (t: BoardTab) => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      {tabs.length === 0 && <p className="text-sm text-neutral-500">No other open tabs. Open one first.</p>}
      <div className="max-h-80 space-y-1 overflow-y-auto">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => onPick(t)} className="flex w-full justify-between rounded-lg bg-neutral-800 p-3">
            <span className="font-semibold">{t.name}{t.table ? ` · Table ${t.table}` : ""}</span>
            <span>{money(t.cash_total_cents)}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-neutral-400">{label}</span>
      <span>{value}</span>
    </div>
  );
}
