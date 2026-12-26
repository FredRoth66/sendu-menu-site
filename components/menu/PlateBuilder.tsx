"use client";
// Plate builder: lays out an overhead plate from the shared library's stand-in pictures, lets the owner
// move things around, and saves the result as the item's photo. Every saved picture carries a small
// "Illustration" mark in the image itself, so it never passes for a real photo wherever it ends up.
import { useEffect, useMemo, useRef, useState } from "react";
import { searchIngredients, type LibIngredient } from "@/lib/library";

export type Base = "plate" | "platter" | "basket" | "board";
export type Table = "light" | "dark" | "wood";
export interface Piece { name: string; src: string; x: number; y: number; size: number; rot: number; layer: number }
export interface Plating { base: Base; table: Table; pieces: Piece[] }

const W = 1200, H = 900;                 // 4:3, the shape menus show photos at
const D = 760;                           // dinner plate diameter in canvas pixels; sizes are shares of it
const FOOD = 1.25;                       // food reads small next to a bare plate rim; this matches how plated food looks
const BASKET = "/library/red-basket.webp";
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

// ── automatic plating ───────────────────────────────────────────
const HANDHELD = /burger|sandwich|philly|club|wrap|tacos|nachos|hot dog|chili dog|corn dog|quesadilla|gyro|sliders|reuben|blt|sub\b/i;
const ON_A_PLATE = /hot beef|hot turkey|open face/i; // open-face sandwiches come on a plate with a knife and fork
const BASKET_FOOD = /wings|tenders|fried shrimp|fish fillet|catfish|tater tots|onion rings|mozzarella sticks|fried pickles|boneless/i;
const SEAFOOD = /salmon|fish|walleye|catfish|shrimp|lobster|crab|scallops/i;

function phrases(i: LibIngredient) {
  return [i.name, ...i.aliases].map((p) => p.toLowerCase().trim()).filter((p) => p.length > 2);
}

/** Library pictures named in the text, longest phrases first, each stretch of words used once. */
function findIn(text: string, lib: LibIngredient[]) {
  let t = ` ${text.toLowerCase().replace(/[^a-z0-9&]+/g, " ")} `;
  const all = lib.filter((i) => i.image_url).flatMap((i) => phrases(i).map((p) => ({ i, p: p.replace(/[^a-z0-9&]+/g, " ").trim() })))
    .sort((a, b) => b.p.length - a.p.length);
  const hits: { i: LibIngredient; at: number }[] = [];
  for (const { i, p } of all) {
    const at = t.indexOf(` ${p} `);
    if (at < 0 || hits.some((h) => h.i.name === i.name)) continue;
    hits.push({ i, at });
    t = t.slice(0, at + 1) + "#".repeat(p.length) + t.slice(at + 1 + p.length);
  }
  return hits.sort((a, b) => a.at - b.at).map((h) => h.i);
}

/** A first plate for an item, from its name, description, section note and what it comes with. Null when nothing matches. */
export function autoPlate(
  item: { name: string; description?: string | null; comes_with?: string[] },
  sectionNote: string | null | undefined, lib: LibIngredient[],
): Plating | null {
  const fromName = findIn(item.name, lib);
  const fromRest = findIn([item.description ?? "", sectionNote ?? "", ...(item.comes_with ?? [])].join(" . "), lib);
  const seen = new Set<string>();
  const found = [...fromName, ...fromRest].filter((i) => !seen.has(i.name) && seen.add(i.name));
  const main = found.find((i) => i.plate_style === "dish") ?? found.find((i) => i.kind === "protein" && (i.plate_layer ?? 2) === 2);
  if (!main) return null;
  const sides = found.filter((i) => i !== main && (i.plate_layer ?? 1) === 1 && i.plate_style !== "dish").slice(0, 3);
  const cups = found.filter((i) => i !== main && i.plate_style === "cup" && i.plate_layer === 3).slice(0, 2);
  const garnish = found.filter((i) => i !== main && i.plate_style === "food" && i.plate_layer === 3).slice(0, 1);
  if (!garnish.length && SEAFOOD.test(main.name)) {
    const lemon = lib.find((i) => i.name === "Lemon" && i.image_url);
    if (lemon) garnish.push(lemon);
  }
  const pizza = /pizza/i.test(main.name);
  const basket = /\bbasket\b/i.test(item.name) || ((HANDHELD.test(main.name) || BASKET_FOOD.test(main.name)) && !ON_A_PLATE.test(main.name));
  const base: Base = pizza ? "board" : basket ? "basket" : "plate";
  return { base, table: "light", pieces: layout(base, main, sides, cups, garnish) };
}

function piece(i: LibIngredient, x: number, y: number, rot = 0): Piece {
  return { name: i.name, src: i.image_url!, x, y, size: i.plate_size ?? 0.3, rot, layer: i.plate_layer ?? 2 };
}

/** Where things go, in plate units from the center (1 = one plate diameter). */
function layout(base: Base, main: LibIngredient, sides: LibIngredient[], cups: LibIngredient[], garnish: LibIngredient[]) {
  const out: Piece[] = [];
  const big = (main.plate_size ?? 0.5) >= 0.8;
  if (base === "basket") {
    out.push(piece(main, sides.length ? -0.2 : 0, 0.02, sides.length ? -8 : 0));
    sides.slice(0, 2).forEach((s, n) => out.push(piece(s, 0.36, n ? 0.18 : -0.1, 8)));
    cups.forEach((c, n) => out.push(piece(c, 0.4 - n * 0.2, -0.34)));
  } else if (big || !sides.length) {
    out.push(piece(main, 0, 0));
    cups.forEach((c, n) => out.push(piece(c, 0.32 - n * 0.18, 0.3)));
  } else {
    out.push(piece(main, -0.15, 0.02, -12));
    const slots = [[0.22, -0.18], [0.24, 0.17], [-0.06, -0.31]];
    sides.forEach((s, n) => out.push(piece(s, slots[n][0], slots[n][1], n === 1 ? 20 : -10)));
    cups.forEach((c, n) => out.push(piece(c, -0.05 - n * 0.17, 0.31)));
  }
  garnish.forEach((g) => out.push(piece(g, base === "basket" ? -0.02 : 0.05, base === "basket" ? -0.3 : -0.05, 25)));
  return out;
}

// ── drawing ─────────────────────────────────────────────────────
const cache = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(src: string) {
  if (!cache.has(src)) {
    cache.set(src, new Promise((ok, fail) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => { cache.delete(src); fail(new Error(`Couldn't load ${src}`)); };
      im.src = src;
    }));
  }
  return cache.get(src)!;
}

function table(ctx: CanvasRenderingContext2D, t: Table) {
  const g = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, W * 0.75);
  const [a, b] = t === "dark" ? ["#3a3a3c", "#1d1d1f"] : t === "wood" ? ["#a87b52", "#6e4a2d"] : ["#f3f0ea", "#d9d3c8"];
  g.addColorStop(0, a); g.addColorStop(1, b);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (t === "wood") {                    // simple planks and grain, drawn so it's the same everywhere
    ctx.save(); ctx.globalAlpha = 0.18;
    for (let y = 0; y < H; y += 150) { ctx.fillStyle = "#3b2414"; ctx.fillRect(0, y, W, 2); }
    for (let n = 0; n < 60; n++) {
      ctx.strokeStyle = n % 2 ? "#4a2e19" : "#c99a6b"; ctx.lineWidth = 1;
      const y = (n * 97) % H; ctx.beginPath(); ctx.moveTo(0, y);
      ctx.bezierCurveTo(W * 0.3, y + 6, W * 0.6, y - 6, W, y + 3); ctx.stroke();
    }
    ctx.restore();
  }
}

function plate(ctx: CanvasRenderingContext2D, rx: number, ry: number) {
  const cx = W / 2, cy = H / 2;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.28)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = "#fbfbfa"; ctx.fill();
  ctx.restore();
  const rim = ctx.createRadialGradient(cx - rx * 0.2, cy - ry * 0.25, rx * 0.2, cx, cy, Math.max(rx, ry));
  rim.addColorStop(0, "#ffffff"); rim.addColorStop(0.9, "#f1f1ef"); rim.addColorStop(1, "#dcdcd8");
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = rim; ctx.fill();
  // the well: a soft ring where the rim drops down
  ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.74, ry * 0.74, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(0,0,0,0.07)"; ctx.lineWidth = 6; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(cx, cy + 2, rx * 0.73, ry * 0.73, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 2; ctx.stroke();
}

function board(ctx: CanvasRenderingContext2D) {
  const cx = W / 2, cy = H / 2, r = D * 0.56;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.3)"; ctx.shadowBlur = 36; ctx.shadowOffsetY = 12;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = "#b9bcc0"; ctx.fill(); ctx.restore();
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  g.addColorStop(0, "#eef0f2"); g.addColorStop(1, "#a9adb2");
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
}

/** Draw a plating onto a 1200×900 canvas. `selected` outlines one piece in the editor. */
export async function drawPlating(ctx: CanvasRenderingContext2D, p: Plating, selected = -1, mark = true) {
  const imgs = await Promise.all(p.pieces.map((x) => loadImage(x.src).catch(() => null)));
  const basket = p.base === "basket" ? await loadImage(BASKET).catch(() => null) : null;
  ctx.clearRect(0, 0, W, H);
  table(ctx, p.table);
  if (p.base === "plate") plate(ctx, D / 2, D / 2);
  else if (p.base === "platter") plate(ctx, D * 0.68, D * 0.5);
  else if (p.base === "board") board(ctx);
  else if (basket) {
    const s = Math.min((W * 0.92) / basket.width, (H * 0.94) / basket.height);
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.3)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
    ctx.drawImage(basket, (W - basket.width * s) / 2, (H - basket.height * s) / 2, basket.width * s, basket.height * s);
    ctx.restore();
  }
  const order = p.pieces.map((x, n) => n).sort((a, b) => p.pieces[a].layer - p.pieces[b].layer || a - b);
  for (const n of order) {
    const x = p.pieces[n], im = imgs[n];
    if (!im) continue;
    const long = x.size * D * FOOD, s = long / Math.max(im.width, im.height);
    const w = im.width * s, h = im.height * s;
    ctx.save();
    ctx.translate(W / 2 + x.x * D, H / 2 + x.y * D);
    ctx.rotate((x.rot * Math.PI) / 180);
    ctx.shadowColor = "rgba(0,0,0,0.32)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    ctx.drawImage(im, -w / 2, -h / 2, w, h);
    if (n === selected) {
      ctx.shadowColor = "transparent"; ctx.setLineDash([10, 8]); ctx.lineWidth = 4; ctx.strokeStyle = "#db2777";
      ctx.strokeRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12);
    }
    ctx.restore();
  }
  if (mark) {
    ctx.save();
    ctx.font = "600 22px system-ui, -apple-system, Segoe UI, sans-serif";
    const label = "Illustration", tw = ctx.measureText(label).width;
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath(); ctx.roundRect(W - tw - 44, H - 52, tw + 28, 34, 17); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.fillText(label, W - tw - 30, H - 35);
    ctx.restore();
  }
}

/** Render a plating to a WebP file ready to upload. */
export async function platingFile(p: Plating, name: string) {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  await drawPlating(c.getContext("2d")!, p);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/webp", 0.88));
  if (!blob) throw new Error("Couldn't make the picture.");
  return new File([blob], `${key(name) || "plate"}-illustration.webp`, { type: "image/webp" });
}

// ── editor ──────────────────────────────────────────────────────
export function PlateBuilder({ item, sectionNote, lib, onSave, onClose }: {
  item: { name: string; description?: string | null; comes_with?: string[] };
  sectionNote?: string | null; lib: LibIngredient[];
  onSave: (file: File) => Promise<void>; onClose: () => void;
}) {
  const start = useMemo(() => autoPlate(item, sectionNote, lib) ?? { base: "plate" as Base, table: "light" as Table, pieces: [] }, [item, sectionNote, lib]);
  const [p, setP] = useState<Plating>(start);
  const [sel, setSel] = useState(-1);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ n: number; dx: number; dy: number } | null>(null);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx) drawPlating(ctx, p, sel, false);
  }, [p, sel]);

  const pictured = useMemo(() => lib.filter((i) => i.image_url), [lib]);
  const found = searchIngredients(pictured, text, [], 8);
  const cur = sel >= 0 ? p.pieces[sel] : null;
  const set = (fn: (x: Piece) => Piece) => setP((q) => ({ ...q, pieces: q.pieces.map((x, n) => (n === sel ? fn(x) : x)) }));

  /** Canvas pixel → plate units. */
  const toPlate = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width * W - W / 2) / D, y: ((e.clientY - r.top) / r.height * H - H / 2) / D };
  };
  const hit = async (x: number, y: number) => {
    const order = p.pieces.map((_, n) => n).sort((a, b) => p.pieces[b].layer - p.pieces[a].layer || b - a);
    for (const n of order) {
      const q = p.pieces[n];
      const im = await loadImage(q.src).catch(() => null);
      if (!im) continue;
      const s = (q.size * FOOD) / Math.max(im.width, im.height), hw = (im.width * s) / 2, hh = (im.height * s) / 2;
      const a = (-q.rot * Math.PI) / 180, dx = x - q.x, dy = y - q.y;
      const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) return n;
    }
    return -1;
  };

  async function save() {
    setSaving(true); setErr(null);
    try { await onSave(await platingFile(p, item.name)); onClose(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Couldn't save the picture."); setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={onClose}>
      <div className="flex max-h-[100dvh] w-full max-w-3xl flex-col overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Make a stand-in photo">
        <div className="mb-2 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-neutral-900">Stand-in photo for {item.name || "this item"}</h3>
            <p className="text-xs text-neutral-600">
              Drag things around, tap one to size or turn it. The picture is marked &ldquo;Illustration&rdquo; until you add a real photo.
            </p>
          </div>
          <button onClick={onClose} className="text-neutral-500" aria-label="Close">✕</button>
        </div>

        <canvas ref={canvas} width={W} height={H}
          className="w-full touch-none rounded-lg border border-neutral-200 bg-neutral-100"
          aria-label="Plate preview"
          onPointerDown={async (e) => {
            const at = toPlate(e); const n = await hit(at.x, at.y);
            setSel(n);
            if (n >= 0) { drag.current = { n, dx: at.x - p.pieces[n].x, dy: at.y - p.pieces[n].y }; }
          }}
          onPointerMove={(e) => {
            const d = drag.current; if (!d) return;
            const at = toPlate(e);
            setP((q) => ({ ...q, pieces: q.pieces.map((x, n) => (n === d.n ? { ...x, x: at.x - d.dx, y: at.y - d.dy } : x)) }));
          }}
          onPointerUp={() => { drag.current = null; }} onPointerLeave={() => { drag.current = null; }} />

        {p.pieces.length === 0 && (
          <p className="mt-2 rounded bg-amber-50 p-2 text-xs text-amber-900">
            Nothing on the plate yet. Search below to add the main and the sides.
          </p>
        )}

        {cur && (
          <div className="mt-2 flex flex-wrap items-center gap-3 rounded-lg bg-neutral-50 p-2 text-xs text-neutral-800">
            <b>{cur.name}</b>
            <label className="flex items-center gap-1">Size
              <input type="range" min={0.06} max={1.1} step={0.01} value={cur.size} onChange={(e) => set((x) => ({ ...x, size: Number(e.target.value) }))} />
            </label>
            <label className="flex items-center gap-1">Turn
              <input type="range" min={-180} max={180} step={1} value={cur.rot} onChange={(e) => set((x) => ({ ...x, rot: Number(e.target.value) }))} />
            </label>
            <button onClick={() => set((x) => ({ ...x, layer: 3 }))} className="rounded bg-white px-2 py-1 ring-1 ring-neutral-300">Bring to front</button>
            <button onClick={() => set((x) => ({ ...x, layer: 1 }))} className="rounded bg-white px-2 py-1 ring-1 ring-neutral-300">Send back</button>
            <button onClick={() => { setP((q) => ({ ...q, pieces: q.pieces.filter((_, n) => n !== sel) })); setSel(-1); }}
              className="ml-auto text-red-700">Remove</button>
          </div>
        )}

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add food: ribeye, fries, ranch…"
              aria-label="Add food to the plate" className="w-full rounded border border-neutral-400 px-2 py-1.5 text-sm text-neutral-900" />
            <div className="mt-1 flex flex-wrap gap-1">
              {found.map((i) => (
                <button key={i.name} onClick={() => {
                  setP((q) => ({ ...q, pieces: [...q.pieces, piece(i, 0.05 * (q.pieces.length % 5) - 0.1, 0.05 * (q.pieces.length % 3))] }));
                  setSel(p.pieces.length); setText("");
                }} className="flex items-center gap-1 rounded-full bg-pink-50 py-0.5 pl-0.5 pr-2 text-xs text-pink-900 ring-1 ring-pink-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={i.image_url!} alt="" className="h-6 w-6 object-contain" /> {i.name}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2 text-xs text-neutral-800">
            <div className="flex flex-wrap items-center gap-1">
              <span className="w-14">Serve on</span>
              {(["plate", "platter", "basket", "board"] as Base[]).map((b) => (
                <button key={b} onClick={() => setP((q) => ({ ...q, base: b }))} aria-pressed={p.base === b}
                  className={`rounded-full px-2.5 py-1 capitalize ${p.base === b ? "bg-neutral-900 text-white" : "bg-neutral-100"}`}>
                  {b === "board" ? "Pizza tray" : b}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="w-14">Table</span>
              {(["light", "wood", "dark"] as Table[]).map((t) => (
                <button key={t} onClick={() => setP((q) => ({ ...q, table: t }))} aria-pressed={p.table === t}
                  className={`rounded-full px-2.5 py-1 capitalize ${p.table === t ? "bg-neutral-900 text-white" : "bg-neutral-100"}`}>{t}</button>
              ))}
            </div>
            <button onClick={() => { setP(start); setSel(-1); }} className="text-pink-700">Start over</button>
          </div>
        </div>

        {err && <p className="mt-2 text-sm text-red-700" role="alert">{err}</p>}
        <div className="mt-3 flex items-center justify-end gap-2">
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-neutral-700">Cancel</button>
          <button onClick={save} disabled={saving || !p.pieces.length}
            className="rounded-lg bg-pink-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
            {saving ? "Saving…" : "Use this picture"}
          </button>
        </div>
      </div>
    </div>
  );
}
