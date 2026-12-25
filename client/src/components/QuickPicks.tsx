// QuickPicks: four everyday times (Morning, Lunch, After work, Evening) and the time with − / + under them.
// Used under the date book (Main puzzle + Full page) and on the Quick screen (Dec 24).
// Steps are 30 minutes, or 15 if Settings → Time steps says so. Tap the time to confirm.
import { useEffect, useRef, useState } from "react";
import { formatDate } from "@/i18n/dates";
import { tr, trList } from "@/i18n";
import { cn } from "@/lib/utils";

export const TIME_STEP_KEY = "rr_time_step";
export const TIME_STEP_EVENT = "rr-time-step";
export const readTimeStep = (): 15 | 30 => { try { return localStorage.getItem(TIME_STEP_KEY) === "15" ? 15 : 30; } catch { return 30; } };
export const QUICK_PICKS = [
  { key: "morning", min: 9 * 60 },
  { key: "lunch", min: 12 * 60 + 30 },
  { key: "afterWork", min: 17 * 60 + 30 },
  { key: "evening", min: 20 * 60 },
] as const;
/** − / + button: a tap moves one step; holding for 1 second starts scrubbing (faster the longer you hold).
 *  Lifting the finger stops it. A tap never scrubs, and a hold never adds an extra step at the end. */
function HoldStep({ onStep, children, label, off, looksOff = off, glow, onBlocked }: {
  onStep: () => void; children: React.ReactNode; label: string;
  /** can't go further (the past, or the end of the day): dashed and crossed out; a tap shakes it */
  off?: boolean; looksOff?: boolean; glow?: number; onBlocked?: () => void;
}) {
  const step = useRef(onStep);
  step.current = onStep; // always the newest time, so a scrub keeps counting from where it is
  const offRef = useRef(off); offRef.current = off;
  const blocked = useRef(onBlocked); blocked.current = onBlocked;
  const [shake, setShake] = useState(0);
  const [shaking, setShaking] = useState(false); // only while it plays (a leftover class would replay when the window reopens)
  useEffect(() => { if (!shake) return; setShaking(true); const t = setTimeout(() => setShaking(false), 400); return () => clearTimeout(t); }, [shake]);
  const tap = () => { if (offRef.current) { setShake((n) => n + 1); blocked.current?.(); } else step.current(); };
  const t = useRef<{ wait?: ReturnType<typeof setTimeout>; tick?: ReturnType<typeof setTimeout>; held: boolean }>({ held: false });
  const stop = () => { clearTimeout(t.current.wait); clearTimeout(t.current.tick); };
  useEffect(() => stop, []);
  const scrub = (n: number) => {
    step.current();
    t.current.tick = setTimeout(() => scrub(n + 1), n < 6 ? 220 : n < 16 ? 130 : 70);
  };
  return (
    <button
      type="button"
      key={shaking ? `s${shake}` : glow ? `g${glow}` : "b"}
      className={cn("rr-qp-step", looksOff && "rr-qp-step-off", shaking && "rr-qp-step-shake", !!glow && !looksOff && "rr-qp-step-glow")}
      aria-label={label}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        t.current.held = false;
        stop();
        t.current.wait = setTimeout(() => { t.current.held = true; scrub(0); }, 1000);
      }}
      onPointerUp={() => { stop(); if (!t.current.held) tap(); t.current.held = false; }}
      onPointerCancel={() => { stop(); t.current.held = false; }}
      onContextMenu={(e) => e.preventDefault()}
      // keyboard / screen readers: Enter or Space = one step
      onClick={(e) => { if (e.detail === 0) tap(); }}
      style={{ touchAction: "none", WebkitUserSelect: "none", userSelect: "none", WebkitTouchCallout: "none" } as React.CSSProperties}
    >{children}</button>
  );
}
const clockText = (m: number) => formatDate(new Date(2000, 0, 1, Math.floor(m / 60), m % 60), "h:mm a");
/** "9:00" big, "AM" small (in 24-hour languages there is no AM/PM, so it's just the time) */
export const ClockParts = ({ m }: { m: number }) => {
  const d = new Date(2000, 0, 1, Math.floor(m / 60), m % 60);
  const full = formatDate(d, "h:mm a"), hm = formatDate(d, "h:mm");
  const rest = full.startsWith(hm) ? full.slice(hm.length).trim() : "";
  return rest ? <>{hm}<em className="rr-qp-ampm">{rest}</em></> : <>{full}</>;
};

export function useTimeStep() {
  const [step, setStep] = useState<15 | 30>(readTimeStep);
  useEffect(() => { const h = () => setStep(readTimeStep()); window.addEventListener(TIME_STEP_EVENT, h); return () => window.removeEventListener(TIME_STEP_EVENT, h); }, []);
  return step;
}

/** The first step that hasn't passed yet, from `from` (default 9:00 AM). null if the whole day has passed. */
export function firstFree(isPast: (m: number) => boolean, step: number, from = 9 * 60): number | null {
  for (let m = Math.ceil(from / step) * step; m <= 24 * 60 - step; m += step) if (!isPast(m)) return m;
  return null;
}

export function QuickPicks({ value, isPast, onChange, onConfirm, onClearAll, className, bumpPast = true, locked = false, onLocked, autoFill = false }: {
  value: number | null;
  isPast: (m: number) => boolean;
  onChange: (m: number) => void;
  onConfirm?: () => void;
  /** date book: a small "Clear all" at the top left (clears the days and the time) */
  onClearAll?: () => void;
  className?: string;
  /** move a time that's already gone to the next open slot. Only when the time is for today alone;
   *  with several days picked the time stays and today is just skipped (as before) */
  bumpPast?: boolean;
  /** date book: nothing stamped yet. The picks look normal but a tap only points at the week strip */
  locked?: boolean;
  onLocked?: () => void;
  /** date book: when today is stamped and no time is picked yet, show the earliest open time by itself */
  autoFill?: boolean;
}) {
  const step = useTimeStep();
  const [pulse, setPulse] = useState(false);
  const [glow, setGlow] = useState(0);
  const [glowing, setGlowing] = useState(false); // +step glows for its 3 pulses, then the class comes off
  useEffect(() => { if (!glow) return; setGlowing(true); const t = setTimeout(() => setGlowing(false), 3400); return () => clearTimeout(t); }, [glow]);
  // Limits: −step can't go into the past (or before midnight); +step stops at the last slot of the day
  const lower = value === null ? null : Math.round((value - step) / step) * step;
  const pastWall = lower !== null && lower >= 0 && isPast(lower);
  // At the past wall, −step still looks normal until it's tapped: the first tap brings Reem, then it greys out
  const [wallWarned, setWallWarned] = useState(false);
  const wallHit = !locked && pastWall;
  useEffect(() => { if (!wallHit) setWallWarned(false); }, [wallHit]);
  const atMin = !locked && lower !== null && (lower < 0 || pastWall);
  const minLooksOff = atMin && (!pastWall || wallWarned);
  const atMax = !locked && value !== null && value + step > 24 * 60 - step;
  const edge = minLooksOff ? (pastWall ? tr("book.earliestToday") : tr("book.startOfDay")) : atMax ? tr("book.lastTime") : "";
  // The picked time is already in the past (it was picked on another day, then today was stamped or
  // opened, or the clock moved on): jump to the earliest time still open today
  useEffect(() => {
    if (locked || !bumpPast) return;
    if (value === null) {
      // isPast(0) is only true when the day is today (midnight has passed)
      if (autoFill && isPast(0)) { const f = firstFree(isPast, step, 0); if (f !== null) onChange(f); }
      return;
    }
    if (!isPast(value)) return;
    const f = firstFree(isPast, step, 0);
    if (f !== null && f !== value) onChange(f);
  });
  // Reem walks in with the line. This one is too important to miss, so he comes even if his pop-ins are off
  const say = (line: string) => {
    window.dispatchEvent(new CustomEvent("rr-reem-say", { detail: { text: line, pose: "standingArmsCrossedSideways", force: true } }));
  };
  const reemTomorrow = () => {
    const lines = trList("reem.pastPick");
    const raw = lines.length ? lines[Math.floor(Math.random() * lines.length)] : "That ship has sailed. Pick a later time or try tomorrow.";
    say(String(raw));
  };
  const reemPast = () => {
    const lines = trList("reem.pastTime");
    const raw = lines.length ? lines[Math.floor(Math.random() * lines.length)] : "That ship has sailed. Tap +30 and catch the next one.";
    say(String(raw).replace(/\+30/g, `+${step}`));
    setGlow((n) => n + 1);
    setWallWarned(true);
  };
  const setTime = (m: number) => { if (locked) { onLocked?.(); return; } if (m < 0 || m > 24 * 60 - step || isPast(m)) return; onChange(m); };
  const nudge = (d: number) => {
    if (locked) { onLocked?.(); return; }
    if (value === null || isPast(value)) { const f = firstFree(isPast, step, value === null ? 9 * 60 : 0); if (f !== null) setTime(f); return; }
    const m = Math.round((value + d) / step) * step;
    if (d < 0 && isPast(m)) return;
    setTime(m);
  };
  return (
    <div className={cn("rr-qp", className)}>
      {onClearAll && (
        <div className="rr-qp-head">
          <button type="button" className="rr-qp-clear" onClick={onClearAll}>{tr("layout.clearAll")}</button>
        </div>
      )}
      <div className="rr-qp-picks">
        {QUICK_PICKS.map((p) => {
          const past = isPast(p.min);
          return (
            <button key={p.key} type="button" aria-disabled={past || undefined} onClick={() => (locked ? onLocked?.() : past ? reemTomorrow() : setTime(p.min))}
              className={cn("rr-qp-pick", value === p.min && "rr-qp-on", past && "rr-qp-past")}>
              <small>{tr(`book.${p.key}`)}</small>
              <span><ClockParts m={p.min} /></span>
            </button>
          );
        })}
      </div>
      <div className="rr-qp-tune">
        <HoldStep onStep={() => nudge(-step)} label={`− ${step}`} off={atMin} looksOff={minLooksOff} onBlocked={pastWall ? reemPast : undefined}>−{step}<em className="rr-qp-min">{tr("book.min")}</em></HoldStep>
        <button type="button" className={cn("rr-qp-time", pulse && "rr-qp-pulse", value !== null && isPast(value) && "rr-qp-time-past")} disabled={value === null}
          onClick={() => { setPulse(true); setTimeout(() => setPulse(false), 450); onConfirm?.(); }}>
          {value === null ? "– – : – –" : <span key={value} className="rr-qp-hl"><ClockParts m={value} /></span>}
        </button>
        <HoldStep onStep={() => nudge(step)} label={`+ ${step}`} off={atMax} glow={glowing ? glow : 0}>+{step}<em className="rr-qp-min">{tr("book.min")}</em></HoldStep>
      </div>
      <div className="rr-qp-edge" aria-live="polite">{edge}</div>
    </div>
  );
}

export default QuickPicks;
