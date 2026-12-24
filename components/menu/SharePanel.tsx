"use client";

// "Share your menu": the menu's link, a ready-made button and an embed code to paste into the restaurant's own website.
import { useState } from "react";

const ORIGIN = "https://sendu.menu";

function CopyBox({ label, hint, value, rows = 1 }: { label: string; hint: string; value: string; rows?: number }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* user can select the text */ }
  };
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{label}</span>
        <button type="button" onClick={copy} className="rounded-md bg-neutral-900 px-2.5 py-1 text-xs font-semibold text-white">
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="mt-0.5 text-xs text-neutral-500">{hint}</p>
      <textarea readOnly value={value} rows={rows} onFocus={(e) => e.currentTarget.select()}
        className="mt-1.5 w-full resize-none rounded-lg border border-neutral-200 bg-neutral-50 p-2 font-mono text-xs text-neutral-800" />
    </div>
  );
}

export function SharePanel({ slug, isPublished }: { slug: string; isPublished: boolean }) {
  const url = `${ORIGIN}/${slug}`;
  const button = `<a href="${url}" target="_blank" rel="noopener"\n   style="display:inline-block;padding:12px 22px;border-radius:8px;background:#111;color:#fff;font-weight:700;text-decoration:none">\n  View our menu\n</a>`;
  const embed = `<iframe src="${url}" title="Our menu" loading="lazy"\n  style="width:100%;height:900px;border:0;border-radius:12px"></iframe>`;
  return (
    <div className="space-y-5">
      {!isPublished && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Your menu isn&apos;t live yet. These work as soon as you publish.</p>
      )}
      <CopyBox label="Link" hint="Put it anywhere: your website, Facebook, Google listing, a QR code or a text." value={url} />
      <CopyBox label="Button" hint="Paste into your website's HTML. Change the colors and words to match your site." value={button} rows={6} />
      <CopyBox label="Embed the whole menu" hint="Shows the full menu right on your page. Change the height to fit." value={embed} rows={4} />
      <p className="text-xs text-neutral-500">The link never changes. When you publish updates, every place you shared it shows the new menu.</p>
    </div>
  );
}
