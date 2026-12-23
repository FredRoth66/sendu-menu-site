// Sends queued deliveries to DoorDash. Called by the every-minute cron, right after a delivery order is paid,
// and when staff tap "Send to DoorDash". Safe to call any time: the DB hands each delivery out once.
import { supabaseAdmin } from "@/lib/supabase";
import { createDelivery, doordashConfigured, e164, oneLine, type Address } from "@/lib/doordash";

type Claim = {
  delivery_id: string; external_id: string; order_number: number; order_value_cents: number; tip_cents: number;
  dropoff: Address & { name: string; phone: string; instructions?: string | null };
  restaurant: { name: string; phone: string | null; address: Address };
};

export async function runDispatch() {
  const db = supabaseAdmin();
  const { data, error } = await db.rpc("claim_doordash_dispatches");
  if (error) throw new Error(error.message);
  const claims = (data ?? []) as Claim[];
  const results: { delivery_id: string; ok: boolean; error?: string }[] = [];

  for (const c of claims) {
    const fail = async (reason: string) => {
      await db.from("deliveries")
        .update({ status: "needs_attention", attention_reason: reason })
        .eq("id", c.delivery_id).eq("status", "dispatching");
      results.push({ delivery_id: c.delivery_id, ok: false, error: reason });
    };

    if (!doordashConfigured()) {
      await fail("No local driver and DoorDash isn't connected yet. Assign a driver.");
      continue;
    }
    if (!c.restaurant.address?.street) {
      await fail("Restaurant street address is missing, so DoorDash can't find the pickup.");
      continue;
    }
    try {
      const dd = await createDelivery({
        external_delivery_id: c.external_id,
        pickup_address: oneLine(c.restaurant.address),
        pickup_business_name: c.restaurant.name,
        pickup_phone_number: e164(c.restaurant.phone),
        pickup_instructions: `Order #${c.order_number} for ${c.dropoff.name}. Ask at the bar.`,
        dropoff_address: oneLine(c.dropoff),
        dropoff_phone_number: e164(c.dropoff.phone),
        dropoff_contact_given_name: c.dropoff.name,
        dropoff_instructions: c.dropoff.instructions ?? undefined,
        order_value: c.order_value_cents,
        tip: c.tip_cents || undefined,
      });
      await db.from("deliveries").update({
        status: "assigned", provider: "doordash", accepted_at: new Date().toISOString(),
        doordash_fee_cents: dd.fee ?? null, tracking_url: dd.tracking_url ?? null,
        last_event: dd.delivery_status ?? "created", attention_reason: null,
      }).eq("id", c.delivery_id);
      results.push({ delivery_id: c.delivery_id, ok: true });
    } catch (e) {
      await fail(`DoorDash refused: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
    }
  }
  return results;
}
