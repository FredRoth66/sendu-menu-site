"use client";

// The two tiles that sit on the banner either side of the hero sign, matching ontherox.bar:
//  • a ticking clock ("Bar Time"), today's closing time, and a weekly-hours popup
//  • the "Daily Special" chalkboard teaser that opens the latest chalkboard photo full size
import { useEffect, useState } from "react";
import { formatExceptionDate, formatTimeLabel, WEEKDAY_LABELS, type DayHours, type HeroInfo, type HoursException } from "@/lib/hero-info";

const SHADOW = { textShadow: "0 1px 3px rgba(0,0,0,0.9), 0 0 10px rgba(0,0,0,0.6)" };
const PAPER = "#f4ede3";

function Lightbox({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" role="dialog" aria-modal="true">
      <button type="button" onClick={onClose} autoFocus
        className="absolute left-4 top-4 z-10 flex items-center gap-2 rounded-full border border-white/20 bg-[#0a0909] px-4 py-2 text-sm font-semibold shadow-lg sm:left-6 sm:top-6"
        style={{ color: PAPER }}>
        <span aria-hidden="true" className="text-lg leading-none">←</span> Back
      </button>
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

const range = (h: { isClosed: boolean; openTime: string | null; closeTime: string | null }) =>
  h.isClosed || !h.openTime || !h.closeTime ? "Closed" : `${formatTimeLabel(h.openTime)} – ${formatTimeLabel(h.closeTime)}`;

export function HeroClock({ info }: { info: HeroInfo }) {
  const [now, setNow] = useState<Date | null>(null); // null until mounted: no server/client time mismatch
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, []);
  const c = info.clock ?? { label: "Time", offsetMinutes: 0, timeZone: "America/New_York" };
  const time = now
    ? new Intl.DateTimeFormat("en-US", { timeZone: c.timeZone, hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true })
        .format(new Date(now.getTime() + c.offsetMinutes * 60_000))
    : "––:––:––";
  const status = info.closedToday ? (info.closedReason ? `Closed — ${info.closedReason}` : "Closed today")
    : info.closingLabel ? `Closing @ ${info.closingLabel}` : "";
  const hasHours = !!info.weeklyHours;

  return (
    <>
      <button type="button" onClick={() => hasHours && setOpen(true)} disabled={!hasHours}
        className="flex h-full w-full flex-col items-center justify-center px-1.5 py-2 text-center sm:px-3" style={{ color: PAPER }}>
        <span style={SHADOW} className="text-[9px] font-semibold uppercase tracking-[0.2em] text-green-400 [font-family:var(--font-display)] sm:text-xs sm:tracking-[0.3em]">
          {c.label}
        </span>
        <span style={SHADOW} className="mt-0.5 text-sm font-bold tabular-nums [font-family:var(--font-display)] sm:text-2xl md:text-3xl">{time}</span>
        {status && <span style={SHADOW} className="mt-1 text-[10px] font-medium leading-tight opacity-90 sm:text-sm">{status}</span>}
        {hasHours && <span style={SHADOW} className="mt-1 text-[8px] opacity-70 sm:text-[11px]">Tap to view hours</span>}
      </button>
      {open && info.weeklyHours && (
        <Lightbox onClose={() => setOpen(false)}>
          <div className="max-h-[85vh] w-[min(24rem,90vw)] overflow-y-auto rounded-lg border border-[#3a2a24] bg-[#17110f] p-5 pt-6 shadow-2xl" style={{ color: PAPER }}>
            <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-[#ff7a1f] [font-family:var(--font-display)]">Hours</h3>
            <ul className="mt-3 divide-y divide-[#3a2a24]/60 text-sm">
              {info.weeklyHours.map((d: DayHours, i) => (
                <li key={i} className="flex justify-between py-1.5">
                  <span className="font-medium">{WEEKDAY_LABELS[i]}</span>
                  <span className={d.isClosed ? "opacity-50" : "opacity-90"}>{range(d)}</span>
                </li>
              ))}
            </ul>
            {!!info.exceptions?.length && (
              <>
                <h4 className="mt-5 text-xs font-semibold uppercase tracking-[0.2em] text-[#ff7a1f] [font-family:var(--font-display)]">Upcoming exceptions</h4>
                <ul className="mt-2 divide-y divide-[#3a2a24]/60 text-sm">
                  {info.exceptions.map((e: HoursException) => (
                    <li key={e.date} className="flex justify-between py-1.5">
                      <span className="font-medium">{formatExceptionDate(e.date)}</span>
                      <span className="opacity-90">{e.label || range(e)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </Lightbox>
      )}
    </>
  );
}

export function HeroChalkboard({ info }: { info: HeroInfo }) {
  const [open, setOpen] = useState(false);
  const cb = info.chalkboard;
  if (!cb) return null;
  return (
    <>
      <button type="button" onClick={() => cb.imageUrl && setOpen(true)} disabled={!cb.imageUrl}
        className="group flex h-full w-full flex-col items-center justify-center gap-1 px-1.5 py-2 text-center sm:px-3" style={{ color: PAPER }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- small static tile */}
        <img src={cb.teaser} alt="Daily special" className="max-h-14 min-h-0 rounded object-contain shadow-md transition group-hover:scale-[1.03] sm:max-h-24" />
        <span style={SHADOW} className="text-[9px] opacity-90 sm:text-xs">{cb.imageUrl ? "Tap to view" : "Check back soon"}</span>
      </button>
      {open && cb.imageUrl && (
        <Lightbox onClose={() => setOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- full-size chalkboard photo from the website */}
          <img src={cb.imageUrl} alt={cb.caption ?? "Today's specials chalkboard"} className="max-h-[90vh] max-w-[92vw] rounded-lg object-contain shadow-2xl" />
        </Lightbox>
      )}
    </>
  );
}
