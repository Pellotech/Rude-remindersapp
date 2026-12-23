import { useLayoutEffect, useRef, useState } from "react";
import { useModeCanvas, lookFor, pictureSrc, fadeMask, sharpMask, type ModeLookSettings } from "@/lib/modeCanvas";
import { RUDENESS_COLORS } from "./RudenessSlider";
import { CANVAS_SCENES as SCENES } from "@/config/rudenessCanvas";

/**
 * The "rudeness canvas": one cinematic Reem + dummy picture per rudeness level.
 * Pictures sit stacked; changing the level fades the old one out slowly (with a
 * soft blur, like airbrush mist) while the new one fades in, so a remnant of the
 * old picture lingers for a moment.
 *
 * Two kinds of picture (drop PNGs in client/public/rudeness/):
 *  - "room" scenes keep their whole background (window / bedroom) and the edges
 *    are feathered into the screen:      2-motivational.png   4-harsh.png
 *  - "cutout" scenes are see-through PNGs that sit on a light, heavily blurred
 *    tint of the slider colour:           1-sympathy.png  3-sarcastic.png  5-savage.png
 * Until a picture exists the slot just stays empty.
 */
// Fixed look of the canvas (not user-facing): timings in ms, sizes in px, strengths in %.
const S = {
  /** How long the old picture takes to dissolve (ms) — the slow "airbrush remnant". Approved Dec 3 (first draft was 1700). */
  fadeOutMs: 943,
  /** How long the new picture takes to arrive (ms). Approved Dec 3 (first draft was 1000). */
  fadeInMs: 843,
  /** Pause before the new picture starts arriving, so the old one lingers (ms). */
  fadeInDelayMs: 250,
  /** Blur on a picture that is leaving or waiting (px). */
  mistBlurPx: 14,
  /** Slider-colour strength of the tint behind cutouts, 0–100 (% colour, rest white). */
  tintStrength: 31,
  /** How blurred the tint's borders are (px). */
  tintBlurPx: 22,
  /** Room scenes: how far from the centre the picture stays fully solid, 0–100 (% of the fade radius). */
  featherSolid: 38,
  /** Room scenes: size of the fade radius, 30–100 (smaller = edges melt away sooner; ~50 reaches the picture's borders). */
  featherWidth: 60,
  /** Max width of the canvas (px). */
  maxWidthPx: 440,
} as const;


interface RudenessCanvasProps {
  /** Current rudeness level (1–5). */
  level: number;
  /** Console preview: use these look settings instead of the saved ones. */
  lookOverride?: ModeLookSettings;
  /** Console preview: use these pictures (level → image URL) instead of the saved ones. */
  pictureOverride?: Record<number, string>;
  /** Draw the area this tall instead of the saved height (the faint copy under widgets 3 and 4). */
  fill?: boolean;
}

const MASK = (m: string): React.CSSProperties =>
  m ? ({ WebkitMaskImage: m, maskImage: m, WebkitMaskComposite: "source-in", maskComposite: "intersect" } as any) : {};

/**
 * Each picture sits in its own box (its real shape), at the bottom of the area.
 * Edge blur: a blurred copy underneath and a sharp copy on top that melts into it near the
 * picture's own edges, so the edges go soft and fuzzy instead of ending in a hard frame.
 * Then the whole thing can fade out (oval or straight-edged). All of it comes from the
 * console's "Mode pictures" page (lib/modeCanvas.ts).
 */
export function RudenessCanvas({ level, lookOverride, pictureOverride }: RudenessCanvasProps) {
  const [missing, setMissing] = useState<Record<number, boolean>>({});
  const [ratio, setRatio] = useState<Record<number, number>>({});
  const { data } = useModeCanvas();
  const settings = lookOverride ?? data?.settings;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 340, h: 160 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const calc = () => setSize({ w: el.clientWidth || 340, h: el.clientHeight || 160 });
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={box} className="relative h-full w-full" style={{ maxWidth: S.maxWidthPx }} aria-hidden="true">
      {SCENES.map((s) => {
        const active = s.level === level;
        const color = RUDENESS_COLORS[s.level];
        const L = lookFor(settings, s.level);
        const src = pictureOverride?.[s.level] ?? pictureSrc(s.level, data?.pictures);
        const ar = ratio[s.level] || 1680 / 944;
        const pw = Math.min(size.w, size.h * ar) * (L.zoom / 100);
        const ph = pw / ar;
        const fade = fadeMask(L);
        const shadow = L.shadow ? "drop-shadow(0 6px 10px rgba(0,0,0,.18))" : "";
        const trans = active
          ? `opacity ${S.fadeInMs}ms ease-out ${S.fadeInDelayMs}ms, filter ${S.fadeInMs}ms ease-out ${S.fadeInDelayMs}ms, transform ${S.fadeInMs + 200}ms ease-out ${S.fadeInDelayMs}ms, visibility 0s`
          // after the fade-out, switch the picture fully off (visibility) so its blurred layers aren't kept alive
          : `opacity ${S.fadeOutMs}ms ease-in, filter ${S.fadeOutMs}ms ease-in, transform ${S.fadeOutMs}ms ease-in, visibility 0s linear ${S.fadeOutMs}ms`;
        const img = (style: React.CSSProperties) => (
          <img
            src={src}
            alt=""
            draggable={false}
            onLoad={(e) => { const t = e.currentTarget; if (t.naturalWidth && t.naturalHeight) setRatio((r) => (r[s.level] ? r : { ...r, [s.level]: t.naturalWidth / t.naturalHeight })); }}
            onError={() => setMissing((m) => ({ ...m, [s.level]: true }))}
            className="absolute inset-0 h-full w-full select-none"
            style={{ objectFit: "fill", ...style }}
          />
        );
        return (
          <div
            key={s.level}
            className="absolute inset-0"
            style={{
              display: missing[s.level] ? "none" : undefined,
              opacity: active ? 1 : 0,
              visibility: active ? "visible" : "hidden",
              filter: active ? "blur(0px)" : `blur(${S.mistBlurPx}px)`,
              transform: active ? "scale(1)" : "scale(1.04)",
              transition: trans,
            }}
          >
            {s.kind === "cutout" && L.tint > 0 && (
              // light glow of the mode colour behind see-through pictures (no blur filter: it drew stripes on phones)
              <div
                className="absolute inset-[1%]"
                style={{
                  background: `radial-gradient(ellipse closest-side at 50% 55%, color-mix(in srgb, ${color} ${L.tint}%, white) 0%, color-mix(in srgb, ${color} ${Math.round(L.tint * 0.8)}%, white) 25%, color-mix(in srgb, ${color} ${Math.round(L.tint / 2)}%, white) 55%, color-mix(in srgb, ${color} ${Math.round(L.tint / 4)}%, white) 80%, transparent 100%)`,
                  opacity: 0.85,
                  ...MASK(fade),
                }}
              />
            )}
            <div style={{ position: "absolute", left: "50%", bottom: -L.y, width: pw, height: ph, marginLeft: -pw / 2, ...MASK(fade) }}>
              {L.blur > 0 && img({ filter: `blur(${L.blur}px) ${shadow}` })}
              {img(L.blur > 0 ? MASK(sharpMask(L)) : shadow ? { filter: shadow } : {})}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default RudenessCanvas;
