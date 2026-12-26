"use client";

// Printable menu that matches the online one: US Letter pages, two columns, same sections and order.
// Sections are split across pages by size, and each page shrinks its type a little if it runs long
// (down to a readable minimum), then warns instead of cutting anything off.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { menuFontVars } from "@/lib/fonts";
import { cardStyle, headingStyle, itemNameStyle, lightness, themeFor, type ThemeTokens } from "@/lib/themes";
import { withMenu } from "@/lib/menus";
import { DAY_NAMES, heroFor, type MenuViewModel, type ViewSection } from "@/lib/menu-view";
import { DefaultSign } from "./MenuView";

const PAGE_W = 816; // 8.5in @ 96dpi
const PAGE_H = 1056; // 11in

// rough line count for one column (~48 characters per line at the default size)
const lines = (t: string | null | undefined) => (t ? Math.ceil(t.length / 48) : 0);
const weight = (s: ViewSection) =>
  3 + lines(s.description) +
  s.notes.reduce((n, o) => n + lines(`${o.name}: ${o.choices}`), 0) +
  s.items.reduce((n, i) => n + 1.3 + lines(i.description) * 0.85 + (i.variants.length ? 0.9 : 0) +
    i.options.reduce((k, o) => k + lines(`${o.name}: ${o.choices}`) * 0.8, 0), 0);

/** On white paper, a very light color (cream, white) would vanish, so print it as black. */
const ink = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) && lightness(c) > 0.72 ? "#111111" : c);

/** Split sections into N pages by size, keeping order. */
function paginate(sections: ViewSection[], pages: number): ViewSection[][] {
  if (pages <= 1) return [sections];
  const HEADER = 22; // the banner on page 1, in the same line units
  const total = sections.reduce((n, s) => n + weight(s), 0) + HEADER;
  const out: ViewSection[][] = [[]];
  let acc = HEADER;
  for (const s of sections) {
    const w = weight(s);
    if (out.length < pages && acc + w / 2 > (total / pages) * out.length && out[out.length - 1].length) out.push([]);
    out[out.length - 1].push(s);
    acc += w;
  }
  return out;
}

export function PrintMenu({ model: fullModel, scale = 1, day, menuId }: {
  model: MenuViewModel; scale?: number; day?: number;
  /** which menu to print when there are several (default: the one chosen in Look & print, else the first) */
  menuId?: string;
}) {
  const menus = fullModel.layout.menus ?? [];
  const printing = menus.length ? (menus.find((m) => m.id === (menuId ?? fullModel.layout.print?.menu)) ?? menus[0]) : null;
  const model = useMemo(() => withMenu(fullModel, printing), [fullModel, printing]);
  const pages = model.layout.print?.pages ?? 2;
  const base = themeFor(model.layout.theme, model.restaurant.slug, model.layout.custom);
  // "light paper" on a dark theme keeps the theme's accents but prints on white to save ink
  const t: ThemeTokens = model.layout.print?.style === "light" && base.dark
    ? { ...base, dark: false, page: "#ffffff", text: "#111111", muted: "#444444", price: "#111111",
        accents: base.accents.map(ink) as [string, string],
        card: { ...base.card, bg: "transparent", border: base.card.border === "accent" ? "accent" : ink(base.card.border) },
        heading: { ...base.heading, glow: false } }
    : base;
  const stack = t.layout === "stack";
  const split = useMemo(() => paginate(model.sections, pages), [model.sections, pages]);
  const banner = model.layout.logo ?? heroFor(model.layout, day ?? -1); // printed menus: logo, else the default banner
  // remount pages when content changes so the auto-fit starts over at full size
  const sig = useMemo(() => JSON.stringify([model.sections, model.layout]).length, [model.sections, model.layout]);
  const weekly = model.specials.filter((s) => s.days).sort((a, b) => (a.days![0] || 7) - (b.days![0] || 7));

  return (
    <div className={`${menuFontVars} print-root flex flex-col items-center gap-6`}>
      {split.map((secs, p) => (
        <div key={`${p}-${sig}`} style={{ width: PAGE_W * scale, height: PAGE_H * scale }} className="print-page-wrap shrink-0 shadow-2xl">
          <Page scale={scale} t={t}>
            {(fit) => (
              <>
                {p === 0 && (
                  banner ? (
                    <header className="mb-4 text-center">
                      {/* eslint-disable-next-line @next/next/no-img-element -- tenant-supplied URL */}
                      <img src={banner} alt="" className="mx-auto h-[190px] w-auto object-contain" />
                    </header>
                  ) : (
                    <DefaultSign t={t} print />
                  )
                )}
                {p === 0 && printing && menus.length > 1 && (
                  <p className="-mt-2 mb-3 text-center" style={{ ...headingStyle(t, 1, 0.7), textAlign: "center" }}>{printing.name}</p>
                )}
                <div style={stack ? { fontSize: `${fit}pt` } : { columnCount: 2, columnGap: 28, fontSize: `${fit}pt` }}>
                  {secs.map((s, i) => (
                    <section key={s.id} className="mb-4" style={{
                      ...cardStyle(t, i + (stack ? 0 : p)),
                      ...(stack ? { paddingTop: i === 0 ? 0 : 22 } : { padding: t.card.style === "rule" ? undefined : 12 }),
                      breakInside: "avoid",
                    }}>
                      <h2 style={headingStyle(t, i + p, 1.05)}>{s.name}</h2>
                      {s.description && <p className="mt-0.5" style={{ fontSize: "0.85em", color: t.muted, textAlign: t.center ? "center" : undefined }}>{s.description}</p>}
                      <ul className={stack ? "mt-2.5 grid grid-cols-2 gap-x-8 gap-y-2.5" : "mt-1.5 space-y-1.5"}>
                        {s.items.map((it) => (
                          <li key={it.id} style={{ breakInside: "avoid" }}>
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-semibold" style={itemNameStyle(t)}>{it.name}</span>
                              {it.price && (
                                <>
                                  <span className={t.leader !== false ? "mb-[3px] flex-1 border-b border-dotted" : "flex-1"} style={t.leader !== false ? { borderColor: `${t.muted}99` } : undefined} />
                                  <span className="whitespace-nowrap font-semibold" style={{ color: t.price }}>{it.price}</span>
                                </>
                              )}
                            </div>
                            {it.variants.length > 0 && <div style={{ fontSize: "0.9em", color: t.price }}>{it.variants.map((v) => `${v.name} ${v.price}`).join(" · ")}</div>}
                            {(it.description || it.comesWith.length > 0) && (
                              <p style={{ fontSize: "0.85em", lineHeight: 1.25, color: t.muted }}>{it.description || it.comesWith.join(", ")}</p>
                            )}
                            {it.addOns && <p style={{ fontSize: "0.8em", lineHeight: 1.25, color: t.accents[1] }}>{it.addOns}</p>}
                            {it.options.map((o) => (
                              <p key={o.name} style={{ fontSize: "0.8em", lineHeight: 1.25, color: t.muted }}>
                                <b>{o.name}:</b> {o.choices}
                              </p>
                            ))}
                          </li>
                        ))}
                      </ul>
                      {s.notes.map((n) => (
                        <p key={n.name} className="mt-1.5" style={{ fontSize: "0.85em", lineHeight: 1.3 }}>
                          <b style={{ color: t.accents[(i + p + 1) % 2] }}>{n.name}:</b> {n.choices}
                        </p>
                      ))}
                    </section>
                  ))}
                </div>
                {p === split.length - 1 && weekly.length > 0 && (
                  <section className="mt-2" style={{ ...cardStyle(t, 1), padding: 12, breakInside: "avoid", fontSize: `${fit}pt` }}>
                    <h2 style={headingStyle(t, 0, 0.85)}>★ Weekly specials ★</h2>
                    <ul className="mt-1 grid grid-cols-2 gap-x-6">
                      {weekly.map((s) => (
                        <li key={s.id} className="flex gap-2">
                          <b className="w-[6.5em] shrink-0 uppercase" style={{ color: t.accents[0] }}>{DAY_NAMES[s.days![0]]}</b>
                          <span>{s.name}{s.price ? ` ${s.price}` : ""}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {p === split.length - 1 && (
                  <footer className="mt-3 text-center opacity-80" style={{ fontSize: "9pt" }}>
                    {model.layout.notice && <p className="mb-1 whitespace-pre-line" style={{ fontSize: "7pt", lineHeight: 1.3 }}>{model.layout.notice}</p>}
                    {model.layout.print?.footer || model.layout.tagline || model.restaurant.tagline || ""}
                    {model.restaurant.phone ? ` · ${model.restaurant.phone}` : ""}
                  </footer>
                )}
              </>
            )}
          </Page>
        </div>
      ))}
    </div>
  );
}

/** One page at true size, scaled for preview. Children get the fitted base font size (pt). */
function Page({ scale, t, children }: { scale: number; t: ThemeTokens; children: (fit: number) => React.ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(11);
  const [over, setOver] = useState(false);
  const [fontsReady, setFontsReady] = useState(0);

  useEffect(() => {
    document.fonts?.ready.then(() => setFontsReady((n) => n + 1));
  }, []);

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    // shrink until it fits (min 7.5pt); the page remounts at full size when the menu changes
    if (el.scrollHeight > el.clientHeight + 1 && fit > 7.5) setFit((f) => Math.round((f - 0.25) * 100) / 100);
    else setOver(el.scrollHeight > el.clientHeight + 1);
  }, [fit, fontsReady]);

  return (
    <div
      className="print-page relative overflow-hidden"
      style={{
        width: PAGE_W, height: PAGE_H, transform: `scale(${scale})`, transformOrigin: "top left",
        background: t.page, color: t.text, fontFamily: t.bodyFont,
      }}
    >
      {t.band && <div style={{ height: 12, background: t.band }} />}
      <div ref={inner} className="h-full overflow-hidden" style={{ padding: 40 }}>
        {children(fit)}
      </div>
      {over && (
        <div className="no-print absolute inset-x-0 bottom-0 bg-red-600 p-2 text-center text-sm font-bold text-white">
          Too much for this page. Switch to more pages or trim descriptions.
        </div>
      )}
    </div>
  );
}
