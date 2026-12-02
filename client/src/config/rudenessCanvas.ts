/**
 * The five rudeness pictures. To change a picture in the future, drop a new PNG
 * in client/public/rudeness/ (same name), or point `src` at a different file.
 * The fade, tint and blur look is fixed inside RudenessCanvas.tsx and is not
 * something users can change.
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
