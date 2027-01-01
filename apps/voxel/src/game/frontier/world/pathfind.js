/**
 * Grid path finding for the Frontier's walking people: a breadth-first search over block cells, then straightened where a straight
 * line is open. Plain data, no DOM, no three.js. Every number here is invented, not approved by owner.
 *
 * Glossary: open = a predicate telling whether a block cell can be walked on; cell = integer [x, z] block; waypoint = a point [x, z]
 * (cell centres, so +0.5) a walker heads for in turn.
 */
/** Blocks searched beyond the box that holds both ends (so a path may go round a building). A hard limit: the search must be finite. */
const MARGIN = 12;

/**
 * Pure function. Whether the straight line between two points only crosses open cells (sampled every quarter block).
 *
 * @param {(x: number, z: number) => boolean} open
 * @param {number[]} a - [x, z] @param {number[]} b - [x, z]
 * @returns {boolean}
 * @example lineOpen((x, z) => x < 5, [0, 0], [4, 3]) // true
 * @example lineOpen((x, z) => x < 5, [0, 0], [8, 0]) // false
 */
export function lineOpen(open, a, b) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 4));
  for (let i = 0; i <= n; i++) if (!open(Math.floor(a[0] + (b[0] - a[0]) * i / n), Math.floor(a[1] + (b[1] - a[1]) * i / n))) return false;
  return true;
}

/**
 * Pure function. A path between two points over open cells: waypoints starting after `from` and ending at `to`.
 *
 * @param {(x: number, z: number) => boolean} open - walkable cell test
 * @param {number[]} from - [x, z] cell centre @param {number[]} to - [x, z] cell centre
 * @returns {number[][]|null} waypoints [[x, z], ...] (the last is `to`), or null when no open route exists
 * @example findPath((x, z) => !(x === 2 && z >= -3 && z <= 3), [0.5, 0.5], [4.5, 0.5]).length >= 2 // true (round the wall, then on)
 * @example findPath(() => true, [0.5, 0.5], [3.5, 0.5]) // [[3.5, 0.5]]
 */
export function findPath(open, from, to) {
  if (lineOpen(open, from, to)) return [to];
  const sx = Math.floor(from[0]), sz = Math.floor(from[1]), tx = Math.floor(to[0]), tz = Math.floor(to[1]);
  const x0 = Math.min(sx, tx) - MARGIN, z0 = Math.min(sz, tz) - MARGIN, w = Math.abs(sx - tx) + 2 * MARGIN + 1, h = Math.abs(sz - tz) + 2 * MARGIN + 1;
  const came = new Int32Array(w * h).fill(-1), at = (x, z) => (z - z0) * w + (x - x0), start = at(sx, sz), goal = at(tx, tz);
  came[start] = start;
  const queue = [[sx, sz]];
  for (let head = 0; head < queue.length && came[goal] < 0; head++) {
    const [x, z] = queue[head];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < x0 || nz < z0 || nx >= x0 + w || nz >= z0 + h || came[at(nx, nz)] >= 0 || !open(nx, nz)) continue;
      came[at(nx, nz)] = at(x, z); queue.push([nx, nz]);
    }
  }
  if (came[goal] < 0) return null;
  const cells = [];
  for (let i = goal; i !== start; i = came[i]) cells.push([x0 + (i % w) + 0.5, z0 + Math.floor(i / w) + 0.5]);
  cells.reverse();
  const out = [];
  let cur = from;
  for (let i = 0; i < cells.length; i++) { // straighten: skip to the farthest cell still in sight
    let far = i;
    for (let j = cells.length - 1; j > i; j--) if (lineOpen(open, cur, cells[j])) { far = j; break; }
    out.push(cells[far]); cur = cells[far]; i = far;
  }
  out[out.length - 1] = to;
  return out;
}

/**
 * Pure function. The point a walker has reached after walking `dist` blocks along a path from `from`, and the way it faces.
 *
 * @param {number[]} from - [x, z] start @param {number[][]} path - waypoints after `from` @param {number} dist - blocks walked
 * @returns {{x: number, z: number, dx: number, dz: number, done: boolean}} position, unit heading (0, 0 when the path is empty), and whether the end is reached
 * @example walkAlong([0, 0], [[10, 0], [10, 10]], 4) // {x: 4, z: 0, dx: 1, dz: 0, done: false}
 * @example walkAlong([0, 0], [[10, 0], [10, 10]], 15) // {x: 10, z: 5, dx: 0, dz: 1, done: false}
 * @example walkAlong([0, 0], [[10, 0]], 99).done // true
 */
export function walkAlong(from, path, dist) {
  let [x, z] = from, left = Math.max(0, dist), dx = 0, dz = 0;
  for (const [px, pz] of path) {
    const len = Math.hypot(px - x, pz - z);
    if (len > 0) { dx = (px - x) / len; dz = (pz - z) / len; }
    if (left <= len) return {x: x + dx * left, z: z + dz * left, dx, dz, done: false};
    left -= len; x = px; z = pz;
  }
  return {x, z, dx, dz, done: true};
}

/**
 * Pure function. The point itself when its cell is open, else the centre of the nearest open cell within `radius` blocks (a person told to
 * stand somewhere that turned out to be a pile or a wall stands beside it instead).
 *
 * @param {(x: number, z: number) => boolean} open @param {number[]} p - [x, z] @param {number} [radius]
 * @returns {number[]} [x, z]
 * @throws {Error} when no cell within the radius is open
 * @example nearestOpen((x, z) => x !== 3, [3.5, 2.5]) // [2.5, 2.5]
 * @example nearestOpen(() => true, [3.2, 2.7]) // [3.2, 2.7]
 */
export function nearestOpen(open, p, radius = 3) {
  const cx = Math.floor(p[0]), cz = Math.floor(p[1]);
  if (open(cx, cz)) return p;
  let best = null, bd = Infinity;
  for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
    const d = Math.hypot(dx, dz);
    if (d < bd && open(cx + dx, cz + dz)) { bd = d; best = [cx + dx + 0.5, cz + dz + 0.5]; }
  }
  if (!best) throw new Error(`frontier pathfind: no open cell within ${radius} blocks of ${p}`);
  return best;
}

/** Blocks from a gate (a road's end) within which a walker looks for open ground when the gate lies inside a lot. Technical reason: nearestOpen scans the square of side 2 * radius + 1 cells (625 for 12) once per journey leg, so the scan needs a bound; no open cell inside it throws (nearestOpen), never a solid cell. The value: a lot is up to about 13 blocks wide, so its middle is about 7 from open ground; 12 leaves room. Invented, not approved by owner. */
export const GATE_RADIUS = 12;

/**
 * Pure function. The open ground a walker uses as the gate of a town: the gate itself when its cell is open, else the nearest open cell. A road can end (roadLine: where the party leaves the first town's reach) deep inside the
 * second town, on a lot or a ruin, and the lanes of that town then do not reach the point (Hollowmouth, 30 days after year 100: 11 of 352 legs without a lane).
 * @param {(x: number, z: number) => boolean} open @param {number[]} gate - [x, z] @returns {number[]} [x, z]
 * @throws {Error} when no cell within GATE_RADIUS is open
 * @example gateOpen((x, z) => !(x >= 0 && x < 7 && z >= 0 && z < 7), [3.5, 3.5]) // [3.5, -0.5] (the gate is in a 7 by 7 lot: the nearest open cell is beside it)
 * @example gateOpen(() => true, [3.2, 2.7]) // [3.2, 2.7]
 */
export const gateOpen = (open, gate) => nearestOpen(open, gate, GATE_RADIUS);
