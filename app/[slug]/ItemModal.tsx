"use client";

// Lets a diner configure one menu item — pick a size/variant, make the
// required choices in each modifier group, set a quantity and any special
// instructions — before it becomes a cart line. The server re-prices and
// re-validates everything at /quote and /orders, so this only has to be
// good enough to guide the diner, not airtight.
import { useMemo, useState } from "react";
import type { MenuItem } from "@/types/menu";
import type { CartEntry } from "./OrderingApp";

export function ItemModal({
  item,
  onClose,
  onAdd,
}: {
  item: MenuItem;
  onClose: () => void;
  onAdd: (entry: CartEntry) => void;
}) {
  const [variantId, setVariantId] = useState<string | null>(
    item.variants.find((v) => v.default)?.id ?? item.variants[0]?.id ?? null,
  );
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>(() => {
    const initial: Record<string, string[]> = {};
    for (const group of item.modifier_groups) {
      initial[group.id] = group.options.filter((o) => o.default).map((o) => o.id);
    }
    return initial;
  });
  const [quantity, setQuantity] = useState(1);
  const [instructions, setInstructions] = useState("");

  const selectedVariant = item.variants.find((v) => v.id === variantId) ?? null;

  function toggleOption(groupId: string, optionId: string, max: number | null) {
    setSelectedOptions((prev) => {
      const current = prev[groupId] ?? [];
      const isSingle = max === 1;
      if (current.includes(optionId)) {
        return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
      }
      if (isSingle) return { ...prev, [groupId]: [optionId] };
      if (max !== null && current.length >= max) return prev; // at the cap — ignore
      return { ...prev, [groupId]: [...current, optionId] };
    });
  }

  const unmetGroups = item.modifier_groups.filter(
    (g) => (selectedOptions[g.id]?.length ?? 0) < g.min,
  );

  const unitPriceCents = useMemo(() => {
    const base = selectedVariant?.price_cents ?? item.price_cents ?? 0;
    const optionTotal = item.modifier_groups.reduce((sum, group) => {
      const chosen = selectedOptions[group.id] ?? [];
      return (
        sum +
        group.options
          .filter((o) => chosen.includes(o.id))
          .reduce((s, o) => s + o.price_delta_cents, 0)
      );
    }, 0);
    return base + optionTotal;
  }, [item, selectedVariant, selectedOptions]);

  function handleAdd() {
    if (unmetGroups.length > 0) return;
    const optionIds = Object.values(selectedOptions).flat();
    const optionLabels = item.modifier_groups.flatMap((group) =>
      group.options.filter((o) => (selectedOptions[group.id] ?? []).includes(o.id)).map((o) => o.name),
    );
    onAdd({
      key: `${item.id}-${variantId ?? "novariant"}-${optionIds.join(",")}-${Date.now()}`,
      itemId: item.id,
      itemName: item.name,
      itemImage: item.images.find((i) => i.primary)?.url ?? item.images[0]?.url,
      variantId,
      variantName: selectedVariant?.name ?? null,
      quantity,
      optionIds,
      optionLabels,
      instructions: instructions.trim() || undefined,
      estimatedUnitCents: unitPriceCents,
    });
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white sm:rounded-2xl">
        <div className="flex items-start justify-between border-b border-neutral-200 p-4">
          <div>
            <h3 className="text-lg font-bold">{item.name}</h3>
            {item.description && <p className="mt-1 text-sm text-neutral-500">{item.description}</p>}
          </div>
          <button type="button" onClick={onClose} className="text-sm text-neutral-500">
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {item.variants.length > 1 && (
            <fieldset className="mb-5">
              <legend className="mb-2 text-sm font-semibold">Size</legend>
              <div className="space-y-2">
                {item.variants.map((v) => (
                  <label
                    key={v.id}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-neutral-200 px-3 py-2 text-sm has-[:checked]:border-neutral-900"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="variant"
                        checked={variantId === v.id}
                        onChange={() => setVariantId(v.id)}
                      />
                      {v.name}
                    </span>
                    <span className="text-neutral-500">{v.price_display}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {item.modifier_groups.map((group) => {
            const chosen = selectedOptions[group.id] ?? [];
            // "Comes with": everything is checked; unchecking picks the "No …" option behind it
            if (group.kind === "removal") {
              return (
                <fieldset key={group.id} className="mb-5">
                  <legend className="mb-2 text-sm font-semibold">
                    Comes with <span className="text-xs font-normal text-neutral-400">Uncheck anything you don&apos;t want</span>
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {group.options.map((o) => {
                      const kept = !chosen.includes(o.id);
                      return (
                        <label key={o.id}
                          className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${kept ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 text-neutral-400 line-through"}`}>
                          <input type="checkbox" className="sr-only" checked={kept} onChange={() => toggleOption(group.id, o.id, null)} />
                          {kept ? "✓" : "✕"} {o.name.replace(/^(no|hold)\s+/i, "")}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              );
            }
            const isSingle = group.max === 1;
            const unmet = chosen.length < group.min;
            return (
              <fieldset key={group.id} className="mb-5">
                <legend className="mb-2 flex items-center gap-2 text-sm font-semibold">
                  {group.kind === "addon" ? "Add extras" : group.name}
                  <span className={`text-xs font-normal ${unmet ? "text-red-500" : "text-neutral-400"}`}>
                    {group.min > 0
                      ? `Choose ${group.min}${group.max && group.max !== group.min ? `-${group.max}` : ""}`
                      : group.max
                        ? `Choose up to ${group.max}`
                        : "Optional"}
                  </span>
                </legend>
                <div className="space-y-2">
                  {group.options.map((o) => (
                    <label
                      key={o.id}
                      className="flex cursor-pointer items-center justify-between rounded-lg border border-neutral-200 px-3 py-2 text-sm has-[:checked]:border-neutral-900"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type={isSingle ? "radio" : "checkbox"}
                          name={isSingle ? `group-${group.id}` : undefined}
                          checked={chosen.includes(o.id)}
                          onChange={() => toggleOption(group.id, o.id, group.max)}
                        />
                        {o.name}
                      </span>
                      {o.price_delta_cents !== 0 && (
                        <span className="text-neutral-500">{o.price_display}</span>
                      )}
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}

          <label className="mb-2 block text-sm font-semibold" htmlFor="instructions">
            Special instructions
          </label>
          <textarea
            id="instructions"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={2}
            placeholder="Optional"
            className="w-full rounded-lg border border-neutral-200 p-2 text-sm"
          />
        </div>

        <div className="border-t border-neutral-200 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="h-8 w-8 rounded-full border border-neutral-300 text-sm"
              >
                −
              </button>
              <span className="text-sm font-semibold">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="h-8 w-8 rounded-full border border-neutral-300 text-sm"
              >
                +
              </button>
            </div>
            <span className="text-sm text-neutral-400">
              {unmetGroups.length > 0 ? "Finish your choices above" : " "}
            </span>
          </div>
          <button
            type="button"
            disabled={unmetGroups.length > 0}
            onClick={handleAdd}
            className="w-full rounded-lg bg-neutral-900 py-3 text-sm font-semibold text-white disabled:opacity-40"
          >
            Add to order · ${((unitPriceCents * quantity) / 100).toFixed(2)}
          </button>
        </div>
      </div>
    </div>
  );
}
