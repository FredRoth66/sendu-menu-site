// Stripe → sendu.menu. payment_intent.succeeded flips the order to 'paid' (DB trigger deducts inventory).
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase";

// Created per request so the build doesn't need STRIPE_SECRET_KEY.
const getStripe = () => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key);
};

export async function POST(req: Request) {
  const sig = req.headers.get("stripe-signature");
  if (!sig) return new Response("missing signature", { status: 400 });

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(await req.text(), sig, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    return new Response("bad signature", { status: 400 });
  }

  const db = supabaseAdmin();
  if (event.type === "payment_intent.succeeded") {
    const pi = event.data.object as Stripe.PaymentIntent;
    await db.from("orders").update({ status: "paid" })
      .eq("id", pi.metadata.order_id).eq("status", "pending");
    // TODO: CloudPRNT ticket + SMS confirmation hook in here
  }
  if (event.type === "payment_intent.payment_failed" || event.type === "payment_intent.canceled") {
    const pi = event.data.object as Stripe.PaymentIntent;
    await db.from("orders").update({ status: "cancelled" })
      .eq("id", pi.metadata.order_id).eq("status", "pending");
  }
  return new Response("ok");
}
