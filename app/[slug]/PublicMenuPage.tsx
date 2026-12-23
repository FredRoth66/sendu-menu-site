"use client";

import { MenuView } from "@/components/menu/MenuView";
import { fromPublicMenu, type Layout } from "@/lib/menu-view";
import type { PublicMenu } from "@/types/menu";

export function PublicMenuPage({ menu }: { menu: PublicMenu & { layout?: Layout } }) {
  return <MenuView model={fromPublicMenu(menu)} />;
}
