// Shared geometry for the curved hero. Everything is laid out in a 390 × 330
// frame and scaled with the screen width, so the curve, the chef circle and
// the stage nodes always line up.

export const VIEW_W = 390;
export const VIEW_H = 330;

/** Hero background: flat top, C-shaped curve at the bottom. */
export const HERO_PATH = "M0,0 H390 V264 A340,340 0 0,1 0,264 Z";

/** Circle the stage nodes sit on (same family as the hero curve). */
const TRACK = { cx: 195, cy: -18.5, r: 300 };
export const TRACK_FROM = -42;
export const TRACK_TO = 42;

/** Angle (degrees) of each stage node along the arc, left → right. */
export const STAGE_ANGLES = [-33, -11, 11, 33] as const;

/** How far the white progress line reaches for each stage (degrees). */
export const STAGE_FILL = [-29, -2, 11, 42] as const;

export const CHEF = { top: 72, size: 156 };

export function pointAt(deg: number): [number, number] {
  const t = (deg * Math.PI) / 180;
  return [TRACK.cx + TRACK.r * Math.sin(t), TRACK.cy + TRACK.r * Math.cos(t)];
}

/** SVG arc along the track from one angle to another (left → right). */
export function arcPath(fromDeg: number, toDeg: number) {
  const [x1, y1] = pointAt(fromDeg);
  const [x2, y2] = pointAt(toDeg);
  return `M${x1.toFixed(1)},${y1.toFixed(1)} A${TRACK.r},${TRACK.r} 0 0 0 ${x2.toFixed(1)},${y2.toFixed(1)}`;
}

export const pctX = (x: number) => `${(x / VIEW_W) * 100}%`;
export const pctY = (y: number) => `${(y / VIEW_H) * 100}%`;
