/**
 * Everything you might want to tweak about the rudeness canvas lives here.
 * Change a number or swap a picture, nothing else needs to be touched.
 *
 * Pictures go in client/public/rudeness/ (PNG, 16:9 works best).
 *  - kind "room":   keeps its whole background, edges are feathered into the screen
 *  - kind "cutout": see-through PNG that sits on a light blurred tint of the slider colour
 */
export type CanvasScene = {
  level: 1 | 2 | 3 | 4 | 5;
  /** File in client/public/rudeness/ */
  src: string;
  kind: "room" | "cutout";
};

export const CANVAS_SCENES: CanvasScene[] = [
  { level: 1, src: "/rudeness/1-sympathy.png", kind: "cutout" },
  { level: 2, src: "/rudeness/2-motivational.png", kind: "room" },
  { level: 3, src: "/rudeness/3-sarcastic.png", kind: "cutout" },
  { level: 4, src: "/rudeness/4-harsh.png", kind: "room" },
  { level: 5, src: "/rudeness/5-savage.png", kind: "cutout" },
];

export const CANVAS_STYLE = {
  /** How long the old picture takes to dissolve (ms) — the slow "airbrush remnant". */
  fadeOutMs: 1700,
  /** How long the new picture takes to arrive (ms). */
  fadeInMs: 1000,
  /** Pause before the new picture starts arriving, so the old one lingers (ms). */
  fadeInDelayMs: 250,
  /** Blur on a picture that is leaving or waiting (px). */
  mistBlurPx: 10,
  /** Slider-colour strength of the tint behind cutouts, 0–100 (% colour, rest white). */
  tintStrength: 30,
  /** How blurred the tint's borders are (px). */
  tintBlurPx: 22,
  /** Room scenes: how far from the centre the picture stays fully solid, 0–100 (% of the fade radius). */
  featherSolid: 45,
  /** Room scenes: size of the fade radius, 30–100 (smaller = edges melt away sooner; ~50 reaches the picture's borders). */
  featherWidth: 60,
  /** Max width of the canvas (px). */
  maxWidthPx: 440,
} as const;
