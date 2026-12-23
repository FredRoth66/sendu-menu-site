"use client";

// Account home: your restaurants, and "start a new menu" (free tier).
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthGate } from "@/components/auth/AuthGate";
import { supabase } from "@/lib/supabase";

type R = { id: string; slug: string; name: string; role: string; plan: string; is_published: boolean };
const PLAN: Record<string, string> = { menu: "Free menu", ordering: "Online ordering", full_house: "Delivery" };

export function MenusHome() {
  return <AuthGate>{(s) => <Home email={s.user.email ?? ""} />}</AuthGate>;
}

function Home({ email }: { email: string }) {
  const router = useRouter();
  const [list, setList] = useState<R[] | null>(null);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("IN");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase!.rpc("my_restaurants");
    if (error) return setErr(error.message);
    setList(data as R[]);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state is set after await
    load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase!.rpc("create_restaurant", { p_name: name, p_city: city, p_state: state });
    setBusy(false);
    if (error) return setErr(error.message);
    router.push(`/builder/${data.slug}`);
  }

  return (
    <main className="mx-auto min-h-screen max-w-2xl space-y-8 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Your menus</h1>
        <div className="text-sm text-neutral-500">
          {email} · <button onClick={() => supabase!.auth.signOut()} className="underline">Sign out</button>
        </div>
      </header>
      {err && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</p>}
      <ul className="space-y-2">
        {list?.map((r) => (
          <li key={r.id}>
            <Link href={`/builder/${r.slug}`} className="flex items-center justify-between rounded-xl bg-white p-4 shadow-sm hover:ring-2 hover:ring-pink-500">
              <span>
                <span className="block font-semibold">{r.name}</span>
                <span className="text-xs text-neutral-500">sendu.menu/{r.slug} · {PLAN[r.plan] ?? r.plan} · {r.is_published ? "Live" : "Not published yet"}</span>
              </span>
              <span className="text-pink-600">Edit →</span>
            </Link>
          </li>
        ))}
        {list?.length === 0 && <li className="text-neutral-500">No menus yet. Start one below.</li>}
      </ul>
      <form onSubmit={create} className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="font-bold">Start a new menu (free)</h2>
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Restaurant name" className="w-full rounded-lg border border-neutral-200 p-3" />
        <div className="flex gap-2">
          <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="flex-1 rounded-lg border border-neutral-200 p-3" />
          <input value={state} onChange={(e) => setState(e.target.value)} placeholder="State" className="w-20 rounded-lg border border-neutral-200 p-3" />
        </div>
        <button disabled={busy} className="w-full rounded-lg bg-pink-600 py-3 font-bold text-white disabled:opacity-50">Create menu</button>
      </form>
    </main>
  );
}
