// Run: npx tsx test/menus.test.ts
import { currentMenu, isOpen, scheduleLabel, withMenu } from "../lib/menus";
const tz = "America/Indianapolis";
const at = (iso: string) => new Date(iso); // UTC; Indianapolis is UTC-5 in winter
const menus = [
  { id: "main", name: "Main", sections: ["a", "b"] },
  { id: "brunch", name: "Brunch", sections: ["c"], schedule: { days: [0, 6], from: "10:00", until: "14:00" } },
  { id: "late", name: "Late Night", sections: ["b"], schedule: { days: [5, 6], from: "22:00", until: "02:00" } },
  { id: "nye", name: "New Year's Eve", sections: ["d"], schedule: { dates: ["2026-12-31"] } },
];
let fail = 0;
const eq = (label: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fail++; console.log(ok ? "ok  " : "FAIL", label, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };
// Sat Dec 26 2026, 11:00 local = 16:00Z
eq("Sat 11am → Brunch", currentMenu(menus, tz, at("2026-12-26T16:00:00Z"))?.id, "brunch");
eq("Sat 3pm → Main", currentMenu(menus, tz, at("2026-12-26T20:00:00Z"))?.id, "main");
eq("Fri 11pm → Late Night", currentMenu(menus, tz, at("2026-12-26T04:00:00Z"))?.id, "late");     // Fri 25th 23:00 local
eq("Sat 1am (Fri night) → Late Night", currentMenu(menus, tz, at("2026-12-26T06:00:00Z"))?.id, "late"); // Sat 01:00, belongs to Fri
eq("Mon 1am (Sun night) → Main", currentMenu(menus, tz, at("2026-12-28T06:00:00Z"))?.id, "main");     // Sun not a late-night day
eq("Sun 1am (Sat night) → Late Night", currentMenu(menus, tz, at("2026-12-27T06:00:00Z"))?.id, "late");
eq("Thu Dec 31 noon → NYE", currentMenu(menus, tz, at("2026-12-31T17:00:00Z"))?.id, "nye");
eq("no menus → null", currentMenu([], tz), null);
eq("label brunch", scheduleLabel(menus[1].schedule), "Sat & Sun · 10am–2pm");
eq("label late", scheduleLabel(menus[2].schedule), "Fri & Sat · 10pm–2am");
eq("label weekdays", scheduleLabel({ days: [1, 2, 3, 4, 5], from: "11:00", until: "14:30" }), "Mon–Fri · 11am–2:30pm");
eq("label nye", scheduleLabel(menus[3].schedule), "Dec 31");
eq("isOpen no schedule", isOpen(undefined, tz), false);
const model: any = { sections: [{ id: "a" }, { id: "b" }, { id: "c" }], layout: {}, specials: [], restaurant: {} };
eq("withMenu order + filter", withMenu(model, { id: "x", name: "x", sections: ["c", "a", "zz"] }).sections.map((s: any) => s.id), ["c", "a"]);
process.exit(fail ? 1 : 0);
