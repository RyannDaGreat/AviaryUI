/**
 * The vampire castle's pure geometry: the crag under it, the road up to it and the pikes round it. Everything here is a function of numbers, so
 * the node test (tests/vampire.mjs) and the builder (site.js) read the same shapes.
 */
import {hash3, rand01} from "../noise.js";
import {CASTLE, PIKES, ROAD, WALL} from "./place.js";

/** Pure function. Hermite smooth step of t clamped to 0..1. @example smooth(0.5) // 0.5 @example smooth(-1) // 0 */
export const smooth = t => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };

/**
 * Pure function. How far (blocks) a local cell is outside the plateau's rectangle (0 on it).
 *
 * @param {number} dx @param {number} dz - offset from the castle's middle
 * @returns {number}
 * @example outsidePlateau(0, 0) // 0
 * @example outsidePlateau(50, 0) // 10   (the plateau is 40 half wide)
 * @example outsidePlateau(43, 40) // 5   (diagonal: 3 along x, 4 along z)
 */
export const outsidePlateau = (dx, dz) => Math.hypot(Math.max(Math.abs(dx) - CASTLE.plateau[0], 0), Math.max(Math.abs(dz) - CASTLE.plateau[1], 0));

/**
 * Pure function. The crag's ground height at a local cell: the level L on the plateau, then a smooth fall to the natural ground g over `blend`
 * blocks, with a little hashed roughness on the slope. null outside the crag.
 *
 * @param {number} dx @param {number} dz - local cell
 * @param {number} g - natural ground height there
 * @param {number} L - level of the plateau
 * @param {number} rough - 0..1 hash at the cell
 * @returns {number|null}
 * @example cragHeight(0, 0, 50, 68, 0.5) // 68
 * @example cragHeight(40 + 29, 0, 50, 68, 0.5) // 59   (halfway down the slope)
 * @example cragHeight(40 + 58, 0, 50, 68, 0.5) // null
 */
export function cragHeight(dx, dz, g, L, rough) {
  const d = outsidePlateau(dx, dz);
  if (d <= 0) return L;
  if (d >= CASTLE.blend) return null;
  const s = smooth(d / CASTLE.blend), bump = (rough - 0.5) * 2 * 4 * s * (1 - s); // up to 1 block of roughness, none at the foot and the rim
  return Math.round(L + (g - L) * s + bump);
}

/**
 * Pure function. The height of the road's surface at distance `dz` south of the middle, from the crag's own profile along the axis: the road
 * follows the ground, so it needs no ramp of its own (the slope is below 1 block per block, so neighbouring cells differ by at most 1).
 *
 * @param {number} dz - distance south of the middle (positive)
 * @param {number} g - natural ground height there @param {number} L - plateau level
 * @returns {number}
 * @example roadHeight(0, 50, 68) // 68
 * @example roadHeight(300, 50, 68) // 50
 */
export const roadHeight = (dz, g, L) => cragHeight(0, dz, g, L, 0.5) ?? g;

/**
 * Pure function. Whether a local cell is on the road: the strip south of the gate, `ROAD.half` either side of the axis.
 * @example onRoad(0, 60) // true
 * @example onRoad(5, 60) // false
 * @example onRoad(0, 20) // false  (inside the walls)
 */
export const onRoad = (dx, dz) => Math.abs(dx) <= ROAD.half && dz > WALL.half[1] + 4 && dz <= ROAD.length;

/**
 * Pure function. The great hall's gabled roof across its width. A column `adx` blocks from the ridge line, in a hall that is `half` blocks to either side,
 * rises one block for every two blocks inward: `rise` whole blocks above the first roof level, topped by a stair (the outer column of each pair, rising
 * inward) or a full block. The ridge column (adx 0) is always a full block.
 *
 * @param {number} adx - distance from the ridge line (0 at the middle)
 * @param {number} half - half width of the hall's outer wall
 * @returns {{rise: number, stair: boolean}}
 * @example gableAt(18, 18) // {rise: 0, stair: true}   (the eave: a stair)
 * @example gableAt(17, 18) // {rise: 0, stair: false}  (full block beside it)
 * @example gableAt(16, 18) // {rise: 1, stair: true}
 * @example gableAt(0, 18) // {rise: 9, stair: false}   (the ridge)
 */
export function gableAt(adx, half) {
  const inward = half - adx;
  return {rise: Math.floor(inward / 2), stair: adx > 0 && inward % 2 === 0};
}

/** A pike's look: "figure" (a body in rags under a skull), "skull" (a skull alone) or "banner" (a rag on the pole). */
export const PIKE_KINDS = ["figure", "figure", "figure", "skull", "banner"];

/**
 * Pure function. The pikes of the road and of the field round the castle, in local cells: [{dx, dz, kind, turn}], where `turn` 0 or 1 sets which
 * way the figure's arms spread. Both sides of the road every PIKES.along blocks; elsewhere one jittered pike in a share of the grid cells,
 * between PIKES.inner and PIKES.outer from the middle and clear of the road.
 *
 * @param {number} seed - the world seed (a number: the generator's gen.seed)
 * @returns {Array<{dx: number, dz: number, kind: string, turn: number}>}
 * @example pikeSpots(1).length > 100 // true
 * @example pikeSpots(1).every(p => !onRoad(p.dx, p.dz)) // true   (the pikes stand beside the road, not on it)
 * @example JSON.stringify(pikeSpots(7)) === JSON.stringify(pikeSpots(7)) // true
 */
export function pikeSpots(seed) {
  const spots = [], pick = h => PIKE_KINDS[h % PIKE_KINDS.length];
  for (let dz = WALL.half[1] + 8; dz <= ROAD.length; dz += PIKES.along) for (const side of [-1, 1]) {
    const h = hash3(seed, side, dz, 9101);
    spots.push({dx: side * PIKES.roadHalf, dz, kind: pick(h), turn: h >>> 4 & 1});
  }
  const n = Math.ceil(PIKES.outer / PIKES.cell);
  for (let iz = -n; iz <= n; iz++) for (let ix = -n; ix <= n; ix++) {
    const h = hash3(seed, ix, iz, 9102);
    if (rand01(h) >= PIKES.chance) continue;
    const dx = ix * PIKES.cell + (h >>> 3) % PIKES.cell, dz = iz * PIKES.cell + (h >>> 9) % PIKES.cell, r = Math.hypot(dx, dz);
    if (r < PIKES.inner || r > PIKES.outer || Math.abs(dx) <= PIKES.roadHalf + 2) continue;
    spots.push({dx, dz, kind: pick(h >>> 5), turn: h >>> 12 & 1});
  }
  return spots;
}
