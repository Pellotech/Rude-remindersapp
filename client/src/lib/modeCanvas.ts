// How the mode pictures above the wheel look, and which pictures to use.
// Set by the owner in the console ("Mode pictures"), read by every app from /api/mode-canvas.
import { useQuery } from "@tanstack/react-query";
import { getFullApiUrl } from "@/lib/queryClient";
import { CANVAS_SCENES } from "@/config/rudenessCanvas";

export interface ModeLook {
  /** Height of the picture area (px) */
  height: number;
  /** Zoom (%) */
  zoom: number;
  /** Nudge up (-) / down (+) (px) */
  y: number;
  /** Fade-out: how much of the middle stays solid (%) */
  solid: number;
  /** Fade-out: how far the fade reaches (%; lower = edges melt sooner) */
  reach: number;
  /** Extra fade on the top and bottom edges (%) */
  topBottomFade: number;
  /** Fade-out follows straight edges instead of an oval */
  rectFade: boolean;
  /** Fade the edges out at all */
  fadeOut: boolean;
  /** Blur on the picture's own edges (px; 0 = off) */
  blur: number;
  /** How far in the edge blur reaches on the left and right (px) */
  blurSides: number;
  /** How far in the edge blur reaches at the top and bottom (px) */
  blurTopBottom: number;
  /** Mode-colour glow behind see-through pictures (%; 0 = none) */
  tint: number;
  /** Soft drop shadow */
  shadow: boolean;
}

export const DEFAULT_LOOK: ModeLook = {
  // the owner's chosen look (Dec 25)
  height: 176, zoom: 100, y: 0, solid: 92, reach: 100, topBottomFade: 2, rectFade: true, fadeOut: true,
  blur: 2, blurSides: 7, blurTopBottom: 5, tint: 31, shadow: true,
};

export type ModeLookSettings = Partial<Record<"all" | "1" | "2" | "3" | "4" | "5", ModeLook>>;
export interface ModeCanvasConfig { settings: ModeLookSettings; pictures: Record<string, number> }

export const lookFor = (s: ModeLookSettings | undefined, level: number): ModeLook =>
  ({ ...DEFAULT_LOOK, ...(s?.all ?? {}), ...((s as any)?.[String(level)] ?? {}) });

/** The picture for a mode: the one uploaded in the console, or the built-in one. */
export function pictureSrc(level: number, pictures: Record<string, number> | undefined): string {
  const v = pictures?.[String(level)];
  if (v) return getFullApiUrl(`/api/mode-pictures/${level}?v=${v}`);
  return CANVAS_SCENES.find((c) => c.level === level)?.src ?? "";
}

export function useModeCanvas() {
  return useQuery<ModeCanvasConfig>({
    queryKey: ["/api/mode-canvas"],
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
}

/** CSS mask for the fade-out (oval or straight-edged), or "" when fading is off. */
export function fadeMask(l: ModeLook): string {
  if (!l.fadeOut) return "";
  if (l.rectFade) {
    const b = 50 - (l.solid / 2) * (l.reach / 100), a = Math.max(0, 50 - 50 * (l.reach / 100));
    return `linear-gradient(to right, transparent ${a}%, #000 ${b}%, #000 ${100 - b}%, transparent ${100 - a}%), linear-gradient(to bottom, transparent ${a}%, #000 ${b}%, #000 ${100 - b}%, transparent ${100 - a}%)`;
  }
  const oval = `radial-gradient(ellipse ${l.reach}% ${l.reach}% at 50% 50%, #000 ${l.solid}%, rgba(0,0,0,.5) ${(l.solid + 100) / 2}%, transparent 100%)`;
  return l.topBottomFade > 0
    ? `${oval}, linear-gradient(to bottom, transparent 0%, #000 ${l.topBottomFade}%, #000 ${100 - l.topBottomFade}%, transparent 100%)`
    : oval;
}

/** Mask for the sharp copy: clear in the middle, melting into the blurred copy near the picture's edges. */
export const sharpMask = (l: ModeLook) =>
  `linear-gradient(to right, transparent 0, #000 ${l.blurSides}px, #000 calc(100% - ${l.blurSides}px), transparent 100%), linear-gradient(to bottom, transparent 0, #000 ${l.blurTopBottom}px, #000 calc(100% - ${l.blurTopBottom}px), transparent 100%)`;
