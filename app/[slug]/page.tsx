// The actual ordering page for one restaurant: /sendu.menu/{slug}. Reads the
// same public menu data the /api/v1/{slug}/menu route serves (same RPC,
// called directly server-side rather than over HTTP) and hands it to the
// interactive client app that does browsing, cart, and checkout.
import { notFound } from "next/navigation";
import { supabasePublic } from "@/lib/supabase";
import type { PublicMenu } from "@/types/menu";
import { OrderingApp } from "./OrderingApp";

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

  if (!menu.restaurant.ordering_enabled) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-3 px-4 text-center">
        <h1 className="text-2xl font-bold">{menu.restaurant.name}</h1>
        <p className="text-neutral-500">
          Online ordering isn&apos;t turned on for {menu.restaurant.name} yet — check back soon.
        </p>
      </main>
    );
  }

  return <OrderingApp slug={slug} initialMenu={menu} />;
}
