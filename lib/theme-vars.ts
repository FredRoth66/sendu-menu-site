// CSS variables that carry a menu theme into the ordering screens (item sheet, cart, checkout),
// so ordering looks like the restaurant's menu instead of a generic white checkout.
import type { CSSProperties } from "react";
import type { ThemeTokens } from "@/lib/themes";

/** The theme's solid base color: the last #rrggbb in its page background, else black or white. */
export function solidOf(t: ThemeTokens): string {
  const hexes = t.page.match(/#[0-9a-f]{6}\b/gi);
  return hexes?.[hexes.length - 1] ?? (t.dark ? "#111111" : "#ffffff");
}

export function themeVars(t: ThemeTokens): CSSProperties {
  return {
    "--sf": solidOf(t),                                           // surface: sheets, drawers, bars
    "--sf2": t.dark ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.04)", // subtle fill: inputs, rows
    "--tx": t.text,
    "--mu": t.muted,
    "--ln": t.dark ? "rgba(255,255,255,.16)" : "rgba(0,0,0,.12)",   // lines and borders
    "--ac": t.chip.on,                                            // buttons and selections
    "--act": t.chip.onText,
    "--pr": t.price,
  } as CSSProperties;
}
