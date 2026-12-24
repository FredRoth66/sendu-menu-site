"use client";

// Grid of theme cards with group filters (Bars & Pubs, American, …). Used by the builder and the /themes gallery.
import { useState } from "react";
import { THEME_GROUPS, type ThemeTokens } from "@/lib/themes";

export function ThemePicker({ themes, value, onChange, customized = false, cols = "grid-cols-2 sm:grid-cols-3" }: {
  themes: ThemeTokens[]; value?: string; onChange: (id: string) => void;
  /** the picked template has the owner's own changes on top */
  customized?: boolean; cols?: string;
}) {
  const hasCustom = themes.some((t) => t.exclusiveTo);
  const groups = [...(hasCustom ? ["Custom"] : []), ...THEME_GROUPS] as string[];
  // open on the group of the theme in use (their custom theme first, if they have one)
  const [group, setGroup] = useState<string | null>(themes.find((t) => t.id === value)?.group ?? (hasCustom ? "Custom" : null));
  const shown = group ? themes.filter((t) => t.group === group) : themes;

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {[null, ...groups].map((g) => {
          const count = g ? themes.filter((t) => t.group === g).length : themes.length;
          return (
            <button key={g ?? "all"} type="button" onClick={() => setGroup(g)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${group === g ? "bg-neutral-900 text-white" : "bg-white text-neutral-700 ring-1 ring-neutral-200"}`}>
              {g === "Custom" ? "Your custom theme" : g ?? "All"} <span className="opacity-60">{count}</span>
            </button>
          );
        })}
      </div>
      <div className={`grid gap-2 ${cols}`}>
        {shown.map((t) => (
          <button key={t.id} type="button" onClick={() => onChange(t.id)}
            className={`overflow-hidden rounded-xl text-left shadow-sm ring-1 ring-neutral-200 ${value === t.id ? "outline outline-4 outline-pink-500" : ""}`}>
            <div style={{ height: 8, background: t.band ?? t.accents[0] }} />
            <div className="p-3" style={{ background: t.page, color: t.text }}>
              <div style={{ fontFamily: t.heading.font, textTransform: t.heading.transform, color: t.accents[0], fontSize: 20, lineHeight: 1.1,
                textShadow: t.heading.glow ? `0 0 10px ${t.accents[0]}` : undefined }}>{t.label}</div>
              <div className="mt-1 flex gap-1">{[...t.accents, t.price].map((c, i) => <span key={i} className="h-3 w-6 rounded-full" style={{ background: c }} />)}</div>
              <div className="mt-1 text-[11px] leading-snug" style={{ color: t.muted }}>{t.blurb}</div>
              {value === t.id && customized && (
                <div className="mt-1 inline-block rounded-full bg-pink-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Yours: customized</div>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
