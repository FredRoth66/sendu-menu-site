"use client";

// Checkout: customer details -> server-priced quote (authoritative, catches
// sold-out items etc.) -> create the order + Stripe PaymentIntent -> pay.
import { useEffect, useMemo, useState } from "react";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { getStripe } from "@/lib/stripe-client";
import type { CartLine, DeliveryInfo, Quote, ServiceType } from "@/types/menu";
import type { CartEntry } from "./OrderingApp";

type Stage = "details" | "review" | "pay" | "success";

/** Match Stripe's card form to the menu theme (the theme colors arrive as CSS variables). */
function stripeAppearance() {
  if (typeof window === "undefined") return undefined;
  const css = getComputedStyle(document.querySelector("[style*='--sf']") ?? document.body);
  const v = (k: string) => css.getPropertyValue(k).trim();
  const bg = v("--sf");
  const dark = /^#[0-9a-f]{6}$/i.test(bg) && parseInt(bg.slice(1, 3), 16) + parseInt(bg.slice(3, 5), 16) + parseInt(bg.slice(5, 7), 16) < 3 * 110;
  return {
    theme: dark ? ("night" as const) : ("stripe" as const),
    variables: { colorPrimary: v("--ac") || undefined, colorBackground: bg || undefined, colorText: v("--tx") || undefined },
  };
}

function toCartLines(cart: CartEntry[]): CartLine[] {
  return cart.map((c) => ({
    item_id: c.itemId,
    variant_id: c.variantId,
    quantity: c.quantity,
    option_ids: c.optionIds,
    instructions: c.instructions,
  }));
}

export function Checkout({
  slug,
  cart,
  estimateCents,
  onClose,
  onOrderComplete,
}: {
  slug: string;
  cart: CartEntry[];
  estimateCents: number;
  onClose: () => void;
  onOrderComplete: () => void;
}) {
  const [stage, setStage] = useState<Stage>("details");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [serviceType, setServiceType] = useState<ServiceType | null>(null);
  const [delivery, setDelivery] = useState<DeliveryInfo | null>(null);
  const [address, setAddress] = useState({ street: "", unit: "", zip: "", instructions: "" });

  useEffect(() => {
    fetch(`/api/v1/${slug}/delivery`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setDelivery(d))
      .catch(() => setDelivery(null));
  }, [slug]);
  const [tipPct, setTipPct] = useState<number | null>(0.2);
  const [customTip, setCustomTip] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [orderInfo, setOrderInfo] = useState<{ orderId: string; orderNumber: number; clientSecret: string } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const tipCents = useMemo(() => {
    if (customTip.trim() !== "") {
      const n = Math.round(Number(customTip) * 100);
      return Number.isFinite(n) && n > 0 ? n : 0;
    }
    if (tipPct === null || !quote) return 0;
    return Math.round(quote.subtotal_cents * tipPct);
  }, [customTip, tipPct, quote]);

  async function fetchQuote() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/${slug}/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cart: toCartLines(cart), service_type: serviceType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Couldn't price your order — try again.");
      const q = data as Quote;
      setQuote(q);
      if (q.errors?.length) {
        setError(q.errors.join(" "));
        return;
      }
      setStage("review");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong getting your total.");
    } finally {
      setLoading(false);
    }
  }

  async function placeOrder() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/${slug}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cart: toCartLines(cart),
          customer: {
            name, phone, email: email || undefined,
            address: serviceType === "delivery" ? address : undefined,
          },
          service_type: serviceType,
          tip_cents: tipCents,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? (data?.errors ?? []).join(" ") ?? "Couldn't place your order.");
      setOrderInfo({ orderId: data.order_id, orderNumber: data.order_number, clientSecret: data.client_secret });
      setStage("pay");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong placing your order.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-[var(--sf)] text-[var(--tx)] sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[var(--ln)] p-4">
          <h3 className="text-lg font-bold">
            {stage === "success" ? "Order placed" : "Checkout"}
          </h3>
          {stage !== "success" && (
            <button type="button" onClick={onClose} className="text-sm text-[var(--mu)]">
              Back to cart
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {error && (
            <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
          )}

          {stage === "details" && (
            <div className="space-y-4">
              <p className="text-sm text-[var(--mu)]">
                Estimated total: ${(estimateCents / 100).toFixed(2)} (tax and final total confirmed next)
              </p>
              <div>
                <p className="mb-1 text-sm font-semibold">How are you getting it?</p>
                <div className="flex gap-2">
                  {(
                    [
                      ["dine_in", "Eat in"],
                      ["carry_out", "Carry out"],
                      ...(delivery?.enabled ? [["delivery", "Delivery"] as const] : []),
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setServiceType(value)}
                      className={`flex-1 rounded-lg border py-3 text-sm font-semibold ${
                        serviceType === value ? "border-[var(--ac)] bg-[var(--ac)] text-[var(--act)]" : "border-[var(--ln)]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {serviceType === "delivery" && delivery && (
                <div className="space-y-2 rounded-lg bg-[var(--sf2)] p-3">
                  <p className="text-xs text-[var(--mu)]">
                    ${(delivery.fee_cents / 100).toFixed(2)} delivery
                    {delivery.by === "local" ? " · brought by a local driver" : delivery.by === "doordash" ? " · brought by DoorDash" : ""}
                    {" · food only, no drinks from the bar"}
                  </p>
                  <input placeholder="Street address" autoComplete="street-address" value={address.street}
                    onChange={(e) => setAddress({ ...address, street: e.target.value })}
                    className="w-full rounded-lg border border-[var(--ln)] p-2 text-sm" />
                  <div className="flex gap-2">
                    <input placeholder="Apt / unit" value={address.unit}
                      onChange={(e) => setAddress({ ...address, unit: e.target.value })}
                      className="w-1/2 rounded-lg border border-[var(--ln)] p-2 text-sm" />
                    <input placeholder="ZIP" inputMode="numeric" autoComplete="postal-code" value={address.zip}
                      onChange={(e) => setAddress({ ...address, zip: e.target.value })}
                      className="w-1/2 rounded-lg border border-[var(--ln)] p-2 text-sm" />
                  </div>
                  <input placeholder="Instructions for the driver (optional)" value={address.instructions}
                    onChange={(e) => setAddress({ ...address, instructions: e.target.value })}
                    className="w-full rounded-lg border border-[var(--ln)] p-2 text-sm" />
                </div>
              )}
              <div>
                <label className="mb-1 block text-sm font-semibold" htmlFor="name">
                  Name for the order
                </label>
                <input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[var(--ln)] p-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold" htmlFor="phone">
                  Phone
                </label>
                <input
                  id="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-[var(--ln)] p-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold" htmlFor="email">
                  Email (optional)
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[var(--ln)] p-2 text-sm"
                />
              </div>
              <button
                type="button"
                disabled={
                  !serviceType || !name.trim() || !phone.trim() || loading ||
                  (serviceType === "delivery" && (!address.street.trim() || !address.zip.trim()))
                }
                onClick={fetchQuote}
                className="w-full rounded-lg bg-[var(--ac)] py-3 text-sm font-semibold text-[var(--act)] disabled:opacity-40"
              >
                {loading ? "Checking prices…" : "Review order"}
              </button>
            </div>
          )}

          {stage === "review" && quote && (
            <div className="space-y-4">
              <ul className="space-y-2 text-sm">
                {quote.lines.map((line, i) => (
                  <li key={i} className="flex justify-between">
                    <span>
                      {line.quantity ?? 1}× {line.item_name}
                      {line.variant_name ? ` (${line.variant_name})` : ""}
                    </span>
                    <span>${(line.line_total_cents / 100).toFixed(2)}</span>
                  </li>
                ))}
              </ul>
              <div className="space-y-1 border-t border-[var(--ln)] pt-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-[var(--mu)]">Subtotal</span>
                  <span>${(quote.subtotal_cents / 100).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--mu)]">Tax</span>
                  <span>${(quote.tax_cents / 100).toFixed(2)}</span>
                </div>
                {quote.delivery_fee_cents > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[var(--mu)]">Delivery</span>
                    <span>${(quote.delivery_fee_cents / 100).toFixed(2)}</span>
                  </div>
                )}
                {quote.service_fee_cents > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[var(--mu)]">{quote.service_fee_label}</span>
                    <span>${(quote.service_fee_cents / 100).toFixed(2)}</span>
                  </div>
                )}
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold">
                  {serviceType === "delivery" ? "Tip your driver?" : "Add a tip?"}
                </p>
                <div className="flex gap-2">
                  {[0, 0.15, 0.2, 0.25].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        setTipPct(pct);
                        setCustomTip("");
                      }}
                      className={`flex-1 rounded-lg border py-2 text-sm ${
                        tipPct === pct && customTip === "" ? "border-[var(--ac)] bg-[var(--ac)] text-[var(--act)]" : "border-[var(--ln)]"
                      }`}
                    >
                      {pct === 0 ? "No tip" : `${Math.round(pct * 100)}%`}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Custom tip $"
                  value={customTip}
                  onChange={(e) => setCustomTip(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-[var(--ln)] p-2 text-sm"
                />
              </div>
              <div className="flex justify-between border-t border-[var(--ln)] pt-3 text-base font-bold">
                <span>Total</span>
                <span>${((quote.card_total_cents + tipCents) / 100).toFixed(2)}</span>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={placeOrder}
                className="w-full rounded-lg bg-[var(--ac)] py-3 text-sm font-semibold text-[var(--act)] disabled:opacity-40"
              >
                {loading ? "Placing order…" : "Place order"}
              </button>
            </div>
          )}

          {stage === "pay" && orderInfo && (
            <Elements stripe={getStripe()} options={{ clientSecret: orderInfo.clientSecret, appearance: stripeAppearance() }}>
              <PayStep
                slug={slug}
                orderId={orderInfo.orderId}
                orderNumber={orderInfo.orderNumber}
                amountCents={quote ? quote.card_total_cents + tipCents : estimateCents}
                customerName={name}
                onPaid={() => setStage("success")}
                onError={setError}
              />
            </Elements>
          )}

          {stage === "success" && orderInfo && (
            <div className="space-y-3 py-6 text-center">
              <p className="text-3xl font-bold">#{orderInfo.orderNumber}</p>
              <p className="text-[var(--mu)]">
                Thanks{name ? `, ${name}` : ""}! Your order is in — we&apos;ll have it ready soon.
              </p>
              <button
                type="button"
                onClick={onOrderComplete}
                className="mt-4 w-full rounded-lg bg-[var(--ac)] py-3 text-sm font-semibold text-[var(--act)]"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PayStep({
  slug,
  orderId,
  orderNumber,
  amountCents,
  customerName,
  onPaid,
  onError,
}: {
  slug: string;
  orderId: string;
  orderNumber: number;
  amountCents: number;
  customerName: string;
  onPaid: () => void;
  onError: (message: string) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);

  async function handlePay() {
    if (!stripe || !elements) return;
    setSubmitting(true);
    const returnUrl = new URL(`/${slug}/order/${orderId}`, window.location.origin);
    returnUrl.searchParams.set("order_number", String(orderNumber));
    if (customerName) returnUrl.searchParams.set("name", customerName);
    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
      confirmParams: { return_url: returnUrl.toString() },
    });
    setSubmitting(false);
    if (error) {
      onError(error.message ?? "Payment failed — try a different card.");
      return;
    }
    if (paymentIntent?.status === "succeeded" || paymentIntent?.status === "processing") {
      onPaid();
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-[var(--mu)]">Order #{orderNumber} — pay to confirm it.</p>
      <PaymentElement />
      <button
        type="button"
        disabled={!stripe || submitting}
        onClick={handlePay}
        className="w-full rounded-lg bg-[var(--ac)] py-3 text-sm font-semibold text-[var(--act)] disabled:opacity-40"
      >
        {submitting ? "Paying…" : `Pay $${(amountCents / 100).toFixed(2)}`}
      </button>
    </div>
  );
}
