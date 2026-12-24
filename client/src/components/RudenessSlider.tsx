import { useRef, useState, useEffect, useLayoutEffect } from "react";
import { getTextSize, TEXT_SIZE_EVENT, type TextSize } from "@/lib/textSize";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { cn } from "@/lib/utils";

import { palette } from "@/lib/theme";
import { tr } from "@/i18n";
/**
 * RudenessSlider — the mode picker. Since Bold Box it is a one-row slot-machine
 * drum (the file keeps its old name so every caller stays the same).
 *
 * Left to right: Rude Mode (5) · Sarcastic (3) · Sympathy (1) · Motivational (2) · Bold Mode (4).
 * Three modes show in the window; the middle one is the chosen one. The levels keep
 * their old numbers (4 was Harsh, 5 was Savage), so saved reminders never change.
 *
 * Rude Mode is Premium only. Free users bounce back with a Premium nudge. Premium
 * users see its face blurred: Reem asks "you sure?" and they hold the reel for
 * 2 seconds to unlock it, every time, unless Settings → "Rude Mode always unlocked".
 *
 * Usage:
 *   <RudenessSlider value={level} onChange={setLevel} isPremium={isPremium} onPremiumPress={…} />
 */

export const RUDENESS_LABELS = [
  { level: 1, emoji: "🤗", label: "Sympathy" },
  { level: 2, emoji: "🙂", label: "Motivational" },
  { level: 3, emoji: "😏", label: "Sarcastic" },
  { level: 4, emoji: "😤", label: "Bold Mode" },
  { level: 5, emoji: "🤬", label: "Rude Mode" },
] as const;

export const RUDENESS_COLORS: Record<number, string> = {
  1: palette.sky,
  2: palette.green,
  3: palette.yellow,
  4: palette.slate, // Bold Mode: dark slate
  5: palette.redDeep,
};

/** Left-to-right order on the reel. */
export const REEL_ORDER = [5, 3, 1, 2, 4] as const;
export const RUDE_LEVEL = 5;
/** Settings switch: skip the 2-second hold for Rude Mode. */
export const RUDE_ALWAYS_KEY = "rude_always_unlocked";
export const RUDE_ALWAYS_EVENT = "rude_always_unlocked_changed";
/** Ask Reem to say a line: window.dispatchEvent(new CustomEvent(REEM_SAY_EVENT, { detail: { text, pose } })) */
export const REEM_SAY_EVENT = "rr-reem-say";
/** Fired after a reminder is made: Rude Mode locks again if its 25 minutes are up. */
export const RUDE_RELOCK_EVENT = "rr-rude-relock";
/** Once unlocked with the hold, Rude Mode stays open this long (also across closing and reopening the app). */
export const RUDE_OPEN_MS = 25 * 60 * 1000; // 25 minutes (Mo, Dec 22)
export const RUDE_OPEN_UNTIL_KEY = "rr_rude_open_until";
export const rudeStillOpen = () => { try { return Date.now() < Number(localStorage.getItem(RUDE_OPEN_UNTIL_KEY) || 0); } catch { return false; } };

const STEP = (58 * Math.PI) / 180; // how far apart the modes sit on the drum
const HOLD_MS = 2000;
const idxOf = (level: number) => { const i = (REEL_ORDER as readonly number[]).indexOf(level); return i < 0 ? 2 : i; };
const rudeAlways = () => { try { return localStorage.getItem(RUDE_ALWAYS_KEY) === "true"; } catch { return false; } };
const reemSay = (text: string, pose?: string) => window.dispatchEvent(new CustomEvent(REEM_SAY_EVENT, { detail: { text, pose } }));

interface RudenessSliderProps {
  /** Current level (1–5). */
  value: number;
  /** Called with the new level once the reel settles on it. */
  onChange: (level: number) => void;
  /** Heading shown above the reel. Pass null to hide. */
  title?: string | null;
  /** Turn off the phone's click feel (on by default). */
  disableHaptics?: boolean;
  /** Extra classes for the outer wrapper. */
  className?: string;
  /** Rude Mode needs Premium. */
  isPremium?: boolean;
  /** Where a free user goes after landing on Rude Mode (the upgrade screen). */
  onPremiumPress?: () => void;
  /** About 2 mm wider (less side padding): the Main puzzle and Full page screens. */
  wide?: boolean;
  /** Quick screen: no side padding at all, so the bezel lines up with the writing area under it */
  flush?: boolean;
}

export function RudenessSlider({ value, onChange, title, disableHaptics = false, className, isPremium = false, onPremiumPress, wide = false, flush = false }: RudenessSliderProps) {
  const [textSize, setTextSize] = useState<TextSize>(() => getTextSize());
  useEffect(() => {
    const h = (e: Event) => setTextSize((e as CustomEvent).detail);
    window.addEventListener(TEXT_SIZE_EVENT, h);
    return () => window.removeEventListener(TEXT_SIZE_EVENT, h);
  }, []);
  const [always, setAlways] = useState(rudeAlways);
  useEffect(() => {
    const h = () => setAlways(rudeAlways());
    window.addEventListener(RUDE_ALWAYS_EVENT, h);
    return () => window.removeEventListener(RUDE_ALWAYS_EVENT, h);
  }, []);

  const winRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(300);
  useLayoutEffect(() => {
    const el = winRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 300));
    ro.observe(el);
    setWidth(el.clientWidth || 300);
    return () => ro.disconnect();
  }, []);

  // Phones start most sideways swipes with a little up/down drift. Without this the page
  // grabs that drift as a scroll and cancels the drag, so the reel felt stuck.
  // Once the finger is clearly going sideways, the reel keeps the whole swipe.
  useEffect(() => {
    const el = winRef.current;
    if (!el) return;
    let sx = 0, sy = 0, side: boolean | null = null;
    const start = (e: TouchEvent) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; side = null; };
    const move = (e: TouchEvent) => {
      const t = e.touches[0];
      const adx = Math.abs(t.clientX - sx), ady = Math.abs(t.clientY - sy);
      if (side === null && (adx > 4 || ady > 4)) side = adx >= ady * 0.8;
      if (side && e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    return () => { el.removeEventListener("touchstart", start); el.removeEventListener("touchmove", move); };
  }, []);

  const [pos, setPos] = useState(() => idxOf(value));
  const posRef = useRef(pos);
  const lastIdx = useRef(Math.round(pos));
  const anim = useRef<number | null>(null);
  const dragging = useRef(false);
  // Rude Mode waiting for the 2-second hold (the reel shows it, the form still has the old level)
  const [pending, setPending] = useState(false);
  const [hold, setHold] = useState(0);
  const [shake, setShake] = useState(false);
  const holdRaf = useRef<number | null>(null);

  const feel = (style: ImpactStyle) => { if (!disableHaptics) Haptics.impact({ style }).catch(() => {}); };
  const setP = (p: number) => {
    posRef.current = p;
    setPos(p);
    const r = Math.round(p);
    if (r !== lastIdx.current) {
      lastIdx.current = r;
      if (REEL_ORDER[r] === RUDE_LEVEL) { feel(ImpactStyle.Heavy); setTimeout(() => feel(ImpactStyle.Heavy), 90); }
      else feel(ImpactStyle.Light);
    }
  };

  const settle = (t: number) => {
    const level = REEL_ORDER[t];
    if (level !== RUDE_LEVEL) { setPending(false); if (level !== value) onChange(level); return; }
    if (!isPremium) {
      reemSay(String(tr("reem.rudePremium")), "standingArmsCrossedSideways");
      setTimeout(() => { animateTo(idxOf(3)); onPremiumPress?.(); }, 650);
      return;
    }
    // Settings switch, or the guided tour putting back a saved Rude Mode: no hold needed
    if (always || (window as any).__rrTour || rudeStillOpen()) { setPending(false); if (value !== RUDE_LEVEL) onChange(RUDE_LEVEL); return; }
    if (value === RUDE_LEVEL) return; // already unlocked and chosen
    setPending(true);
    reemSay(String(tr("reem.rudeAsk")), "sittingForwardArmsCrossed");
  };

  const animateTo = (t: number, done?: () => void) => {
    if (anim.current) cancelAnimationFrame(anim.current);
    const s = posRef.current, t0 = performance.now();
    const step = (n: number) => {
      const u = Math.min(1, (n - t0) / 320), e = 1 - Math.pow(1 - u, 3);
      setP(s + (t - s) * e);
      if (u < 1) anim.current = requestAnimationFrame(step); else { anim.current = null; done?.(); }
    };
    anim.current = requestAnimationFrame(step);
  };
  const goTo = (t: number) => { const c = Math.max(0, Math.min(REEL_ORDER.length - 1, t)); animateTo(c, () => settle(c)); };

  // The level changed from outside (saved default, tour, another screen): roll there.
  useEffect(() => {
    if (dragging.current || pending) return;
    const t = idxOf(value);
    if (Math.abs(posRef.current - t) > 0.01) animateTo(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  useEffect(() => () => { if (anim.current) cancelAnimationFrame(anim.current); if (holdRaf.current) cancelAnimationFrame(holdRaf.current); }, []);

  // After each Lock it in / Create, Rude Mode asks for the 2-second hold again (unless always unlocked):
  // the reel stays on Rude Mode with the face blurred, and the form drops back to Sarcastic until the hold.
  const valueRef = useRef(value);
  valueRef.current = value;
  useEffect(() => {
    const h = () => {
      if (valueRef.current !== RUDE_LEVEL || rudeAlways() || !isPremium || rudeStillOpen()) return;
      (window as any).__rrQuietModeUntil = Date.now() + 1500; // no "Sarcastic" reaction for the relock
      setPending(true);
      onChange(3);
    };
    window.addEventListener(RUDE_RELOCK_EVENT, h);
    return () => window.removeEventListener(RUDE_RELOCK_EVENT, h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPremium, onChange]);

  // ── 2-second hold to unlock Rude Mode ──
  const stopHold = () => { if (holdRaf.current) cancelAnimationFrame(holdRaf.current); holdRaf.current = null; setHold(0); };
  const startHold = () => {
    const t0 = performance.now(); let lastBuzz = 0;
    const step = (n: number) => {
      const u = Math.min(1, (n - t0) / HOLD_MS);
      setHold(u);
      if (n - lastBuzz > 160) { lastBuzz = n; feel(ImpactStyle.Light); }
      if (u < 1) { holdRaf.current = requestAnimationFrame(step); return; }
      holdRaf.current = null; setHold(0); setPending(false);
      feel(ImpactStyle.Heavy); setTimeout(() => feel(ImpactStyle.Heavy), 90);
      setShake(true); setTimeout(() => setShake(false), 400);
      onChange(RUDE_LEVEL);
      try { localStorage.setItem(RUDE_OPEN_UNTIL_KEY, String(Date.now() + RUDE_OPEN_MS)); } catch {} // open for 25 minutes
      (window as any).__rrQuietModeUntil = Date.now() + 1500; // Reem's "Alright. You asked for it." is the only line
      reemSay(String(tr("reem.rudeGo")), "fistBumpStandingAngry");
    };
    holdRaf.current = requestAnimationFrame(step);
  };

  // ── drag ──
  const drag = useRef({ x: 0, p: 0, moved: false, lx: 0, lt: 0, v: 0 });
  const itemW = width * 0.42;
  const dragW = width * 0.3; // finger travel for one mode (shorter = lighter reel)
  const onDown = (e: React.PointerEvent) => {
    if (anim.current) cancelAnimationFrame(anim.current);
    dragging.current = true;
    drag.current = { x: e.clientX, p: posRef.current, moved: false, lx: e.clientX, lt: performance.now(), v: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (pending && Math.round(posRef.current) === idxOf(RUDE_LEVEL)) startHold();
  };
  const onMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    const dx = e.clientX - drag.current.x;
    if (!drag.current.moved && Math.abs(dx) > 5) { drag.current.moved = true; stopHold(); }
    if (!drag.current.moved) return;
    const now = performance.now(), dt = now - drag.current.lt;
    if (dt > 0) { drag.current.v = 0.7 * drag.current.v + 0.3 * ((e.clientX - drag.current.lx) / dt); drag.current.lx = e.clientX; drag.current.lt = now; }
    let p = drag.current.p - dx / dragW;
    const rudeLocked = !(isPremium && (always || value === RUDE_LEVEL || rudeStillOpen()));
    if (p < 1 && rudeLocked) p = 1 - (1 - p) * 0.3; // heavier toward Rude Mode
    setP(Math.max(-0.2, Math.min(REEL_ORDER.length - 0.8, p)));
  };
  const onUp = () => {
    if (!dragging.current) return;
    dragging.current = false;
    stopHold();
    if (!drag.current.moved) return;
    setPending(false);
    // a quick flick moves at least one mode, even if the finger barely travelled
    let t = Math.round(posRef.current);
    const v = drag.current.v; // px per ms, + = finger moving right
    if (Math.abs(v) > 0.35 && t === Math.round(drag.current.p)) t += v > 0 ? -1 : 1;
    goTo(t);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setPending(false);
    goTo(Math.round(posRef.current) + (e.key === "ArrowRight" ? 1 : -1));
  };

  // ── sizes ──
  const sizeScale = { normal: 1, large: 1.15, xlarge: 1.3 }[textSize] ?? 1;
  const isTablet = typeof window !== "undefined" && window.innerWidth >= 768;
  const H = Math.round((60 + (sizeScale - 1) * 60) * (isTablet ? 1.3 : 1)); // slim wheel (Mo, Dec 23: 60 px; was 92, first version 118); iPad ×1.3
  const faceSize = Math.round(Math.max(24, Math.min(38, H * 0.41))); // faces scale with the wheel
  const wordMax = Math.max(12, Math.round(H * 0.2));
  const R = width / 2;
  const chosen = RUDENESS_LABELS.find((l) => l.level === REEL_ORDER[Math.round(pos)]) ?? RUDENESS_LABELS[0];
  const rudeBlurred = !isPremium || (pending || (value !== RUDE_LEVEL && !always && !rudeStillOpen()));

  return (
    <div className={cn("-mt-1", className)} dir="ltr">
      <div className={cn(flush ? "px-0" : wide ? "px-2" : "px-3", "pt-3 pb-3 app-slider-panel rounded-lg")}>
        {title !== null && <p className="text-sm font-medium text-app-slider-text mb-3">{title ?? tr("rudeness.title")}</p>}
        <div className="rr-reel-bezel" style={{ marginInline: wide || flush ? 0 : 4 }}>
          <div
            ref={winRef}
            className={cn("rr-reel", shake && "rr-reel-shake")}
            style={{ height: H }}
            role="slider"
            tabIndex={0}
            aria-label={String(title ?? tr("rudeness.title"))}
            aria-valuemin={1}
            aria-valuemax={5}
            aria-valuenow={value}
            aria-valuetext={String(tr(`rudeness.l${chosen.level}`))}
            onKeyDown={onKey}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            {REEL_ORDER.map((level, i) => {
              const th = (i - pos) * STEP;
              if (Math.abs(th) >= Math.PI / 2) return null;
              const c = Math.cos(th);
              const item = RUDENESS_LABELS.find((l) => l.level === level)!;
              const word = String(tr(`rudeness.l${level}`));
              // Shrink long words (other languages) to fit; never break them
              const fitPx = (itemW * 0.92) / Math.max(4, word.length * 0.56);
              const wordPx = Math.min(wordMax, fitPx / sizeScale);
              const isRude = level === RUDE_LEVEL;
              return (
                <div
                  key={level}
                  className="rr-reel-item"
                  style={{ width: itemW, left: R + R * Math.sin(th) - itemW / 2, transform: `scaleX(${Math.max(0.05, c)}) scale(${0.82 + 0.18 * c})` }}
                >
                  <span style={{ fontSize: wordPx, whiteSpace: "nowrap" }}>{word}</span>
                  <span className={cn("rr-reel-face", isRude && rudeBlurred && "rr-reel-blur")} style={{ fontSize: faceSize }}>{item.emoji}</span>
                  {isRude && !isPremium && <span className="rr-reel-premium">{tr("reel.premium")}</span>}
                </div>
              );
            })}
            <div className="rr-reel-shade" />
            {pending && (
              <>
                <div className="rr-reel-ring" style={{ ["--p" as any]: `${hold * 100}%`, opacity: hold > 0 ? 1 : 0, width: H - 6, height: H - 6, margin: `${-(H - 6) / 2}px 0 0 ${-(H - 6) / 2}px` }} />
                <span className="rr-reel-hint">{tr("reel.hold")}</span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default RudenessSlider;
