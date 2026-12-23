"use client";

import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Ticket = {
  order_id: string; order_number: number; status: "paid" | "in_kitchen" | "ready"; created_at: string;
  ticket_header: string; service_type: "dine_in" | "carry_out"; notes: string | null; prepaid: boolean;
  lines: { qty: number; item: string; size: string | null; mods: string[]; note: string | null }[];
};

export function KitchenScreen({ slug }: { slug: string }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const load = useCallback(async () => {
    const { data: r } = await supabase!.from("restaurants").select("id").eq("slug", slug).maybeSingle();
    if (!r) return setError("This account can't see this restaurant's kitchen.");
    const { data, error: e } = await supabase!
      .from("kitchen_tickets").select("*").eq("restaurant_id", r.id).order("created_at");
    if (e) return setError(e.message);
    setError(null);
    setTickets((data as Ticket[]) ?? []);
  }, [slug]);

  useEffect(() => {
    if (!session) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state is set after await
    load();
    const poll = setInterval(load, 5000);
    const clock = setInterval(() => setNow(Date.now()), 30_000);
    return () => { clearInterval(poll); clearInterval(clock); };
  }, [session, load]);

  async function bump(t: Ticket) {
    const next = t.status === "ready" ? "completed" : "ready";
    const { error: e } = await supabase!.from("orders").update({ status: next }).eq("id", t.order_id);
    if (e) setError(e.message);
    load();
  }

  if (!supabase) return null;
  if (!ready) return <main className="min-h-screen bg-black" />;
  if (!session) return <KitchenSignIn />;

  return (
    <main className="min-h-screen bg-black p-3 text-white">
      <header className="mb-3 flex items-center gap-3">
        <h1 className="text-xl font-bold">Kitchen</h1>
        <span className="text-sm text-neutral-500">{tickets.length} open</span>
        {error && <span className="text-sm text-red-400">{error}</span>}
        <button onClick={() => supabase!.auth.signOut()} className="ml-auto text-sm text-neutral-500">Sign out</button>
      </header>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tickets.map((t) => {
          const mins = Math.floor((now - new Date(t.created_at).getTime()) / 60_000);
          return (
            <article key={t.order_id} className={`flex flex-col rounded-xl border-2 ${t.status === "ready" ? "border-emerald-500" : mins >= 15 ? "border-red-500" : "border-neutral-700"} bg-neutral-900`}>
              <div className={`rounded-t-lg p-3 ${t.service_type === "carry_out" ? "bg-amber-500 text-black" : "bg-neutral-800"}`}>
                <div className="flex justify-between text-sm"><span>#{t.order_number}</span><span>{mins}m</span></div>
                <div className="text-lg font-bold leading-tight">{t.ticket_header}</div>
              </div>
              <ul className="flex-1 space-y-2 p-3">
                {t.lines.map((l, i) => (
                  <li key={i}>
                    <div className="text-lg font-semibold">{l.qty}× {l.item}{l.size ? ` (${l.size})` : ""}</div>
                    {l.mods.length > 0 && <div className="text-sm text-neutral-300">{l.mods.join(" · ")}</div>}
                    {l.note && <div className="text-sm text-amber-300">“{l.note}”</div>}
                  </li>
                ))}
                {t.notes && <li className="rounded bg-amber-950 p-2 text-sm text-amber-200">{t.notes}</li>}
              </ul>
              <button onClick={() => bump(t)} className={`m-3 rounded-lg py-3 font-bold ${t.status === "ready" ? "bg-neutral-700" : "bg-emerald-600"}`}>
                {t.status === "ready" ? "Picked up · clear" : "Ready"}
              </button>
            </article>
          );
        })}
      </div>
    </main>
  );
}

function KitchenSignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <main className="flex min-h-screen items-center justify-center bg-black p-6 text-white">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
          setErr(error?.message ?? null);
        }}
        className="w-full max-w-sm space-y-3 rounded-2xl bg-neutral-900 p-6"
      >
        <h1 className="text-xl font-bold">Kitchen sign in</h1>
        {err && <p className="text-sm text-red-400">{err}</p>}
        <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg bg-neutral-800 p-3" />
        <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg bg-neutral-800 p-3" />
        <button className="w-full rounded-lg bg-white py-3 font-semibold text-black">Sign in</button>
      </form>
    </main>
  );
}
