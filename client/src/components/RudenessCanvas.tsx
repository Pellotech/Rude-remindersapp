import { useState } from "react";
import { RUDENESS_COLORS } from "./RudenessSlider";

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
type Scene = { level: number; src: string; kind: "room" | "cutout" };

const SCENES: Scene[] = [
  { level: 1, src: "/rudeness/1-sympathy.png", kind: "cutout" },
  { level: 2, src: "/rudeness/2-motivational.png", kind: "room" },
  { level: 3, src: "/rudeness/3-sarcastic.png", kind: "cutout" },
  { level: 4, src: "/rudeness/4-harsh.png", kind: "room" },
  { level: 5, src: "/rudeness/5-savage.png", kind: "cutout" },
];

// Soft edge for room scenes: the picture melts into whatever is behind it.
const FEATHER =
  "radial-gradient(ellipse 72% 78% at 50% 50%, #000 52%, rgba(0,0,0,.55) 74%, transparent 100%)";

interface RudenessCanvasProps {
  /** Current rudeness level (1–5). */
  level: number;
}

export function RudenessCanvas({ level }: RudenessCanvasProps) {
  const [missing, setMissing] = useState<Record<number, boolean>>({});

  return (
    <div className="relative h-full w-full max-w-[440px]" aria-hidden="true">
      {SCENES.map((s) => {
        const active = s.level === level;
        const color = RUDENESS_COLORS[s.level];
        const fade = active
          ? "opacity 1000ms ease-out 250ms, filter 1000ms ease-out 250ms, transform 1200ms ease-out 250ms"
          : "opacity 1700ms ease-in, filter 1700ms ease-in, transform 1700ms ease-in";
        return (
          <div
            key={s.level}
            className="absolute inset-0"
            style={{
              display: missing[s.level] ? "none" : undefined,
              opacity: active ? 1 : 0,
              filter: active ? "blur(0px)" : "blur(10px)",
              transform: active ? "scale(1)" : "scale(1.04)",
              transition: fade,
            }}
          >
            {s.kind === "cutout" && (
              // light tint of the slider colour, edges heavily blurred
              <div
                className="absolute inset-[6%]"
                style={{
                  background: `radial-gradient(ellipse at 50% 55%, color-mix(in srgb, ${color} 30%, white) 0%, color-mix(in srgb, ${color} 14%, white) 55%, transparent 100%)`,
                  filter: "blur(22px)",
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
                  : { filter: "drop-shadow(0 6px 10px rgba(0,0,0,.18))" }
              }
            />
          </div>
        );
      })}
    </div>
  );
}

export default RudenessCanvas;
