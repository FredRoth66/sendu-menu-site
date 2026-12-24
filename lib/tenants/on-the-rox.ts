// On The Rox: banner info read live from the ontherox.bar website's own database, so staff keep
// hours, holiday closings and the chalkboard photo up to date in one place (the website admin).
// Read-only, with that project's public (anon) key; its tables are published for public reading
// exactly as the website itself reads them. Without ROX_SITE_SUPABASE_URL / ROX_SITE_SUPABASE_ANON_KEY
// set, the clock and chalkboard teaser still show, just without hours or the chalkboard photo.
import type { DayHours, HeroInfo, HoursException } from "@/lib/hero-info";
import { formatTimeLabel } from "@/lib/hero-info";

const TZ = "America/New_York"; // Seymour, IN (Jackson County follows Eastern)
const DAY_ROLLOVER_HOUR = 6; // before 6am it's still the previous night's business day (same rule as the website)

/** The business date (YYYY-MM-DD) and weekday this moment counts toward. */
function businessDate(now: Date) {
  const raw = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false })
      .formatToParts(now).map((p) => [p.type, p.value]),
  );
  const hour = raw.hour === "24" ? 0 : Number(raw.hour);
  let anchor = Date.UTC(Number(raw.year), Number(raw.month) - 1, Number(raw.day), 12);
  if (hour < DAY_ROLLOVER_HOUR) anchor -= 86_400_000;
  const d = new Date(anchor);
  return { iso: d.toISOString().slice(0, 10), dow: d.getUTCDay() };
}

async function rest<T>(path: string): Promise<T | null> {
  const url = process.env.ROX_SITE_SUPABASE_URL;
  const key = process.env.ROX_SITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/${path}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      next: { revalidate: 60 },
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

type WeeklyRow = { day_of_week: number; is_closed: boolean; open_time: string | null; close_time: string | null };
type OverrideRow = { override_date: string; is_closed: boolean; open_time: string | null; close_time: string | null; label: string | null };
type ChalkRow = { image_url: string; caption: string | null };

export async function getRoxHeroInfo(now = new Date()): Promise<HeroInfo> {
  const { iso, dow } = businessDate(now);
  const [weekly, overrides, chalk] = await Promise.all([
    rest<WeeklyRow[]>("business_hours?select=day_of_week,is_closed,open_time,close_time&order=day_of_week"),
    rest<OverrideRow[]>(`hours_overrides?select=override_date,is_closed,open_time,close_time,label&override_date=gte.${iso}&order=override_date&limit=10`),
    rest<ChalkRow[]>("chalkboard_photos?select=image_url,caption&published=eq.true&order=created_at.desc&limit=1"),
  ]);

  const weeklyHours: DayHours[] = Array.from({ length: 7 }, (_, d) => {
    const r = weekly?.find((w) => w.day_of_week === d);
    return { isClosed: r?.is_closed ?? false, openTime: r?.open_time ?? null, closeTime: r?.close_time ?? null };
  });
  const exceptions: HoursException[] = (overrides ?? []).map((o) => ({
    date: o.override_date, label: o.label, isClosed: o.is_closed, openTime: o.open_time, closeTime: o.close_time,
  }));
  const todayException = exceptions.find((e) => e.date === iso);
  const today = todayException ?? (weekly ? weeklyHours[dow] : null);

  return {
    clock: { label: "Bar Time", offsetMinutes: 15, timeZone: TZ }, // the bar clock runs 15 minutes fast: a long-running house joke
    closingLabel: today && !today.isClosed && today.closeTime ? formatTimeLabel(today.closeTime) : null,
    closedToday: today?.isClosed ?? false,
    closedReason: todayException?.label ?? null,
    weeklyHours: weekly ? weeklyHours : undefined,
    exceptions: exceptions.filter((e) => e.date !== iso || e.label),
    chalkboard: { teaser: "/tenants/on-the-rox/daily-special-chalkboard.webp", imageUrl: chalk?.[0]?.image_url ?? null, caption: chalk?.[0]?.caption ?? null },
  };
}

/** Banner info for restaurants that have a live source; null for everyone else. */
export async function heroInfoFor(slug: string): Promise<HeroInfo | null> {
  if (slug === "on-the-rox") return getRoxHeroInfo();
  return null;
}
