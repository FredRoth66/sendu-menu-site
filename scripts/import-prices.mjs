#!/usr/bin/env node
// Import a supplier price list (Sysco Shop order-guide export, any distributor CSV, or a hand-made sheet).
//
//   node scripts/import-prices.mjs --restaurant on-the-rox --supplier sysco-indianapolis --file guide.csv
//   options: --source csv|manual|reference|invoice   --date 2026-12-15   --dry-run
//
// Needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in the environment (or .env.local).
// Columns are matched by header name (case-insensitive). Recognized headers:
const ALIASES = {
  sku:        ["supc", "sku", "item #", "item number", "item no", "product #", "product number", "item", "item code"],
  name:       ["description", "desc", "product description", "item description", "product name", "name", "product"],
  brand:      ["brand", "brand name", "mfr", "manufacturer"],
  pack:       ["pack/size", "pack size", "packsize", "pack"],
  size:       ["size"],
  unit:       ["unit", "uom", "size unit"],
  price:      ["case price", "case $", "price", "unit price", "cost", "your price", "net price", "price ($)"],
  ingredient: ["ingredient", "sendu ingredient"],   // optional: maps the row straight to a menu ingredient
  look:       ["look for"],
  units:      ["units per pack", "count per pack", "recipe units per pack"],  // override when pack can't convert (lb → each)
  note:       ["notes", "note"],                         // price-sheet hint column; used as the name if Description is blank
};

import { readFileSync, existsSync } from "node:fs";

function args() {
  const a = {}; const v = process.argv.slice(2);
  for (let i = 0; i < v.length; i++) if (v[i].startsWith("--")) a[v[i].slice(2)] = v[i + 1]?.startsWith("--") || v[i + 1] === undefined ? true : v[++i];
  return a;
}

// Minimal RFC-4180 CSV parser (quotes, escaped quotes, commas/newlines in quotes)
export function parseCsv(text) {
  const rows = []; let row = []; let f = ""; let q = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
    else f += c;
  }
  if (f.length || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim() !== ""));
}

const UNIT = { lb: "lb", lbs: "lb", "#": "lb", oz: "oz", z: "oz", gal: "gal", ga: "gal", qt: "qt", pt: "pt", ct: "ct", ea: "each",
               each: "each", dz: "dz", doz: "dz", kg: "kg", g: "g", gm: "g", l: "l", lt: "l", ml: "ml", floz: "fl_oz", "fl oz": "fl_oz" };

// "6/5 LB" → {qty 6, size 5, unit lb}; "40/4 OZ"; "1/40LB"; "4/1 GAL"; "200 CT"; "6/#10" → size unknown (#10 can)
export function parsePack(text) {
  const t = String(text ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!t) return {};
  let m = t.match(/^(\d+)\s*\/\s*#\s*10\b/);
  if (m) return { pack_qty: +m[1] }; // #10 cans: set units_per_pack when mapping
  if (/^#\s*10\b/.test(t)) return { pack_qty: 1 };
  m = t.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*(fl oz|[a-z#]+)?/);
  if (m) return { pack_qty: +m[1], pack_size: +m[2], pack_unit: UNIT[m[3]?.trim()] };
  m = t.match(/^(\d+(?:\.\d+)?)\s*(fl oz|[a-z#]+)/);
  if (m) return { pack_qty: 1, pack_size: +m[1], pack_unit: UNIT[m[2].trim()] };
  return {};
}

const money = s => { const n = parseFloat(String(s ?? "").replace(/[$,\s]/g, "")); return Number.isFinite(n) ? Math.round(n * 100) : null; };

export function toRows(csv) {
  const [head, ...body] = parseCsv(csv);
  const h = head.map(x => x.trim().toLowerCase());
  const col = k => { for (const a of ALIASES[k]) { const i = h.indexOf(a); if (i >= 0) return i; } return -1; };
  const idx = Object.fromEntries(Object.keys(ALIASES).map(k => [k, col(k)]));
  if (idx.name < 0 || idx.price < 0) throw new Error(`Couldn't find description/price columns. Headers seen: ${head.join(" | ")}`);
  return body.map(r => {
    const g = k => (idx[k] >= 0 ? (r[idx[k]] ?? "").trim() : "");
    // Sysco-style split columns (Pack "6" + Size "5 LB") → "6/5 LB"; otherwise use whichever text exists
    const size = [g("size"), g("unit")].filter(Boolean).join(" ");
    const pack = /^\d+(\.\d+)?$/.test(g("pack")) && size ? `${g("pack")}/${size}` : (g("pack") || size);
    return {
      sku: g("sku") || null, name: g("name") || g("look") || g("ingredient"), brand: g("brand") || null,
      ingredient: g("ingredient") || null,
      units_per_pack: g("units") ? Number(g("units")) : undefined,
      pack_text: pack ? pack.toUpperCase() : null,
      ...parsePack(pack),
      price_cents: money(g("price")),
    };
  }).filter(r => r.name && r.price_cents != null);
}

function loadEnv() {
  if (!existsSync(".env.local")) return;
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

async function main() {
  const a = args();
  if (!a.file || !a.restaurant || !a.supplier) {
    console.error("usage: node scripts/import-prices.mjs --restaurant <slug> --supplier <slug> --file <csv> [--source csv] [--date YYYY-MM-DD] [--dry-run]");
    process.exit(1);
  }
  const rows = toRows(readFileSync(a.file, "utf8"));
  if (a["dry-run"]) { console.log(JSON.stringify(rows, null, 2)); console.error(`${rows.length} rows parsed (dry run)`); return; }

  loadEnv();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (.env.local)");
  const H = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const one = async (table, slug) => {
    const r = await fetch(`${url}/rest/v1/${table}?slug=eq.${encodeURIComponent(slug)}&select=id`, { headers: H });
    const j = await r.json(); if (!j[0]) throw new Error(`${table} '${slug}' not found`); return j[0].id;
  };
  const [rid, sid] = [await one("restaurants", a.restaurant), await one("suppliers", a.supplier)];
  // Ingredient column → ingredient_id (case-insensitive exact name)
  const ingRes = await fetch(`${url}/rest/v1/ingredients?restaurant_id=eq.${rid}&select=id,name`, { headers: H });
  const ingByName = new Map((await ingRes.json()).map(i => [i.name.toLowerCase(), i.id]));
  const unknown = [];
  for (const r of rows) {
    if (r.ingredient) { r.ingredient_id = ingByName.get(r.ingredient.toLowerCase()); if (!r.ingredient_id) unknown.push(r.ingredient); }
    delete r.ingredient;
  }
  if (unknown.length) console.warn(`Ingredient names not found (rows imported unmatched): ${unknown.join(", ")}`);
  const res = await fetch(`${url}/rest/v1/rpc/import_supplier_prices`, {
    method: "POST", headers: H,
    body: JSON.stringify({ p_restaurant: rid, p_supplier: sid, p_rows: rows, p_source: a.source || "csv",
                           p_filename: a.file.split(/[\\/]/).pop(), p_effective: a.date || new Date().toISOString().slice(0, 10) }),
  });
  const out = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(out));
  console.log(out);
  if (out.unmapped_products) {
    const u = await fetch(`${url}/rest/v1/unmapped_supplier_products?restaurant_id=eq.${rid}&select=supplier_name,product_name,pack_text,suggested_ingredient,score&order=score.desc`, { headers: H });
    console.log("\nNot yet matched to an ingredient (suggestion → score):");
    for (const p of await u.json()) console.log(`  ${p.product_name} [${p.pack_text ?? ""}] → ${p.suggested_ingredient ?? "?"} (${p.score ?? 0})`);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("import-prices.mjs")) {
  main().catch(e => { console.error(e.message); process.exit(1); });
}
