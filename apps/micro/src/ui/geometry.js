/** Pure geometry helpers of the breadboard canvas (grid units). */

/** Wires droop: the control point hangs this fraction of the wire length below the midpoint, up to WIRE_SAG_MAX grid units. */
const WIRE_SAG_FRACTION = 0.14;
const WIRE_SAG_MAX = 2.6;
/** Points sampled along a wire for hit testing. */
const WIRE_SAMPLES = 24;

/**
 * Pure function. Control point of the quadratic curve of a wire from a to b.
 *
 * @param {number[]} a - [x, y]
 * @param {number[]} b - [x, y]
 * @returns {number[]} [x, y]
 *
 * @example wireControl([0, 0], [10, 0]) // [5, 1.4]
 */
export function wireControl(a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + Math.min(WIRE_SAG_MAX, length * WIRE_SAG_FRACTION)];
}

/**
 * Pure function. SVG path data of a wire.
 *
 * @example wirePath([0, 0], [10, 0]) // "M0 0Q5 1.4 10 0"
 */
export function wirePath(a, b) {
  const [cx, cy] = wireControl(a, b);
  return `M${a[0]} ${a[1]}Q${+cx.toFixed(3)} ${+cy.toFixed(3)} ${b[0]} ${b[1]}`;
}

/**
 * Pure function. Shortest distance from point p to the curve of a wire from a to b.
 *
 * @example distanceToWire([5, 0.7], [0, 0], [10, 0]) // close to 0 (the curve passes through (5, 0.7))
 */
export function distanceToWire(p, a, b) {
  const c = wireControl(a, b);
  let best = Infinity;
  for (let i = 0; i <= WIRE_SAMPLES; i++) {
    const t = i / WIRE_SAMPLES, u = 1 - t;
    const x = u * u * a[0] + 2 * u * t * c[0] + t * t * b[0];
    const y = u * u * a[1] + 2 * u * t * c[1] + t * t * b[1];
    best = Math.min(best, Math.hypot(p[0] - x, p[1] - y));
  }
  return best;
}

/**
 * Pure function. Whether point p lies inside the rectangle r.
 *
 * @example inRect([1, 1], {x: 0, y: 0, w: 2, h: 2}) // true
 */
export const inRect = (p, r) => p[0] >= r.x && p[0] <= r.x + r.w && p[1] >= r.y && p[1] <= r.y + r.h;

/**
 * Pure function. Union of rectangles.
 *
 * @example unionRects([{x: 0, y: 0, w: 1, h: 1}, {x: 2, y: 2, w: 1, h: 1}]) // {x: 0, y: 0, w: 3, h: 3}
 */
export function unionRects(rects) {
  const x1 = Math.min(...rects.map(r => r.x)), y1 = Math.min(...rects.map(r => r.y));
  const x2 = Math.max(...rects.map(r => r.x + r.w)), y2 = Math.max(...rects.map(r => r.y + r.h));
  return {x: x1, y: y1, w: x2 - x1, h: y2 - y1};
}
