"use client";

// Deliveries: who's out, who's available, assign / send to DoorDash, add drivers, pay them out.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Active = {
  id: string; status: string; provider: "local" | "doordash" | null; order_number: number; kitchen_status: string;
  customer: string; phone: string; street: string; unit: string | null; city: string | null; zip: string | null;
  driver: string | null; tracking_url: string | null; last_event: string | null; attention_reason: string | null;
  offer_expires_at: string | null; order_total_cents: number;
};
type Driver = {
  id: string; name: string; phone: string | null; on_shift: boolean; available: boolean; on_run: boolean;
  shift_ends_at: string | null; unpaid_runs: number; unpaid_cents: number;
};
type Board = {
  active: Active[]; drivers: Driver[];
  now: { enabled: boolean; by: "local" | "doordash" | null; local_drivers_available: number };
  settings: { enabled: boolean; fee_cents: number; driver_pay_cents: number; dispatch_mode: string; local_offer_minutes: number };
};
type RpcError = { code?: string; message: string };

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const LABEL: Record<string, string> = {
  offered: "Offered to local drivers", needs_doordash: "Sending to DoorDash", dispatching: "Sending to DoorDash",
  assigned: "Driver on the way to pick up", picked_up: "Out for delivery", needs_attention: "NEEDS A DRIVER",
};

export function DeliveriesPanel({
  restaurantId, restaurantName, onError,
}: {
  restaurantId: string; restaurantName: string; onError: (e: RpcError) => void;
}) {
  const [board, setBoard] = useState<Board | null>(null);
  const [busy, setBusy] = useState(false);
  const [assigning, setAssigning] = useState<string | null>(null);
  const [newDriver, setNewDriver] = useState({ name: "", phone: "" });
  const [link, setLink] = useState<{ name: string; phone: string | null; url: string } | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase!.rpc("delivery_board", { p_restaurant_id: restaurantId });
    if (error) return onError(error);
    setBoard(data as Board);
  }, [restaurantId, onError]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state is set after await
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [load]);

  async function act(fn: string, args: Record<string, unknown>, after?: () => Promise<unknown>) {
    setBusy(true);
    const { data, error } = await supabase!.rpc(fn, args);
    if (!error && after) await after();
    setBusy(false);
    if (error) return onError(error);
    if (data && (data as Board).active) setBoard(data as Board);
    else load();
    return data;
  }

  const showLink = (name: string, phone: string | null, token: string) =>
    setLink({ name, phone, url: `${window.location.origin}/driver/${token}` });

  if (!board) return <p className="p-6 text-neutral-500">Loading deliveries…</p>;
  const s = board.settings;
  const free = board.drivers.filter((d) => d.available);

  return (
    <div className="relative flex min-h-0 flex-1">
      {/* active deliveries */}
      <section className="min-w-0 flex-1 space-y-3 overflow-y-auto p-4">
        <div className={`rounded-xl p-3 text-sm ${!s.enabled ? "bg-neutral-900 text-neutral-400" : board.now.by === "local" ? "bg-emerald-950 text-emerald-200" : "bg-amber-950 text-amber-200"}`}>
          {!s.enabled
            ? "Delivery is turned off for customers."
            : board.now.by === "local"
              ? `${board.now.local_drivers_available} local driver${board.now.local_drivers_available === 1 ? "" : "s"} available. New deliveries go to them first${s.dispatch_mode === "local_first" ? `, then DoorDash after ${s.local_offer_minutes} min` : ""}.`
              : board.now.by === "doordash"
                ? "No local driver clocked in. New deliveries go straight to DoorDash."
                : "No local driver clocked in, and DoorDash fallback is off. Delivery is hidden from customers."}
          {s.enabled && ` · Customer pays ${money(s.fee_cents)} · driver earns ${money(s.driver_pay_cents)} + tip`}
        </div>

        {board.active.length === 0 && <p className="text-neutral-500">No deliveries out right now.</p>}
        {board.active.map((d) => (
          <article key={d.id} className={`space-y-2 rounded-xl p-4 ${d.status === "needs_attention" ? "border-2 border-red-500 bg-red-950/40" : "bg-neutral-900"}`}>
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-lg font-bold">#{d.order_number} · {d.customer}</h3>
              <span className="text-sm">{LABEL[d.status] ?? d.status}</span>
            </div>
            <p className="text-sm text-neutral-400">
              {d.street}{d.unit ? ` ${d.unit}` : ""}, {d.city} {d.zip} · {money(d.order_total_cents)} paid · kitchen: {d.kitchen_status}
            </p>
            {d.driver && (
              <p className="text-sm">
                {d.provider === "doordash" ? "DoorDash" : "Local"}: <b>{d.driver}</b>
                {d.last_event ? ` · ${d.last_event.replaceAll("_", " ")}` : ""}
                {d.tracking_url && <> · <a className="underline" href={d.tracking_url} target="_blank" rel="noreferrer">track</a></>}
              </p>
            )}
            {d.provider === "doordash" && !d.driver && d.tracking_url && (
              <a className="text-sm underline" href={d.tracking_url} target="_blank" rel="noreferrer">DoorDash tracking</a>
            )}
            {d.attention_reason && <p className="text-sm text-red-300">{d.attention_reason}</p>}
            {d.provider !== "doordash" && !["picked_up", "dispatching", "needs_doordash"].includes(d.status) && (
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setAssigning(assigning === d.id ? null : d.id)} className="rounded-lg bg-neutral-800 px-3 py-2 text-sm">
                  Assign driver
                </button>
                <button disabled={busy}
                  onClick={() => act("staff_send_to_doordash", { p_delivery: d.id }, () => fetch("/api/deliveries/dispatch", { method: "POST" }))}
                  className="rounded-lg bg-red-700 px-3 py-2 text-sm">
                  Send to DoorDash
                </button>
                {d.phone && <a href={`tel:${d.phone}`} className="rounded-lg bg-neutral-800 px-3 py-2 text-sm">Call customer</a>}
              </div>
            )}
            {assigning === d.id && (
              <div className="flex flex-wrap gap-2">
                {board.drivers.filter((x) => x.on_shift).map((x) => (
                  <button key={x.id} disabled={busy}
                    onClick={() => { setAssigning(null); act("staff_assign_driver", { p_delivery: d.id, p_driver: x.id }); }}
                    className={`rounded-full px-3 py-1 text-sm ${x.available ? "bg-emerald-700" : "bg-neutral-700"}`}>
                    {x.name}{x.on_run ? " (on a run)" : ""}
                  </button>
                ))}
                {board.drivers.every((x) => !x.on_shift) && <span className="text-sm text-neutral-500">Clock a driver in first →</span>}
              </div>
            )}
          </article>
        ))}
      </section>

      {/* drivers */}
      <aside className="w-96 shrink-0 space-y-3 overflow-y-auto border-l border-neutral-800 p-4">
        <h3 className="text-sm uppercase tracking-wider text-neutral-400">Drivers · {free.length} available</h3>
        {board.drivers.map((x) => (
          <div key={x.id} className="space-y-2 rounded-xl bg-neutral-900 p-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold">{x.name}</div>
                <div className="text-xs text-neutral-400">
                  {x.on_run ? "On a run" : x.available ? "Available" : x.on_shift ? "Shift ended" : "Off"}
                  {x.phone ? ` · ${x.phone}` : ""}
                </div>
              </div>
              <button disabled={busy} onClick={() => act("staff_set_driver_shift", { p_driver: x.id, p_on: !x.available && !x.on_run ? true : false })}
                className={`rounded-lg px-3 py-2 text-sm font-semibold ${x.available || x.on_run ? "bg-emerald-700" : "bg-neutral-800"}`}>
                {x.available || x.on_run ? "Clock out" : "Clock in"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2 text-sm">
              {x.unpaid_cents > 0 && (
                <button disabled={busy} onClick={() => act("staff_mark_driver_paid", { p_driver: x.id })}
                  className="rounded-lg bg-pink-700 px-3 py-1">
                  Paid {money(x.unpaid_cents)} ({x.unpaid_runs} run{x.unpaid_runs === 1 ? "" : "s"})
                </button>
              )}
              <button disabled={busy}
                onClick={async () => {
                  const r = (await act("reset_driver_link", { p_driver: x.id })) as { token?: string } | undefined;
                  if (r?.token) showLink(x.name, x.phone, r.token);
                }}
                className="rounded-lg bg-neutral-800 px-3 py-1">
                Send a new link
              </button>
            </div>
          </div>
        ))}

        <div className="space-y-2 rounded-xl border border-dashed border-neutral-700 p-3">
          <p className="text-sm font-semibold">Add a driver</p>
          <input placeholder="Name (Earl, Yellow Cab)" value={newDriver.name} onChange={(e) => setNewDriver({ ...newDriver, name: e.target.value })}
            className="w-full rounded-lg bg-neutral-800 p-2 text-sm outline-none" />
          <input placeholder="Cell phone" inputMode="tel" value={newDriver.phone} onChange={(e) => setNewDriver({ ...newDriver, phone: e.target.value })}
            className="w-full rounded-lg bg-neutral-800 p-2 text-sm outline-none" />
          <button disabled={busy || !newDriver.name.trim()}
            onClick={async () => {
              const r = (await act("create_driver", { p_restaurant_id: restaurantId, p_name: newDriver.name, p_phone: newDriver.phone })) as { token?: string } | undefined;
              if (r?.token) showLink(newDriver.name, newDriver.phone || null, r.token);
              setNewDriver({ name: "", phone: "" });
            }}
            className="w-full rounded-lg bg-pink-600 py-2 text-sm font-bold disabled:opacity-40">
            Add driver
          </button>
        </div>
      </aside>

      {link && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 p-4" onClick={() => setLink(null)}>
          <div className="w-full max-w-md space-y-3 rounded-2xl bg-neutral-900 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold">{link.name}&apos;s driver link</h3>
            <p className="text-sm text-neutral-400">This is their login. It only shows once; send it now. Any old link stops working.</p>
            <input readOnly value={link.url} onFocus={(e) => e.target.select()} className="w-full rounded-lg bg-neutral-800 p-2 text-xs" />
            <div className="flex gap-2">
              {link.phone && (
                <a href={`sms:${link.phone}?&body=${encodeURIComponent(`Your delivery link for ${restaurantName}: ${link.url}  Open it and tap "Clock in" when you're free to run food.`)}`}
                  className="flex-1 rounded-lg bg-emerald-600 py-3 text-center font-bold">Text it</a>
              )}
              <button onClick={() => navigator.clipboard?.writeText(link.url)} className="flex-1 rounded-lg bg-neutral-800 py-3">Copy</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
