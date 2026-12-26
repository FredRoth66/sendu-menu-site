"use client";

// Staff tablet. One signed-in server per device; signs out after the restaurant's idle
// timeout (default 60 min). The database enforces the same timeout on every action.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { MenuItem, PublicMenu, ServiceType } from "@/types/menu";
import { ItemModal } from "../../[slug]/ItemModal";
import { TabsPanel } from "./TabsPanel";
import { DeliveriesPanel } from "./DeliveriesPanel";
import { RecipeBook, RecipeSheet, findRecipe, useRecipeIndex } from "./RecipeBook";
import type { LibDrink } from "@/lib/library";
import type { CartEntry } from "../../[slug]/OrderingApp";

type Staff = { staff_id: string; name: string; tag: string; position: string; idle_minutes: number };
type OpenTab = { id: string; name: string; opened_at: string };

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
/** staff can ring up anything priced, even if it's off for online ordering */
const ringable = (i: MenuItem) => (i.staff_orderable ?? i.orderable) && i.in_stock;
const ACTIVITY_EVENTS = ["pointerdown", "keydown"] as const;

export function StaffApp({ slug, initialMenu }: { slug: string; initialMenu: PublicMenu }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [staff, setStaff] = useState<Staff | null>(null);
  const [signInError, setSignInError] = useState<string | null>(null);
  const lastActivity = useRef(0);

  // ── auth session ───────────────────────────────────────────
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const signOut = useCallback(async (reason?: string) => {
    setStaff(null);
    setRestaurantId(null);
    if (reason) setSignInError(reason);
    await supabase?.auth.signOut();
  }, []);

  // ── after auth: find the restaurant and start the staff session ─
  useEffect(() => {
    if (!supabase || !session || staff) return;
    (async () => {
      const { data: r } = await supabase.from("restaurants").select("id").eq("slug", slug).maybeSingle();
      if (!r) return signOut("This account isn't set up for this restaurant.");
      const { data, error } = await supabase.rpc("staff_sign_in", { p_restaurant_id: r.id });
      if (error) return signOut(error.message);
      setRestaurantId(r.id);
      setStaff(data as Staff);
      lastActivity.current = Date.now();
    })();
  }, [session, staff, slug, signOut]);

  // ── idle timeout ───────────────────────────────────────────
  useEffect(() => {
    if (!staff) return;
    const bump = () => (lastActivity.current = Date.now());
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, bump));
    const timer = setInterval(() => {
      if (Date.now() - lastActivity.current > staff.idle_minutes * 60_000) {
        signOut(`Signed out after ${staff.idle_minutes} minutes idle.`);
      }
    }, 15_000);
    return () => {
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(timer);
    };
  }, [staff, signOut]);

  if (!supabase) return <Centered>Supabase isn&apos;t configured.</Centered>;
  if (!ready) return <Centered>Loading…</Centered>;
  if (!session || !staff || !restaurantId)
    return <SignIn restaurantName={initialMenu.restaurant.name} error={signInError} busy={!!session} />;

  return (
    <Terminal
      slug={slug}
      menu={initialMenu}
      restaurantId={restaurantId}
      staff={staff}
      onSignOut={() => signOut()}
      onTimedOut={(msg) => signOut(msg)}
    />
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="flex min-h-screen items-center justify-center bg-neutral-950 p-6 text-neutral-300">{children}</main>;
}

// ── sign in ──────────────────────────────────────────────────
function SignIn({ restaurantName, error, busy }: { restaurantName: string; error: string | null; busy: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    const { error: authError } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (authError) setErr(authError.message);
    else setPassword("");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-950 p-6 text-white">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-neutral-900 p-6">
        <div>
          <p className="text-xs uppercase tracking-widest text-neutral-500">Staff sign in</p>
          <h1 className="text-2xl font-bold">{restaurantName}</h1>
        </div>
        {(err || error) && <p className="rounded-lg bg-red-950 p-3 text-sm text-red-300">{err || error}</p>}
        <input
          type="email" autoComplete="username" placeholder="Email" value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg bg-neutral-800 p-3 text-base outline-none focus:ring-2 focus:ring-pink-500"
        />
        <input
          type="password" autoComplete="current-password" placeholder="Password" value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-lg bg-neutral-800 p-3 text-base outline-none focus:ring-2 focus:ring-pink-500"
        />
        <button
          disabled={loading || busy || !email || !password}
          className="w-full rounded-lg bg-pink-600 py-3 font-semibold disabled:opacity-40"
        >
          {loading || busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}

// ── ordering terminal ────────────────────────────────────────
function Terminal({
  slug, menu, restaurantId, staff, onSignOut, onTimedOut,
}: {
  slug: string; menu: PublicMenu; restaurantId: string; staff: Staff;
  onSignOut: () => void; onTimedOut: (msg: string) => void;
}) {
  const [view, setView] = useState<"order" | "tabs" | "deliveries" | "recipes">("order");
  const recipeIndex = useRecipeIndex();
  const [recipeFor, setRecipeFor] = useState<LibDrink | null>(null);
  const [categoryId, setCategoryId] = useState(menu.categories[0]?.id ?? "");
  const [picking, setPicking] = useState<MenuItem | null>(null);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [orderName, setOrderName] = useState("");
  const [serviceType, setServiceType] = useState<ServiceType>("dine_in");
  const [table, setTable] = useState("");
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [openTabs, setOpenTabs] = useState<OpenTab[]>([]);
  const [barCategoryIds, setBarCategoryIds] = useState<Set<string>>(new Set());

  const handleError = useCallback(
    (error: { code?: string; message: string }) => {
      if (error.code === "28000" || error.code === "42501") onTimedOut(error.message);
      else setMessage({ kind: "err", text: error.message });
    },
    [onTimedOut],
  );

  const loadTabs = useCallback(async () => {
    const { data } = await supabase!
      .from("tabs").select("id,name,opened_at")
      .eq("restaurant_id", restaurantId).eq("status", "open").order("opened_at");
    setOpenTabs((data as OpenTab[]) ?? []);
  }, [restaurantId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state is set after await
    loadTabs();
    supabase!
      .from("categories").select("id").eq("restaurant_id", restaurantId).eq("station", "bar")
      .then(({ data }) => setBarCategoryIds(new Set((data ?? []).map((c: { id: string }) => c.id))));
  }, [loadTabs, restaurantId]);

  const category = menu.categories.find((c) => c.id === categoryId) ?? menu.categories[0];
  const estimate = cart.reduce((s, c) => s + c.estimatedUnitCents * c.quantity, 0);

  function tapItem(item: MenuItem) {
    if (!ringable(item)) return;
    const simple = item.variants.length === 0 && item.modifier_groups.every((g) => g.min === 0);
    if (!simple) return setPicking(item);
    add({
      key: crypto.randomUUID(), itemId: item.id, itemName: item.name, variantId: null, variantName: null,
      quantity: 1, optionIds: item.modifier_groups.flatMap((g) => g.options.filter((o) => o.default).map((o) => o.id)),
      optionLabels: [], estimatedUnitCents: item.price_cents ?? 0,
    });
  }
  function add(entry: CartEntry) {
    setCart((c) => [...c, entry]);
    setPicking(null);
    setMessage(null);
  }

  async function send() {
    setSending(true);
    setMessage(null);
    const { data, error } = await supabase!.rpc("create_staff_order", {
      p_restaurant_id: restaurantId,
      p_cart: cart.map((c) => ({
        item_id: c.itemId, variant_id: c.variantId, quantity: c.quantity,
        option_ids: c.optionIds, instructions: c.instructions,
      })),
      p_order_name: orderName.trim(),
      p_service_type: serviceType,
      p_location_code: table.trim() || null,
      p_notes: notes.trim() || null,
    });
    setSending(false);
    if (error) return handleError(error);
    if (!data.ok) return setMessage({ kind: "err", text: (data.errors as string[]).join(" ") });
    setMessage({
      kind: "ok",
      text: data.to_kitchen
        ? `#${data.order_number} sent to kitchen · ${orderName.trim()} · ${serviceType === "carry_out" ? "carry out" : "eat in"}`
        : `Added to ${orderName.trim()}'s tab`,
    });
    setCart([]);
    setOrderName("");
    setTable("");
    setNotes("");
    setServiceType("dine_in");
    loadTabs();
  }

  const nameMatches = useMemo(() => {
    const q = orderName.trim().toLowerCase();
    return openTabs.filter((t) => !q || t.name.toLowerCase().includes(q)).slice(0, 8);
  }, [orderName, openTabs]);

  return (
    <main className="flex h-screen flex-col bg-neutral-950 text-white">
      <header className="flex items-center gap-3 border-b border-neutral-800 px-4 py-2">
        <span className="font-bold">{menu.restaurant.name}</span>
        <nav className="ml-4 flex gap-1">
          {(["order", "tabs", "deliveries", "recipes"] as const).map((v) => (
            <button
              key={v} onClick={() => { setView(v); if (v === "tabs") loadTabs(); }}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${view === v ? "bg-pink-600" : "bg-neutral-800"}`}
            >
              {v === "order" ? "New order" : v === "tabs" ? `Open tabs (${openTabs.length})` : v === "recipes" ? "Recipes" : "Deliveries"}
            </button>
          ))}
        </nav>
        <span className="ml-auto text-sm text-neutral-400">{staff.tag}</span>
        <button onClick={onSignOut} className="rounded-lg bg-neutral-800 px-3 py-2 text-sm">Sign out</button>
      </header>

      {view === "recipes" ? (
        <RecipeBook />
      ) : view === "deliveries" ? (
        <DeliveriesPanel restaurantId={restaurantId} restaurantName={menu.restaurant.name} onError={handleError} />
      ) : view === "tabs" ? (
        <TabsPanel slug={slug} menu={menu} restaurantId={restaurantId} barCategoryIds={barCategoryIds} onError={handleError} />
      ) : (
        <div className="flex min-h-0 flex-1">
          {/* menu */}
          <section className="flex min-w-0 flex-1 flex-col">
            <div className="flex gap-2 overflow-x-auto border-b border-neutral-800 p-2">
              {menu.categories.map((c) => (
                <button
                  key={c.id} onClick={() => setCategoryId(c.id)}
                  className={`whitespace-nowrap rounded-full px-4 py-2 text-sm ${c.id === category?.id ? "bg-white text-black" : "bg-neutral-800"}`}
                >
                  {c.name}
                </button>
              ))}
            </div>
            <div className="grid flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto p-2 md:grid-cols-3 xl:grid-cols-4">
              {category?.items.map((item) => {
                const off = !ringable(item);
                const spec = findRecipe(recipeIndex, item.name);
                return (
                  <div key={item.id} className="relative">
                    <button
                      onClick={() => tapItem(item)} disabled={off}
                      className="flex min-h-24 w-full flex-col justify-between rounded-xl bg-neutral-900 p-3 text-left active:bg-neutral-700 disabled:opacity-35"
                    >
                      <span className={`font-semibold leading-tight ${spec ? "pr-16" : ""}`}>{item.name}</span>
                      <span className="text-sm text-neutral-400">
                        {!item.in_stock ? "86'd" : item.price_cents === null && item.variants.length === 0 ? "Needs a price"
                          : !item.available_now ? "Not available now" : item.price_display ?? ""}
                      </span>
                    </button>
                    {spec && (
                      <button onClick={() => setRecipeFor(spec)} aria-label={`${item.name} recipe`}
                        className="absolute right-2 top-2 rounded-md bg-neutral-800 px-2 py-1 text-xs text-pink-300 active:bg-neutral-600">
                        Recipe
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* ticket */}
          <aside className="flex w-80 shrink-0 flex-col border-l border-neutral-800 lg:w-96">
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {cart.length === 0 && <p className="text-sm text-neutral-500">Tap items to start a ticket.</p>}
              {cart.map((c) => (
                <div key={c.key} className="flex gap-2 rounded-lg bg-neutral-900 p-2 text-sm">
                  <div className="flex-1">
                    <div className="font-semibold">
                      {c.quantity}× {c.itemName}{c.variantName ? ` (${c.variantName})` : ""}
                    </div>
                    {c.optionLabels.length > 0 && <div className="text-neutral-400">{c.optionLabels.join(", ")}</div>}
                    {c.instructions && <div className="text-amber-300">“{c.instructions}”</div>}
                  </div>
                  <button onClick={() => setCart((x) => x.filter((y) => y.key !== c.key))} className="px-2 text-neutral-500">✕</button>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-neutral-800 p-3">
              <div className="flex gap-2">
                {([["dine_in", "Eat in"], ["carry_out", "Carry out"]] as const).map(([v, label]) => (
                  <button
                    key={v} onClick={() => setServiceType(v)}
                    className={`flex-1 rounded-lg py-2 text-sm font-semibold ${serviceType === v ? "bg-white text-black" : "bg-neutral-800"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                placeholder="Order name (goes on their tab)" value={orderName}
                onChange={(e) => setOrderName(e.target.value)}
                className="w-full rounded-lg bg-neutral-800 p-3 outline-none focus:ring-2 focus:ring-pink-500"
              />
              {nameMatches.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {nameMatches.map((t) => (
                    <button key={t.id} onClick={() => setOrderName(t.name)} className="rounded-full bg-neutral-800 px-3 py-1 text-xs">
                      {t.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <input
                  placeholder="Table / seat" value={table} onChange={(e) => setTable(e.target.value)}
                  className="w-28 rounded-lg bg-neutral-800 p-2 text-sm outline-none"
                />
                <input
                  placeholder="Kitchen note" value={notes} onChange={(e) => setNotes(e.target.value)}
                  className="flex-1 rounded-lg bg-neutral-800 p-2 text-sm outline-none"
                />
              </div>
              {message && (
                <p className={`rounded-lg p-2 text-sm ${message.kind === "ok" ? "bg-emerald-950 text-emerald-300" : "bg-red-950 text-red-300"}`}>
                  {message.text}
                </p>
              )}
              <button
                onClick={send} disabled={sending || cart.length === 0 || !orderName.trim()}
                className="w-full rounded-xl bg-pink-600 py-4 text-lg font-bold disabled:opacity-40"
              >
                {sending ? "Sending…" : `Send · ${money(estimate)}`}
              </button>
              <p className="text-center text-xs text-neutral-500">No charge now. Food prints in the kitchen; everything goes on this name&apos;s tab.</p>
            </div>
          </aside>
        </div>
      )}

      {picking && <ItemModal item={picking} staff onClose={() => setPicking(null)} onAdd={add} />}
      {recipeFor && <RecipeSheet drink={recipeFor} onClose={() => setRecipeFor(null)} />}
    </main>
  );
}
