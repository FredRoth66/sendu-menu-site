// Vercel Cron (every minute): POST a signed `menu.updated` ping to each subscribed website whose
// last delivered version is behind the restaurant's menu_version. Bulk edits collapse into one ping.
// Receiver verifies:  hex(HMAC_SHA256(secret, rawBody)) === header "X-Sendu-Signature"
import { createHmac } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`)
    return new Response("unauthorized", { status: 401 });

  const db = supabaseAdmin();
  const { data: hooks, error } = await db
    .from("webhooks")
    .select("id, url, secret, last_sent_version, restaurants!inner(slug, menu_version, menu_updated_at)")
    .eq("is_active", true)
    .contains("events", ["menu.updated"]);
  if (error) return new Response(error.message, { status: 500 });

  let sent = 0;
  for (const h of hooks ?? []) {
    const r = h.restaurants as unknown as { slug: string; menu_version: number; menu_updated_at: string };
    if (h.last_sent_version >= r.menu_version) continue;
    const body = JSON.stringify({
      event: "menu.updated", restaurant: r.slug, menu_version: r.menu_version, updated_at: r.menu_updated_at,
      menu_url: `https://sendu.menu/api/v1/${r.slug}/menu`,
    });
    const signature = createHmac("sha256", h.secret).update(body).digest("hex");
    let status = 0;
    try {
      const res = await fetch(h.url, {
        method: "POST", body,
        headers: { "Content-Type": "application/json", "X-Sendu-Event": "menu.updated", "X-Sendu-Signature": signature },
        signal: AbortSignal.timeout(5000),
      });
      status = res.status;
    } catch { status = 0; }
    await db.from("webhooks").update({
      last_status: status, last_sent_at: new Date().toISOString(),
      ...(status >= 200 && status < 300 ? { last_sent_version: r.menu_version } : {}),
    }).eq("id", h.id);
    if (status >= 200 && status < 300) sent++;
  }
  return Response.json({ checked: hooks?.length ?? 0, sent });
}
