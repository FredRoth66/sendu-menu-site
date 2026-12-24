"use client";

import { MenuView } from "@/components/menu/MenuView";
import { fromPublicMenu, type Layout } from "@/lib/menu-view";
import type { HeroInfo } from "@/lib/hero-info";
import type { PublicMenu } from "@/types/menu";

export function PublicMenuPage({ menu, heroInfo }: { menu: PublicMenu & { layout?: Layout }; heroInfo?: HeroInfo | null }) {
  return <MenuView model={fromPublicMenu(menu)} heroInfo={heroInfo} />;
}
