import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { tr } from "@/i18n";

/**
 * RolodexDeck — the Create screen's "scroll mode".
 *
 * The main page scrolls normally. When the page header (banner, greeting, tabs) has scrolled away,
 * the deck locks in just below the camera area with a pinned greeting. From there the page no
 * longer scrolls: a swipe (or mouse wheel) moves exactly ONE widget, there is no momentum, so a
 * hard flick can never skip a widget. Only the focused widget is shown, centred on the screen; a
 * small fan of cards on the left edge shows how many there are and which one you are on.
 *
 * Swiping down on the first widget leaves scroll mode and scrolls back up to the main page.
 * Sideways gestures (slider, book, hour row) and typing are never touched.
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

const TITLE_H = 32; // pinned greeting strip
const FOCUS_RATIO = 0.42; // where the focused widget sits in the space (0.5 = dead centre)
const LOCK_EXTRA = 120; // page scroll the locked stage can absorb
const LOCK_Y = 40; // where the page is held while locked
const SWIPE_PX = 70; // finger travel for one step
const WHEEL_PX = 60; // mouse-wheel travel for one step
const COOLDOWN = 260; // ms between steps, so one hard flick = one widget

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

  // ---- scroll mode ----
  const offset = () => {
    const t = trackRef.current;
    return t ? lockTopRef.current - t.getBoundingClientRect().top : 0;
  };
  const lockedRef = useRef(false);
  const exitingRef = useRef(false);
  const lastStep = useRef(0);

  const step = useCallback(
    (dir: 1 | -1) => {
      if (Date.now() - lastStep.current < COOLDOWN) return;
      lastStep.current = Date.now();
      setIndex((cur) => Math.max(0, Math.min(count - 1, cur + dir)));
    },
    [count],
  );

  const exitMode = useCallback(() => {
    const t = trackRef.current;
    if (!t) return;
    exitingRef.current = true;
    const docTop = t.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: Math.max(0, docTop - lockTopRef.current - 300), behavior: "smooth" });
    setTimeout(() => (exitingRef.current = false), 900);
  }, []);

  useEffect(() => {
    const typing = () => {
      const a = document.activeElement as HTMLElement | null;
      return !!a && !!a.matches?.("input, textarea, select, [contenteditable=true]") && !!stageRef.current?.contains(a);
    };
    const dialogOpen = () => !!document.querySelector("[role=dialog], [role=alertdialog]");

    // lock state follows the page position; while locked the page is held in place
    let touching = false;
    const onScroll = () => {
      const off = offset();
      // a sideways swipe that drifts a little up/down must not drag the page out of scroll mode
      if (touching && lockedRef.current && !exitingRef.current && off < LOCK_Y) {
        const t0 = trackRef.current;
        if (t0) window.scrollTo(0, t0.getBoundingClientRect().top + window.scrollY - lockTopRef.current + LOCK_Y);
        return;
      }
      const nowLocked = off > 2;
      if (nowLocked !== lockedRef.current) {
        lockedRef.current = nowLocked;
        setLocked(nowLocked);
        if (!nowLocked) setIndex(0);
      }
      if (nowLocked && !exitingRef.current && off > LOCK_Y + 30) {
        const t = trackRef.current;
        if (t) window.scrollTo(0, t.getBoundingClientRect().top + window.scrollY - lockTopRef.current + LOCK_Y);
      }
    };

    // touch: one step per swipe, no momentum
    let sx = 0, sy = 0, ly = 0, acc = 0;
    let mode: "none" | "v" | "h" = "none";
    let nativeOk = false; // finger started on something that scrolls/drags sideways by itself (hour row, slider, text box)
    let strict = false; // started on the date book / a control: needs a straighter swipe
    const onEnd = () => { touching = false; };
    const onStart = (e: TouchEvent) => {
      touching = true;
      const el = e.target as Element | null;
      strict = !!(el && el.closest && el.closest("[data-deck-control]"));
      nativeOk = !!(el && el.closest && el.closest(".overflow-x-auto, input, textarea, select, [role=slider], [data-orientation]"));
      sx = e.touches[0].clientX;
      sy = ly = e.touches[0].clientY;
      acc = 0;
      mode = "none";
    };
    const onMove = (e: TouchEvent) => {
      if (!lockedRef.current || typing() || dialogOpen()) return;
      const t = e.touches[0];
      const adx = Math.abs(t.clientX - sx);
      const ady = Math.abs(t.clientY - sy);
      // on the date book / controls: any real sideways travel (either direction) kills the widget change for this whole swipe
      if (strict && adx >= 22) { mode = "h"; acc = 0; }
      if (mode === "none") {
        const need = strict ? 16 : 6; // strict: wait for more travel so early finger jitter can't decide
        if (adx < need && ady < need) { if (!nativeOk && e.cancelable) e.preventDefault(); return; }
        mode = ady > adx * (strict ? 2 : 1.2) ? "v" : "h";
      }
      // sideways / undecided gestures: keep the phone from also scrolling the page up or down (that was the "creep")
      if (mode !== "v") { if (!nativeOk && e.cancelable) e.preventDefault(); return; } // sideways gestures belong to the slider, the book and the hour row
      const dy = ly - t.clientY; // >0 = finger moving up = next widget
      ly = t.clientY;
      if (idxRef.current === 0 && t.clientY - sy > 12) {
        // pulling down on the first widget: leave scroll mode and go back up the main page
        e.preventDefault();
        if (!exitingRef.current) exitMode();
        return;
      }
      e.preventDefault();
      acc += dy;
      if (Math.abs(acc) >= (strict ? 90 : SWIPE_PX)) {
        step(acc > 0 ? 1 : -1);
        acc = 0;
      }
    };
    // wheel (web / iPad with trackpad)
    let wacc = 0;
    let wt: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (e: WheelEvent) => {
      if (!lockedRef.current || typing() || dialogOpen()) return;
      e.preventDefault();
      wacc += e.deltaY;
      if (wt) clearTimeout(wt);
      wt = setTimeout(() => (wacc = 0), 200);
      if (Math.abs(wacc) >= WHEEL_PX) {
        if (wacc < 0 && idxRef.current === 0) {
          if (!exitingRef.current) exitMode();
        } else step(wacc > 0 ? 1 : -1);
        wacc = 0;
      }
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd, { passive: true });
    document.addEventListener("touchcancel", onEnd, { passive: true });
    document.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
      document.removeEventListener("wheel", onWheel);
      if (wt) clearTimeout(wt);
    };
  }, [step, exitMode]);

  // jump to a widget from the fan
  const go = (k: number) => {
    const t = trackRef.current;
    if (!t) return;
    if (!lockedRef.current) {
      const docTop = t.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: docTop - lockTop + LOCK_Y, behavior: "smooth" });
    }
    setIndex(Math.max(0, Math.min(count - 1, k)));
  };

  const bodyH = stageH - TITLE_H;
  // before the lock the widget sits at the top; once locked it settles a little above the middle
  const marginTop = locked ? Math.max(0, Math.round((bodyH - cardH) * FOCUS_RATIO)) : 0;

  return (
    <div ref={trackRef} style={{ height: stageH + LOCK_EXTRA }}>
      <div ref={probeRef} aria-hidden="true" style={{ position: "absolute", visibility: "hidden", height: "env(safe-area-inset-top, 0px)", width: 0 }} />
      <div ref={stageRef} className="rolodex-stage" style={{ height: stageH, top: lockTop, touchAction: locked ? "pan-x" : undefined }}>
        <div className={`rolodex-title${locked ? " on" : ""}`} style={{ height: TITLE_H }}>
          {lockedTitle}
        </div>

        <div className="rolodex-body" style={{ height: bodyH }}>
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
