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
