// Staff tablet for bartenders and servers: /staff/{slug}
// Sign in → tap items → name + eat in/carry out → Send to kitchen. Orders land on the
// customer's open tab (no charge at send time). Tabs screen shows cash vs card totals.
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { supabasePublic } from "@/lib/supabase";
import type { PublicMenu } from "@/types/menu";
import { StaffApp } from "./StaffApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Staff · sendu.menu",
  robots: { index: false, follow: false },
};

export default async function StaffPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { data, error } = await supabasePublic().rpc("get_public_menu", { p_slug: slug });
  if (error || !data) notFound();
  return <StaffApp slug={slug} initialMenu={data as PublicMenu} />;
}
