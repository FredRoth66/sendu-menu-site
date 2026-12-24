// Header and footer for the public sendu.menu pages (home, pricing, themes).
import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-neutral-200/70 bg-neutral-50/90 backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:gap-6">
        <Link href="/" className="mr-auto text-lg font-bold tracking-tight">sendu<span className="text-pink-600">.menu</span></Link>
        <Link href="/themes" className="hidden rounded-md px-2 py-1 text-sm font-medium text-neutral-700 hover:text-neutral-950 sm:block">Templates</Link>
        <Link href="/pricing" className="rounded-md px-2 py-1 text-sm font-medium text-neutral-700 hover:text-neutral-950">Pricing</Link>
        <Link href="/builder" className="hidden rounded-md px-2 py-1 text-sm font-medium text-neutral-700 hover:text-neutral-950 sm:block">Sign in</Link>
        <Link href="/builder" className="rounded-lg bg-neutral-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-neutral-700">Try it free</Link>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-neutral-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-8 text-sm text-neutral-500">
        <span className="mr-auto font-semibold text-neutral-800">sendu.menu</span>
        <Link href="/themes" className="hover:text-neutral-900">Templates</Link>
        <Link href="/pricing" className="hover:text-neutral-900">Pricing</Link>
        <Link href="/builder" className="hover:text-neutral-900">Sign in</Link>
        <span>© {new Date().getFullYear()} Sendu Menu</span>
      </div>
    </footer>
  );
}

export const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-600";
