// The actual ordering page for one restaurant: /sendu.menu/{slug}. Reads the
// same public menu data the /api/v1/{slug}/menu route serves (same RPC,
// called directly server-side rather than over HTTP) and hands it to the
// interactive client app that does browsing, cart, and checkout.
import { notFound } from "next/navigation";
import { supabasePublic } from "@/lib/supabase";
import { heroInfoFor } from "@/lib/tenants/on-the-rox";
import type { PublicMenu } from "@/types/menu";
import { OrderingApp } from "./OrderingApp";
import { PublicMenuPage } from "./PublicMenuPage";

export const revalidate = 60;

async function getMenu(slug: string): Promise<PublicMenu | null> {
  const { data, error } = await supabasePublic().rpc("get_public_menu", { p_slug: slug });
  if (error || !data) return null;
  return data as PublicMenu;
}

export default async function RestaurantOrderingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const menu = await getMenu(slug);
  if (!menu) notFound();

  // Free tier / no online ordering yet: the live menu, view only, in the owner's chosen layout.
  if (!menu.restaurant.ordering_enabled) return <PublicMenuPage menu={menu} heroInfo={await heroInfoFor(slug)} />;

  // Ordering on: the same themed menu, with ordering on each item's page.
  return <OrderingApp slug={slug} initialMenu={menu} heroInfo={await heroInfoFor(slug)} />;
}
