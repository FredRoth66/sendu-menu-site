// Live info shown in the banner beside the hero sign (clock, closing time, hours, chalkboard).
// Filled server-side per restaurant; the menu renders fine without it.

export interface DayHours {
  isClosed: boolean;
  openTime: string | null; // "HH:MM:SS" local wall-clock
  closeTime: string | null; // may be earlier than openTime: rolls into the next day
}

export interface HoursException {
  date: string; // YYYY-MM-DD
  label: string | null;
  isClosed: boolean;
  openTime: string | null;
  closeTime: string | null;
}

export interface HeroInfo {
  clock?: { label: string; offsetMinutes: number; timeZone: string };
  closingLabel?: string | null;
  closedToday?: boolean;
  closedReason?: string | null;
  /** index 0 = Sunday */
  weeklyHours?: DayHours[];
  exceptions?: HoursException[];
  chalkboard?: { teaser: string; imageUrl: string | null; caption?: string | null };
}

export const WEEKDAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "02:00:00" → "2:00 AM" */
export function formatTimeLabel(time: string): string {
  const [hStr, mStr] = time.split(":");
  let h = Number(hStr);
  const suffix = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${String(Number(mStr)).padStart(2, "0")} ${suffix}`;
}

/** "2026-12-24" → "Thu, Dec 24" */
export function formatExceptionDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}
