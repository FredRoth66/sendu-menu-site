// GET /api/v1/{slug}/delivery: is delivery available right now, the fee, and whether a local driver is on.
import { supabasePublic } from "@/lib/supabase";
import { json, preflight } from "@/lib/http";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { data, error } = await supabasePublic().rpc("get_delivery_settings", { p_slug: slug });
  if (error) return json({ error: error.message }, { status: 500 });
  if (!data) return json({ error: "not found" }, { status: 404 });
  return json(data, { headers: { "Cache-Control": "no-store" } });
}
