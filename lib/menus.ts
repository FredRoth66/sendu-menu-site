// Multiple menus per restaurant (Breakfast, Lunch, Dinner, Brunch, Late Night, Happy Hour, Wine…).
// A menu is a named, ordered list of sections, so a section (and every item in it) can appear on
// several menus without being entered twice. Menus can switch on a schedule: days of the week,
// a time window (which may run past midnight, e.g. 10 PM – 2 AM), or specific dates for events.
// Stored in the layout, so it saves with the draft and goes live on Publish.
import type { MenuViewModel } from "@/lib/menu-view";

export interface MenuSchedule {
  /** 0 = Sunday … 6 = Saturday; empty or missing = every day */
  days?: number[];
  /** "HH:MM", 24-hour; both set = a time window (until < from means it runs past midnight) */
  from?: string;
  until?: string;
  /** specific dates, "YYYY-MM-DD" (event menus). When set, the menu only shows on these dates. */
  dates?: string[];
}

export interface MenuDef {
  id: string;
  name: string;
  /** section ids, in the order they show on this menu */
  sections: string[];
  schedule?: MenuSchedule;
  /** photo for the tile when menus are shown as tiles */
  image?: string;
  /** short line under the menu name, e.g. "Served Saturday & Sunday 10–2" (auto-made from the schedule if empty) */
  note?: string;
}

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function clock(tz: string, now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    day: DAY_SHORT.indexOf(get("weekday")),
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}
const mins = (hhmm?: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const prevDate = (ymd: string) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** Is this schedule open right now? A menu with no schedule is "always" (and never beats a scheduled one). */
export function isOpen(s: MenuSchedule | undefined, tz: string, now = new Date()): boolean {
  if (!s) return false;
  const c = clock(tz, now);
  const from = mins(s.from), until = mins(s.until);
  const dayOk = (day: number, date: string) =>
    s.dates?.length ? s.dates.includes(date) : !s.days?.length || s.days.includes(day);
  if (from === null || until === null) return dayOk(c.day, c.date);
  if (from <= until) return dayOk(c.day, c.date) && c.minutes >= from && c.minutes < until;
  // runs past midnight: tonight's part belongs to today, the early-morning part to yesterday
  if (c.minutes >= from) return dayOk(c.day, c.date);
  if (c.minutes < until) return dayOk((c.day + 6) % 7, prevDate(c.date));
  return false;
}

/**
 * The menu to open with: an event menu for today's date first, then any other menu whose
 * schedule is open now, then the first menu without a schedule (the everyday menu), else the first.
 */
export function currentMenu(menus: MenuDef[] | undefined, tz: string, now = new Date()): MenuDef | null {
  if (!menus?.length) return null;
  const open = menus.filter((m) => isOpen(m.schedule, tz, now));
  return open.find((m) => m.schedule?.dates?.length) ?? open[0] ?? menus.find((m) => !m.schedule) ?? menus[0];
}

/** The model with only this menu's sections, in this menu's order. No menus = unchanged. */
export function withMenu(model: MenuViewModel, menu: MenuDef | null): MenuViewModel {
  if (!menu) return model;
  const byId = new Map(model.sections.map((s) => [s.id, s]));
  return { ...model, sections: menu.sections.map((id) => byId.get(id)).filter((s): s is NonNullable<typeof s> => !!s) };
}

function time12(hhmm?: string) {
  const m = mins(hhmm);
  if (m === null) return "";
  const h = Math.floor(m / 60), mm = m % 60, ap = h < 12 ? "am" : "pm", h12 = h % 12 || 12;
  return mm ? `${h12}:${String(mm).padStart(2, "0")}${ap}` : `${h12}${ap}`;
}
function dayRange(days: number[]) {
  const d = [...new Set(days)].sort((a, b) => a - b);
  if (d.length === 7 || d.length === 0) return "";
  if (d.length === 2 && d[0] === 0 && d[1] === 6) return "Sat & Sun";
  if (d.length === 2) return `${DAY_SHORT[d[0]]} & ${DAY_SHORT[d[1]]}`;
  const consecutive = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  if (consecutive && d.length > 2) return `${DAY_SHORT[d[0]]}–${DAY_SHORT[d[d.length - 1]]}`;
  return d.map((x) => DAY_SHORT[x]).join(", ");
}

/** "Sat & Sun · 10am–2pm", "Every day · 10pm–2am", "Dec 31" … for tabs, tiles and the builder */
export function scheduleLabel(s?: MenuSchedule): string {
  if (!s) return "";
  const when = s.dates?.length
    ? s.dates.map((d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })).join(", ")
    : dayRange(s.days ?? []) || "Every day";
  const t = s.from && s.until ? `${time12(s.from)}–${time12(s.until)}` : "";
  return [when, t].filter(Boolean).join(" · ");
}

/** Section ids that aren't on any menu (the builder warns about these). */
export function unassignedSections(menus: MenuDef[] | undefined, sectionIds: string[]) {
  if (!menus?.length) return [];
  const used = new Set(menus.flatMap((m) => m.sections));
  return sectionIds.filter((id) => !used.has(id));
}
