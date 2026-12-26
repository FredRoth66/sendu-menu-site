"use client";

// The customer-facing menu (view only). Used by the public page and the builder's live preview.
// Layout: banner (hero sign that swaps with the day's special, or the owner's logo, or a default
// "Menu" sign) → today's special → filter chips → sections. Every item lives in exactly one section;
// the chips (Steak, Chicken, Fish…) filter across sections instead of listing items twice.
import { useEffect, useMemo, useRef, useState } from "react";
import { menuFontVars } from "@/lib/fonts";
import type { HeroInfo } from "@/lib/hero-info";
import { HeroChalkboard, HeroClock } from "./HeroTiles";
import { cardStyle, headingStyle, itemNameStyle, lightness, themeFor, type ThemeTokens } from "@/lib/themes";
import { currentMenu, scheduleLabel, withMenu, type MenuDef } from "@/lib/menus";
import {
  DAY_NAMES, DEFAULT_FILTERS, heroFor, specialsFor, todayIn,
  type MenuViewModel, type ViewItem,
} from "@/lib/menu-view";

export function MenuView({ model: fullModel, day: dayProp, compact = false, heroInfo, onSelect, itemNote, footerSpace = false, menuId }: {
  model: MenuViewModel; day?: number; compact?: boolean;
  /** Show this menu (builder preview). Otherwise: ?menu= in the link, else whichever menu is on now. */
  menuId?: string;
  /** live clock / closing time / chalkboard shown beside the hero sign (when the restaurant has a source for them) */
  heroInfo?: HeroInfo | null;
  /** Ordering mode: tapping an item hands it to the ordering sheet instead of the view-only detail. */
  onSelect?: (itemId: string) => void;
  /** Short status under an item, e.g. "Sold out" (ordering mode). */
  itemNote?: (itemId: string) => string | null;
  /** Leave room at the bottom for a cart bar. */
  footerSpace?: boolean;
}) {
  // several menus: pick one, and show only its sections
  const menus = useMemo(() => fullModel.layout.menus ?? [], [fullModel.layout.menus]);
  const [picked, setPicked] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  useEffect(() => {
    if (menuId || !menus.length) return;
    const want = new URLSearchParams(window.location.search).get("menu");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the link once on arrival
    if (want && menus.some((m) => m.id === want)) setPicked(want);
  }, [menuId, menus]);
  const active = menus.find((m) => m.id === (menuId ?? picked)) ?? currentMenu(menus, fullModel.restaurant.timezone, now);
  const model = useMemo(() => withMenu(fullModel, active), [fullModel, active]);
  const everyday = !active || !active.schedule; // daily specials belong on the everyday menu
  const pickMenu = (id: string) => {
    setPicked(id);
    try { const u = new URL(window.location.href); u.searchParams.set("menu", id); window.history.replaceState(null, "", u); } catch { /* preview */ }
  };
  const day = dayProp ?? todayIn(model.restaurant.timezone);
  const t = themeFor(model.layout.theme, model.restaurant.slug, model.layout.custom);
  const stack = t.layout === "stack";
  const hero = heroFor(model.layout, day);
  const todays = everyday ? specialsFor(model, day).filter((s) => s.days) : [];
  const filters = (model.layout.filters ?? DEFAULT_FILTERS).filter((f) =>
    model.sections.some((s) => s.items.some((i) => i.tags.includes(f))),
  );
  const [filter, setFilter] = useState<string | null>(null);
  // tapping an item opens its detail sheet (view only: no options to pick, no cart)
  const [open, setOpenState] = useState<{ it: ViewItem; notes: { name: string; choices: string }[] } | null>(null);
  // one menu for both: view-only opens the detail sheet, ordering opens the order sheet (same theme)
  const setOpen = (o: { it: ViewItem; notes: { name: string; choices: string }[] } | null) =>
    o && onSelect ? onSelect(o.it.id) : setOpenState(o);

  const sections = useMemo(
    () =>
      model.sections
        .map((s) => ({ ...s, items: filter ? s.items.filter((i) => i.tags.includes(filter)) : s.items }))
        .filter((s) => s.items.length > 0),
    [model.sections, filter],
  );

  const pad = compact ? "px-4" : "px-4 sm:px-8";

  return (
    <div className={`${menuFontVars} min-h-full`} style={{ background: t.page, color: t.text, fontFamily: t.bodyFont }}>
      {t.band && <div style={{ height: 14, background: t.band }} />}

      {/* banner: hero sign → owner logo → default sign */}
      {hero && (t.heroBackdrop || heroInfo) ? (
        // website-style banner: the sign on a full-width backdrop, with the clock and chalkboard either side
        <header className="relative overflow-hidden" style={{ background: t.heroBackdrop ?? "#0a0909" }}>
          <div className={`relative mx-auto flex items-center ${heroInfo ? "max-w-6xl px-1 sm:px-4" : "max-w-xl"}`}>
            {heroInfo && <div className="w-[27%] shrink-0 self-stretch">{heroInfo.clock && <HeroClock info={heroInfo} />}</div>}
            <div className={heroInfo ? "w-[46%] shrink-0" : "w-full"}>
              {/* eslint-disable-next-line @next/next/no-img-element -- tenant-supplied URL */}
              <img src={hero} alt={model.restaurant.name} className="block h-auto w-full"
                style={{ maskImage: SIGN_FADE, WebkitMaskImage: SIGN_FADE }} />
            </div>
            {heroInfo && <div className="w-[27%] shrink-0 self-stretch">{heroInfo.chalkboard && <HeroChalkboard info={heroInfo} />}</div>}
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-b from-transparent to-black/80" />
        </header>
      ) : hero ? (
        <header className="relative overflow-hidden">
          <div className="absolute inset-0 scale-110 bg-cover bg-center opacity-60 blur-2xl" style={{ backgroundImage: `url(${hero})` }} />
          <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/70" />
          {/* eslint-disable-next-line @next/next/no-img-element -- tenant-supplied URL, any host */}
          <img src={hero} alt={model.restaurant.name} className="relative mx-auto block max-h-[46vh] w-auto max-w-full object-contain sm:max-h-[420px]" />
        </header>
      ) : model.layout.logo ? (
        <header className={`${pad} pt-8 pb-2 text-center`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- tenant-supplied URL */}
          <img src={model.layout.logo} alt={model.restaurant.name} className="mx-auto max-h-40 w-auto max-w-[80%] object-contain" />
        </header>
      ) : (
        <DefaultSign t={t} />
      )}

      <div className={`mx-auto max-w-5xl ${pad} ${footerSpace ? "pb-32" : "pb-16"}`}>
        {(model.layout.tagline || model.restaurant.tagline) && (
          <p className="py-4 text-center" style={{ color: t.muted }}>{model.layout.tagline || model.restaurant.tagline}</p>
        )}

        {menus.length > 1 && (
          <MenuNav menus={menus} active={active?.id ?? null} t={t} style={model.layout.menuNav ?? "tabs"} compact={compact}
            model={fullModel} onPick={pickMenu} />
        )}

        {/* today's special: a big photo ad when the special has a picture */}
        {todays.filter((s) => s.image).map((s) => (
          <SpecialAd key={s.id} it={s} day={day} t={t} onOpen={() => setOpen({ it: s, notes: [] })} />
        ))}
        {todays.filter((s) => !s.image).length > 0 && (
          <section className="mb-8 text-center" style={cardStyle(t, 1)}>
            <p className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: t.accents[1] }}>
              ★ {DAY_NAMES[day]}&apos;s special ★
            </p>
            {todays.filter((s) => !s.image).map((s) => (
              <button key={s.id} type="button" onClick={() => setOpen({ it: s, notes: [] })} className="mt-2 block w-full text-center">
                <h2 style={{ ...headingStyle(t, 0, 0.9), color: t.text }}>{s.name}</h2>
                {s.description && <p style={{ color: t.muted }}>{s.description}</p>}
                {s.price && <p className="mt-1 text-2xl font-bold" style={{ color: t.price }}>{s.price}</p>}
              </button>
            ))}
          </section>
        )}

        {/* filter chips */}
        {filters.length > 0 && (
          <nav className={`sticky top-0 z-10 -mx-1 mb-6 flex gap-2 overflow-x-auto px-1 py-2 backdrop-blur ${t.center ? "sm:justify-center" : ""}`} aria-label="Filter the menu">
            {[null, ...filters].map((f) => {
              const on = filter === f;
              return (
                <button
                  key={f ?? "all"} onClick={() => setFilter(f)}
                  className="whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold capitalize shadow-sm"
                  style={{ background: on ? t.chip.on : t.chip.off, color: on ? t.chip.onText : t.chip.offText }}
                >
                  {f ?? "Everything"}
                </button>
              );
            })}
          </nav>
        )}

        {/* sections */}
        <RevealRoot on={!!t.reveal && !compact} watch={`${filter ?? ""}|${sections.length}|${model.layout.theme}`}
          className={stack ? "@container space-y-12" : compact ? "space-y-6" : "gap-6 md:columns-2 [&>section]:mb-6 [&>section]:break-inside-avoid"}>
          {sections.map((s, i) => (
            <section key={s.id} style={cardStyle(t, i)}>
              <h2 data-reveal style={headingStyle(t, i)}>{s.name}</h2>
              {s.description && <p data-reveal className="mt-1 text-sm" style={{ color: t.muted, textAlign: t.center ? "center" : undefined }}>{s.description}</p>}
              <ul className={stack ? "mt-8 grid gap-x-10 gap-y-7 @lg:grid-cols-2 @3xl:grid-cols-3" : "mt-4 space-y-4"}>
                {s.items.map((it, n) => (
                  <Item key={it.id} it={it} t={t} delay={stack ? (n % 3) * 120 : 0} note={itemNote?.(it.id) ?? null} onOpen={() => setOpen({ it, notes: s.notes })} />
                ))}
              </ul>
              {s.notes.map((n) => (
                <p key={n.name} className="mt-3 text-sm" style={{ color: t.muted }}>
                  <span className="font-semibold" style={{ color: t.accents[(i + 1) % 2] }}>{n.name}:</span> {n.choices}
                </p>
              ))}
            </section>
          ))}
        </RevealRoot>

        {/* weekly specials list */}
        {everyday && model.specials.some((s) => s.days) && !filter && (
          <section className="mt-8" style={cardStyle(t, 1)}>
            <h2 style={headingStyle(t, 0, 0.8)}>Weekly specials</h2>
            <ul className="mt-3 grid gap-1 sm:grid-cols-2">
              {model.specials
                .filter((s) => s.days)
                .sort((a, b) => (a.days![0] || 7) - (b.days![0] || 7))
                .map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => setOpen({ it: s, notes: [] })}
                      className={`flex w-full gap-3 text-left ${s.days!.includes(day) ? "font-semibold" : ""}`}>
                      <span className="w-24 shrink-0 font-semibold uppercase" style={{ color: t.accents[0] }}>{DAY_NAMES[s.days![0]]}</span>
                      <span>{s.name}{s.price ? ` · ${s.price}` : ""}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        )}

        <footer className="mt-10 text-center text-sm" style={{ color: t.muted }}>
          {model.layout.notice && <p className="mx-auto mb-6 max-w-2xl whitespace-pre-line text-xs leading-relaxed">{model.layout.notice}</p>}
          {model.restaurant.name && <div className="mb-1 font-semibold" style={{ color: t.text }}>{model.restaurant.name}</div>}
          {[model.restaurant.address?.street, model.restaurant.address?.city, model.restaurant.address?.state].filter(Boolean).join(", ")}
          {model.restaurant.phone ? ` · ${model.restaurant.phone}` : ""}
          <div className="mt-2 text-xs opacity-70">Menu by sendu.menu</div>
        </footer>
      </div>

      {open && <ItemDetail it={open.it} notes={open.notes} t={t} onClose={() => setOpenState(null)} />}
    </div>
  );
}

/** Our default banner, used until the owner uploads a logo or banner: just "Menu" in the theme's lettering. */
export function DefaultSign({ t, print = false }: { t: ThemeTokens; print?: boolean }) {
  return (
    <header className={`text-center ${print ? "mb-4" : "px-4 pt-10 pb-4"}`}>
      <h1 style={{ ...headingStyle(t, 0, print ? 2 : 2.4), color: t.accents[0], textShadow: t.heading.glow ? `0 0 18px ${t.accents[0]}` : undefined }}>
        Menu
      </h1>
      <div className="mx-auto mt-2 h-1 w-24 rounded-full" style={{ background: t.band ?? t.accents[1] }} />
    </header>
  );
}

function Item({ it, t, onOpen, delay = 0, note = null }: { it: ViewItem; t: ThemeTokens; onOpen: () => void; delay?: number; note?: string | null }) {
  const leader = t.leader !== false;
  return (
    <li data-reveal style={delay ? { transitionDelay: `${delay}ms` } : undefined}>
     <button type="button" onClick={onOpen} className="flex w-full gap-3 rounded-lg text-left transition hover:opacity-80" aria-label={`${it.name} details`}>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="font-semibold" style={itemNameStyle(t)}>{it.name}</span>
          {it.price && (
            <>
              <span className={leader ? "mb-1 flex-1 border-b border-dotted" : "flex-1"} style={leader ? { borderColor: `${t.muted}88` } : undefined} />
              <span className="whitespace-nowrap font-semibold" style={{ color: t.price }}>{it.price}</span>
            </>
          )}
        </div>
        {it.variants.length > 0 && (
          <div className="text-sm" style={{ color: t.price }}>{it.variants.map((v) => `${v.name} ${v.price}`).join(" · ")}</div>
        )}
        {it.description ? (
          <p className="text-sm" style={{ color: t.muted }}>{it.description}</p>
        ) : it.comesWith.length > 0 ? (
          <p className="text-sm" style={{ color: t.muted }}>{it.comesWith.join(", ")}</p>
        ) : null}
        {it.addOns && <p className="text-xs" style={{ color: t.accents[1] }}>{it.addOns}</p>}
        {note && <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide" style={{ color: t.accents[1] }}>{note}</p>}
        {it.options.map((o) => (
          <p key={o.name} className="text-xs" style={{ color: t.muted }}>
            <span className="font-semibold" style={{ color: t.accents[1] }}>{o.name}:</span> {o.choices}
          </p>
        ))}
      </div>
      {it.image && (
        // eslint-disable-next-line @next/next/no-img-element -- tenant photo
        <img src={it.image} alt={it.name} className="h-20 w-20 shrink-0 rounded-xl object-cover" loading="lazy" />
      )}
     </button>
    </li>
  );
}

/** Full view of one item: every photo, the whole description, what it comes with. Read only. */
function ItemDetail({ it, notes, t, onClose }: {
  it: ViewItem; notes: { name: string; choices: string }[]; t: ThemeTokens; onClose: () => void;
}) {
  const [photo, setPhoto] = useState(0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const sheetBg = t.page;
  const options = [...it.options, ...notes];
  const label = (s: string) => (
    <h3 className="mt-5 text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: t.accents[1] }}>{s}</h3>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-6" onClick={onClose}
         role="dialog" aria-modal="true" aria-label={it.name}>
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl shadow-2xl sm:rounded-3xl"
           style={{ background: sheetBg, color: t.text }} onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} aria-label="Close"
                className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-black/50 text-lg text-white">✕</button>

        {it.images.length > 0 ? (
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element -- tenant photo */}
            <img src={it.images[photo]} alt={it.name} className="aspect-[4/3] w-full object-cover" />
            {it.images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto px-4 pt-3">
                {it.images.map((src, n) => (
                  <button key={src} type="button" onClick={() => setPhoto(n)} aria-label={`Photo ${n + 1}`}
                          className="shrink-0 overflow-hidden rounded-lg"
                          style={{ outline: n === photo ? `3px solid ${t.accents[0]}` : "none", outlineOffset: 1 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- tenant photo */}
                    <img src={src} alt="" className="h-14 w-14 object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="h-3" style={{ background: t.band ?? t.accents[0] }} />
        )}

        <div className="px-5 pb-8 pt-4">
          <div className="flex items-start gap-3 pr-8">
            <h2 className="flex-1" style={{ ...headingStyle(t, 0, 0.85), color: t.dark ? t.text : t.accents[0], textShadow: undefined }}>{it.name}</h2>
            {it.price && <span className="pt-1 text-xl font-bold" style={{ color: t.price }}>{it.price}</span>}
          </div>
          {it.days && (
            <p className="mt-1 text-sm font-semibold" style={{ color: t.accents[1] }}>
              {it.days.map((d) => DAY_NAMES[d]).join(", ")} special
            </p>
          )}
          {it.variants.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {it.variants.map((v) => (
                <li key={v.name} className="rounded-full px-3 py-1 text-sm font-semibold" style={{ background: t.chip.off, color: t.chip.offText, border: `1px solid ${t.muted}44` }}>
                  {v.name} · {v.price}
                </li>
              ))}
            </ul>
          )}
          {it.description && <p className="mt-3 whitespace-pre-line leading-relaxed" style={{ color: t.muted }}>{it.description}</p>}

          {it.comesWith.length > 0 && (<>{label("Comes with")}<p className="mt-1">{it.comesWith.join(", ")}</p></>)}
          {it.addOns && (<>{label("Extras")}<p className="mt-1">{it.addOns}</p></>)}
          {options.map((o) => (
            <div key={o.name}>{label(o.name)}<p className="mt-1">{o.choices}</p></div>
          ))}
          {it.allergens.length > 0 && (
            <>{label("Contains")}<p className="mt-1 capitalize">{it.allergens.join(", ")}</p></>
          )}
          {it.tags.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {it.tags.map((tg) => (
                <span key={tg} className="rounded-full px-3 py-0.5 text-xs font-semibold capitalize" style={{ background: t.chip.on, color: t.chip.onText }}>{tg}</span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// soft edges so the sign's own wood blends into the banner backdrop
const SIGN_FADE = "radial-gradient(ellipse 52% 56% at 50% 48%, #000 62%, transparent 100%)";

/** Today's special as an ad: the plated photo full width, name and description over it, the price in a badge. */
function SpecialAd({ it, day, t, onOpen }: { it: ViewItem; day: number; t: ThemeTokens; onOpen: () => void }) {
  const frame = { ...cardStyle(t, 1), padding: 0, overflow: "hidden" as const, background: "#000" };
  const priceInk = /^#[0-9a-f]{6}$/i.test(t.price) && lightness(t.price) > 0.6 ? "#111" : "#fff";
  return (
    <button type="button" onClick={onOpen} className="relative mb-8 block w-full text-left" style={frame} aria-label={`${it.name}, today's special`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- tenant photo */}
      <img src={it.image} alt={it.name} className="block aspect-[4/3] w-full object-cover sm:aspect-[16/8]" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/10" />
      <div className="absolute left-4 top-4 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.25em] shadow-lg sm:text-xs"
           style={{ background: t.chip.on, color: t.chip.onText, boxShadow: t.heading.glow ? `0 0 16px ${t.chip.on}` : undefined }}>
        ★ {DAY_NAMES[day]}&apos;s special
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-end gap-4 p-4 sm:p-6">
        <div className="min-w-0 flex-1 text-[12px] sm:text-[16px]">
          <h2 style={{ ...headingStyle(t, 0, 1.15), color: "#fff", textShadow: t.heading.glow ? `0 0 14px ${t.accents[0]}, 0 0 2px ${t.accents[0]}` : "0 2px 8px rgba(0,0,0,.6)" }}>
            {it.name}
          </h2>
          {it.description && <p className="mt-1 max-w-xl text-[13px] text-white/85 sm:text-base">{it.description}</p>}
        </div>
        {it.price && (
          <div className="grid min-h-16 min-w-16 shrink-0 -rotate-6 place-items-center rounded-full px-3 text-center text-lg font-black leading-none sm:min-h-24 sm:min-w-24 sm:px-4 sm:text-3xl"
               style={{ background: t.price, color: priceInk, boxShadow: t.heading.glow ? `0 0 22px ${t.price}` : "0 6px 18px rgba(0,0,0,.45)" }}>
            {it.price}
          </div>
        )}
      </div>
    </button>
  );
}

/**
 * Wraps the menu sections. When `on`, every [data-reveal] element inside fades up as it scrolls into view.
 * Content stays visible if scripts don't run, for reduced-motion users, and in print (see globals.css).
 */
function RevealRoot({ on, watch, className, children }: { on: boolean; watch: string; className: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!on || !root || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // re-scan when the filter or theme changes, so newly shown items get revealed too
    const els = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]:not([data-shown])"));
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.setAttribute("data-shown", ""); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
    // anything already on screen shows at once; the rest waits for its turn
    els.forEach((el) => io.observe(el));
    root.setAttribute("data-reveal-root", ""); // only now are items hidden, so no-JS visitors still see everything
    return () => { io.disconnect(); root.removeAttribute("data-reveal-root"); };
  }, [on, watch]);
  return <div ref={ref} className={className}>{children}</div>;
}

/** Switch between menus: a row of tabs, or photo tiles (good when there are many menus). */
function MenuNav({ menus, active, t, style, compact, model, onPick }: {
  menus: MenuDef[]; active: string | null; t: ThemeTokens; style: "tabs" | "tiles"; compact: boolean;
  model: MenuViewModel; onPick: (id: string) => void;
}) {
  const photo = (m: MenuDef) =>
    m.image ?? model.sections.filter((s) => m.sections.includes(s.id)).flatMap((s) => s.items).find((i) => i.image)?.image;
  if (style === "tiles") {
    return (
      <nav aria-label="Menus" className={`mb-8 grid gap-3 ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"}`}>
        {menus.map((m) => {
          const on = m.id === active, img = photo(m);
          return (
            <button key={m.id} type="button" onClick={() => onPick(m.id)} aria-pressed={on}
              className="relative flex aspect-[4/3] items-end overflow-hidden text-left"
              style={{ borderRadius: Math.max(t.card.radius, 6), outline: on ? `3px solid ${t.chip.on}` : `1px solid ${t.muted}44`, outlineOffset: on ? 2 : 0,
                       background: img ? "#000" : t.chip.off }}>
              {img && (
                // eslint-disable-next-line @next/next/no-img-element -- tenant photo
                <img src={img} alt="" className={`absolute inset-0 h-full w-full object-cover ${on ? "opacity-80" : "opacity-60"}`} />
              )}
              <span className="relative w-full p-3" style={{ background: img ? "linear-gradient(transparent, rgba(0,0,0,.75))" : undefined }}>
                <span className="block" style={{ ...headingStyle(t, 0, 0.6), textAlign: undefined, color: img ? "#fff" : t.text, textShadow: img ? "0 1px 6px rgba(0,0,0,.6)" : undefined }}>{m.name}</span>
                {(m.note || m.schedule) && <span className="block text-xs" style={{ color: img ? "rgba(255,255,255,.85)" : t.muted }}>{m.note || scheduleLabel(m.schedule)}</span>}
              </span>
            </button>
          );
        })}
      </nav>
    );
  }
  const current = menus.find((m) => m.id === active);
  return (
    <nav aria-label="Menus" className="mb-6">
      <div className={`flex gap-1 overflow-x-auto border-b ${t.center ? "sm:justify-center" : ""}`} style={{ borderColor: `${t.muted}44` }} role="tablist">
        {menus.map((m) => {
          const on = m.id === active;
          return (
            <button key={m.id} type="button" role="tab" aria-selected={on} onClick={() => onPick(m.id)}
              className="-mb-px shrink-0 whitespace-nowrap px-4 py-2.5 text-sm font-semibold"
              style={{ color: on ? t.text : t.muted, borderBottom: `3px solid ${on ? t.chip.on : "transparent"}`,
                       fontFamily: t.items?.font, textTransform: t.items?.upper ? "uppercase" : undefined, letterSpacing: t.items?.upper ? "0.1em" : undefined }}>
              {m.name}
            </button>
          );
        })}
      </div>
      {current && (current.note || current.schedule) && (
        <p className={`mt-2 text-xs ${t.center ? "text-center" : ""}`} style={{ color: t.muted }}>{current.note || scheduleLabel(current.schedule)}</p>
      )}
    </nav>
  );
}
