// Quick layout "When?": a row of tear-off calendar squares, then the quick picks (Morning / Lunch /
// After work / Evening) with − / + (Dec 24, option A: the picks replace the old tape-measure ruler).
// Tap a day = that one day (while several are picked, a tap does nothing). Double-tap a day = add it to the set, or take it out. Hold a day for 1 second = add it to
// (or take it out of) a set of days; the set
// is ringed in the mode's colour (Dec 24). Only the next 7 days are shown, like the date book.
// If today is in the set and the time has already passed today, today is skipped (and shown crossed out).
// Starts on today at the next free step (or tomorrow if today is over). Remount it (key) to reset after Lock it in.
import { useEffect, useMemo, useRef, useState } from "react";
import { addDays } from "date-fns";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { zonedNow, fromZoned } from "@/lib/timeZone";
import { formatDate } from "@/i18n/dates";
import { tr } from "@/i18n";
import { cn } from "@/lib/utils";
import { QuickPicks, firstFree, readTimeStep } from "@/components/QuickPicks";

const DAYS = 7; // today + the next 6 days, the same week as the date book (Dec 24; was 14)
const MULTI_DAYS = 7; // a set of days stays inside one week (the server repeats by weekday)
const HOLD_MS = 1000;
const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export interface RulerResult { scheduledFor?: string; valid: boolean; isMultiDay?: boolean; selectedDays?: string[]; }

export function TimeRuler({ onChange, disableHaptics = false, modeColor }: { onChange: (r: RulerResult) => void; disableHaptics?: boolean; modeColor?: string }) {
  const today = useMemo(() => zonedNow(), []);
  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => addDays(today, i)), [today]);
  const pastOn = (dayIdx: number) => (m: number) => {
    const dt = new Date(days[dayIdx]);
    dt.setHours(Math.floor(m / 60), m % 60, 0, 0);
    return dt.getTime() <= zonedNow().getTime();
  };
  // start: today at the next free step from now, or tomorrow at 9:00 if today is over
  const start = useMemo(() => {
    const now = zonedNow(), step = readTimeStep();
    const f = firstFree(pastOn(0), step, now.getHours() * 60 + now.getMinutes());
    return f !== null ? { day: 0, min: f } : { day: 1, min: 9 * 60 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [day, setDay] = useState(start.day);
  const [multi, setMulti] = useState<number[]>([]); // 2+ days picked with a hold; empty = one day (`day`)
  const [min, setMin] = useState<number | null>(start.min);
  const [holdI, setHoldI] = useState<number | null>(null); // the square being held: its ring fills over 1 s

  const isMulti = multi.length > 1;
  // with several days, a day whose time has already gone (only ever today) is skipped
  const liveDays = isMulti ? multi.filter((i) => min === null || !pastOn(i)(min)) : [day];
  const skippedToday = isMulti && min !== null && multi.includes(0) && pastOn(0)(min);

  // tell the form whenever the days or time change
  useEffect(() => {
    if (min === null || liveDays.length === 0) { onChange({ valid: false, isMultiDay: isMulti }); return; }
    const first = Math.min(...liveDays);
    const dt = new Date(days[first]);
    dt.setHours(Math.floor(min / 60), min % 60, 0, 0);
    const valid = dt.getTime() > zonedNow().getTime();
    if (liveDays.length > 1) {
      onChange({ scheduledFor: valid ? fromZoned(dt).toISOString() : undefined, valid, isMultiDay: true, selectedDays: liveDays.sort((a, b) => a - b).map((i) => DAY_NAMES[days[i].getDay()]) });
    } else {
      onChange({ scheduledFor: valid ? fromZoned(dt).toISOString() : undefined, valid, isMultiDay: false, selectedDays: [] });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, min, multi.join(",")]);

  const feel = (s: ImpactStyle = ImpactStyle.Light) => { if (!disableHaptics) Haptics.impact({ style: s }).catch(() => {}); };
  // a time that has gone on the new day: jump to the next free step
  const keepTimeAhead = (i: number) => {
    if (min !== null && pastOn(i)(min)) {
      const now = zonedNow();
      setMin(firstFree(pastOn(i), readTimeStep(), now.getHours() * 60 + now.getMinutes()));
    }
  };
  // A tap picks one day. While several days are picked, a tap changes nothing (Mo, Dec 24): the set is only changed
  // by double-tapping or holding a day, or by Clear all.
  const tapDay = (i: number) => { if (multi.length > 1) return; setDay(i); feel(); keepTimeAhead(i); };
  const holdDay = (i: number) => {
    if (i >= MULTI_DAYS) return; // sets stay within the coming week
    feel(ImpactStyle.Medium);
    setMulti((cur) => {
      const base = cur.length ? cur : [day];
      const next = base.includes(i) ? base.filter((x) => x !== i) : [...base, i];
      if (next.length <= 1) { if (next.length === 1) setDay(next[0]); return []; }
      return next;
    });
  };

  // press-and-hold on a square: 1 s = hold; a quick tap = tap; sliding the row cancels both
  const press = useRef<{ t?: ReturnType<typeof setTimeout>; held: boolean; x: number; moved: boolean }>({ held: false, x: 0, moved: false });
  const down = (i: number, e: React.PointerEvent) => {
    press.current = { held: false, x: e.clientX, moved: false };
    clearTimeout(press.current.t);
    setHoldI(i);
    press.current.t = setTimeout(() => { press.current.held = true; setHoldI(null); holdDay(i); }, HOLD_MS);
  };
  const move = (e: React.PointerEvent) => { if (Math.abs(e.clientX - press.current.x) > 8) { press.current.moved = true; clearTimeout(press.current.t); setHoldI(null); } };
  // Double-tap a day = add it to the set (same as holding). The first tap of a double-tap has already made it the only
  // day, so the second tap puts back what was there before and then adds this day. A double-tap on a day already in the set takes it out (Mo, Dec 24).
  const lastTap = useRef<{ i: number; t: number; prev?: { day: number; multi: number[]; min: number | null } }>({ i: -1, t: 0 });
  const addToSet = (i: number, prev: { day: number; multi: number[]; min: number | null }) => {
    setDay(prev.day); setMin(prev.min);
    const base = prev.multi.length ? prev.multi : [prev.day];
    if (i >= MULTI_DAYS) { setMulti(prev.multi); return; }
    feel(ImpactStyle.Medium);
    // already in the set: take it out (with one day left, that day becomes the only one)
    const next = base.includes(i) ? base.filter((x) => x !== i) : [...base, i];
    if (next.length <= 1) { if (next.length === 1) setDay(next[0]); setMulti([]); return; }
    setMulti(next);
  };
  const up = (i: number) => {
    clearTimeout(press.current.t);
    setHoldI(null);
    if (press.current.held || press.current.moved) return;
    const now = Date.now(), last = lastTap.current;
    if (last.i === i && now - last.t < 320 && last.prev) { lastTap.current = { i: -1, t: 0 }; addToSet(i, last.prev); return; }
    lastTap.current = { i, t: now, prev: { day, multi, min } };
    tapDay(i);
  };
  useEffect(() => () => clearTimeout(press.current.t), []);
  // the intro tour "holds" a square: the ring fills for 1 s, then the day joins the set
  useEffect(() => {
    const h = (e: Event) => {
      const i = Number((e as CustomEvent).detail);
      if (!(i >= 0 && i < MULTI_DAYS)) return;
      setHoldI(i);
      setTimeout(() => { setHoldI(null); holdDay(i); }, HOLD_MS);
    };
    window.addEventListener("rr-quick-hold-demo", h);
    return () => window.removeEventListener("rr-quick-hold-demo", h);
  });

  const dayLabel = (i: number) => (i === 0 ? String(tr("book.today")) : i === 1 ? String(tr("layout.tomorrow")) : formatDate(days[i], "EEE d"));
  // the picks only cross out a time when it has gone on every chosen day
  const isPast = (m: number) => (isMulti ? multi.every((i) => pastOn(i)(m)) : pastOn(day)(m));

  return (
    <div className="rr-ruler-wrap" data-deck-control style={{ ["--rr-mode" as any]: modeColor }}>
      <div className="rr-day-chips overflow-x-auto" role="listbox" aria-multiselectable="true" aria-label={String(tr("layout.when"))}>
        {days.map((d, i) => {
          const inSet = isMulti && multi.includes(i);
          return (
            <button key={i} type="button" role="option" aria-selected={isMulti ? inSet : i === day} aria-label={dayLabel(i)}
              onPointerDown={(e) => down(i, e)} onPointerMove={move} onPointerUp={() => up(i)} onPointerCancel={() => { clearTimeout(press.current.t); setHoldI(null); }}
              onContextMenu={(e) => e.preventDefault()}
              onClick={(e) => { if (e.detail === 0) tapDay(i); }}
              className={cn("rr-day-tile", !isMulti && i === day && "rr-day-tile-on", inSet && "rr-day-tile-multi", inSet && i === 0 && skippedToday && "rr-day-tile-skip", holdI === i && i < MULTI_DAYS && "rr-day-tile-holding")}>
              <span className="rr-day-hold" aria-hidden="true" />
              <span className="rr-day-rings" aria-hidden="true"><i /><i /></span>
              <span className="rr-day-ban">{formatDate(d, "EEE")}</span>
              <span className="rr-day-num">{formatDate(d, "d")}</span>
              <span className="rr-day-lab">{i < 2 ? dayLabel(i) : formatDate(d, "MMM")}</span>
            </button>
          );
        })}
      </div>
      <p className="rr-day-hint">{skippedToday ? tr("layout.todaySkipped") : tr("layout.holdDays")}</p>
      <QuickPicks value={min} isPast={isPast} bumpPast={!isMulti} onChange={(m) => { setMin(m); feel(); }} />
    </div>
  );
}

export default TimeRuler;
