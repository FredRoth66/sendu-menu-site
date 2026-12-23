// Community driver page: /driver/{token}. The link is the driver's login; staff text it to them.
import type { Metadata } from "next";
import { DriverApp } from "./DriverApp";

export const metadata: Metadata = { title: "Driver · sendu.menu", robots: { index: false, follow: false } };

export default async function DriverPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <DriverApp token={token} />;
}
