import { useState } from "react";

/**
 * The "rudeness canvas": one cinematic Reem + dummy picture per rudeness level.
 * Pictures sit stacked; changing the level fades the old one out slowly (with a
 * soft blur, like airbrush mist) while the new one fades in, so a remnant of the
 * old picture lingers for a moment.
 *
 * Drop transparent PNGs in client/public/rudeness/:
 *   1-sympathy.png  2-motivational.png  3-sarcastic.png  4-harsh.png  5-savage.png
 * Until a picture exists the slot just stays empty.
 */
const SCENES: { level: number; src: string; label: string }[] = [
  { level: 1, src: "/rudeness/1-sympathy.png", label: "Reem comforting the dummy" },
  { level: 2, src: "/rudeness/2-motivational.png", label: "Reem cheering the dummy on" },
  { level: 3, src: "/rudeness/3-sarcastic.png", label: "Reem smirking at the camera" },
  { level: 4, src: "/rudeness/4-harsh.png", label: "Reem standing over the dummy with a bat" },
  { level: 5, src: "/rudeness/5-savage.png", label: "Reem winding up a punch" },
];

interface RudenessCanvasProps {
  /** Current rudeness level (1–5). */
  level: number;
}

export function RudenessCanvas({ level }: RudenessCanvasProps) {
  const [missing, setMissing] = useState<Record<number, boolean>>({});

  return (
    <div className="relative h-full w-full max-w-[420px]" aria-hidden="true">
      {SCENES.map((s) => {
        const active = s.level === level;
        return (
          <img
            key={s.level}
            src={s.src}
            alt=""
            draggable={false}
            onError={() => setMissing((m) => ({ ...m, [s.level]: true }))}
            className="absolute inset-0 h-full w-full select-none object-contain object-bottom"
            style={{
              display: missing[s.level] ? "none" : undefined,
              opacity: active ? 1 : 0,
              filter: `${active ? "blur(0px)" : "blur(10px)"} drop-shadow(0 6px 10px rgba(0,0,0,.18))`,
              transform: active ? "scale(1)" : "scale(1.04)",
              // new picture comes in a beat late; old one lingers while it dissolves
              transition: active
                ? "opacity 1000ms ease-out 250ms, filter 1000ms ease-out 250ms, transform 1200ms ease-out 250ms"
                : "opacity 1700ms ease-in, filter 1700ms ease-in, transform 1700ms ease-in",
            }}
          />
        );
      })}
    </div>
  );
}

export default RudenessCanvas;
