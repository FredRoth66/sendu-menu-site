import { siteConfig } from "@/lib/site-config";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-black px-4 text-center text-white">
      <h1 className="text-4xl font-bold tracking-wide uppercase">
        {siteConfig.name}
      </h1>
      <p className="max-w-md text-white/60">{siteConfig.description}</p>
    </main>
  );
}
