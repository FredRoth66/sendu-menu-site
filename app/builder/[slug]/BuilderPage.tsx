"use client";

import { AuthGate } from "@/components/auth/AuthGate";
import { Builder } from "./Builder";

export function BuilderPage({ slug }: { slug: string }) {
  return <AuthGate title="Menu builder">{() => <Builder slug={slug} />}</AuthGate>;
}
