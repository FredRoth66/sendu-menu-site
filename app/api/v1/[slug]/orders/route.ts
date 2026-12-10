// POST /api/v1/{slug}/orders — prepaid checkout
// body: { cart: CartLine[], customer: {name, phone, email?, notes?}, tip_cents?, location_code? }
// Creates a PENDING order priced server-side, then a Stripe PaymentIntent for the total.
// The Stripe webhook marks it paid → inventory is deducted in the DB.
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { json, preflight } from "@/lib/http";

export const OPTIONS = preflight;
// Created per request so the build doesn't need STRIPE_SECRET_KEY.
const getStripe = () => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key);
};

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.cart)) return json({ error: "cart must be an array" }, { status: 400 });
  if (!body?.customer?.name || !body?.customer?.phone)
    return json({ error: "customer name and phone are required" }, { status: 400 });

  const db = supabaseAdmin();
  const { data: result, error } = await db.rpc("create_order", {
    p_slug: slug,
    p_cart: body.cart,
    p_customer: body.customer,
    p_channel: body.location_code ? "table" : "online",
    p_location_code: body.location_code ?? null,
    p_tip_cents: Math.max(0, Math.round(Number(body.tip_cents) || 0)),
  });
  if (error) return json({ error: error.message }, { status: error.code === "P0001" ? 409 : 500 });
  if (!result.ok) return json({ errors: result.errors }, { status: 422 });

  const intent = await getStripe().paymentIntents.create(
    {
      amount: result.total_cents,
      currency: "usd",
      automatic_payment_methods: { enabled: true },
      metadata: { order_id: result.order_id, restaurant: slug, order_number: String(result.order_number) },
    },
    { idempotencyKey: `order-${result.order_id}` },
  );
  await db.from("orders").update({ stripe_payment_intent_id: intent.id }).eq("id", result.order_id);

  return json({
    order_id: result.order_id,
    order_number: result.order_number,
    total_cents: result.total_cents,
    client_secret: intent.client_secret,
  }, { status: 201 });
}
