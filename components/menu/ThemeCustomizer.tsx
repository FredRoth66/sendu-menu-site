"use client";

// "Make it yours": colour, font and style changes on top of the picked template. The changes are saved in the
// restaurant's own layout (layout.custom), so the result is their theme and nobody else's.
import { applyCustom, CARD_CHOICES, FONT_CHOICES, THEMES, type ThemeCustom } from "@/lib/themes";

const HEX = /^#[0-9a-f]{6}$/i;
// a colour input needs #rrggbb; templates sometimes use gradients or rgba, so fall back to a sensible swatch
const asHex = (v: string, fallback: string) => (HEX.test(v) ? v : fallback);

export function ThemeCustomizer({ templateId, custom, onChange }: {
  templateId: string; custom: ThemeCustom | null | undefined; onChange: (c: ThemeCustom | null) => void;
}) {
  const base = THEMES[templateId] ?? THEMES.classic;
  const t = applyCustom(base, custom);
  const c = custom ?? {};
  const set = (patch: Partial<ThemeCustom>) => onChange({ ...c, ...patch });
  const changed = Object.keys(c).length > 0;

  const color = (label: string, value: string, fallback: string, apply: (hex: string) => void) => (
    <label className="flex items-center justify-between gap-2 rounded-lg bg-neutral-50 px-2 py-1.5">
      <span>{label}</span>
      <input type="color" value={asHex(value, fallback)} onChange={(e) => apply(e.target.value)}
        className="h-7 w-10 cursor-pointer rounded border border-neutral-300 bg-white" />
    </label>
  );

  return (
    <div className="rounded-xl border border-neutral-200 p-3">
      <div className="flex items-baseline justify-between">
        <h3 className="font-bold">Make it yours</h3>
        {changed && (
          <button type="button" onClick={() => onChange(null)} className="text-xs text-neutral-500 hover:underline">
            Reset to {base.label}
          </button>
        )}
      </div>
      <p className="mt-0.5 text-xs text-neutral-500">
        {changed
          ? `Your own theme, based on ${base.label}. No other restaurant has it.`
          : `Change anything below and ${base.label} becomes your own theme.`}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-1.5 text-xs">
        {color("Background", t.page, t.dark ? "#111111" : "#ffffff", (v) => set({ page: v }))}
        {color("Text", t.text, t.dark ? "#ffffff" : "#111111", (v) => set({ text: v, muted: undefined }))}
        {color("Headings", t.accents[0], "#d62828", (v) => set({ accents: [v, t.accents[1]] }))}
        {color("Second color", t.accents[1], "#1b998b", (v) => set({ accents: [t.accents[0], v] }))}
        {color("Prices", t.price, t.accents[0], (v) => set({ price: v }))}
        {color("Small print", t.muted, "#666666", (v) => set({ muted: v }))}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <label className="block">
          <span className="mb-1 block text-neutral-500">Heading lettering</span>
          <select value={t.heading.font} onChange={(e) => set({ font: e.target.value })}
            className="w-full rounded-lg border border-neutral-300 px-2 py-1.5" style={{ fontFamily: t.heading.font }}>
            {FONT_CHOICES.map((f) => <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>{f.label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-neutral-500">Section style</span>
          <select value={t.card.style} onChange={(e) => set({ card: e.target.value as ThemeCustom["card"] })}
            className="w-full rounded-lg border border-neutral-300 px-2 py-1.5">
            {CARD_CHOICES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-neutral-500">Corners: {t.card.radius}px</span>
          <input type="range" min={0} max={28} value={t.card.radius} onChange={(e) => set({ radius: Number(e.target.value) })} className="w-full" />
        </label>
        {base.band && (
          <label className="flex items-center gap-2 self-end pb-1.5">
            <input type="checkbox" checked={c.band !== null} onChange={(e) => set({ band: e.target.checked ? undefined : null })} />
            <span>Top border pattern</span>
          </label>
        )}
      </div>
    </div>
  );
}
