// Public home page for sendu.menu: what the free tier does, live template mockups and the tiers.
import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader, focusRing } from "@/components/site/SiteChrome";
import { HeroPhone, TemplateStrip } from "@/components/site/TemplateMockups";
import { TIERS } from "@/lib/tiers";
import { THEME_LIST } from "@/lib/themes";

export const metadata: Metadata = {
  title: "sendu.menu: free menu builder for restaurants and bars",
  description: "Build your menu once. Put it online for customers to tap through, and print it from the same data. Free to start.",
};

const BENEFITS = [
  { title: "Build it in an afternoon", body: "Add sections and items, then photos, add-ons and what each dish comes with. Changes stay in a draft until you publish." },
  { title: "Share it on your own website", body: "One simple link to your menu page. Put it on your site as a link, a button or the full menu, styled however you want. Customers tap any item for photos and details." },
  { title: "Print it from the same menu", body: "Change a price once and it's right online and on paper. Print a clean menu any time, no designer needed." },
  { title: `${THEME_LIST.length} templates to start from`, body: "Bars, diners, BBQ, sushi, bakeries and more. Add your logo, change the colors and fonts, and it becomes your own." },
  { title: "Specials that change by day", body: "Set a special for each day of the week and it shows up front on that day, with its own photo and price." },
  { title: "A head start on costs", body: "See estimated supplier prices for common items, from real price lists in your area, until you enter your own." },
];

const STEPS = [
  { n: "1", title: "Create your free account", body: "Pick a template, then add your logo or banner." },
  { n: "2", title: "Add your menu", body: "Sections, items, prices, photos and daily specials. It's saved as you go." },
  { n: "3", title: "Publish and share your link", body: "Put it on your website, Facebook or a QR code, and print it." },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50 text-neutral-900">
      <a href="#main" className={`sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-30 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 ${focusRing}`}>Skip to content</a>
      <SiteHeader />
      <main id="main" className="flex-1">
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 md:grid-cols-[1fr_auto] md:py-20">
          <div>
            <p className="text-sm font-semibold text-pink-600">Free for every restaurant</p>
            <h1 className="mt-3 text-4xl font-bold leading-[1.05] tracking-tight text-balance sm:text-5xl lg:text-6xl">
              Your menu, online and in print. Free.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-neutral-600">
              Build your menu once. Customers tap through it on their phones, and you print it from the same data. Add online ordering when you&apos;re ready.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/builder" className={`rounded-lg bg-neutral-900 px-5 py-3 font-semibold text-white hover:bg-neutral-700 ${focusRing}`}>Build your menu free</Link>
              <Link href="/themes" className={`rounded-lg bg-white px-5 py-3 font-semibold text-neutral-900 ring-1 ring-neutral-300 hover:ring-neutral-500 ${focusRing}`}>See the templates</Link>
            </div>
            <p className="mt-4 text-sm text-neutral-500">No card needed. Your menu stays free.</p>
          </div>
          <div className="justify-self-center">
            <HeroPhone themes={["neon", "diner", "italian", "sushi", "bbq", "coffee"]} />
          </div>
        </section>

        {/* Free tier benefits */}
        <section aria-labelledby="free-h" className="border-y border-neutral-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 id="free-h" className="max-w-2xl text-3xl font-bold tracking-tight">Everything in the free tier</h2>
            <p className="mt-3 max-w-2xl text-neutral-600">No trial, no time limit. These stay free.</p>
            <ul className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {BENEFITS.map((b) => (
                <li key={b.title} className="border-t-2 border-neutral-900 pt-4">
                  <h3 className="font-semibold">{b.title}</h3>
                  <p className="mt-1.5 text-neutral-600">{b.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* How it works */}
        <section aria-labelledby="how-h" className="mx-auto max-w-6xl px-4 py-16">
          <h2 id="how-h" className="text-3xl font-bold tracking-tight">How it works</h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="flex gap-4">
                <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pink-600 font-bold text-white">{s.n}</span>
                <div><h3 className="font-semibold">{s.title}</h3><p className="mt-1 text-neutral-600">{s.body}</p></div>
              </li>
            ))}
          </ol>
        </section>

        {/* Templates */}
        <section aria-labelledby="tpl-h" className="border-y border-neutral-200 bg-neutral-100">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="tpl-h" className="text-3xl font-bold tracking-tight">Start from a template</h2>
                <p className="mt-2 max-w-xl text-neutral-600">Every template works on your menu page and on the printed menu. Here are a few of the {THEME_LIST.length}.</p>
              </div>
              <Link href="/themes" className={`rounded-lg bg-white px-4 py-2 text-sm font-semibold ring-1 ring-neutral-300 hover:ring-neutral-500 ${focusRing}`}>Browse all {THEME_LIST.length} templates</Link>
            </div>
            <div className="mt-8">
              <TemplateStrip themes={["classic", "steakhouse", "chalkboard", "cantina", "dockside", "bakery", "pub", "chinese"]} />
            </div>
          </div>
        </section>

        {/* Tiers teaser */}
        <section aria-labelledby="tiers-h" className="mx-auto max-w-6xl px-4 py-16">
          <h2 id="tiers-h" className="text-3xl font-bold tracking-tight">Start free. Add more when you need it.</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {TIERS.map((t) => (
              <div key={t.id} className={`flex flex-col rounded-2xl bg-white p-6 ring-1 ${t.highlight ? "ring-2 ring-neutral-900" : "ring-neutral-200"}`}>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold">{t.name}</h3>
                  {t.soon && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Coming soon</span>}
                </div>
                <p className="mt-2 flex-1 text-neutral-600">{t.blurb}</p>
                <p className="mt-4 text-2xl font-bold">{t.price}<span className="text-sm font-medium text-neutral-500"> {t.per}</span></p>
              </div>
            ))}
          </div>
          <Link href="/pricing" className={`mt-6 inline-block rounded-md font-semibold text-pink-700 underline underline-offset-4 hover:text-pink-900 ${focusRing}`}>Compare every feature</Link>
        </section>

        {/* Closing CTA */}
        <section className="bg-neutral-900 text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 py-14">
            <div>
              <h2 className="text-3xl font-bold tracking-tight">Put your menu online tonight</h2>
              <p className="mt-2 text-neutral-300">Free to build, free to publish, free to print.</p>
            </div>
            <Link href="/builder" className="rounded-lg bg-white px-5 py-3 font-semibold text-neutral-900 hover:bg-neutral-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Build your menu free</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
