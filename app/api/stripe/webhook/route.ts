// Stripe → sendu.menu. payment_intent.succeeded flips the order to 'paid' (DB trigger deducts inventory).
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { runDispatch } from "@/lib/dispatch";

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
    // Delivery orders with no local driver on shift go to DoorDash right away (not at the next cron tick).
    await runDispatch().catch((e) => console.error("dispatch after payment failed", e));
    // TODO: CloudPRNT ticket + SMS confirmation hook in here
  }
  if (event.type === "payment_intent.payment_failed" || event.type === "payment_intent.canceled") {
    const pi = event.data.object as Stripe.PaymentIntent;
    await db.from("orders").update({ status: "cancelled" })
      .eq("id", pi.metadata.order_id).eq("status", "pending");
  }
  return new Response("ok");
}
