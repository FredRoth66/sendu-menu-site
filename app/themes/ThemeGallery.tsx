"use client";

// Public showcase of the theme templates, using a generic sample menu (never a real restaurant's).
// Custom themes are not listed here.
import { useState } from "react";
import Link from "next/link";
import { MenuView } from "@/components/menu/MenuView";
import { PrintMenu } from "@/components/menu/PrintMenu";
import { menuFontVars } from "@/lib/fonts";
import { SAMPLE_MENU } from "@/lib/sample-menu";
import { THEME_LIST, type ThemeId } from "@/lib/themes";

export function ThemeGallery() {
  const [theme, setTheme] = useState<ThemeId>(THEME_LIST[0].id);
  const [view, setView] = useState<"phone" | "print">("phone");
  const model = { ...SAMPLE_MENU, layout: { ...SAMPLE_MENU.layout, theme } };

  return (
    <div className={`${menuFontVars} min-h-screen bg-neutral-100 text-neutral-900`}>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <Link href="/" className="text-lg font-bold">sendu.menu</Link>
        <Link href="/builder" className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white">Build your menu free</Link>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 pb-16 lg:grid-cols-[1fr_minmax(0,460px)]">
        <section>
          <h1 className="text-3xl font-bold">Menu themes</h1>
          <p className="mt-1 text-neutral-600">
            Pick a look, then add your own logo or banner. Every theme works on the website and on the printed menu.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {THEME_LIST.map((t) => (
              <button key={t.id} onClick={() => setTheme(t.id)}
                className={`overflow-hidden rounded-xl text-left shadow-sm ring-1 ring-neutral-200 ${theme === t.id ? "outline outline-4 outline-pink-500" : ""}`}>
                {t.band && <div style={{ height: 8, background: t.band }} />}
                <div className="p-3" style={{ background: t.page, color: t.text }}>
                  <div style={{ fontFamily: t.heading.font, textTransform: t.heading.transform, color: t.accents[0], fontSize: 22, lineHeight: 1.1,
                    textShadow: t.heading.glow ? `0 0 10px ${t.accents[0]}` : undefined }}>{t.label}</div>
                  <div className="mt-1 flex gap-1">{[...t.accents, t.price].map((c, i) => <span key={i} className="h-3 w-6 rounded-full" style={{ background: c }} />)}</div>
                  <div className="mt-1 text-xs" style={{ color: t.muted }}>{t.blurb}</div>
                </div>
              </button>
            ))}
          </div>
          <p className="mt-6 text-sm text-neutral-500">
            Want a look that&apos;s only yours? We design custom themes that no other restaurant can use.
          </p>
        </section>

        <section className="lg:sticky lg:top-4 lg:self-start">
          <div className="mb-2 flex gap-1 rounded-lg bg-white p-1 text-sm shadow-sm">
            {(["phone", "print"] as const).map((v) => (
              <button key={v} onClick={() => setView(v)}
                className={`flex-1 rounded-md px-3 py-1.5 font-semibold ${view === v ? "bg-neutral-900 text-white" : "text-neutral-600"}`}>
                {v === "phone" ? "Website" : "Printed menu"}
              </button>
            ))}
          </div>
          {view === "phone" ? (
            <div className="h-[78vh] overflow-y-auto rounded-[2rem] border-8 border-neutral-900 bg-white shadow-xl">
              <MenuView model={model} day={3} compact />
            </div>
          ) : (
            <div className="h-[78vh] overflow-auto rounded-xl bg-white p-2 shadow-xl">
              <PrintMenu model={model} scale={0.5} day={3} />
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
