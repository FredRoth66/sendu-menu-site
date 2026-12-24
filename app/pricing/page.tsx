// Public pricing page: the three tiers side by side, then every feature compared.
import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { SiteFooter, SiteHeader, focusRing } from "@/components/site/SiteChrome";
import { EQUIPMENT, FAQ, FEATURE_GROUPS, TIERS, type Cell } from "@/lib/tiers";

export const metadata: Metadata = {
  title: "Pricing: sendu.menu",
  description: "The menu builder, your menu page and printing are free. Add online ordering, payments and delivery when you need them.",
};

function CellView({ v }: { v: Cell }) {
  if (v === true) return <><span aria-hidden className="text-lg font-bold text-emerald-600">✓</span><span className="sr-only">Included</span></>;
  if (v === false) return <><span aria-hidden className="text-neutral-300">—</span><span className="sr-only">Not included</span></>;
  if (v === "soon") return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Coming soon</span>;
  return <span className="font-semibold">{v}</span>;
}

export default function Pricing() {
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50 text-neutral-900">
      <a href="#main" className={`sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-30 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 ${focusRing}`}>Skip to content</a>
      <SiteHeader />
      <main id="main" className="flex-1">
        <section className="mx-auto max-w-6xl px-4 pt-14 pb-8">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Pricing</h1>
          <p className="mt-3 max-w-2xl text-lg text-neutral-600">Your menu is free. Pay only when you want to take orders, payments or deliveries.</p>
        </section>

        {/* Tier cards */}
        <section aria-label="Plans" className="mx-auto grid max-w-6xl gap-4 px-4 md:grid-cols-3">
          {TIERS.map((t) => (
            <div key={t.id} id={t.id} className={`flex flex-col rounded-2xl bg-white p-6 ring-1 ${t.highlight ? "ring-2 ring-neutral-900" : "ring-neutral-200"}`}>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold">{t.name}</h2>
                {t.soon && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Coming soon</span>}
              </div>
              <p className="mt-3 text-3xl font-bold">{t.price}<span className="text-base font-medium text-neutral-500"> {t.per}</span></p>
              <p className="mt-3 flex-1 text-neutral-600">{t.blurb}</p>
              {t.soon ? (
                <span className="mt-6 rounded-lg bg-neutral-100 px-4 py-2.5 text-center font-semibold text-neutral-500">Coming soon</span>
              ) : (
                <Link href={t.cta.href} className={`mt-6 rounded-lg px-4 py-2.5 text-center font-semibold ${t.highlight ? "bg-neutral-900 text-white hover:bg-neutral-700" : "bg-white ring-1 ring-neutral-300 hover:ring-neutral-500"} ${focusRing}`}>{t.cta.label}</Link>
              )}
            </div>
          ))}
        </section>

        {/* Comparison */}
        <section aria-labelledby="compare-h" className="mx-auto max-w-6xl px-4 py-16">
          <h2 id="compare-h" className="text-2xl font-bold tracking-tight">Compare every feature</h2>
          <div className="mt-6 overflow-x-auto rounded-2xl bg-white ring-1 ring-neutral-200">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <caption className="sr-only">Features included in each plan</caption>
              <thead>
                <tr className="border-b border-neutral-200">
                  <th scope="col" className="w-[40%] px-3 py-3 sm:w-[46%] sm:px-5 sm:py-4 font-semibold text-neutral-500">Feature</th>
                  {TIERS.map((t) => <th key={t.id} scope="col" className="w-[20%] px-1.5 sm:w-[18%] py-3 text-center text-sm font-bold sm:px-3 sm:py-4 sm:text-base">{t.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {FEATURE_GROUPS.map((g) => (
                  <Fragment key={g.group}>
                    <tr className="bg-neutral-50">
                      <th scope="colgroup" colSpan={4} className="px-3 py-2.5 text-xs font-bold sm:px-5 uppercase tracking-wider text-neutral-500">{g.group}</th>
                    </tr>
                    {g.rows.map((r) => (
                      <tr key={r.label} className="border-t border-neutral-100">
                        <th scope="row" className="px-3 py-3 font-medium sm:px-5">
                          {r.label}
                          {r.note && <span className="block text-xs font-normal text-neutral-500">{r.note}</span>}
                        </th>
                        {TIERS.map((t) => <td key={t.id} className="px-1.5 py-3 text-center sm:px-3"><CellView v={r.cells[t.id]} /></td>)}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Equipment */}
        <section aria-labelledby="gear-h" className="mx-auto max-w-6xl px-4 pb-16">
          <h2 id="gear-h" className="text-2xl font-bold tracking-tight">Card readers</h2>
          <p className="mt-2 max-w-2xl text-neutral-600">
            Use your own tablets and phones for staff. For card payments at the counter, pick a Stripe reader. Readers are bought separately,
            priced by Stripe, and shipped straight to your restaurant, already set up to work with sendu.menu.
          </p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {EQUIPMENT.map((e) => (
              <li key={e.name} className="rounded-2xl bg-white p-5 ring-1 ring-neutral-200">
                <h3 className="font-semibold">{e.name}</h3>
                <p className="mt-1.5 text-sm text-neutral-600">{e.use}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* FAQ */}
        <section aria-labelledby="faq-h" className="border-t border-neutral-200 bg-white">
          <div className="mx-auto max-w-3xl px-4 py-16">
            <h2 id="faq-h" className="text-2xl font-bold tracking-tight">Questions</h2>
            <div className="mt-6 divide-y divide-neutral-200">
              {FAQ.map((f) => (
                <details key={f.q} className="group py-4">
                  <summary className={`cursor-pointer list-none rounded-md font-semibold marker:hidden ${focusRing}`}>
                    <span className="flex items-center justify-between gap-4">{f.q}<span aria-hidden className="text-neutral-400 transition group-open:rotate-45">+</span></span>
                  </summary>
                  <p className="mt-2 text-neutral-600">{f.a}</p>
                </details>
              ))}
            </div>
            <div className="mt-10">
              <Link href="/builder" className={`inline-block rounded-lg bg-neutral-900 px-5 py-3 font-semibold text-white hover:bg-neutral-700 ${focusRing}`}>Build your menu free</Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
