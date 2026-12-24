// Quick layout "When?": a row of tear-off calendar squares (Dec 24, option C) and a tape-measure ruler you slide under a red needle.
// 15-minute steps over the whole day. A light tick on every step, a stronger one on each hour.
// Starts today at the next 15 minutes from now. Remount it (key) to reset after Lock it in.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { addDays } from "date-fns";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { zonedNow, fromZoned } from "@/lib/timeZone";
import { formatDate } from "@/i18n/dates";
import { tr } from "@/i18n";
import { cn } from "@/lib/utils";

const SLOTS = 96;   // 24 h × 4
const TW = 12;      // px between ticks
const DAYS = 14;

export interface RulerResult { scheduledFor?: string; valid: boolean; }

function startPoint() {
  const now = zonedNow();
  const slot = Math.floor((now.getHours() * 60 + now.getMinutes()) / 15) + 1;
  return slot >= SLOTS ? { day: 1, slot: 0 } : { day: 0, slot };
}
const timeText = (slot: number) => {
  const d = new Date(2000, 0, 1, Math.floor(slot / 4), (slot % 4) * 15);
  return formatDate(d, "h:mm a");
};

export function TimeRuler({ onChange, disableHaptics = false }: { onChange: (r: RulerResult) => void; disableHaptics?: boolean }) {
  const start = useMemo(startPoint, []);
  const [day, setDay] = useState(start.day);
  const [slot, setSlot] = useState(start.slot);
  const [live, setLive] = useState(start.slot);
  const today = useMemo(() => zonedNow(), []);
  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => addDays(today, i)), [today]);

  const ruRef = useRef<HTMLDivElement>(null);
  const lastIdx = useRef(start.slot);
  const settleT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chipsRef = useRef<HTMLDivElement>(null);

  // put the needle on the starting time
  useLayoutEffect(() => { if (ruRef.current) ruRef.current.scrollLeft = start.slot * TW; }, [start.slot]);

  // tell the form whenever the day or time settles
  useEffect(() => {
    const dt = new Date(days[day]);
    dt.setHours(Math.floor(slot / 4), (slot % 4) * 15, 0, 0);
    const valid = dt.getTime() > zonedNow().getTime();
    onChange({ scheduledFor: valid ? fromZoned(dt).toISOString() : undefined, valid });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, slot]);
  useEffect(() => () => { if (settleT.current) clearTimeout(settleT.current); }, []);

  const feel = (s: ImpactStyle) => { if (!disableHaptics) Haptics.impact({ style: s }).catch(() => {}); };
  const onScroll = () => {
    const el = ruRef.current;
    if (!el) return;
    const i = Math.max(0, Math.min(SLOTS - 1, Math.round(el.scrollLeft / TW)));
    if (i !== lastIdx.current) { lastIdx.current = i; feel(i % 4 === 0 ? ImpactStyle.Medium : ImpactStyle.Light); }
    setLive(i);
    if (settleT.current) clearTimeout(settleT.current);
    settleT.current = setTimeout(() => setSlot(i), 110);
  };
  const pickDay = (i: number) => { setDay(i); feel(ImpactStyle.Light); };

  const dt = new Date(days[day]);
  dt.setHours(Math.floor(live / 4), (live % 4) * 15, 0, 0);
  const passed = dt.getTime() <= zonedNow().getTime();
  const dayLabel = (i: number) => (i === 0 ? String(tr("book.today")) : i === 1 ? String(tr("layout.tomorrow")) : formatDate(days[i], "EEE d"));

  return (
    <div className="rr-ruler-wrap" data-deck-control>
      <div ref={chipsRef} className="rr-day-chips overflow-x-auto" role="listbox" aria-label={String(tr("layout.when"))}>
        {days.map((d, i) => (
          <button key={i} type="button" role="option" aria-selected={i === day} aria-label={dayLabel(i)} onClick={() => pickDay(i)} className={cn("rr-day-tile", i === day && "rr-day-tile-on")}>
            <span className="rr-day-rings" aria-hidden="true"><i /><i /></span>
            <span className="rr-day-ban">{formatDate(d, "EEE")}</span>
            <span className="rr-day-num">{formatDate(d, "d")}</span>
            <span className="rr-day-lab">{i < 2 ? dayLabel(i) : formatDate(d, "MMM")}</span>
          </button>
        ))}
      </div>
      <div className="rr-ruler">
        <div className={cn("rr-ruler-time", passed && "rr-ruler-time-passed")} aria-live="polite">{timeText(live)}</div>
        <div
          ref={ruRef}
          className="rr-ruler-track overflow-x-auto"
          onScroll={onScroll}
          role="slider"
          tabIndex={0}
          aria-label={String(tr("layout.time"))}
          aria-valuemin={0}
          aria-valuemax={SLOTS - 1}
          aria-valuenow={live}
          aria-valuetext={timeText(live)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            const n = Math.max(0, Math.min(SLOTS - 1, live + (e.key === "ArrowRight" ? 1 : -1)));
            ruRef.current?.scrollTo({ left: n * TW, behavior: "smooth" });
          }}
        >
          <div className="rr-ruler-spacer" />
          {Array.from({ length: SLOTS }, (_, i) => {
            const hr = i % 4 === 0;
            const h = i / 4;
            return (
              <div key={i} className={cn("rr-ruler-tick", hr && "rr-ruler-tick-hr")} style={{ width: TW }}>
                {hr && <span>{formatDate(new Date(2000, 0, 1, h), "h a").replace(/\s?(AM|PM)$/i, (m) => m.trim()[0].toLowerCase())}</span>}
              </div>
            );
          })}
          <div className="rr-ruler-spacer" />
        </div>
        <div className="rr-ruler-needle" aria-hidden="true" />
      </div>
      {passed && <p className="rr-ruler-warn">{tr("layout.timePassed")}</p>}
    </div>
  );
}

export default TimeRuler;
