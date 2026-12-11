import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { tr } from "@/i18n";

/**
 * RolodexDeck — the Create screen as a cascading deck of widgets.
 *
 * The page itself scrolls (native, any finger position, momentum and all). The deck is pinned
 * in place while the page scrolls through a spacer, and the scroll position picks which widget
 * is in front:
 *  - the focused widget sits in front, the next ones are tucked behind it below (blurred),
 *    the ones already passed are tucked behind it above (blurred)
 *  - when scrolling stops the page settles on the nearest widget
 *  - tap a tucked widget or a side dot to jump to it
 *
 * Each child is one widget. A child's `data-name` is used for the dot labels.
 */

interface RolodexDeckProps {
  children: ReactNode;
  /** Space kept free at the bottom of the screen (ad banner / nav bar). */
  bottomInset?: number;
  names?: string[];
  /** Drawn in the empty space above the first widget while it is in focus (the "rudeness canvas"). */
  topSlot?: ReactNode;
}

export function RolodexDeck({ children, bottomInset = 120, names = [], topSlot }: RolodexDeckProps) {
  const items = Children.toArray(children);
  const count = items.length;
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [index, setIndex] = useState(0);
  const [stageHeight, setStageHeight] = useState(560);
  const [stickyTop, setStickyTop] = useState(0);
  const [focusTop, setFocusTop] = useState(0);
  // Tallest widget + the tucked cards: the stage never gets shorter than this, so nothing is cut off.
  const [needed, setNeeded] = useState(0);
  const dragRef = useRef(0);

  const height = Math.max(stageHeight, needed);
  // how far the page scrolls for one widget
  const STEP_SCROLL = Math.round(Math.min(340, Math.max(200, height * 0.4)));

  // ---- the stage fills the screen from its top edge down to the bottom inset ----
  const measureStage = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    setStickyTop(Math.max(0, Math.round(top)));
    setStageHeight(Math.max(520, window.innerHeight - top - bottomInset));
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

  // ---- layout: a cascading deck ----
  // The focused widget sits in front at full size. Widgets below it are tucked behind it in
  // steps (blurred, a little smaller); widgets already scrolled past are tucked behind it
  // above, also blurred. The first widget has nothing above it, so the rudeness art is clear.
  const layout = useCallback(() => {
    const stage = stageRef.current;
    const focus = cardRefs.current[index];
    if (!stage || !focus) return;
    const H = stage.clientHeight;
    const hf = focus.offsetHeight;
    const STEP = 16;
    const above = Math.min(index, 2) * STEP;
    const below = Math.min(count - 1 - index, 2) * STEP;
    const top =
      (index === 0
        ? Math.max(8, H - hf - below - 10)
        : above + Math.max(10, (H - above - below - hf) / 2)) + dragRef.current;
    setFocusTop(Math.round(top - dragRef.current));
    const tallest = Math.max(...cardRefs.current.map((c) => c?.offsetHeight ?? 0));
    setNeeded(tallest + STEP * 4 + 28);
    cardRefs.current.forEach((c, k) => {
      if (!c) return;
      const d = k - index;
      const h = c.offsetHeight;
      const far = Math.abs(d);
      const s = far === 0 ? 1 : 1 - 0.035 * far;
      const o = far === 0 ? 1 : far === 1 ? 0.8 : far === 2 ? 0.5 : 0;
      const blur = far === 0 ? 0 : 1.6 + far * 0.7;
      let y: number;
      let clip = "none";
      if (d === 0) y = top;
      else if (d < 0) {
        const vTop = top - STEP * far;
        y = vTop - (h * (1 - s)) / 2;
        const vBottom = vTop + h * s;
        const over = vBottom - (top + hf - 8);
        if (over > 0) clip = `inset(0 0 ${Math.ceil(over / s)}px 0 round 24px)`;
      } else {
        const vBottom = top + hf + STEP * far;
        y = vBottom - h + (h * (1 - s)) / 2;
        const vTop = vBottom - h * s;
        const over = top + 8 - vTop;
        if (over > 0) clip = `inset(${Math.ceil(over / s)}px 0 0 0 round 24px)`;
      }
      c.style.transform = `translate(-50%, ${y}px) scale(${s})`;
      c.style.opacity = String(o);
      c.style.zIndex = String(30 - far * 10);
      c.style.filter = blur ? `blur(${blur}px)` : "none";
      c.style.clipPath = clip;
      c.classList.toggle("is-focus", d === 0);
      c.setAttribute("aria-hidden", d === 0 ? "false" : "true");
      // keeps keyboard focus and screen readers out of the faded widgets
      if (d === 0) c.removeAttribute("inert");
      else c.setAttribute("inert", "");
    });
  }, [index, count]);

  useLayoutEffect(() => {
    layout();
  }, [layout, stageHeight, needed, count]);

  // Re-layout when any widget changes height (Quick Reminder opening, summary bubble, etc.)
  useEffect(() => {
    const ro = new ResizeObserver(() => layout());
    cardRefs.current.forEach((c) => c && ro.observe(c));
    if (stageRef.current) ro.observe(stageRef.current);
    return () => ro.disconnect();
  }, [layout, count]);

  // ---- the page scroll picks the widget ----
  const stepRef = useRef(STEP_SCROLL);
  stepRef.current = STEP_SCROLL;
  useEffect(() => {
    let raf = 0;
    let idle: ReturnType<typeof setTimeout> | undefined;
    const pick = () => {
      raf = 0;
      const next = Math.max(0, Math.min(count - 1, Math.round(window.scrollY / stepRef.current)));
      setIndex((cur) => (cur === next ? cur : next));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(pick);
      if (idle) clearTimeout(idle);
      // settle on the nearest widget once the finger/momentum stops
      idle = setTimeout(() => {
        const y = window.scrollY;
        const end = (count - 1) * stepRef.current;
        if (y <= 0 || y >= end) return;
        const target = Math.round(y / stepRef.current) * stepRef.current;
        if (Math.abs(target - y) > 2) window.scrollTo({ top: target, behavior: "smooth" });
      }, 140);
    };
    pick();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
      if (idle) clearTimeout(idle);
    };
  }, [count]);

  const go = (next: number) => {
    next = Math.max(0, Math.min(count - 1, next));
    window.scrollTo({ top: next * stepRef.current, behavior: "smooth" });
  };

  return (
    <div ref={trackRef} style={{ height: height + (count - 1) * STEP_SCROLL }}>
    <div
      ref={stageRef}
      className="rolodex-stage"
      style={{ height, position: "sticky", top: stickyTop }}
    >
      {items.map((child, k) => (
        <div
          key={k}
          ref={(el) => {
            cardRefs.current[k] = el;
          }}
          className="rolodex-card"
          onClick={() => {
            if (k !== index) go(k);
          }}
        >
          {child}
        </div>
      ))}

      {topSlot && index === 0 && focusTop > 80 ? (
        <div className="rolodex-top-slot" style={{ height: focusTop - 10 }}>
          {topSlot}
        </div>
      ) : null}

      <nav className="rolodex-dots" data-deck-dots aria-label={tr("rolodex.widgets")}>
        {items.map((_, k) => (
          <button
            key={k}
            type="button"
            aria-label={names[k] ?? String(k + 1)}
            className={k === index ? "on" : ""}
            onClick={() => go(k)}
          />
        ))}
      </nav>
    </div>
    </div>
  );
}

export default RolodexDeck;
