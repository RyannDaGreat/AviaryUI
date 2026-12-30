/**
 * Small pure helpers every acted scene uses: polylines [x, z] (their length, cut, reverse), headings and yaws. No scene logic lives here.
 * Glossary: polyline = a list of [x, z] points walked in order; yaw = the creature turn (the models face -z at yaw 0, as mobs.js).
 */
import {walkAlong} from "../pathfind.js";

/** Pure function. Length of a polyline. @example lengthOf([[0, 0], [3, 4]]) // 5 */
export const lengthOf = poly => poly.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - poly[i][0], p[1] - poly[i][1]), 0);

/** Pure function. A polyline reversed. @example reversed([[0, 0], [1, 1]]) // [[1, 1], [0, 0]] */
export const reversed = poly => [...poly].reverse();

/** Pure function. A heading (dx, dz) as the creature yaw (the model faces -z at yaw 0, as mobs.js). @example yawOf(0, -1) // 0 */
export const yawOf = (dx, dz) => Math.atan2(-dx, -dz);

/** Pure function. The angle (radians) from heading a to heading b the short way, as yaw lerp helper. @example turnYaw(0, Math.PI / 2, 0.5) // Math.PI / 4 */
export function turnYaw(a, b, k) { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * Math.min(1, Math.max(0, k)); }

/** Pure function. The polyline with `dist` blocks cut off its end. @example trimEnd([[0, 0], [10, 0]], 3) // [[0, 0], [7, 0]] */
export function trimEnd(poly, dist) {
  const L = lengthOf(poly), keep = Math.max(0, L - dist), w = walkAlong(poly[0], poly.slice(1), keep);
  const out = [poly[0]]; let run = 0;
  for (let i = 1; i < poly.length; i++) { const seg = Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]); if (run + seg >= keep) break; out.push(poly[i]); run += seg; }
  return [...out, [w.x, w.z]];
}

/** Pure function. The point at `dist` blocks along a polyline from its start, and the way it faces there. @example pointOn([[0, 0], [10, 0]], 4) // {x: 4, z: 0, dx: 1, dz: 0, done: false} */
export const pointOn = (poly, dist) => walkAlong(poly[0], poly.slice(1), dist);

/** Pure function. Deterministic 0..1 from an id. @example hash(5) === hash(5) // true */
export function hash(id) { const x = Math.sin(id * 12.9898) * 43758.5453; return x - Math.floor(x); }

/** Pure function. The unit vector turned a quarter turn to the left of heading [dx, dz] (as walked on the x-z plane). @example sideOf([1, 0]) // [-0, 1] */
export const sideOf = ([dx, dz]) => [-dz, dx];
