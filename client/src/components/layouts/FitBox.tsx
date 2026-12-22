// Scales its child down (never up) so it fits inside the parent box, centred.
// Used for the Mini pieces' "snapshot" pictures of real widgets.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export function FitBox({ children, fx = 1, fy = 1 }: { children: ReactNode; fx?: number; fy?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [s, setS] = useState(0);
  useLayoutEffect(() => {
    const o = outer.current, i = inner.current;
    if (!o || !i) return;
    const calc = () => {
      const w = i.offsetWidth, h = i.offsetHeight;
      if (!w || !h) return;
      setS(Math.min(1, (o.clientWidth * fx) / w, (o.clientHeight * fy) / h));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, [fx, fy]);
  return (
    <div ref={outer} style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <div ref={inner} style={{ flex: "0 0 auto", transform: `scale(${s})`, transformOrigin: "center", opacity: s ? 1 : 0 }}>{children}</div>
    </div>
  );
}

export default FitBox;
