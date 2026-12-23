// Kitchen screen: /kitchen/{slug}. Shows live tickets (staff tablet + paid phone orders)
// until the kitchen printer is installed; bump a ticket to Ready, then Done.
import type { Metadata } from "next";
import { KitchenScreen } from "./KitchenScreen";

export const metadata: Metadata = { title: "Kitchen · sendu.menu", robots: { index: false, follow: false } };

export default async function KitchenPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <KitchenScreen slug={slug} />;
}
