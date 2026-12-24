import { useEffect, useState, type RefObject } from "react";
import { ChevronDown } from "lucide-react";

/**
 * A small "scroll down" pill shown over the bottom of a scrolling area while there is
 * more content below (mostly with Large / Billboard text). Tapping it scrolls down.
 * Place it inside a positioned parent (e.g. a DialogContent, which is position: fixed).
 */
export function ScrollHint({ target, label, bottom = 12 }: { target: RefObject<HTMLElement>; label: string; bottom?: number }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const el = target.current;
    if (!el) return;
    const check = () => setShow(el.scrollHeight - el.clientHeight - el.scrollTop > 24);
    check();
    el.addEventListener("scroll", check, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    Array.from(el.children).forEach((c) => ro?.observe(c as Element));
    const t = setTimeout(check, 400); // images and fonts settle
    return () => { el.removeEventListener("scroll", check); ro?.disconnect(); clearTimeout(t); };
  }, [target]);

  if (!show) return null;
  return (
    <button
      type="button"
      className="rr-scroll-hint"
      style={{ bottom }}
      onClick={() => target.current?.scrollBy({ top: target.current.clientHeight * 0.8, behavior: "smooth" })}
      data-testid="scroll-hint"
    >
      <span>{label}</span>
      <ChevronDown className="rr-scroll-hint-chev" />
    </button>
  );
}

/**
 * PageScrollHint — the same pill, pinned above the ad banner, for a whole page that scrolls
 * (Reminder Bank, Stats Bank). Shown on the first few visits to that page while there's more below;
 * it goes away as soon as they scroll a little, or tap it.
 */
export function PageScrollHint({ visitKey, label, bottom = 90, maxVisits = 3 }: { visitKey: string; label: string; bottom?: number; maxVisits?: number }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let visits = 0;
    try { visits = parseInt(localStorage.getItem(visitKey) || "0", 10) || 0; localStorage.setItem(visitKey, String(visits + 1)); } catch {}
    if (visits >= maxVisits) return;
    const start = window.scrollY;
    const more = () => document.documentElement.scrollHeight - window.innerHeight - window.scrollY > 40;
    const check = () => { if (window.scrollY - start > 60 || !more()) setShow(false); };
    const t = setTimeout(() => setShow(more()), 700); // let the list load first
    window.addEventListener("scroll", check, { passive: true });
    return () => { clearTimeout(t); window.removeEventListener("scroll", check); };
  }, [visitKey, maxVisits]);
  if (!show) return null;
  return (
    <button
      type="button"
      className="rr-scroll-hint rr-scroll-hint-page"
      style={{ bottom: `calc(env(safe-area-inset-bottom) + ${bottom}px)` }}
      onClick={() => { setShow(false); window.scrollBy({ top: window.innerHeight * 0.7, behavior: "smooth" }); }}
      data-testid="page-scroll-hint"
    >
      <span>{label}</span>
      <ChevronDown className="rr-scroll-hint-chev" />
    </button>
  );
}
