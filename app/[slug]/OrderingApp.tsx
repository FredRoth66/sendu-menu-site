"use client";

// Ordering for one restaurant. It is the same themed menu as the view-only page (same layout,
// same template, same as the printed menu): tapping an item opens its page, which with ordering
// on adds the choices and an Add button. The cart and checkout carry the theme too.
// The cart is kept in localStorage per restaurant.
import { useEffect, useMemo, useState } from "react";
import type { PublicMenu, MenuItem } from "@/types/menu";
import { MenuView } from "@/components/menu/MenuView";
import type { HeroInfo } from "@/lib/hero-info";
import { fromPublicMenu, type Layout } from "@/lib/menu-view";
import { themeFor } from "@/lib/themes";
import { themeVars } from "@/lib/theme-vars";
import { ItemModal } from "./ItemModal";
import { Checkout } from "./Checkout";

export interface CartEntry {
  key: string;
  itemId: string;
  itemName: string;
  itemImage?: string;
  variantId: string | null;
  variantName: string | null;
  quantity: number;
  optionIds: string[];
  optionLabels: string[];
  instructions?: string;
  estimatedUnitCents: number;
}

function cartStorageKey(slug: string) {
  return `sendu-cart-${slug}`;
}

export function OrderingApp({ slug, initialMenu, heroInfo }: {
  slug: string; initialMenu: PublicMenu & { layout?: Layout }; heroInfo?: HeroInfo | null;
}) {
  const menu = initialMenu;
  const model = useMemo(() => fromPublicMenu(menu), [menu]);
  const t = themeFor(model.layout.theme, model.restaurant.slug, model.layout.custom);
  const byId = useMemo(() => {
    const m = new Map<string, MenuItem>();
    for (const c of menu.categories) for (const i of c.items) m.set(i.id, i);
    return m;
  }, [menu]);
  const noteFor = (id: string) => {
    const i = byId.get(id);
    if (!i) return null;
    if (i.price_unit === "market" && i.price_cents === null && !i.variants.length) return "Ask your server";
    return !i.orderable ? "Order from your server" : !i.available_now ? "Not available right now" : !i.in_stock ? "Sold out" : null;
  };
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [activeItem, setActiveItem] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  // Load any cart left over from an earlier visit, once, on mount.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(cartStorageKey(slug));
      if (raw) setCart(JSON.parse(raw));
    } catch {
      // Private browsing / blocked storage — just start with an empty cart.
    }
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  // Persist on every change, once hydration has had a chance to run first
  // (otherwise an empty initial state would overwrite a saved cart).
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(cartStorageKey(slug), JSON.stringify(cart));
    } catch {
      // Ignore — the cart just won't survive a refresh in this browser.
    }
  }, [cart, hydrated, slug]);

  const cartCount = useMemo(() => cart.reduce((n, c) => n + c.quantity, 0), [cart]);
  const cartEstimateCents = useMemo(
    () => cart.reduce((sum, c) => sum + c.estimatedUnitCents * c.quantity, 0),
    [cart],
  );

  function addToCart(entry: CartEntry) {
    // every cart line gets its own key, even when the same item is added twice
    const key = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${entry.key}-${cart.length}-${cartCount}`;
    setCart((prev) => [...prev, { ...entry, key }]);
    setActiveItem(null);
    setCartOpen(true);
  }

  function updateQuantity(key: string, quantity: number) {
    setCart((prev) =>
      quantity <= 0 ? prev.filter((c) => c.key !== key) : prev.map((c) => (c.key === key ? { ...c, quantity } : c)),
    );
  }

  function removeEntry(key: string) {
    setCart((prev) => prev.filter((c) => c.key !== key));
  }

  function clearCart() {
    setCart([]);
  }

  return (
    <div style={themeVars(t)}>
      <MenuView model={model} heroInfo={heroInfo} footerSpace
        onSelect={(id) => { const i = byId.get(id); if (i) setActiveItem(i); }} itemNote={noteFor} />

      {cartCount > 0 && !cartOpen && !checkoutOpen && (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full px-6 py-3 text-sm font-bold shadow-lg"
          style={{ background: t.chip.on, color: t.chip.onText, boxShadow: t.heading.glow ? `0 0 22px ${t.chip.on}` : undefined }}
        >
          <span>
            {cartCount} item{cartCount === 1 ? "" : "s"}
          </span>
          <span className="opacity-60">·</span>
          <span>${(cartEstimateCents / 100).toFixed(2)}</span>
          <span>View cart</span>
        </button>
      )}

      {activeItem && (
        <ItemModal item={activeItem} t={t} onClose={() => setActiveItem(null)} onAdd={addToCart} />
      )}

      {cartOpen && !checkoutOpen && (
        <div className="fixed inset-0 z-30 flex justify-end bg-black/50" onClick={() => setCartOpen(false)}>
          <div className="flex h-full w-full max-w-md flex-col bg-[var(--sf)] text-[var(--tx)]" style={{ fontFamily: t.bodyFont }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[var(--ln)] p-4">
              <h2 className="text-lg font-bold">Your order</h2>
              <button type="button" onClick={() => setCartOpen(false)} className="text-sm text-[var(--mu)]">
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {cart.length === 0 && <p className="text-sm text-[var(--mu)]">Your cart is empty.</p>}
              <ul className="space-y-3">
                {cart.map((entry) => (
                  <li key={entry.key} className="flex items-start justify-between gap-3 border-b border-[var(--ln)] pb-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{entry.itemName}</p>
                      {entry.variantName && <p className="text-xs text-[var(--mu)]">{entry.variantName}</p>}
                      {entry.optionLabels.length > 0 && (
                        <p className="text-xs text-[var(--mu)]">{entry.optionLabels.join(", ")}</p>
                      )}
                      {entry.instructions && (
                        <p className="text-xs italic text-[var(--mu)]">&ldquo;{entry.instructions}&rdquo;</p>
                      )}
                      <div className="mt-1 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateQuantity(entry.key, entry.quantity - 1)}
                          className="h-6 w-6 rounded-full border border-[var(--ln)] text-sm leading-none"
                        >
                          −
                        </button>
                        <span className="text-sm">{entry.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(entry.key, entry.quantity + 1)}
                          className="h-6 w-6 rounded-full border border-[var(--ln)] text-sm leading-none"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => removeEntry(entry.key)}
                          className="ml-2 text-xs text-[var(--mu)] underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <span className="whitespace-nowrap text-sm font-semibold">
                      ${((entry.estimatedUnitCents * entry.quantity) / 100).toFixed(2)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="border-t border-[var(--ln)] p-4">
              <div className="mb-3 flex items-center justify-between text-sm">
                <span className="text-[var(--mu)]">Estimated subtotal</span>
                <span className="font-semibold">${(cartEstimateCents / 100).toFixed(2)}</span>
              </div>
              <p className="mb-3 text-xs text-[var(--mu)]">Tax and the final total are confirmed at checkout.</p>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => setCheckoutOpen(true)}
                className="w-full rounded-full bg-[var(--ac)] py-3 text-sm font-bold text-[var(--act)] disabled:opacity-40"
              >
                Checkout
              </button>
            </div>
          </div>
        </div>
      )}

      {checkoutOpen && (
        <Checkout
          slug={slug}
          cart={cart}
          estimateCents={cartEstimateCents}
          onClose={() => setCheckoutOpen(false)}
          onOrderComplete={() => {
            clearCart();
            setCheckoutOpen(false);
            setCartOpen(false);
          }}
        />
      )}
    </div>
  );
}
