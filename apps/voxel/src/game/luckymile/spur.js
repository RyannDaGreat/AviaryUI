/**
 * The road link of Lucky Mile: a paved road (five blocks wide, lamps now and then) from the end of the Strip to the nearest point of the world's road network. It runs along x to the
 * x of that point and then along z to it, in short segments (one drawing part each) whose heights follow the land under a slope limit; a link that would cross water, or whose ends
 * cannot be joined under the slope limit, is not drawn (the plan then has `spur: null`).
 */
import {SEA} from "../constants.js";
import {levelTerrain} from "../structures/kit.js";
import {STRIP_HALF} from "./layout.js";
import {blockId, lamp} from "./kit.js";

/** Blocks between waypoints, the most a waypoint's height may differ from the last (a slope of 3 in 8), the half width of the paving and the blend into the land beside it. */
export const STEP = 8, MAX_RISE = 3, HALF = 2, SHOULDER = 4;
/** Lamp every this many waypoints; the sky cleared over the road. */
const LAMP_EVERY = 5, CLEAR = 5;

/**
 * Pure function. The waypoints [x, z] of a link from (x0, z0) along x to x1 and then along z to z1, every STEP blocks (the corner and both ends are waypoints).
 *
 * @example waypoints(0, 0, 16, 8) // [[0, 0], [8, 0], [16, 0], [16, 8]]
 * @example waypoints(0, 0, 0, 0) // [[0, 0]]
 */
export function waypoints(x0, z0, x1, z1) {
  const out = [[x0, z0]], sx = Math.sign(x1 - x0), sz = Math.sign(z1 - z0);
  for (let x = x0; x !== x1;) { x = sx > 0 ? Math.min(x + STEP, x1) : Math.max(x - STEP, x1); out.push([x, z0]); }
  for (let z = z0; z !== z1;) { z = sz > 0 ? Math.min(z + STEP, z1) : Math.max(z - STEP, z1); out.push([x1, z]); }
  return out;
}

/**
 * Pure function. Heights along a link under the slope limit, from the heights wanted (the land): `start` and `end` are fixed. Null when the ends cannot be joined.
 *
 * @example limitSlope([10, 12, 14, 16], 10, 16) // [10, 12, 14, 16]
 * @example limitSlope([10, 30, 10], 10, 10) // [10, 13, 10] (the bump is cut to what the slope allows)
 * @example limitSlope([10, 10, 40], 10, 40) // null (the end cannot be reached from the start under the slope limit)
 */
export function limitSlope(wanted, start, end) {
  const h = [...wanted]; h[0] = start; h[h.length - 1] = end;
  for (let i = 1; i < h.length; i++) h[i] = Math.max(h[i - 1] - MAX_RISE, Math.min(h[i - 1] + MAX_RISE, h[i]));
  for (let i = h.length - 2; i >= 0; i--) h[i] = Math.max(h[i + 1] - MAX_RISE, Math.min(h[i + 1] + MAX_RISE, h[i]));
  return h[0] === start && h[h.length - 1] === end ? h : null;
}

/**
 * Pure function. Distance from (x, z) to the segment p-q and the height along it (heights hp, hq at the ends).
 *
 * @example nearestOnSegment([0, 0], [10, 0], 0, 10, 5, 3) // {d: 3, y: 5}
 */
export function nearestOnSegment(p, q, hp, hq, x, z) {
  const dx = q[0] - p[0], dz = q[1] - p[1], len2 = dx * dx + dz * dz, t = len2 ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / len2)) : 0;
  return {d: Math.hypot(x - (p[0] + t * dx), z - (p[1] + t * dz)), y: hp + t * (hq - hp)};
}

/** Pure function. The nearest of the segments i-1, i, i+1 of a link to (x, z): {d, y}. */
function nearest(pts, hs, i, x, z) {
  let best = null;
  for (let k = Math.max(0, i - 1); k <= Math.min(pts.length - 2, i + 1); k++) {
    const n = nearestOnSegment(pts[k], pts[k + 1], hs[k], hs[k + 1], x, z);
    if (!best || n.d < best.d) best = n;
  }
  return best;
}

/** Command. Draws one segment of the link into a column: levels the ground round it, paves the five wide strip, adds a lamp at lamp waypoints. */
function drawSegment(b, pts, hs, i) {
  const target = (x, z, g) => {
    const n = nearest(pts, hs, i, x, z);
    if (n.d <= HALF + 0.5) return Math.round(n.y);
    if (n.d >= HALF + 0.5 + SHOULDER) return null;
    const t = (n.d - HALF - 0.5) / SHOULDER, s = t * t * (3 - 2 * t);
    return Math.round(n.y + (g - n.y) * s);
  };
  levelTerrain(b, target, CLEAR);
  const x0 = Math.min(pts[i][0], pts[i + 1][0]) - HALF, x1 = Math.max(pts[i][0], pts[i + 1][0]) + HALF, z0 = Math.min(pts[i][1], pts[i + 1][1]) - HALF, z1 = Math.max(pts[i][1], pts[i + 1][1]) + HALF;
  for (let z = Math.max(z0, b.z0); z <= Math.min(z1, b.z1); z++) for (let x = Math.max(x0, b.x0); x <= Math.min(x1, b.x1); x++) {
    const n = nearest(pts, hs, i, x, z);
    if (n.d > HALF + 0.5) continue;
    b.set(x, Math.round(n.y), z, blockId(n.d > HALF - 0.5 ? "chalk_brick" : "basalt_brick"));
  }
}

/** Command. A lamp post beside the road at waypoint i (on the shoulder), when that cell is in this column. */
function drawLamp(b, pts, hs, i) {
  const [x, z] = pts[i], alongX = pts[i + 1][0] !== x, lx = alongX ? x : x + HALF + 1, lz = alongX ? z + HALF + 1 : z;
  if (b.inside(lx, lz)) lamp(b, lx, hs[i] + 1, lz, 4);
}

/**
 * Query. Plans the link from the end of the Strip nearest to `link` to `link` (a road point), or null when there is no clean way.
 *
 * @param {object} gen @param {{cx: number, cz: number, L: number, link: {x: number, z: number}}} spec
 * @returns {{parts: object[], points: number[][], heights: number[]}|null}
 */
export function planSpur(gen, {cx, cz, L, link}) {
  const side = link.x >= cx ? 1 : -1, x0 = cx + side * (STRIP_HALF + 4), pts = waypoints(x0, cz, Math.round(link.x), Math.round(link.z));
  if (pts.length < 2) return null;
  const raw = pts.map(([x, z]) => gen.surfaceY(x, z));
  if (raw.some(y => y < SEA + 1)) return null;
  const hs = limitSlope(raw, L, raw[raw.length - 1]);
  if (!hs) return null;
  const parts = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const rect = [Math.min(pts[i][0], pts[i + 1][0]) - HALF - SHOULDER - 1, Math.min(pts[i][1], pts[i + 1][1]) - HALF - SHOULDER - 1, Math.max(pts[i][0], pts[i + 1][0]) + HALF + SHOULDER + 1, Math.max(pts[i][1], pts[i + 1][1]) + HALF + SHOULDER + 1];
    parts.push({rect, draw: b => { drawSegment(b, pts, hs, i); if (i % LAMP_EVERY === 0) drawLamp(b, pts, hs, i); }});
  }
  return {parts, points: pts, heights: hs};
}
