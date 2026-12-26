"use client";

// The item page when ordering is on: the same themed sheet as the view-only menu (photos, full
// description, what it comes with), plus the choices, quantity and an Add button. Laid out the way
// the best ordering screens do it: plain rows, every group labeled Required or Optional, and a
// button that says what's still missing. The server re-prices and re-validates at /quote and
// /orders, so this only has to guide the diner.
import { useEffect, useMemo, useRef, useState } from "react";
import type { MenuItem } from "@/types/menu";
import { headingStyle, THEMES, type ThemeTokens } from "@/lib/themes";
import { themeVars } from "@/lib/theme-vars";
import type { CartEntry } from "./OrderingApp";

const MAX_NOTE = 500;

export function ItemModal({
  item, t = THEMES.classic, onClose, onAdd, staff = false,
}: {
  /** the restaurant's menu theme (staff tablets leave it out and get the plain look) */
  item: MenuItem; t?: ThemeTokens; onClose: () => void; onAdd: (entry: CartEntry) => void;
  /** staff tablet: items that are off for online ordering can still be rung up */
  staff?: boolean;
}) {
  const [variantId, setVariantId] = useState<string | null>(
    item.variants.find((v) => v.default)?.id ?? item.variants[0]?.id ?? null,
  );
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>(() => {
    const initial: Record<string, string[]> = {};
    for (const group of item.modifier_groups) initial[group.id] = group.options.filter((o) => o.default).map((o) => o.id);
    return initial;
  });
  const [quantity, setQuantity] = useState(1);
  const [instructions, setInstructions] = useState("");
  const [photo, setPhoto] = useState(0);
  const [flash, setFlash] = useState<string | null>(null);
  const groupRefs = useRef<Record<string, HTMLFieldSetElement | null>>({});
  const added = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const selectedVariant = item.variants.find((v) => v.id === variantId) ?? null;
  const images = [...item.images].sort((a, b) => Number(b.primary) - Number(a.primary));
  const marketUnpriced = item.price_unit === "market" && item.price_cents === null && item.variants.length === 0;
  const unavailable = marketUnpriced ? "Market price · ask your server" : !(staff ? item.staff_orderable ?? item.orderable : item.orderable) ? "Order this one from your server"
    : !item.available_now ? "Not available right now" : !item.in_stock ? "Sold out" : null;

  function toggleOption(groupId: string, optionId: string, max: number | null) {
    setSelectedOptions((prev) => {
      const current = prev[groupId] ?? [];
      if (current.includes(optionId)) return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
      if (max === 1) return { ...prev, [groupId]: [optionId] };
      if (max !== null && current.length >= max) return prev; // at the cap
      return { ...prev, [groupId]: [...current, optionId] };
    });
  }

  const unmetGroups = item.modifier_groups.filter((g) => (selectedOptions[g.id]?.length ?? 0) < g.min);
  const missing = unmetGroups.reduce((n, g) => n + g.min - (selectedOptions[g.id]?.length ?? 0), 0);

  const unitPriceCents = useMemo(() => {
    const base = selectedVariant?.price_cents ?? item.price_cents ?? 0;
    return base + item.modifier_groups.reduce((sum, group) => {
      const chosen = selectedOptions[group.id] ?? [];
      return sum + group.options.filter((o) => chosen.includes(o.id)).reduce((s, o) => s + o.price_delta_cents, 0);
    }, 0);
  }, [item, selectedVariant, selectedOptions]);
  const total = `$${((unitPriceCents * quantity) / 100).toFixed(2)}`;

  function handleAdd() {
    if (unavailable) return;
    if (unmetGroups.length > 0) {
      // jump to the first group that still needs a choice, and highlight it
      const g = unmetGroups[0];
      groupRefs.current[g.id]?.scrollIntoView({ behavior: "smooth", block: "center" });
      setFlash(g.id);
      setTimeout(() => setFlash(null), 1200);
      return;
    }
    const optionIds = Object.values(selectedOptions).flat();
    const optionLabels = item.modifier_groups.flatMap((group) =>
      group.options.filter((o) => (selectedOptions[group.id] ?? []).includes(o.id)).map((o) => o.name),
    );
    onAdd({
      key: `${item.id}-${variantId ?? "novariant"}-${optionIds.join(",")}-${(added.current += 1)}-${instructions.length}-${quantity}`,
      itemId: item.id, itemName: item.name, itemImage: images[0]?.url,
      variantId, variantName: selectedVariant?.name ?? null,
      quantity, optionIds, optionLabels,
      instructions: instructions.trim() || undefined,
      estimatedUnitCents: unitPriceCents,
    });
  }

  const groupHead = (title: string, required: boolean, rule: string, id?: string) => (
    <div className={`-mx-2 mb-1 rounded-lg px-2 py-1 transition ${flash && flash === id ? "bg-[var(--sf2)] ring-2 ring-[var(--ac)]" : ""}`}>
      <h3 className="text-base font-bold">{title}</h3>
      <p className="text-xs">
        {required
          ? <span className="font-semibold" style={{ color: t.accents[1] }}>⚠ Required</span>
          : <span className="text-[var(--mu)]">(Optional)</span>}
        <span className="text-[var(--mu)]"> • {rule}</span>
      </p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-6" onClick={onClose}
         role="dialog" aria-modal="true" aria-label={item.name}>
      <div className="flex max-h-[94vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl shadow-2xl sm:rounded-3xl"
           style={{ ...themeVars(t), background: "var(--sf)", color: "var(--tx)", fontFamily: t.bodyFont }}
           onClick={(e) => e.stopPropagation()}>
        {/* pinned header: the item stays named while you scroll its options */}
        <div className="flex items-center gap-3 border-b border-[var(--ln)] px-4 py-3">
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full bg-[var(--sf2)] text-base">✕</button>
          <p className="min-w-0 flex-1 truncate font-bold">{item.name}</p>
        </div>

        <div className="flex-1 overflow-y-auto">
          {images.length > 0 && (
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element -- tenant photo */}
              <img src={images[photo].url} alt={images[photo].alt || item.name} className="aspect-[4/3] w-full object-cover" />
              {images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto px-4 pt-3">
                  {images.map((im, n) => (
                    <button key={im.url} type="button" onClick={() => setPhoto(n)} aria-label={`Photo ${n + 1}`}
                            className="shrink-0 overflow-hidden rounded-lg"
                            style={{ outline: n === photo ? `3px solid ${t.accents[0]}` : "none", outlineOffset: 1 }}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- tenant photo */}
                      <img src={im.url} alt="" className="h-14 w-14 object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="px-5 pb-6 pt-4">
            <div className="flex items-start gap-3">
              <h2 className="flex-1" style={{ ...headingStyle(t, 0, 0.85), textAlign: undefined, color: t.dark ? t.text : t.accents[0], textShadow: undefined }}>{item.name}</h2>
              {(item.price_display || marketUnpriced) && (
                <span className="pt-1 text-xl font-bold" style={{ color: t.price }}>
                  {marketUnpriced ? "Market Price" : item.price_unit === "market" ? `${item.price_display?.replace(/\s*market$/i, "")} today` : item.price_display}
                </span>
              )}
            </div>
            {item.description && <p className="mt-2 whitespace-pre-line leading-relaxed text-[var(--mu)]">{item.description}</p>}
            {unavailable && <p className="mt-3 rounded-lg bg-[var(--sf2)] px-3 py-2 text-sm font-semibold">{unavailable}</p>}

            {item.variants.length > 1 && (
              <fieldset className="mt-6">
                {groupHead("Size", true, "Select 1")}
                {item.variants.map((v) => (
                  <label key={v.id} className="flex cursor-pointer items-center gap-3 border-b border-[var(--ln)] py-3">
                    <input type="radio" name="variant" checked={variantId === v.id} onChange={() => setVariantId(v.id)}
                           className="h-5 w-5" style={{ accentColor: t.chip.on }} />
                    <span className="flex-1">{v.name}</span>
                    <span className="text-sm text-[var(--mu)]">{v.price_display}</span>
                  </label>
                ))}
              </fieldset>
            )}

            {item.modifier_groups.map((group) => {
              const chosen = selectedOptions[group.id] ?? [];
              if (group.kind === "removal") {
                // "Comes with": everything is checked; unchecking picks the "No …" option behind it
                return (
                  <fieldset key={group.id} className="mt-6">
                    {groupHead("Comes with", false, "Uncheck anything you don't want")}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {group.options.map((o) => {
                        const kept = !chosen.includes(o.id);
                        return (
                          <label key={o.id}
                            className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${kept ? "border-[var(--ac)] bg-[var(--ac)] text-[var(--act)]" : "border-[var(--ln)] text-[var(--mu)] line-through"}`}>
                            <input type="checkbox" className="sr-only" checked={kept} onChange={() => toggleOption(group.id, o.id, null)} />
                            {kept ? "✓" : "✕"} {o.name.replace(/^(no|hold)\s+/i, "")}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              }
              const single = group.max === 1;
              const rule = group.min > 0
                ? `Select ${group.min}${group.max && group.max !== group.min ? ` to ${group.max}` : ""}`
                : group.max ? `Choose up to ${group.max}` : "Choose any";
              return (
                <fieldset key={group.id} ref={(el) => { groupRefs.current[group.id] = el; }} className="mt-6 scroll-mt-4">
                  {groupHead(group.kind === "addon" ? "Add extras" : group.name, group.min > 0, rule, group.id)}
                  {group.options.map((o) => (
                    <label key={o.id} className="flex cursor-pointer items-center gap-3 border-b border-[var(--ln)] py-3">
                      <input type={single ? "radio" : "checkbox"} name={single ? `group-${group.id}` : undefined}
                             checked={chosen.includes(o.id)} onChange={() => toggleOption(group.id, o.id, group.max)}
                             className="h-5 w-5 shrink-0" style={{ accentColor: t.chip.on }} />
                      <span className="flex-1">
                        <span className="block">{o.name}</span>
                        {o.price_delta_cents !== 0 && <span className="block text-xs text-[var(--mu)]">{o.price_display}</span>}
                      </span>
                    </label>
                  ))}
                </fieldset>
              );
            })}

            {item.allergens.length > 0 && (
              <p className="mt-5 text-sm text-[var(--mu)]"><span className="font-semibold text-[var(--tx)]">Contains:</span> {item.allergens.join(", ")}</p>
            )}

            <div className="mt-6">
              <div className="flex items-baseline justify-between">
                <label htmlFor="instructions" className="text-base font-bold">Special instructions</label>
                <span className="text-xs text-[var(--mu)]">(Optional)</span>
              </div>
              <textarea id="instructions" value={instructions} maxLength={MAX_NOTE}
                onChange={(e) => setInstructions(e.target.value)} rows={3}
                placeholder="Food allergies, extra crispy, sauce on the side… the kitchen will do its best."
                className="mt-2 w-full rounded-xl border border-[var(--ln)] bg-[var(--sf2)] p-3 text-sm text-[var(--tx)] placeholder:text-[var(--mu)]" />
              <p className="text-right text-xs text-[var(--mu)]">{MAX_NOTE - instructions.length} characters left</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 border-t border-[var(--ln)] p-4">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="One less" onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="h-9 w-9 rounded-full border border-[var(--ln)] text-lg">−</button>
            <span className="w-5 text-center font-semibold" aria-live="polite">{quantity}</span>
            <button type="button" aria-label="One more" onClick={() => setQuantity((q) => q + 1)}
                    className="h-9 w-9 rounded-full border border-[var(--ln)] text-lg">+</button>
          </div>
          <button type="button" onClick={handleAdd} disabled={!!unavailable}
                  className={`flex-1 rounded-full py-3 text-sm font-bold disabled:opacity-40 ${missing > 0 ? "opacity-80" : ""}`}
                  style={{ background: t.chip.on, color: t.chip.onText }}>
            {unavailable ? unavailable
              : missing > 0 ? `Make ${missing} required selection${missing === 1 ? "" : "s"} · ${total}`
              : `Add to order · ${total}`}
          </button>
        </div>
      </div>
    </div>
  );
}
