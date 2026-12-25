// Mini layout: four puzzle pieces that lock together without ever overlapping.
//
//   ┌──────────── Mode ────────────┐ ┌ Remind ┐
//   └──────────────────────────────┘ │  me to │
//   ┌────── When ──────────┐ ┌──────┘        │
//   │                      │ └───────────────┘
//   │      ┌───────────────┘ ┌──── Extras ───┐
//   └──────┘                 └───────────────┘
//
// Every piece is cut from the same grid with an even gap (the seam) between neighbours,
// and its contents are clipped to its own outline, so nothing can spill over another piece.
// Tapping a piece opens its real widget in a centred window (Back = throw away, Done = keep).
import { Capacitor } from "@capacitor/core";
import { Keyboard } from "@capacitor/keyboard";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { tr } from "@/i18n";
import { cn } from "@/lib/utils";

export type PieceId = "mode" | "remind" | "when" | "extras";

export interface MiniPiece {
  id: PieceId;
  label: string;
  /** Picture of what's inside (not tappable). Gets the content box of the piece. */
  snapshot: ReactNode;
  /** The real widget, shown in the window. Always mounted so it keeps its state. */
  window: ReactNode;
  filled: boolean;
}

type Pt = [number, number];
// Rounded polygon path (corner radius r, clamped to half of each edge)
function roundedPath(pts: Pt[], r: number) {
  const n = pts.length;
  let d = "";
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
    const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const a: Pt = [p1[0] + ((p0[0] - p1[0]) / l1) * rr, p1[1] + ((p0[1] - p1[1]) / l1) * rr];
    const b: Pt = [p1[0] + ((p2[0] - p1[0]) / l2) * rr, p1[1] + ((p2[1] - p1[1]) / l2) * rr];
    d += `${i === 0 ? "M" : "L"}${a[0].toFixed(1)},${a[1].toFixed(1)} Q${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)} `;
  }
  return d + "Z";
}

interface Geo { box: { x: number; y: number; w: number; h: number }; pts: Pt[]; content: { x: number; y: number; w: number; h: number }; label: { x: number; y: number }; vars?: Record<string, string> }

function layout(W: number, k: number, g: number): { H: number; geo: Record<PieceId, Geo> } {
  // 4 columns: three equal, the last one wider so the "Remind me to" column has room for words
  const usable = W - 3 * g;
  const cw = [usable * 0.22, usable * 0.22, usable * 0.22, usable * 0.34];
  const x = [0, cw[0] + g, cw[0] + cw[1] + 2 * g, cw[0] + cw[1] + cw[2] + 3 * g];
  const r1 = Math.round(108 * k), r2 = Math.round(104 * k), r3 = Math.round(96 * k);
  const Y1 = r1 + g, Y2 = Y1 + r2 + g, H = Y2 + r3;
  const pad = 8;
  const rel = (pts: Pt[], bx: number, by: number): Pt[] => pts.map(([px, py]) => [px - bx, py - by]);

  const mode: Geo = {
    box: { x: 0, y: 0, w: x[2] + cw[2], h: r1 },
    pts: [[0, 0], [x[2] + cw[2], 0], [x[2] + cw[2], r1], [0, r1]],
    content: { x: pad, y: pad + 14 * k, w: x[2] + cw[2] - 2 * pad, h: r1 - 2 * pad - 14 * k },
    label: { x: 10, y: 7 },
  };
  const remindPts: Pt[] = [[x[3], 0], [W, 0], [W, Y1 + r2], [x[2], Y1 + r2], [x[2], Y1], [x[3], Y1]];
  const remind: Geo = {
    box: { x: x[2], y: 0, w: W - x[2], h: Y1 + r2 },
    pts: rel(remindPts, x[2], 0),
    // the notepad covers the whole piece; the words sit in the tall column (--col-x / --col-w / --arm-y)
    content: { x: 0, y: 0, w: W - x[2], h: Y1 + r2 },
    vars: { "--col-x": `${x[3] - x[2]}px`, "--col-w": `${cw[3]}px`, "--arm-y": `${Y1}px` },
    label: { x: x[3] - x[2] + 8, y: 7 },
  };
  const whenPts: Pt[] = [[0, Y1], [x[1] + cw[1], Y1], [x[1] + cw[1], Y1 + r2], [cw[0], Y1 + r2], [cw[0], H], [0, H]];
  const when: Geo = {
    box: { x: 0, y: Y1, w: x[1] + cw[1], h: H - Y1 },
    pts: rel(whenPts, 0, Y1),
    content: { x: 0, y: 0, w: x[1] + cw[1], h: H - Y1 },
    label: { x: 10, y: 7 },
  };
  const extras: Geo = {
    box: { x: x[1], y: Y2, w: W - x[1], h: r3 },
    pts: [[0, 0], [W - x[1], 0], [W - x[1], r3], [0, r3]],
    content: { x: pad, y: pad + 14 * k, w: W - x[1] - 2 * pad, h: r3 - 2 * pad - 14 * k },
    label: { x: 10, y: 7 },
  };
  return { H, geo: { mode, remind, when, extras } };
}

export function MiniBoard({ pieces, modeColor, textScale, openId, onOpen, onBack, onDone, onOutside, onClearAll, footer, bottomInset = 0 }: {
  pieces: MiniPiece[];
  modeColor: string;
  textScale: number;
  openId: PieceId | null;
  onOpen: (id: PieceId) => void;
  onBack: (id: PieceId) => void;
  onDone: (id: PieceId) => void;
  /** tapping outside the window: keeps the changes (like Done) */
  onOutside?: (id: PieceId) => void;
  onClearAll: () => void;
  footer: ReactNode;
  /** Room kept free at the bottom for the ad banner / nav bar, so a window never sits under it. */
  bottomInset?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(340);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 340));
    ro.observe(el);
    setW(el.clientWidth || 340);
    return () => ro.disconnect();
  }, []);
  const isTablet = typeof window !== "undefined" && window.innerWidth >= 768;
  const k = (isTablet ? 1.45 : 1) * (1 + (textScale - 1) * 0.6);
  const g = Math.round(7 * (isTablet ? 1.3 : 1));
  const { H, geo } = layout(W, k, g);
  const open = pieces.find((p) => p.id === openId) || null;

  // The keyboard: the window lives in the part of the screen the keyboard leaves free, so the writing box
  // sits just above the keys instead of half under them (iPhone shrinks the "visual viewport", Android the page)
  const [vv, setVv] = useState<{ top: number; h: number } | null>(null);
  // iPhone app: the keyboard plugin says how tall the keyboard will be BEFORE it slides up, so the window
  // glides up with it (same moment, same speed) instead of jumping once it has landed. iOS's own page
  // scroll is switched off while a window is open, so nothing behind it shuffles about either.
  const isIOSApp = Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";
  const winRef = useRef<HTMLDivElement | null>(null);
  const liftRef = useRef(0);
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (!openId || !isIOSApp) return;
    const place = (kb: number) => {
      const w = winRef.current;
      let l = 0;
      if (w && kb > 0) {
        const r = w.getBoundingClientRect();
        const top = r.top + liftRef.current, bottom = r.bottom + liftRef.current; // where it sits with no lift
        const need = bottom - (window.innerHeight - kb - 10);                     // 10px above the keys
        l = Math.max(0, Math.min(need, top - 12));                                // never above the screen
      }
      liftRef.current = l;
      setLift(l);
    };
    Keyboard.setScroll({ isDisabled: true }).catch(() => {});
    const show = Keyboard.addListener("keyboardWillShow", (info) => place(info.keyboardHeight));
    const hide = Keyboard.addListener("keyboardWillHide", () => place(0));
    return () => {
      show.then((x) => x.remove()); hide.then((x) => x.remove());
      Keyboard.setScroll({ isDisabled: false }).catch(() => {});
      liftRef.current = 0; setLift(0);
    };
  }, [openId, isIOSApp]);
  // Android app: the phone shrinks the whole page when the keyboard opens, which re-centred the window
  // (a jump, and about 2 cm of gap). Now, while the keyboard is up, the window sits on the bottom edge
  // (10px above the keys), and the move is animated from where it was, so it glides instead of jumping.
  const isAndroidApp = Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
  const [androidKb, setAndroidKb] = useState(false);
  const flipFrom = useRef<number | null>(null);
  const lastTop = useRef<number | null>(null);
  useEffect(() => {
    if (!openId || !isAndroidApp) { setAndroidKb(false); return; }
    let base = window.innerHeight;
    const remember = () => { const w = winRef.current; if (w) lastTop.current = w.getBoundingClientRect().top; };
    const raf = requestAnimationFrame(remember);
    const onResize = () => {
      if (window.innerHeight > base) base = window.innerHeight;
      const up = window.innerHeight < base - 120;
      flipFrom.current = lastTop.current;
      setAndroidKb(up);
    };
    const will = () => remember(); // just before the keyboard moves: where the window is now
    window.addEventListener("resize", onResize);
    const a = Keyboard.addListener("keyboardWillShow", will);
    const b = Keyboard.addListener("keyboardWillHide", will);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", onResize); a.then((x) => x.remove()); b.then((x) => x.remove()); };
  }, [openId, isAndroidApp]);
  useLayoutEffect(() => {
    const w = winRef.current, from = flipFrom.current;
    flipFrom.current = null;
    if (!w || from === null) return;
    const to = w.getBoundingClientRect().top;
    const dy = from - to;
    if (Math.abs(dy) > 2) {
      w.style.transition = "none";
      w.style.transform = `translateY(${dy}px)`;
      void w.getBoundingClientRect();
      w.style.transition = "transform .3s cubic-bezier(.25,.9,.3,1)";
      w.style.transform = "";
    }
    lastTop.current = to;
  }, [androidKb]);
  // Web (in a browser): the window moves into the part of the screen the keyboard leaves free
  useEffect(() => {
    if (!openId || isIOSApp || isAndroidApp) { setVv(null); return; }
    const v = window.visualViewport;
    if (!v) return;
    const upd = () => {
      const kb = window.innerHeight - v.height > 120; // keyboard (or anything that big) is up
      setVv(kb ? { top: v.offsetTop, h: v.height } : null);
      if (kb) {
        const el = document.activeElement as HTMLElement | null;
        if (el && el.closest(".rr-mini-window")) setTimeout(() => el.scrollIntoView({ block: "nearest" }), 60);
      }
    };
    upd();
    v.addEventListener("resize", upd);
    v.addEventListener("scroll", upd);
    return () => { v.removeEventListener("resize", upd); v.removeEventListener("scroll", upd); };
  }, [openId, isIOSApp, isAndroidApp]);
  // Reem sitting on the banner goes behind the window (it dims him); Reem walking in still comes in front
  useEffect(() => {
    if (!openId) return;
    document.documentElement.classList.add("rr-window-open");
    return () => document.documentElement.classList.remove("rr-window-open");
  }, [openId]);

  // While a window is open, the page behind it must not scroll (iPhone ignores overflow:hidden alone,
  // so the page is pinned in place and put back exactly where it was on close)
  useEffect(() => {
    if (!openId) return;
    const y = window.scrollY;
    const b = document.body.style;
    const prev = { position: b.position, top: b.top, left: b.left, right: b.right, width: b.width, overflow: b.overflow };
    b.position = "fixed"; b.top = `-${y}px`; b.left = "0"; b.right = "0"; b.width = "100%"; b.overflow = "hidden";
    return () => {
      Object.assign(b, prev);
      window.scrollTo(0, y);
    };
  }, [openId]);

  return (
    <div className="rr-mini">
      <div className="rr-mini-top">
        <button type="button" className="rr-mini-clear" onClick={onClearAll}>{tr("layout.clearAll")}</button>
      </div>
      <div ref={ref} className="rr-mini-board" style={{ height: H }}>
        {pieces.map((p) => {
          const G = geo[p.id];
          const d = roundedPath(G.pts, 16);
          return (
            <button
              key={p.id}
              type="button"
              className={cn("rr-mini-piece", `rr-mini-${p.id}`)}
              data-tour={`piece-${p.id}`}
              style={{ left: G.box.x, top: G.box.y, width: G.box.w, height: G.box.h, clipPath: `path('${d}')`, WebkitClipPath: `path('${d}')` } as any}
              onClick={() => onOpen(p.id)}
              aria-label={`${p.label}: ${String(tr("layout.tapToOpen"))}`}
              aria-haspopup="dialog"
            >
              <svg className="rr-mini-shape" width={G.box.w} height={G.box.h} aria-hidden="true">
                <path d={d} className="rr-mini-fill" />
              </svg>
              <div className="rr-mini-content" aria-hidden="true" {...({ inert: "" } as any)} style={{ left: G.content.x, top: G.content.y, width: G.content.w, height: G.content.h, ...(G.vars as any) }}>
                {p.snapshot}
              </div>
              <span className="rr-mini-label" style={{ left: G.label.x, top: G.label.y, maxWidth: (p.id === "remind" ? G.content.w + 16 : G.box.w) - 44 }}>{p.label}</span>
              <svg className="rr-mini-shape" width={G.box.w} height={G.box.h} aria-hidden="true">
                <path d={d} fill="none" strokeWidth={p.filled ? 5 : 3} style={{ stroke: p.filled ? modeColor : "rgb(var(--app-mini-piece-edge))" }} />
              </svg>
              {p.filled && <span className="rr-mini-check" aria-hidden="true">✓</span>}
            </button>
          );
        })}
      </div>
      {footer}

      {/* The windows: each real widget stays mounted (hidden) so it keeps its state */}
      {createPortal(
        <div
          className={cn("rr-mini-backdrop", open && "rr-mini-backdrop-on")}
          aria-hidden={!open}
          style={androidKb ? { paddingBottom: 10, alignItems: "flex-end" } : vv ? { top: vv.top, bottom: "auto", height: vv.h, paddingTop: 8, paddingBottom: 8, alignItems: "flex-end" } : { paddingBottom: Math.max(16, bottomInset) }}
          // Tapping outside the window keeps the changes (Back is the only way to throw them away)
          onClick={(e) => { if (e.target === e.currentTarget && openId) (onOutside ?? onDone)(openId); }}
        >
          {pieces.map((p) => (
            <div key={p.id} data-tour={`win-${p.id}`} role="dialog" aria-modal="true" aria-label={p.label} className="rr-mini-window" ref={p.id === openId ? winRef : undefined}
              style={{ display: p.id === openId ? "flex" : "none", transform: p.id === openId && lift ? `translateY(${-lift}px)` : undefined, transition: "transform .32s cubic-bezier(.25,.9,.3,1)" }}>
              <div className="rr-mini-window-bar">
                <button type="button" className="rr-mini-back" onClick={() => onBack(p.id)}>‹ {tr("settingsLanding.back")}</button>
                <span className="rr-mini-window-title">{p.label}</span>
                <button type="button" className="rr-mini-done" onClick={() => onDone(p.id)}>{tr("manage.done")}</button>
              </div>
              <div className="rr-mini-window-body">{p.window}</div>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

export default MiniBoard;
