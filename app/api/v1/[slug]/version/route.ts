// GET /api/v1/{slug}/version — cheap poll: refetch the menu only when menu_version changes
import { supabasePublic } from "@/lib/supabase";
import { json, preflight } from "@/lib/http";

export const OPTIONS = preflight;

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { data, error } = await supabasePublic().rpc("get_menu_version", { p_slug: slug });
  if (error) return json({ error: error.message }, { status: 500 });
  if (!data) return json({ error: "menu not found" }, { status: 404 });
  return json(data, { headers: { "Cache-Control": "public, s-maxage=15" } });
}
