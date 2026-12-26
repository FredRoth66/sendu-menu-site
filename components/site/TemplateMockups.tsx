"use client";

// Live phone/print mockups of the menu templates, using the generic sample menu.
import { useEffect, useState } from "react";
import { MenuView } from "@/components/menu/MenuView";
import { PrintMenu } from "@/components/menu/PrintMenu";
import { menuFontVars } from "@/lib/fonts";
import { sampleFor } from "@/lib/sample-menu";
import { THEMES } from "@/lib/themes";

const withTheme = (theme: string) => { const m = sampleFor(THEMES[theme]?.group); return { ...m, layout: { ...m.layout, theme } }; };

/** A phone that cycles through a few templates (pauses for reduced-motion users and on hover/focus). */
export function HeroPhone({ themes }: { themes: string[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setI((n) => (n + 1) % themes.length), 3500);
    return () => clearInterval(id);
  }, [paused, themes.length]);
  const id = themes[i];
  return (
    <div className={menuFontVars} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div inert className="pointer-events-none h-[560px] w-[290px] overflow-hidden rounded-[2.4rem] border-[10px] border-neutral-900 bg-white shadow-2xl sm:w-[310px]">
        <div className="origin-top-left scale-[0.78]" style={{ width: "128.2%" }}>
          <MenuView model={withTheme(id)} day={3} compact />
        </div>
      </div>
      <div className="mt-4 flex items-center justify-center gap-1.5" role="group" aria-label="Template shown in the phone">
        {themes.map((t, n) => (
          <button key={t} type="button" onClick={() => { setI(n); setPaused(true); }}
            aria-label={`Show the ${THEMES[t]?.label ?? t} template`} aria-pressed={n === i}
            className={`h-2.5 rounded-full transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-600 ${n === i ? "w-6 bg-neutral-900" : "w-2.5 bg-neutral-300 hover:bg-neutral-400"}`} />
        ))}
      </div>
      <p className="mt-2 text-center text-xs text-neutral-500" aria-live="polite">{THEMES[id]?.label} template</p>
    </div>
  );
}

/** A row of template cards, each a small live mockup, with a website / printed toggle. */
export function TemplateStrip({ themes }: { themes: string[] }) {
  const [view, setView] = useState<"web" | "print">("web");
  return (
    <div className={menuFontVars}>
      <div className="mb-5 inline-flex gap-1 rounded-lg bg-white p-1 text-sm shadow-sm ring-1 ring-neutral-200" role="group" aria-label="Mockup type">
        {(["web", "print"] as const).map((v) => (
          <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
            className={`rounded-md px-3 py-1.5 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-600 ${view === v ? "bg-neutral-900 text-white" : "text-neutral-600 hover:text-neutral-900"}`}>
            {v === "web" ? "On the website" : "Printed menu"}
          </button>
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {themes.map((id) => (
          <li key={id}>
            <div inert className="pointer-events-none h-72 overflow-hidden rounded-xl bg-white shadow-md ring-1 ring-neutral-200">
              {view === "web" ? (
                <div className="origin-top-left scale-[0.5]" style={{ width: "200%" }}><MenuView model={withTheme(id)} day={3} compact /></div>
              ) : (
                <div className="p-1"><PrintMenu model={withTheme(id)} scale={0.24} day={3} /></div>
              )}
            </div>
            <p className="mt-2 text-sm font-semibold">{THEMES[id]?.label}</p>
            <p className="text-xs text-neutral-500">{THEMES[id]?.group}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
