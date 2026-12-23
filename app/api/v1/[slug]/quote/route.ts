// POST /api/v1/{slug}/quote  { cart: CartLine[], service_type?: "dine_in"|"carry_out"|"delivery" }
// → server-priced lines, tax, delivery fee, service fee, card total, validation errors
import { supabaseAdmin } from "@/lib/supabase";
import { json, preflight } from "@/lib/http";

export const OPTIONS = preflight;
const TYPES = ["dine_in", "carry_out", "delivery"];

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.cart)) return json({ error: "cart must be an array" }, { status: 400 });
  const serviceType = TYPES.includes(body?.service_type) ? body.service_type : "dine_in";

  const { data, error } = await supabaseAdmin().rpc("quote_order", {
    p_slug: slug, p_cart: body.cart, p_service_type: serviceType,
  });
  if (error) return json({ error: error.message }, { status: 500 });
  if (data?.errors?.[0] === "menu not found") return json({ error: "menu not found" }, { status: 404 });
  return json(data);
}
