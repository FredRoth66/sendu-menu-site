// /{slug}/print: the live menu as printable Letter pages (File → Print, or Save as PDF).
import { notFound } from "next/navigation";
import { supabasePublic } from "@/lib/supabase";
import type { PublicMenu } from "@/types/menu";
import { PrintSheet } from "./PrintSheet";

export const revalidate = 60;

export default async function PrintPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ menu?: string }>;
}) {
  const { slug } = await params;
  const { menu } = await searchParams;
  const { data, error } = await supabasePublic().rpc("get_public_menu", { p_slug: slug });
  if (error || !data) notFound();
  return <PrintSheet menu={data as PublicMenu} initialMenu={menu} />;
}
