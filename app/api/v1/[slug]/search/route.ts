// GET /api/v1/{slug}/search?q=jalapeno — matches name, description, category, tags and ingredients
import { supabasePublic } from "@/lib/supabase";
import { json, preflight, MENU_CACHE } from "@/lib/http";

export const OPTIONS = preflight;

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (!q) return json({ error: "q is required" }, { status: 400 });
  const { data, error } = await supabasePublic().rpc("search_public_menu", { p_slug: slug, p_q: q });
  if (error) return json({ error: error.message }, { status: 500 });
  return json({ query: q, results: data ?? [] }, { headers: { "Cache-Control": MENU_CACHE } });
}
