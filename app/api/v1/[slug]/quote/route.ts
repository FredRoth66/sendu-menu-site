// POST /api/v1/{slug}/quote  { cart: CartLine[] } → server-priced lines, tax, total, validation errors
import { supabaseAdmin } from "@/lib/supabase";
import { json, preflight } from "@/lib/http";

export const OPTIONS = preflight;

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.cart)) return json({ error: "cart must be an array" }, { status: 400 });

  const db = supabaseAdmin();
  const { data: r } = await db.from("restaurants").select("id").eq("slug", slug).eq("is_published", true).maybeSingle();
  if (!r) return json({ error: "menu not found" }, { status: 404 });

  const { data, error } = await db.rpc("quote_cart", { p_restaurant_id: r.id, p_cart: body.cart });
  if (error) return json({ error: error.message }, { status: 500 });
  return json(data);
}
