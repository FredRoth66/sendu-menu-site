"use client";

import { PrintMenu } from "@/components/menu/PrintMenu";
import { fromPublicMenu, type Layout } from "@/lib/menu-view";
import type { PublicMenu } from "@/types/menu";

export function PrintSheet({ menu }: { menu: PublicMenu & { layout?: Layout } }) {
  return (
    <main className="min-h-screen bg-neutral-300 py-8">
      <div className="no-print mb-6 flex justify-center gap-3">
        <button onClick={() => window.print()} className="rounded-lg bg-neutral-900 px-5 py-2 font-semibold text-white">
          Print / save as PDF
        </button>
      </div>
      <PrintMenu model={fromPublicMenu(menu)} />
    </main>
  );
}
