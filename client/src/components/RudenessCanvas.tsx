import { useState } from "react";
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


// Cutouts: soften only the left and right borders, so a character or dummy cut off by the picture's edge melts away instead of ending in a hard line.
const SIDE_FADE = "linear-gradient(to right, transparent 0%, #000 9%, #000 91%, transparent 100%)";

// Soft edge for room scenes: the picture melts into whatever is behind it.
const FEATHER = `radial-gradient(ellipse ${S.featherWidth}% ${S.featherWidth}% at 50% 50%, #000 ${S.featherSolid}%, rgba(0,0,0,.5) ${(S.featherSolid + 100) / 2}%, transparent 100%)`;

interface RudenessCanvasProps {
  /** Current rudeness level (1–5). */
  level: number;
}

export function RudenessCanvas({ level }: RudenessCanvasProps) {
  const [missing, setMissing] = useState<Record<number, boolean>>({});

  return (
    <div className="relative h-full w-full" style={{ maxWidth: S.maxWidthPx }} aria-hidden="true">
      {SCENES.map((s) => {
        const active = s.level === level;
        const color = RUDENESS_COLORS[s.level];
        const fade = active
          ? `opacity ${S.fadeInMs}ms ease-out ${S.fadeInDelayMs}ms, filter ${S.fadeInMs}ms ease-out ${S.fadeInDelayMs}ms, transform ${S.fadeInMs + 200}ms ease-out ${S.fadeInDelayMs}ms, visibility 0s`
          // after the fade-out, switch the picture fully off (visibility) so its blurred layers aren't kept alive
          : `opacity ${S.fadeOutMs}ms ease-in, filter ${S.fadeOutMs}ms ease-in, transform ${S.fadeOutMs}ms ease-in, visibility 0s linear ${S.fadeOutMs}ms`;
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
              transition: fade,
            }}
          >
            {s.kind === "cutout" && (
              // light tint of the slider colour. The gradient fades to nothing by itself, so no blur filter is
              // needed (a big blur layer drew stripes in scroll mode on the phone).
              <div
                className="absolute inset-[1%]"
                style={{
                  background: `radial-gradient(ellipse closest-side at 50% 55%, color-mix(in srgb, ${color} ${S.tintStrength}%, white) 0%, color-mix(in srgb, ${color} ${Math.round(S.tintStrength * 0.8)}%, white) 25%, color-mix(in srgb, ${color} ${Math.round(S.tintStrength / 2)}%, white) 55%, color-mix(in srgb, ${color} ${Math.round(S.tintStrength / 4)}%, white) 80%, transparent 100%)`,
                  opacity: 0.85,
                }}
              />
            )}
            <img
              src={s.src}
              alt=""
              draggable={false}
              onError={() => setMissing((m) => ({ ...m, [s.level]: true }))}
              className="absolute inset-0 h-full w-full select-none object-contain object-bottom"
              style={
                s.kind === "room"
                  ? { WebkitMaskImage: FEATHER, maskImage: FEATHER }
                  : { filter: "drop-shadow(0 6px 10px rgba(0,0,0,.18))", WebkitMaskImage: SIDE_FADE, maskImage: SIDE_FADE }
              }
            />
          </div>
        );
      })}
    </div>
  );
}

export default RudenessCanvas;
