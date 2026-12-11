import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { tr } from "@/i18n";

/**
 * RolodexDeck — the Create screen as a spaced-out list of widgets.
 *
 * Plain page scrolling (nothing is captured, no pinning). The widget nearest the focus line stays
 * sharp; the others get a light blur. The focus line sits a little above the middle of the visible
 * screen so the focused widget keeps room below it (keyboard, ad banner, nav bar). When scrolling
 * stops, the page settles the nearest widget on that line. Tap a dot to jump to a widget.
 *
 * Each child is one widget. `names` are the dot labels.
 */

interface RolodexDeckProps {
  children: ReactNode;
  /** Space kept free at the bottom of the screen (ad banner / nav bar). */
  bottomInset?: number;
  names?: string[];
  /** Drawn above the first widget (the "rudeness canvas"). Scrolls away with the page. */
  topSlot?: ReactNode;
}

/** Where the focused widget's centre sits, as a share of the visible height (0.5 = dead centre). */
const FOCUS_RATIO = 0.4;
const MAX_BLUR = 1.8;
/** Smallest gap between the top of the screen and a focused widget (clears the notch / status bar). */
const TOP_BUFFER = 76;

export function RolodexDeck({ children, bottomInset = 120, names = [], topSlot }: RolodexDeckProps) {
  const items = Children.toArray(children);
  const count = items.length;
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [index, setIndex] = useState(0);
  const insetRef = useRef(bottomInset);
  insetRef.current = bottomInset;
  const [vh, setVh] = useState(typeof window === "undefined" ? 800 : window.innerHeight);

  const focusY = () => (window.innerHeight - insetRef.current) * FOCUS_RATIO;

  // blur by distance from the focus line; also reports which widget is in focus
  const paint = useCallback(() => {
    const fy = focusY();
    const visible = window.innerHeight - insetRef.current;
    let best = 0;
    let bestD = Infinity;
    cardRefs.current.forEach((c, k) => {
      if (!c) return;
      const r = c.getBoundingClientRect();
      const d = Math.abs(r.top + r.height / 2 - fy);
      // a widget that is taller than the screen counts as focused while it fills it
      const slack = Math.max(r.height * 0.25, 24);
      const k01 = Math.min(1, Math.max(0, (d - slack) / (visible * 0.35)));
      c.style.filter = k01 > 0.01 ? `blur(${(k01 * MAX_BLUR).toFixed(2)}px)` : "none";
      c.style.opacity = String(+(1 - k01 * 0.22).toFixed(2));
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    });
    setIndex((cur) => (cur === best ? cur : best));
  }, []);

  const scrollToCard = useCallback((k: number, smooth = true) => {
    const c = cardRefs.current[k];
    if (!c) return;
    const r = c.getBoundingClientRect();
    // Centre it on the focus line, but never so high that its first lines (the "what do you want
    // to be reminded about" box) slide up under the status bar: keep a buffer above its top edge.
    const centred = r.top + r.height / 2 - focusY();
    const wouldTop = r.top - centred;
    const delta = wouldTop < TOP_BUFFER ? r.top - TOP_BUFFER : centred;
    window.scrollTo({ top: Math.max(0, window.scrollY + delta), behavior: smooth ? "smooth" : "auto" });
  }, []);

  useEffect(() => {
    let raf = 0;
    let idle: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); });
      if (idle) clearTimeout(idle);
      idle = setTimeout(() => {
        // never fight the keyboard: no settling while a field is being typed in
        const a = document.activeElement as HTMLElement | null;
        if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
        let best = 0;
        let bestD = Infinity;
        const fy = focusY();
        cardRefs.current.forEach((c, k) => {
          if (!c) return;
          const r = c.getBoundingClientRect();
          const d = Math.abs(r.top + r.height / 2 - fy);
          if (d < bestD) { bestD = d; best = k; }
        });
        if (bestD <= 6) return;
        // the first widget has the rudeness art above it: never pull the page back down to it,
        // so scrolling up to the top stays at the top
        if (best === 0) {
          const r0 = cardRefs.current[0]?.getBoundingClientRect();
          if (r0 && r0.top + r0.height / 2 > fy) return;
        }
        scrollToCard(best);
      }, 160);
    };
    const onResize = () => { setVh(window.innerHeight); paint(); };
    paint();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    // widgets that grow or shrink (Quick Reminder opening, summary bubble…) re-paint the blur
    const ro = new ResizeObserver(() => paint());
    cardRefs.current.forEach((c) => c && ro.observe(c));
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
      if (idle) clearTimeout(idle);
    };
  }, [paint, scrollToCard, count]);

  return (
    <div className="rolodex-list" style={{ paddingBottom: Math.max(120, vh * 0.55 - bottomInset) }}>
      {topSlot ? <div className="rolodex-top-slot">{topSlot}</div> : null}

      {items.map((child, k) => (
        <div
          key={k}
          ref={(el) => {
            cardRefs.current[k] = el;
          }}
          className="rolodex-card"
        >
          {child}
        </div>
      ))}

      <nav className="rolodex-dots" aria-label={tr("rolodex.widgets")}>
        {items.map((_, k) => (
          <button
            key={k}
            type="button"
            aria-label={names[k] ?? String(k + 1)}
            className={k === index ? "on" : ""}
            onClick={() => scrollToCard(k)}
          />
        ))}
      </nav>
    </div>
  );
}

export default RolodexDeck;
