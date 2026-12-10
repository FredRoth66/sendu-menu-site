// GET /api/v1/{slug}/menu — full menu: categories → items → variants, options, images, ingredients, allergens
import { supabasePublic } from "@/lib/supabase";
import { json, preflight, MENU_CACHE } from "@/lib/http";
import type { PublicMenu } from "@/types/menu";

export const OPTIONS = preflight;

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { data, error } = await supabasePublic().rpc("get_public_menu", { p_slug: slug });
  if (error) return json({ error: error.message }, { status: 500 });
  if (!data) return json({ error: "menu not found" }, { status: 404 });

  const menu = data as PublicMenu;
  // ETag tracks menu edits; available_now / in_stock are time-sensitive, so the short s-maxage still applies.
  const etag = `W/"${menu.menu_version}-${Math.floor(Date.now() / 60_000)}"`;
  if (req.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers: { ETag: etag } });
  }
  return json(menu, { headers: { ETag: etag, "X-Menu-Version": String(menu.menu_version), "Cache-Control": MENU_CACHE } });
}
