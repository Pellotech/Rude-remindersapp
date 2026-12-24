// Quick layout "When?": a row of tear-off calendar squares, then the quick picks (Morning / Lunch /
// After work / Evening) with − / + (Dec 24, option A: the picks replace the old tape-measure ruler).
// Starts on today at the next free step (or tomorrow if today is over). Remount it (key) to reset after Lock it in.
import { useEffect, useMemo, useState } from "react";
import { addDays } from "date-fns";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { zonedNow, fromZoned } from "@/lib/timeZone";
import { formatDate } from "@/i18n/dates";
import { tr } from "@/i18n";
import { cn } from "@/lib/utils";
import { QuickPicks, firstFree, readTimeStep } from "@/components/QuickPicks";

const DAYS = 14;

export interface RulerResult { scheduledFor?: string; valid: boolean; }

export function TimeRuler({ onChange, disableHaptics = false }: { onChange: (r: RulerResult) => void; disableHaptics?: boolean }) {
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
  const [min, setMin] = useState<number | null>(start.min);

  // tell the form whenever the day or time changes
  useEffect(() => {
    if (min === null) { onChange({ valid: false }); return; }
    const dt = new Date(days[day]);
    dt.setHours(Math.floor(min / 60), min % 60, 0, 0);
    const valid = dt.getTime() > zonedNow().getTime();
    onChange({ scheduledFor: valid ? fromZoned(dt).toISOString() : undefined, valid });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, min]);

  const feel = () => { if (!disableHaptics) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); };
  const pickDay = (i: number) => {
    setDay(i); feel();
    // moving to today with a time that has already gone: jump to the next free step
    if (min !== null && pastOn(i)(min)) {
      const now = zonedNow();
      setMin(firstFree(pastOn(i), readTimeStep(), now.getHours() * 60 + now.getMinutes()));
    }
  };
  const dayLabel = (i: number) => (i === 0 ? String(tr("book.today")) : i === 1 ? String(tr("layout.tomorrow")) : formatDate(days[i], "EEE d"));

  return (
    <div className="rr-ruler-wrap" data-deck-control>
      <div className="rr-day-chips overflow-x-auto" role="listbox" aria-label={String(tr("layout.when"))}>
        {days.map((d, i) => (
          <button key={i} type="button" role="option" aria-selected={i === day} aria-label={dayLabel(i)} onClick={() => pickDay(i)} className={cn("rr-day-tile", i === day && "rr-day-tile-on")}>
            <span className="rr-day-rings" aria-hidden="true"><i /><i /></span>
            <span className="rr-day-ban">{formatDate(d, "EEE")}</span>
            <span className="rr-day-num">{formatDate(d, "d")}</span>
            <span className="rr-day-lab">{i < 2 ? dayLabel(i) : formatDate(d, "MMM")}</span>
          </button>
        ))}
      </div>
      <QuickPicks value={min} isPast={pastOn(day)} onChange={(m) => { setMin(m); feel(); }} />
    </div>
  );
}

export default TimeRuler;
