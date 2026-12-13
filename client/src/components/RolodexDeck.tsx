import { ChevronUp } from "lucide-react";
import { isEarlySession, SWIPE_HINT_SESSIONS, SESSION_EVENT, swipeHintMsLeft } from "@/lib/sessionHints";
import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { tr } from "@/i18n";
import { adPreviewOn, setAdPreview } from "@/lib/adPreview";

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

// Flip to true to bring back the on-screen swipe debugger (also has the ads:on/off layout switch).
const DECK_DEBUG = false;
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

  // Tell the page which widget is in focus, so Reem's pop-in can stand higher on widgets 1 and 2
  useEffect(() => {
    document.documentElement.setAttribute("data-deck-index", String(index));
    return () => document.documentElement.removeAttribute("data-deck-index");
  }, [index]);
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

  // ---- TEMPORARY on-screen debugger (hide with the x; remove once the creep is solved) ----
  const dbgLines = useRef<string[]>([]);
  const [, setTick] = useState(0);
  const [dbgOn, setDbgOn] = useState(() => {
    if (!DECK_DEBUG) return false;
    try { return localStorage.getItem("deckDebugOff") !== "1"; } catch { return true; }
  });
  const [copied, setCopied] = useState(false);
  // "Swipe up for more widgets": shown on every widget (except the last) for the first 2 sessions,
  // and only for the first 2 minutes of each of those sessions.
  // Each widget's hint goes away for good once the user has swiped up from that widget.
  const readSeen = (): number[] => { try { return JSON.parse(localStorage.getItem("swipeHintSeen") || "[]"); } catch { return []; } };
  const [seenHints, setSeenHints] = useState<number[]>(readSeen);
  // the tour hides the hint while it runs; redraw when it ends so the hint comes back
  const [, setTourTick] = useState(0);
  useEffect(() => {
    const h = () => setTourTick((n) => n + 1);
    window.addEventListener("rr-tour-end", h);
    return () => window.removeEventListener("rr-tour-end", h);
  }, []);
  const indexRef = useRef(0);
  indexRef.current = index;
  const hintAllowed = () => isEarlySession(SWIPE_HINT_SESSIONS) && swipeHintMsLeft() > 0;
  const [hintOn, setHintOn] = useState(hintAllowed);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      if (timer) clearTimeout(timer);
      const on = hintAllowed();
      setHintOn(on);
      if (on) timer = setTimeout(() => setHintOn(false), swipeHintMsLeft());
    };
    arm();
    window.addEventListener(SESSION_EVENT, arm);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener(SESSION_EVENT, arm);
    };
  }, []);
  const dbgOnRef = useRef(dbgOn);
  dbgOnRef.current = dbgOn;
  const raf = useRef(0);
  const log = useCallback((m: string) => {
    if (!dbgOnRef.current) return;
    const t = new Date();
    const stamp = `${String(t.getMinutes()).padStart(2, "0")}:${String(t.getSeconds()).padStart(2, "0")}.${String(t.getMilliseconds()).padStart(3, "0")}`;
    dbgLines.current.push(`${stamp} ${m}`);
    if (dbgLines.current.length > 400) dbgLines.current.splice(0, 100);
    if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; setTick((x) => x + 1); });
  }, []);
  const st = useRef({ moves: 0, prevented: 0, minY: 0, maxY: 0, steps: 0, dx: 0, dy: 0, scrolls: 0, skip: "", mode: "-" });

  const step = useCallback(
    (dir: 1 | -1) => {
      if (Date.now() - lastStep.current < COOLDOWN) return;
      lastStep.current = Date.now();
      st.current.steps++;
      log(`STEP ${dir > 0 ? "+1" : "-1"}`);
      if (dir > 0) {
        const from = indexRef.current;
        setSeenHints((prev) => {
          if (prev.includes(from)) return prev;
          const next = [...prev, from];
          try { localStorage.setItem("swipeHintSeen", JSON.stringify(next)); } catch { /* ignore */ }
          return next;
        });
      }
      setIndex((cur) => Math.max(0, Math.min(count - 1, cur + dir)));
    },
    [count, log],
  );

  const exitMode = useCallback(() => {
    const t = trackRef.current;
    if (!t) return;
    exitingRef.current = true;
    log("EXIT swipe-down on widget 1");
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
    let lastEnd = 0;
    // ease the page into its resting spot (instead of an abrupt jump) when the finger is up
    let settling = false;
    let settleId = 0;
    const settle = () => {
      const t = trackRef.current;
      if (settling || !t) return;
      const target = t.getBoundingClientRect().top + window.scrollY - lockTopRef.current + LOCK_Y;
      const from = window.scrollY;
      if (Math.abs(target - from) < 2) return;
      settling = true;
      const myId = ++settleId;
      const t0 = performance.now();
      const D = 240;
      const tick = (now: number) => {
        if (myId !== settleId) return; // a finger came down: stop easing, the hold takes over
        const k = Math.min(1, (now - t0) / D);
        const e = 1 - Math.pow(1 - k, 3);
        window.scrollTo(0, from + (target - from) * e);
        if (k < 1 && lockedRef.current && !exitingRef.current) requestAnimationFrame(tick);
        else settling = false;
      };
      requestAnimationFrame(tick);
    };
    let ignoreTouch = false; // finger started on the debug panel
    const onScroll = () => {
      const off = offset();
      if (touching) {
        const y = window.scrollY;
        st.current.minY = Math.min(st.current.minY, y);
        st.current.maxY = Math.max(st.current.maxY, y);
        if (st.current.scrolls++ < 8) log(`SCROLL y=${y.toFixed(1)} off=${off.toFixed(1)} clampBelow=${off < LOCK_Y}`);
      }
      // a sideways swipe that drifts a little up/down must not drag the page out of scroll mode
      if ((touching || Date.now() - lastEnd < 900) && lockedRef.current && !exitingRef.current && Math.abs(off - LOCK_Y) > 1) {
        if (settling) return;
        if (touching) {
          const t0 = trackRef.current;
          if (t0) window.scrollTo(0, t0.getBoundingClientRect().top + window.scrollY - lockTopRef.current + LOCK_Y);
        } else settle();
        return;
      }
      const nowLocked = off > 2;
      if (nowLocked !== lockedRef.current) {
        log(`${nowLocked ? "LOCK" : "UNLOCK"} off=${Math.round(off)} y=${Math.round(window.scrollY)}`);
        lockedRef.current = nowLocked;
        setLocked(nowLocked);
        if (!nowLocked) setIndex(0);
        else if (!touching) settle();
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
    const onEnd = () => {
      lastEnd = Date.now();
      if (ignoreTouch) { ignoreTouch = false; touching = false; return; }
      if (touching) {
        const q = st.current;
        log(`END mode=${q.mode} moves=${q.moves} prevented=${q.prevented} dx=${Math.round(q.dx)} dy=${Math.round(q.dy)} pageMoved=${(q.maxY - q.minY).toFixed(1)}px steps=${q.steps}${q.skip ? " SKIP:" + q.skip : ""}`);
      }
      touching = false;
    };
    const onStart = (e: TouchEvent) => {
      const el = e.target as Element | null;
      if (el && el.closest && el.closest("[data-deck-debug]")) { ignoreTouch = true; return; }
      touching = true;
      settling = false;
      settleId++;
      strict = !!(el && el.closest && el.closest("[data-deck-control]"));
      nativeOk = !!(el && el.closest && el.closest(".overflow-x-auto, input, textarea, select, [role=slider], .touch-none"));
      sx = e.touches[0].clientX;
      sy = ly = e.touches[0].clientY;
      acc = 0;
      mode = "none";
      st.current = { moves: 0, prevented: 0, minY: window.scrollY, maxY: window.scrollY, steps: 0, dx: 0, dy: 0, scrolls: 0, skip: "", mode: "-" };
      const cls = el && (el as HTMLElement).className && typeof (el as HTMLElement).className === "string" ? (el as HTMLElement).className.split(" ")[0].slice(0, 18) : "";
      log(`START <${el?.tagName?.toLowerCase()}${cls ? "." + cls : ""}> strict=${strict} native=${nativeOk} locked=${lockedRef.current} idx=${idxRef.current} y=${window.scrollY.toFixed(1)} off=${offset().toFixed(1)}`);
    };
    const pd = (e: TouchEvent) => { st.current.prevented++; e.preventDefault(); };
    const onMove = (e: TouchEvent) => {
      if (ignoreTouch) return;
      if (!lockedRef.current || typing() || dialogOpen()) {
        if (!st.current.skip) st.current.skip = `locked=${lockedRef.current} typing=${typing()} dialog=${dialogOpen()}`;
        return;
      }
      st.current.moves++;
      const t = e.touches[0];
      const adx = Math.abs(t.clientX - sx);
      const ady = Math.abs(t.clientY - sy);
      st.current.dx = t.clientX - sx;
      st.current.dy = t.clientY - sy;
      // on the date book / controls: any real sideways travel (either direction) kills the widget change for this whole swipe
      if (strict && adx >= 28 && adx > ady * 0.5 && mode !== "h") { mode = "h"; acc = 0; st.current.mode = "h(drift)"; log(`DRIFT cancel dx=${Math.round(t.clientX - sx)} dy=${Math.round(t.clientY - sy)}`); }
      if (mode === "none") {
        const need = strict ? 12 : 6; // strict: wait for more travel so early finger jitter can't decide
        if (adx < need && ady < need) { if (!nativeOk && e.cancelable) pd(e); return; }
        mode = ady > adx * (strict ? 1.6 : 1.2) ? "v" : "h";
        st.current.mode = mode;
        log(`MODE ${mode} dx=${Math.round(t.clientX - sx)} dy=${Math.round(t.clientY - sy)}`);
      }
      // sideways / undecided gestures: keep the phone from also scrolling the page up or down (that was the "creep")
      if (mode !== "v") { if (!nativeOk && e.cancelable) pd(e); return; } // sideways gestures belong to the slider, the book and the hour row
      const dy = ly - t.clientY; // >0 = finger moving up = next widget
      ly = t.clientY;
      if (idxRef.current === 0 && t.clientY - sy > 12) {
        // pulling down on the first widget: leave scroll mode and go back up the main page
        pd(e);
        if (!exitingRef.current) exitMode();
        return;
      }
      pd(e);
      acc += dy;
      if (Math.abs(acc) >= (strict ? 76 : SWIPE_PX)) {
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
  }, [step, exitMode, log]);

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

  // Reem's tour moves the deck with this event (detail = widget number)
  useEffect(() => {
    const h = (e: Event) => go(Number((e as CustomEvent).detail) || 0);
    window.addEventListener("rr-deck-go", h);
    return () => window.removeEventListener("rr-deck-go", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, lockTop]);

  const bodyH = stageH - TITLE_H;
  // before the lock the widget sits at the top; once locked it settles a little above the middle
  const marginTop = locked ? Math.max(0, Math.round((bodyH - cardH) * FOCUS_RATIO)) : 0;


  const bodyEl = typeof document !== "undefined" ? stageRef.current?.querySelector(".rolodex-body") as HTMLElement | null : null;
  const dbgPanel =
    dbgOn && typeof document !== "undefined"
      ? createPortal(
          <div
            data-deck-debug
            style={{ position: "fixed", left: 4, right: 4, bottom: 4, zIndex: 99999, background: "rgba(0,0,0,.82)", color: "#9dfc9d", font: "10px/1.25 ui-monospace,Menlo,monospace", padding: "4px 6px", borderRadius: 6, pointerEvents: "none", maxHeight: "34vh", overflow: "hidden" }}
          >
            <div style={{ color: "#fff" }}>
              DECK locked={String(locked)} idx={index} y={Math.round(window.scrollY)} off={Math.round(offset())} bodyScroll={bodyEl ? bodyEl.scrollTop : "-"}
            </div>
            {dbgLines.current.slice(-9).map((l, i) => (
              <div key={i} style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{l}</div>
            ))}
            <div style={{ position: "absolute", top: 2, right: 4, display: "flex", gap: 10, pointerEvents: "auto" }}>
              <span
                style={{ color: "#fff", padding: "2px 6px", background: "#2a6", borderRadius: 4 }}
                onClick={() => {
                  const txt = dbgLines.current.join("\n");
                  const done = () => { setCopied(true); setTimeout(() => setCopied(false), 1500); };
                  try { navigator.clipboard.writeText(txt).then(done, () => setCopied(false)); } catch { setCopied(false); }
                }}
              >{copied ? "copied ✓" : "copy"}</span>
              <span
                style={{ color: "#fff", padding: "2px 6px", background: "#36a", borderRadius: 4 }}
                onClick={() => { setAdPreview(!adPreviewOn()); window.location.reload(); }}
              >{adPreviewOn() ? "ads:on" : "ads:off"}</span>
              <span style={{ color: "#fff", padding: "2px 6px", background: "#a33", borderRadius: 4 }} onClick={() => { try { localStorage.setItem("deckDebugOff", "1"); } catch {} setDbgOn(false); }}>x</span>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={trackRef} style={{ height: stageH + LOCK_EXTRA }}>
      {dbgPanel}
      {hintOn && index < count - 1 && !seenHints.includes(index) && !(typeof window !== "undefined" && (window as any).__rrTour) && (
        <div className="swipe-hint" aria-hidden="true" style={{ bottom: `calc(env(safe-area-inset-bottom) + ${Math.max(20, bottomInset - 60)}px)` }}>
          <span className="swipe-hint-chev"><ChevronUp size={26} strokeWidth={3} /></span>
          <span className="swipe-hint-text">{tr("rolodex.swipeHint")}</span>
        </div>
      )}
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
