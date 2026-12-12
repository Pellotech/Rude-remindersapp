import { useRef, useState, useEffect } from "react";
import { getTextSize, TEXT_SIZE_EVENT, type TextSize } from "@/lib/textSize";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

import { palette } from "@/lib/theme";
import { tr } from "@/i18n";
/**
 * RudenessSlider — self-contained rudeness level picker (1–5).
 *
 * Owns its own styling (colors, card background, emoji labels) and haptic
 * feedback. It has no knowledge of forms, pages, settings, or events — it
 * simply reports value changes via `onChange`. This means it can be placed
 * anywhere in the interface: inside ReminderForm, at the top of a home page,
 * in a modal, etc.
 *
 * Usage:
 *   <RudenessSlider value={level} onChange={setLevel} />
 */

export const RUDENESS_LABELS = [
  { level: 1, emoji: "🤗", label: "Sympathy" },
  { level: 2, emoji: "🙂", label: "Motivational" },
  { level: 3, emoji: "😏", label: "Sarcastic" },
  { level: 4, emoji: "😠", label: "Harsh" },
  { level: 5, emoji: "🤬", label: "Savage" },
] as const;

export const RUDENESS_COLORS: Record<number, string> = {
  1: palette.sky,
  2: palette.green,
  3: palette.yellow,
  4: palette.orange,
  5: palette.redDeep,
};

interface RudenessSliderProps {
  /** Current rudeness level (1–5). */
  value: number;
  /** Called with the new level whenever the user moves the slider. */
  onChange: (level: number) => void;
  /** Heading shown above the slider. Pass null to hide. */
  title?: string | null;
  /** Disable haptic feedback (on by default). */
  disableHaptics?: boolean;
  /** Extra classes for the outer wrapper. */
  className?: string;
}

export function RudenessSlider({
  value,
  onChange,
  title,
  disableHaptics = false,
  className,
}: RudenessSliderProps) {
  const previousLevelRef = useRef<number>(value);
  const [textSize, setTextSize] = useState<TextSize>(() => getTextSize());
  useEffect(() => {
    const h = (e: Event) => setTextSize((e as CustomEvent).detail);
    window.addEventListener(TEXT_SIZE_EVENT, h);
    return () => window.removeEventListener(TEXT_SIZE_EVENT, h);
  }, []);
  const color = RUDENESS_COLORS[value] || palette.sky;

  const handleValueChange = (values: number[]) => {
    const newLevel = values[0];
    if (newLevel !== previousLevelRef.current) {
      previousLevelRef.current = newLevel;
      if (!disableHaptics) {
        Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
      }
    }
    onChange(newLevel);
  };

  // Unselected words: as big as 12px, shrunk only as much as needed so neighbouring words never touch (any language).
  // Words never break mid-word. Width of a word is estimated at about 0.56em per letter; the tightest neighbouring
  // pair decides, because columns are centred under the five stops.
  const words = RUDENESS_LABELS.map((i) => String(tr(`rudeness.l${i.level}`)));
  const em = words.map((w) => Math.max(...w.split(/\s+/).map((x) => x.length), 3) * 0.56);
  const pairEm = Math.max(...em.slice(1).map((e, i) => (e + em[i]) / 2));
  const labelFont = `max(7px, min(0.75rem, calc((100cqw - 28px) / 4 / ${pairEm.toFixed(2)})))`;
  // The chosen level pops, a little more at each larger text size.
  const pop = { normal: { disc: 44, inner: 34, emoji: 24, pill: 12 }, large: { disc: 50, inner: 39, emoji: 28, pill: 13 }, xlarge: { disc: 56, inner: 44, emoji: 32, pill: 14 } }[textSize] ?? { disc: 44, inner: 34, emoji: 24, pill: 12 };
  const popInk = value === 5 ? "#FFFFFF" : "#111827";
  const lighter = `color-mix(in srgb, ${color} 45%, white)`;

  return (
    <div
      className={cn("-mt-1", className)}
      dir="ltr" // level 1 stays on the left in every language, matching the slider
      style={{ "--slider-color": color } as React.CSSProperties}
    >
      <div className="px-4 pt-3 pb-5 bg-reem-cream dark:bg-reem-concrete-widget dark:border dark:border-reem-concrete-edge rounded-lg">
        {title !== null && (
          <p className="text-sm font-medium text-reem-charcoal dark:text-reem-concrete-text mb-3">{title ?? tr("rudeness.title")}</p>
        )}
        <Slider
          min={1}
          max={5}
          step={1}
          value={[value]}
          onValueChange={handleValueChange}
          className="rudeness-slider"
        />

        {/* Labels: each column is centred exactly under its stop on the slider (the thumb is 28px wide, so its centre
            runs from 14px to width - 14px; this grid is sized so its five column centres land on those points).
            The chosen level gets a coloured disc around its smiley (lighter ring, white outline) and its word in a
            coloured pill on a line of its own, so it never runs into its neighbours. */}
        <div style={{ containerType: "inline-size", width: "100%" }}>
        <div
          className="mt-3 text-reem-charcoal dark:text-reem-concrete-text"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
            alignItems: "start",
            minHeight: pop.disc + pop.pill * 1.6 - 10,
            width: "calc((100% - 28px) * 1.25)",
            marginLeft: "calc(14px - (100% - 28px) * 0.125)",
          }}
        >
          {RUDENESS_LABELS.map((item) => {
            const isSelected = value === item.level;
            const word = tr(`rudeness.l${item.level}`);
            return (
              <div key={item.level} className="relative flex flex-col items-center text-center" style={{ zIndex: isSelected ? 10 : 0 }}>
                {/* Normal label stays in the layout (hidden under the badge when chosen) so nothing shifts. */}
                <span className="mb-1" style={{ fontSize: 18, lineHeight: "26px", height: 26, visibility: isSelected ? "hidden" : "visible" }}>{item.emoji}</span>
                <span style={{ whiteSpace: "nowrap", fontSize: labelFont, lineHeight: 1.15, visibility: isSelected ? "hidden" : "visible" }}>{word}</span>
                {isSelected && (
                  <div style={{ position: "absolute", top: -4, left: "50%", transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center", pointerEvents: "none", animation: "rudePop .25s cubic-bezier(.34,1.56,.64,1) both" }}>
                    <div style={{ width: pop.disc, height: pop.disc, borderRadius: "50%", background: color, border: "3px solid #fff", boxShadow: "0 4px 10px rgba(0,0,0,.35)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <div style={{ width: pop.inner, height: pop.inner, borderRadius: "50%", background: lighter, display: "flex", alignItems: "center", justifyContent: "center", fontSize: pop.emoji, lineHeight: 1 }}>
                        {item.emoji}
                      </div>
                    </div>
                    <span style={{ marginTop: -6, background: color, color: popInk, border: "2px solid #fff", borderRadius: 999, padding: "1px 10px", fontSize: pop.pill, fontWeight: 700, whiteSpace: "nowrap", lineHeight: 1.3, boxShadow: "0 3px 8px rgba(0,0,0,.35)" }}>
                      {word}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        </div>
        <style>{`@keyframes rudePop{from{opacity:.4;transform:scale(.7)}to{opacity:1;transform:none}}`}</style>
      </div>
    </div>
  );
}

export default RudenessSlider;
