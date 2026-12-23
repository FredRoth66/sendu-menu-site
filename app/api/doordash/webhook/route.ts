// DoorDash → sendu.menu delivery status. In the Developer Portal → Webhooks, set the endpoint to
// https://sendu.menu/api/doordash/webhook and the auth header to:  Authorization: Bearer <DOORDASH_WEBHOOK_SECRET>
import { timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase";

const STATUS: Record<string, string> = {
  dasher_confirmed: "assigned",
  dasher_enroute_to_pickup: "assigned",
  dasher_confirmed_pickup_arrival: "assigned",
  dasher_picked_up: "picked_up",
  dasher_enroute_to_dropoff: "picked_up",
  dasher_confirmed_dropoff_arrival: "picked_up",
  dasher_dropped_off: "delivered",
  delivery_cancelled: "needs_attention",
};

function authorized(req: Request) {
  const expected = `Bearer ${process.env.DOORDASH_WEBHOOK_SECRET ?? ""}`;
  const got = req.headers.get("authorization") ?? "";
  return !!process.env.DOORDASH_WEBHOOK_SECRET && got.length === expected.length &&
    timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

export async function POST(req: Request) {
  if (!authorized(req)) return new Response("unauthorized", { status: 401 });
  const ev = await req.json().catch(() => null);
  const externalId: string | undefined = ev?.external_delivery_id;
  const name: string | undefined = ev?.event_name;
  if (!externalId || !name) return new Response("ignored", { status: 200 });

  const db = supabaseAdmin();
  const status = STATUS[name];
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { last_event: name };
  if (ev.dasher_name) patch.dasher_name = ev.dasher_name;
  if (ev.tracking_url) patch.tracking_url = ev.tracking_url;
  if (status) patch.status = status;
  if (status === "picked_up") patch.picked_up_at = now;
  if (status === "delivered") patch.delivered_at = now;
  if (name === "delivery_cancelled") patch.attention_reason = `DoorDash cancelled: ${ev.cancellation_reason ?? "no reason given"}`;

  const { data: rows } = await db.from("deliveries").update(patch)
    .eq("external_id", externalId).neq("status", "delivered").select("order_id");
  if (status === "delivered" && rows?.[0]) {
    await db.from("orders").update({ status: "completed" })
      .eq("id", rows[0].order_id).in("status", ["paid", "in_kitchen", "ready"]);
  }
  return new Response("ok");
}
