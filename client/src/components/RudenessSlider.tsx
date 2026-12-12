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

  // Regular text size: labels stay exactly as they were. Larger sizes: labels never break mid-word, the text shrinks to fit its column instead.
  const labelWords = RUDENESS_LABELS.map((i) => tr(`rudeness.l${i.level}`));
  const longest = Math.max(...labelWords.flatMap((w) => String(w).split(/\s+/).map((x) => x.length)), 4);
  const labelFont = textSize === "normal" ? undefined : `max(7px, min(0.75rem, calc((100cqw - 28px) / 4 / ${(longest * 0.66).toFixed(2)})))`;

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

        {/* Emoji labels: each column is centred exactly under its stop on the slider.
            The thumb is 28px wide, so its centre runs from 14px to (width - 14px). This grid is sized so its
            five column centres land on those five points, and long names wrap inside their column instead of
            pushing things sideways (bigger text, other languages). */}
        <div style={{ containerType: "inline-size", width: "100%" }}>
        <div
          className="mt-3 text-xs text-reem-charcoal dark:text-reem-concrete-text"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
            width: "calc((100% - 28px) * 1.25)",
            marginLeft: "calc(14px - (100% - 28px) * 0.125)",
          }}
        >
          {RUDENESS_LABELS.map((item) => {
            const isSelected = value === item.level;
            return (
              <div key={item.level} className="flex flex-col items-center text-center transition-all">
                <span className={`mb-1 transition-all duration-200 ${isSelected ? "text-3xl" : "text-lg"}`}>
                  {item.emoji}
                </span>
                <span className={isSelected ? "font-bold" : ""} style={textSize === "normal" ? undefined : { whiteSpace: "nowrap", fontSize: labelFont, lineHeight: 1.15 }}>
                  {tr(`rudeness.l${item.level}`)}
                </span>
              </div>
            );
          })}
        </div>
        </div>
      </div>
    </div>
  );
}

export default RudenessSlider;
