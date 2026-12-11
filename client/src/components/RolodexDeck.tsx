import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { tr } from "@/i18n";

/**
 * RolodexDeck — the Create screen's "scroll mode".
 *
 * The main page scrolls normally. When the page header (banner, greeting, tabs) has scrolled away,
 * the deck locks in just below the camera area with a pinned greeting, and from there every
 * scroll step brings the next widget to the middle of the screen. Only the focused widget is
 * shown; a small fan of cards on the left edge shows how many widgets there are and which one you
 * are on. Scrolling back up leaves scroll mode and returns to the main page.
 *
 * Nothing captures touches: it is ordinary page scrolling over a tall spacer, so sliders, the book
 * and the hour row keep their own gestures. While a field is focused the widget never changes
 * (the keyboard moves the page).
 *
 * Each child is one widget. `names` are the fan-card labels.
 */

interface RolodexDeckProps {
  children: ReactNode;
  /** Space kept free at the bottom of the screen (ad banner / nav bar). */
  bottomInset?: number;
  names?: string[];
  /** Pinned at the top while scroll mode is locked in ("Hey Mohammed"). */
  lockedTitle?: ReactNode;
}

const STEP = 240; // how far the page scrolls for one widget
const TITLE_H = 32; // pinned greeting strip
const FAN_W = 40; // room kept for the card fan on the left
const FOCUS_RATIO = 0.42; // where the focused widget sits in the space (0.5 = dead centre)

export function RolodexDeck({ children, bottomInset = 120, names = [], lockedTitle }: RolodexDeckProps) {
  const items = Children.toArray(children);
  const count = items.length;
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [index, setIndex] = useState(0);
  const [locked, setLocked] = useState(false);
  const [lockTop, setLockTop] = useState(8);
  const [stageH, setStageH] = useState(600);
  const [cardH, setCardH] = useState(0);
  const frozen = useRef(false);
  const idxRef = useRef(0);
  idxRef.current = index;
  const lockTopRef = useRef(lockTop);
  lockTopRef.current = lockTop;

  // ---- sizes: the stage fills the screen from just below the camera to the bottom inset ----
  const measure = useCallback(() => {
    const safe = probeRef.current ? probeRef.current.offsetHeight : 0;
    const lt = safe + 8;
    setLockTop(lt);
    setStageH(Math.max(440, Math.round(window.innerHeight - lt - bottomInset)));
  }, [bottomInset]);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, [measure]);

  // height of the focused widget (to place it a little above the middle)
  useLayoutEffect(() => {
    const el = cardRefs.current[index];
    if (!el) return;
    const read = () => setCardH(el.offsetHeight);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [index, count]);

  // ---- the page scroll picks the widget ----
  const offset = () => {
    const t = trackRef.current;
    return t ? lockTopRef.current - t.getBoundingClientRect().top : 0;
  };

  useEffect(() => {
    let raf = 0;
    let idle: ReturnType<typeof setTimeout> | undefined;
    const pick = () => {
      raf = 0;
      if (frozen.current) return;
      const off = offset();
      setLocked(off > 1);
      const next = off <= 0 ? 0 : Math.max(0, Math.min(count - 1, Math.round(off / STEP)));
      setIndex((cur) => (cur === next ? cur : next));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(pick);
      if (idle) clearTimeout(idle);
      // settle on the nearest widget once the scrolling stops
      idle = setTimeout(() => {
        if (frozen.current) return;
        const off = offset();
        const end = (count - 1) * STEP;
        if (off <= 0 || off >= end) return;
        const target = Math.round(off / STEP) * STEP;
        if (Math.abs(target - off) > 2) window.scrollBy({ top: target - off, behavior: "smooth" });
      }, 150);
    };
    // typing: the keyboard moves the page, so the widget must not change under the finger
    const onFocusIn = (e: FocusEvent) => {
      if ((e.target as HTMLElement)?.matches?.("input, textarea, select, [contenteditable=true]")) frozen.current = true;
    };
    const onFocusOut = () => {
      setTimeout(() => {
        const a = document.activeElement as HTMLElement | null;
        frozen.current = !!a && a.matches?.("input, textarea, select, [contenteditable=true]") && !!stageRef.current?.contains(a);
      }, 50);
    };
    pick();
    window.addEventListener("scroll", onScroll, { passive: true });
    stageRef.current?.addEventListener("focusin", onFocusIn);
    stageRef.current?.addEventListener("focusout", onFocusOut);
    const stage = stageRef.current;
    return () => {
      window.removeEventListener("scroll", onScroll);
      stage?.removeEventListener("focusin", onFocusIn);
      stage?.removeEventListener("focusout", onFocusOut);
      if (raf) cancelAnimationFrame(raf);
      if (idle) clearTimeout(idle);
    };
  }, [count]);

  // jump to a widget from the fan
  const go = (k: number) => {
    const t = trackRef.current;
    if (!t) return;
    const trackDocTop = t.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: trackDocTop - lockTop + k * STEP, behavior: "smooth" });
  };

  const bodyH = stageH - TITLE_H;
  // before the lock the widget sits at the top; once locked it settles a little above the middle
  const marginTop = locked ? Math.max(0, Math.round((bodyH - cardH) * FOCUS_RATIO)) : 0;

  return (
    <div ref={trackRef} style={{ height: stageH + (count - 1) * STEP }}>
      <div ref={probeRef} aria-hidden="true" style={{ position: "absolute", visibility: "hidden", height: "env(safe-area-inset-top, 0px)", width: 0 }} />
      <div ref={stageRef} className="rolodex-stage" style={{ height: stageH, top: lockTop }}>
        <div className={`rolodex-title${locked ? " on" : ""}`} style={{ height: TITLE_H }}>
          {lockedTitle}
        </div>

        <div className="rolodex-body" style={{ height: bodyH, paddingLeft: FAN_W }}>
          {items.map((child, k) => (
            <div
              key={k}
              ref={(el) => {
                cardRefs.current[k] = el;
              }}
              className={`rolodex-card${k === index ? " is-focus" : ""}`}
              style={{ marginTop: k === index ? marginTop : 0 }}
            >
              {child}
            </div>
          ))}
        </div>

        {/* the fan of cards on the left edge: one card per widget, the current one pulled out */}
        <div className="rolodex-fan" style={{ top: TITLE_H + bodyH / 2 }} aria-label={tr("rolodex.widgets")}>
          {items.map((_, k) => {
            const ang = (k - (count - 1) / 2) * 17;
            const r = k === index ? 68 : 56;
            return (
              <button
                key={k}
                type="button"
                aria-label={names[k] ?? String(k + 1)}
                className={k === index ? "on" : ""}
                style={{ transform: `rotate(${ang}deg) translateX(${r}px)${k === index ? " scale(1.25)" : ""}` }}
                onClick={() => go(k)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default RolodexDeck;
