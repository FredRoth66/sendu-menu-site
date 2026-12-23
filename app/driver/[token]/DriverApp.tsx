"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type Run = {
  id: string; status: string; order_number: number; kitchen_status: string; items: number;
  city: string | null; zip: string | null; pay_cents: number; tip_cents: number;
  offer_expires_at: string | null; accepted_at: string | null; picked_up_at: string | null;
  customer?: string; phone?: string; street?: string; unit?: string | null; state?: string; instructions?: string | null;
};
type Board = {
  driver: { name: string; on_shift: boolean; shift_ends_at: string | null };
  drivers_available: number;
  restaurant: { name: string; phone: string | null; address: Record<string, string> };
  offers: Run[]; mine: Run[]; unpaid: { runs: number; cents: number };
};

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const KITCHEN: Record<string, string> = {
  paid: "In the queue", in_kitchen: "Cooking", ready: "READY for pickup", completed: "Done",
};

export function DriverApp({ token }: { token: string }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const seenOffers = useRef<Set<string>>(new Set());
  const loaded = useRef(false);

  const rpc = useCallback(
    async (fn: string, args: Record<string, unknown> = {}) => {
      const { data, error: e } = await supabase!.rpc(fn, { p_token: token, ...args });
      if (e) {
        setError(e.message);
        return;
      }
      setError(null);
      const b = data as Board;
      // buzz when a new offer shows up
      const fresh = b.offers.filter((o) => !seenOffers.current.has(o.id));
      if (fresh.length && loaded.current) navigator.vibrate?.([300, 150, 300]);
      b.offers.forEach((o) => seenOffers.current.add(o.id));
      loaded.current = true;
      setBoard(b);
    },
    [token],
  );

  useEffect(() => {
    if (!supabase) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state is set after await
    rpc("driver_board");
    const poll = setInterval(() => rpc("driver_board"), 15_000); // also keeps the shift alive while the page is open
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(poll); clearInterval(tick); };
  }, [rpc]);

  async function act(fn: string, args: Record<string, unknown>) {
    setBusy(true);
    await rpc(fn, args);
    setBusy(false);
  }

  if (!supabase) return null;
  if (!board)
    return <main className="flex min-h-screen items-center justify-center bg-neutral-950 p-6 text-neutral-300">{error ?? "Loading…"}</main>;

  const on = board.driver.on_shift;
  const r = board.restaurant;
  const pickup = [r.address?.street, r.address?.city, r.address?.state].filter(Boolean).join(", ");

  return (
    <main className="min-h-screen bg-neutral-950 p-4 pb-24 text-white">
      <header className="mb-4">
        <p className="text-xs uppercase tracking-widest text-neutral-500">{r.name} · driver</p>
        <h1 className="text-2xl font-bold">{board.driver.name}</h1>
      </header>

      {error && <p className="mb-3 rounded-lg bg-red-950 p-3 text-sm text-red-300">{error}</p>}

      <button
        disabled={busy} onClick={() => act("driver_set_shift", { p_on: !on })}
        className={`mb-2 w-full rounded-2xl py-5 text-xl font-bold ${on ? "bg-emerald-600" : "bg-neutral-800"}`}
      >
        {on ? "I'm available ✓" : "Clock in: I'm available"}
      </button>
      <p className="mb-6 text-center text-xs text-neutral-500">
        {on
          ? `Available until ${board.driver.shift_ends_at ? new Date(board.driver.shift_ends_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "?"} (stays on while this page is open) · tap to clock out`
          : "Clock in to see delivery runs."}
        {" · "}{board.drivers_available} driver{board.drivers_available === 1 ? "" : "s"} free right now
      </p>

      {board.mine.map((m) => (
        <section key={m.id} className="mb-4 space-y-3 rounded-2xl bg-neutral-900 p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-bold">#{m.order_number} · {m.customer}</h2>
            <span className={`text-sm font-semibold ${m.kitchen_status === "ready" ? "text-emerald-400" : "text-amber-300"}`}>
              {KITCHEN[m.kitchen_status] ?? m.kitchen_status}
            </span>
          </div>
          <a className="block rounded-lg bg-neutral-800 p-3" target="_blank" rel="noreferrer"
             href={`https://maps.google.com/?q=${encodeURIComponent([m.street, m.unit, m.city, m.state, m.zip].filter(Boolean).join(" "))}`}>
            <div className="font-semibold">{m.street}{m.unit ? ` ${m.unit}` : ""}</div>
            <div className="text-sm text-neutral-400">{m.city} {m.zip} · open in Maps</div>
          </a>
          {m.instructions && <p className="rounded-lg bg-amber-950 p-3 text-sm text-amber-200">{m.instructions}</p>}
          <div className="flex gap-2">
            {m.phone && <a href={`tel:${m.phone}`} className="flex-1 rounded-lg bg-neutral-800 py-3 text-center">Call customer</a>}
            {r.phone && <a href={`tel:${r.phone}`} className="flex-1 rounded-lg bg-neutral-800 py-3 text-center">Call the bar</a>}
          </div>
          <p className="text-sm text-neutral-400">You earn {money(m.pay_cents)} + {money(m.tip_cents)} tip · {m.items} items</p>
          {m.status === "assigned" ? (
            <>
              <button disabled={busy} onClick={() => act("driver_update", { p_delivery: m.id, p_status: "picked_up" })}
                className="w-full rounded-xl bg-white py-4 text-lg font-bold text-black">Picked it up</button>
              <button disabled={busy} onClick={() => act("driver_update", { p_delivery: m.id, p_status: "release" })}
                className="w-full rounded-xl py-2 text-sm text-neutral-400">Can&apos;t make it: give it back</button>
            </>
          ) : (
            <button disabled={busy} onClick={() => act("driver_update", { p_delivery: m.id, p_status: "delivered" })}
              className="w-full rounded-xl bg-emerald-600 py-4 text-lg font-bold">Delivered</button>
          )}
        </section>
      ))}

      {on && (
        <section className="space-y-3">
          <h2 className="text-sm uppercase tracking-wider text-neutral-500">Runs up for grabs</h2>
          {board.offers.length === 0 && <p className="text-sm text-neutral-500">Nothing right now. This page buzzes when one comes in.</p>}
          {board.offers.map((o) => {
            const left = o.offer_expires_at ? Math.max(0, Math.round((new Date(o.offer_expires_at).getTime() - now) / 1000)) : null;
            return (
              <div key={o.id} className="space-y-2 rounded-2xl border border-pink-600 bg-neutral-900 p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-lg font-bold">{o.city ?? "Delivery"} {o.zip}</span>
                  <span className="text-lg font-bold text-emerald-400">{money(o.pay_cents + o.tip_cents)}</span>
                </div>
                <p className="text-sm text-neutral-400">
                  #{o.order_number} · {o.items} items · {KITCHEN[o.kitchen_status] ?? o.kitchen_status}
                  {left !== null && left > 0 ? ` · goes to DoorDash in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : ""}
                </p>
                <p className="text-xs text-neutral-500">Pickup: {pickup}. You&apos;ll see the address after you accept.</p>
                <button disabled={busy} onClick={() => act("driver_accept", { p_delivery: o.id })}
                  className="w-full rounded-xl bg-pink-600 py-4 text-lg font-bold">Accept</button>
              </div>
            );
          })}
        </section>
      )}

      <footer className="mt-8 rounded-xl bg-neutral-900 p-4 text-sm text-neutral-300">
        Owed to you: <b>{money(board.unpaid.cents)}</b> for {board.unpaid.runs} run{board.unpaid.runs === 1 ? "" : "s"}. The bar pays out.
      </footer>
    </main>
  );
}
