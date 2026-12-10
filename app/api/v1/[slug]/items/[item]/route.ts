// GET /api/v1/{slug}/items/{itemSlug} — one item with its category
import { supabasePublic } from "@/lib/supabase";
import { json, preflight, MENU_CACHE } from "@/lib/http";

export const OPTIONS = preflight;

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; item: string }> }) {
  const { slug, item } = await params;
  const { data, error } = await supabasePublic().rpc("get_public_item", { p_slug: slug, p_item_slug: item });
  if (error) return json({ error: error.message }, { status: 500 });
  if (!data) return json({ error: "item not found" }, { status: 404 });
  return json(data, { headers: { "Cache-Control": MENU_CACHE } });
}
