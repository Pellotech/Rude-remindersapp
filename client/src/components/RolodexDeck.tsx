import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { tr } from "@/i18n";

/**
 * RolodexDeck — the Create screen as folded widgets.
 *
 * Only the focused widget is open. The others are folded down to a thin, blurred strip above and
 * below it. Scroll inside the open widget as normal; when you reach its top or bottom and keep
 * pulling past a small buffer, the neighbouring widget unfolds. One flick can never skip a widget,
 * because you have to reach the edge of the open one first.
 *
 * A widget taller than the room it has is shrunk a little to fit (down to MIN_SCALE) so most
 * phones never need to scroll inside it; beyond that it scrolls inside itself.
 * Tap a folded widget or a side dot to open it.
 *
 * Each child is one widget. `names` are the dot labels.
 */

interface RolodexDeckProps {
  children: ReactNode;
  /** Space kept free at the bottom of the screen (ad banner / nav bar). */
  bottomInset?: number;
  names?: string[];
  /** Which widget is open when the screen opens (0-based). */
  initialIndex?: number;
  /** Drawn above the first widget while it is open (the "rudeness canvas"). */
  topSlot?: ReactNode;
}

const FOLD = 46; // height of a folded widget (px)
const GAP = 8;
const MIN_SCALE = 0.82; // how far a widget may shrink to fit before it scrolls inside itself
const EDGE_BUFFER = 70; // extra pull past a widget's edge before the next one opens
const MIN_ART = 120; // the rudeness art needs at least this much room to be shown

export function RolodexDeck({ children, bottomInset = 120, names = [], initialIndex = 0, topSlot }: RolodexDeckProps) {
  const items = Children.toArray(children);
  const count = items.length;
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const innerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [index, setIndex] = useState(Math.min(initialIndex, count - 1));
  const [stageH, setStageH] = useState(560);
  const [nat, setNat] = useState<number[]>([]);
  const idxRef = useRef(index);
  idxRef.current = index;

  // ---- the stage fills the screen from its top edge down to the bottom inset ----
  const measureStage = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    setStageH(Math.max(440, Math.round(window.innerHeight - top - bottomInset)));
  }, [bottomInset]);

  useEffect(() => {
    measureStage();
    window.addEventListener("resize", measureStage);
    window.addEventListener("orientationchange", measureStage);
    return () => {
      window.removeEventListener("resize", measureStage);
      window.removeEventListener("orientationchange", measureStage);
    };
  }, [measureStage]);

  // natural (unscaled) height of every widget; widgets grow/shrink (Quick Reminder, summary…)
  useLayoutEffect(() => {
    const read = () => {
      const next = innerRefs.current.map((el) => (el ? el.offsetHeight : 0));
      setNat((cur) => (cur.length === next.length && cur.every((v, i) => v === next[i]) ? cur : next));
    };
    read();
    const ro = new ResizeObserver(read);
    innerRefs.current.forEach((el) => el && ro.observe(el));
    return () => ro.disconnect();
  }, [count]);

  // ---- sizes ----
  const folded = count - 1;
  const avail = Math.max(160, stageH - folded * (FOLD + GAP));
  const natOpen = nat[index] || 0;
  const scale = natOpen > avail ? Math.max(MIN_SCALE, avail / natOpen) : 1;
  const openH = Math.min(natOpen ? natOpen * scale : avail, avail);
  const leftover = stageH - folded * (FOLD + GAP) - openH - GAP;
  const showArt = !!topSlot && index === 0 && leftover >= MIN_ART;
  const artH = Math.min(leftover, 260);

  // ---- scrolling: inside the open widget first, then past its edge into the next one ----
  const accRef = useRef(0);
  const accTimer = useRef<ReturnType<typeof setTimeout>>();
  const lockRef = useRef(0);

  const open = useCallback(
    (n: number, fromBelow = false) => {
      n = Math.max(0, Math.min(count - 1, n));
      if (n === idxRef.current) return;
      lockRef.current = Date.now() + 520;
      accRef.current = 0;
      setIndex(n);
      const settle = () => {
        const c = cardRefs.current[n];
        if (c) c.scrollTop = fromBelow ? c.scrollHeight : 0;
      };
      settle();
      setTimeout(settle, 60);
      setTimeout(settle, 440);
    },
    [count],
  );

  const nudge = useCallback(
    (d: number) => {
      if (Date.now() < lockRef.current) return;
      const c = cardRefs.current[idxRef.current];
      if (!c) return;
      const max = c.scrollHeight - c.clientHeight;
      if (d > 0 && c.scrollTop < max - 1) {
        c.scrollTop = Math.min(max, c.scrollTop + d);
        accRef.current = 0;
        return;
      }
      if (d < 0 && c.scrollTop > 1) {
        c.scrollTop = Math.max(0, c.scrollTop + d);
        accRef.current = 0;
        return;
      }
      accRef.current += d;
      if (accTimer.current) clearTimeout(accTimer.current);
      accTimer.current = setTimeout(() => (accRef.current = 0), 260);
      if (Math.abs(accRef.current) > EDGE_BUFFER) {
        const dir = accRef.current > 0 ? 1 : -1;
        const n = idxRef.current + dir;
        if (n >= 0 && n < count) open(n, dir < 0);
        else accRef.current = 0;
      }
    },
    [count, open],
  );

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      nudge(e.deltaY);
    };
    let sx = 0;
    let sy = 0;
    let ly = 0;
    let mode: "none" | "v" | "h" = "none";
    const onStart = (e: TouchEvent) => {
      sx = e.touches[0].clientX;
      sy = ly = e.touches[0].clientY;
      mode = "none";
    };
    const onMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (mode === "none") {
        const dx = Math.abs(t.clientX - sx);
        const dy = Math.abs(t.clientY - sy);
        if (dx < 6 && dy < 6) return;
        mode = dy > dx * 1.2 ? "v" : "h";
      }
      if (mode !== "v") return; // sideways gestures belong to the slider, the book and the hour row
      e.preventDefault();
      nudge(ly - t.clientY);
      ly = t.clientY;
    };
    stage.addEventListener("wheel", onWheel, { passive: false });
    stage.addEventListener("touchstart", onStart, { passive: true });
    stage.addEventListener("touchmove", onMove, { passive: false });
    return () => {
      stage.removeEventListener("wheel", onWheel);
      stage.removeEventListener("touchstart", onStart);
      stage.removeEventListener("touchmove", onMove);
    };
  }, [nudge]);

  return (
    <div ref={stageRef} className="rolodex-stage" style={{ height: stageH }}>
      <div className="rolodex-col">
        {showArt ? (
          <div className="rolodex-top-slot" style={{ height: artH }}>
            {topSlot}
          </div>
        ) : null}

        {items.map((child, k) => {
          const isOpen = k === index;
          return (
            <div
              key={k}
              ref={(el) => {
                cardRefs.current[k] = el;
              }}
              className={`rolodex-card ${isOpen ? "is-open" : "is-folded"}`}
              style={{ height: isOpen ? openH : FOLD }}
              onClick={() => {
                if (!isOpen) open(k, k < index);
              }}
              aria-hidden={isOpen ? "false" : "true"}
              {...(isOpen ? {} : { inert: "" as unknown as boolean })}
            >
              <div
                ref={(el) => {
                  innerRefs.current[k] = el;
                }}
                style={
                  isOpen && scale < 1
                    ? { transform: `scale(${scale})`, transformOrigin: "top left", width: `${100 / scale}%` }
                    : undefined
                }
              >
                {child}
              </div>
            </div>
          );
        })}
      </div>

      <nav className="rolodex-dots" aria-label={tr("rolodex.widgets")}>
        {items.map((_, k) => (
          <button
            key={k}
            type="button"
            aria-label={names[k] ?? String(k + 1)}
            className={k === index ? "on" : ""}
            onClick={() => open(k, k < index)}
          />
        ))}
      </nav>
    </div>
  );
}

export default RolodexDeck;
