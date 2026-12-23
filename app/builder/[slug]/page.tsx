import type { Metadata } from "next";
import { BuilderPage } from "./BuilderPage";

export const metadata: Metadata = { title: "Menu builder · sendu.menu", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <BuilderPage slug={slug} />;
}
