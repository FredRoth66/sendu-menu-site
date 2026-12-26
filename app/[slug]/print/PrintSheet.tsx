"use client";

import { useMemo, useState } from "react";
import { PrintMenu } from "@/components/menu/PrintMenu";
import { fromPublicMenu, type Layout } from "@/lib/menu-view";
import type { PublicMenu } from "@/types/menu";

export function PrintSheet({ menu, initialMenu }: { menu: PublicMenu & { layout?: Layout }; initialMenu?: string }) {
  const model = useMemo(() => fromPublicMenu(menu), [menu]);
  const menus = model.layout.menus ?? [];
  const [pick, setPick] = useState(initialMenu && menus.some((m) => m.id === initialMenu) ? initialMenu : undefined);
  return (
    <main className="min-h-screen bg-neutral-300 py-8">
      <div className="no-print mb-6 flex flex-wrap items-center justify-center gap-3">
        {menus.length > 1 && (
          <label className="flex items-center gap-2 text-sm font-semibold">
            Menu
            <select value={pick ?? model.layout.print?.menu ?? menus[0].id} onChange={(e) => setPick(e.target.value)}
              className="rounded-lg border border-neutral-400 bg-white px-2 py-1.5">
              {menus.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        )}
        <button onClick={() => window.print()} className="rounded-lg bg-neutral-900 px-5 py-2 font-semibold text-white">
          Print / save as PDF
        </button>
      </div>
      <PrintMenu model={model} menuId={pick} />
    </main>
  );
}
