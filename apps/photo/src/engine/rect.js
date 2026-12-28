// Integer rectangles {x, y, w, h} in document pixels. All functions are pure.

/**
 * Pure function. The smallest rectangle covering both; null counts as empty.
 *
 * @param {{x:number,y:number,w:number,h:number}|null} a
 * @param {{x:number,y:number,w:number,h:number}|null} b
 * @returns {{x:number,y:number,w:number,h:number}|null}
 *
 * @example rectUnion({x: 0, y: 0, w: 10, h: 10}, {x: 5, y: 5, w: 10, h: 10}) // {x: 0, y: 0, w: 15, h: 15}
 * @example rectUnion(null, {x: 1, y: 2, w: 3, h: 4}) // {x: 1, y: 2, w: 3, h: 4}
 */
export function rectUnion(a, b) {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return {x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y};
}

/**
 * Pure function. The overlap of two rectangles, or null when they do not overlap.
 *
 * @example rectIntersect({x: 0, y: 0, w: 10, h: 10}, {x: 5, y: 5, w: 10, h: 10}) // {x: 5, y: 5, w: 5, h: 5}
 * @example rectIntersect({x: 0, y: 0, w: 2, h: 2}, {x: 5, y: 5, w: 1, h: 1}) // null
 */
export function rectIntersect(a, b) {
  if (!a || !b) return null;
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? {x, y, w, h} : null;
}

/**
 * Pure function. Grow a rectangle by `pad` on every side and snap it outward to whole pixels.
 *
 * @example rectInflate({x: 10.5, y: 10, w: 4, h: 4}, 2) // {x: 8, y: 8, w: 9, h: 8}
 */
export function rectInflate(r, pad) {
  const x = Math.floor(r.x - pad), y = Math.floor(r.y - pad);
  return {x, y, w: Math.ceil(r.x + r.w + pad) - x, h: Math.ceil(r.y + r.h + pad) - y};
}

/**
 * Pure function. Rectangle spanning two corner points (any order), snapped outward to whole pixels.
 *
 * @example rectFromPoints({x: 10, y: 4}, {x: 2.5, y: 8}) // {x: 2, y: 4, w: 8, h: 4}
 */
export function rectFromPoints(a, b) {
  const x = Math.floor(Math.min(a.x, b.x)), y = Math.floor(Math.min(a.y, b.y));
  return {x, y, w: Math.ceil(Math.max(a.x, b.x)) - x, h: Math.ceil(Math.max(a.y, b.y)) - y};
}

/**
 * Pure function. True when the point lies inside the rectangle (left/top inclusive).
 *
 * @example rectContains({x: 0, y: 0, w: 4, h: 4}, 3.9, 0) // true
 * @example rectContains({x: 0, y: 0, w: 4, h: 4}, 4, 0) // false
 */
export function rectContains(r, x, y) {
  return x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
}
