"use client";

// The interactive ordering experience for one restaurant: browse the menu,
// build a cart (persisted to localStorage per restaurant), and check out.
// This is deliberately generic/white-label — it reads everything it shows
// from the PublicMenu payload, so the same component serves every sendu.menu
// tenant, not just On The Rox.
import { useEffect, useMemo, useState } from "react";
import type { PublicMenu, MenuItem } from "@/types/menu";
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

export function OrderingApp({ slug, initialMenu }: { slug: string; initialMenu: PublicMenu }) {
  const menu = initialMenu;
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
    setCart((prev) => [...prev, entry]);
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
    <div className="min-h-screen bg-neutral-50 pb-28 text-neutral-900">
      <header className="border-b border-neutral-200 bg-white px-4 py-5">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-2xl font-bold">{menu.restaurant.name}</h1>
          {menu.restaurant.tagline && <p className="mt-1 text-sm text-neutral-500">{menu.restaurant.tagline}</p>}
        </div>
      </header>

      {menu.categories.length > 0 && (
        <nav className="sticky top-0 z-10 overflow-x-auto border-b border-neutral-200 bg-white/95 px-4 py-2 backdrop-blur">
          <div className="mx-auto flex max-w-3xl gap-2">
            {menu.categories.map((cat) => (
              <a
                key={cat.id}
                href={`#cat-${cat.slug}`}
                className="whitespace-nowrap rounded-full border border-neutral-300 px-3 py-1 text-sm font-medium text-neutral-600 hover:border-neutral-900 hover:text-neutral-900"
              >
                {cat.name}
              </a>
            ))}
          </div>
        </nav>
      )}

      <main className="mx-auto max-w-3xl px-4 py-6">
        {menu.categories.length === 0 && (
          <p className="py-16 text-center text-neutral-500">The menu isn&apos;t published yet — check back soon.</p>
        )}
        {menu.categories.map((cat) => (
          <section key={cat.id} id={`cat-${cat.slug}`} className="mb-10 scroll-mt-16">
            <h2 className="mb-1 text-lg font-bold">{cat.name}</h2>
            {cat.description && <p className="mb-4 text-sm text-neutral-500">{cat.description}</p>}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {cat.items.map((item) => {
                const image = item.images.find((i) => i.primary) ?? item.images[0];
                const disabled = !item.orderable || !item.available_now || !item.in_stock;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setActiveItem(item)}
                    className="flex items-start gap-3 rounded-xl border border-neutral-200 bg-white p-3 text-left transition hover:border-neutral-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={image.url}
                        alt={image.alt}
                        className="h-16 w-16 flex-shrink-0 rounded-lg object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold">{item.name}</span>
                        {item.price_display && (
                          <span className="whitespace-nowrap text-sm font-semibold text-neutral-700">
                            {item.price_display}
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-neutral-500">{item.description}</p>
                      )}
                      {!item.orderable && <p className="mt-1 text-xs text-neutral-400">Ask your server</p>}
                      {item.orderable && !item.available_now && (
                        <p className="mt-1 text-xs text-neutral-400">Not available right now</p>
                      )}
                      {item.orderable && item.available_now && !item.in_stock && (
                        <p className="mt-1 text-xs text-neutral-400">Sold out</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </main>

      {cartCount > 0 && !cartOpen && !checkoutOpen && (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full bg-neutral-900 px-6 py-3 text-sm font-semibold text-white shadow-lg"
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
        <ItemModal item={activeItem} onClose={() => setActiveItem(null)} onAdd={addToCart} />
      )}

      {cartOpen && !checkoutOpen && (
        <div className="fixed inset-0 z-30 flex justify-end bg-black/40">
          <div className="flex h-full w-full max-w-md flex-col bg-white">
            <div className="flex items-center justify-between border-b border-neutral-200 p-4">
              <h2 className="text-lg font-bold">Your order</h2>
              <button type="button" onClick={() => setCartOpen(false)} className="text-sm text-neutral-500">
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {cart.length === 0 && <p className="text-sm text-neutral-500">Your cart is empty.</p>}
              <ul className="space-y-3">
                {cart.map((entry) => (
                  <li key={entry.key} className="flex items-start justify-between gap-3 border-b border-neutral-100 pb-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{entry.itemName}</p>
                      {entry.variantName && <p className="text-xs text-neutral-500">{entry.variantName}</p>}
                      {entry.optionLabels.length > 0 && (
                        <p className="text-xs text-neutral-500">{entry.optionLabels.join(", ")}</p>
                      )}
                      {entry.instructions && (
                        <p className="text-xs italic text-neutral-400">&ldquo;{entry.instructions}&rdquo;</p>
                      )}
                      <div className="mt-1 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateQuantity(entry.key, entry.quantity - 1)}
                          className="h-6 w-6 rounded-full border border-neutral-300 text-sm leading-none"
                        >
                          −
                        </button>
                        <span className="text-sm">{entry.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(entry.key, entry.quantity + 1)}
                          className="h-6 w-6 rounded-full border border-neutral-300 text-sm leading-none"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => removeEntry(entry.key)}
                          className="ml-2 text-xs text-neutral-400 underline"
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
            <div className="border-t border-neutral-200 p-4">
              <div className="mb-3 flex items-center justify-between text-sm">
                <span className="text-neutral-500">Estimated subtotal</span>
                <span className="font-semibold">${(cartEstimateCents / 100).toFixed(2)}</span>
              </div>
              <p className="mb-3 text-xs text-neutral-400">Tax and the final total are confirmed at checkout.</p>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => setCheckoutOpen(true)}
                className="w-full rounded-lg bg-neutral-900 py-3 text-sm font-semibold text-white disabled:opacity-40"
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
