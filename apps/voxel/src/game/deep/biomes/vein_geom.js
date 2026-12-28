/**
 * The geometry of the Vein Terraces (vein_terraces.js), as pure functions of a position, so every window of the world draws the same pit (decorate.js slab independence).
 *
 *  - The pit: round the lens middle the floor steps down in rings, like an open-pit mine. A flat bottom (CORE radius), then PIT.rings rings, each PIT.ringWidth blocks wide and PIT.riser blocks
 *    higher than the one inside it. The face between two rings is a riser, and each riser is one stratum of ore. In every ring a ramp (a wedge as wide as RAMP_HALF each side) climbs
 *    to the next ring; the wedge turns a RAMP_TURN round each ring, so the ramps make a spiral road that goes down the pit.
 *  - The Motherlode: a giant gold nugget (a union of lumps) stands on the bottom in the middle.
 *  - The old excavation: TOWERS.count timber scaffolds stand round it on a ring, joined by a catwalk at one level, and a bridge runs from one tower to the top of the nugget.
 *
 * Heights called `rel` are blocks over the middle of the lens; `dy` is blocks over the pit's bottom (rel - PIT.bottom). Offsets `i`, `j` are whole cells east and south of the lens middle's cell.
 */
import {hash3, rand01, smoothstep} from "../../noise.js";

/** The pit: the flat bottom's radius, the width of a ring, the number of rings, the height of a riser, the bottom's height over the lens middle (all blocks). */
export const PIT = {core: 22, ringWidth: 9, rings: 6, riser: 5, bottom: -16};
/** A ramp's half width (blocks, measured along the arc) and the angle (radians) its wedge turns from one ring to the next. */
export const RAMP_HALF = 3, RAMP_TURN = 2.3;
/** The radius of the whole pit and the floor of the plateau round it (rel). */
export const PIT_RADIUS = PIT.core + PIT.rings * PIT.ringWidth, PLATEAU = PIT.bottom + PIT.rings * PIT.riser;
/** Hash salt of the ramps' starting angle. */
const SALT = {ramp: 9811, decay: 9812};
const TURN = 2 * Math.PI;

/**
 * Pure function. The ring a distance from the middle lies in: 0 is the bottom, PIT.rings is the plateau (and everything beyond).
 *
 * @param {number} d - blocks from the lens middle
 * @returns {number} 0..PIT.rings
 * @example ringOf(5) // 0
 * @example ringOf(PIT.core + 1) // 1
 * @example ringOf(PIT.core + 2 * PIT.ringWidth) // 2
 * @example ringOf(500) // 6
 */
export const ringOf = d => Math.max(0, Math.min(PIT.rings, Math.ceil((d - PIT.core) / PIT.ringWidth)));

/** Pure function. The smallest difference of two angles (radians, 0..PI). @example Math.abs(turnApart(0.1, TURN - 0.1) - 0.2) < 1e-9 // true */
export const turnApart = (a, b) => { const d = Math.abs(a - b) % TURN; return Math.min(d, TURN - d); };

/**
 * Pure function of the seed. The angle (radians) at which the ramp of a ring climbs.
 *
 * @param {number} seed @param {number} ring - 1..PIT.rings
 * @returns {number} 0..TURN
 * @example rampAngle(1, 2) === rampAngle(1, 2) // true
 */
export const rampAngle = (seed, ring) => (rand01(hash3(seed + SALT.ramp, 0, 0, 0)) * TURN + ring * RAMP_TURN) % TURN;

/**
 * Pure function of the seed. The pit's floor at a column (rel): the ring's level, except on the ring's ramp where it climbs one block at a time from the level of the ring inside to its own.
 *
 * @param {number} seed @param {number} d - blocks from the lens middle @param {number} angle - radians, atan2(z, x) of the column round the middle
 * @returns {number} rel height
 * @example pitFloor(1, 0, 0) // -16
 * @example pitFloor(1, 500, 0) // 14
 * @example pitFloor(1, PIT.core + PIT.ringWidth / 2, rampAngle(1, 1)) > PIT.bottom // true (on the first ramp)
 * @example pitFloor(1, PIT.core + PIT.ringWidth / 2, rampAngle(1, 1) + Math.PI) // -11 (a ring away from its ramp is flat)
 */
export function pitFloor(seed, d, angle) {
  const ring = ringOf(d), level = PIT.bottom + ring * PIT.riser;
  if (ring === 0 || d > PIT_RADIUS || turnApart(angle, rampAngle(seed, ring)) * d > RAMP_HALF) return level;
  const inner = PIT.core + (ring - 1) * PIT.ringWidth, climbed = Math.max(0, Math.min(1, (d - inner) / PIT.ringWidth));
  return level - PIT.riser + Math.round(PIT.riser * climbed);
}

/**
 * Pure function. The roof of the pit (rel): high in the middle over the nugget, lower over the plateau.
 *
 * @param {number} d - blocks from the lens middle
 * @returns {number} rel height
 * @example roofOf(0) // 40
 * @example roofOf(PIT_RADIUS) // 32
 */
export const roofOf = d => Math.round(ROOF.middle + (ROOF.edge - ROOF.middle) * smoothstep(0, PIT_RADIUS, d));
/** The roof over the middle and over the pit's rim (rel). */
const ROOF = {middle: 40, edge: 32};

/** The lumps of the giant nugget: [middle east, middle up from the bottom, middle south, radius east, radius up, radius south] in blocks. */
const LUMPS = [[0, 8, 0, 8, 9, 7], [6, 4, 1, 4.5, 4.5, 4.5], [-5, 3, 4, 4, 4, 4], [1, 2, -6, 5, 3.5, 4]];
/** Pure function. The tallest cell of the nugget over the bottom (dy). @example NUGGET_TOP // 16 */
export const NUGGET_TOP = 16;

/**
 * Pure function. Whether a point lies in the giant nugget.
 *
 * @param {number} px - blocks east of the lens middle @param {number} dy - blocks over the pit's bottom @param {number} pz - blocks south of it
 * @returns {boolean}
 * @example inNugget(0, 8, 0) // true
 * @example inNugget(0, 16.5, 0) // true (its summit)
 * @example inNugget(0, 17.5, 0) // false
 * @example inNugget(30, 8, 0) // false
 */
export const inNugget = (px, dy, pz) => LUMPS.some(([x, y, z, rx, ry, rz]) => ((px - x) / rx) ** 2 + ((dy - y) / ry) ** 2 + ((pz - z) / rz) ** 2 < 1);

/** The scaffolds: how many, the radius of their ring, their height (dy of the top of the posts), the levels of their platforms, the catwalk's level and the bridge's, and the catwalk's radius range. */
export const TOWERS = {count: 6, ring: 16, height: 20, levels: [5, 11, 17], catwalk: 11, bridge: 17, catwalkRadius: [14.5, 17.5]};
/** The bridge to the nugget: its half width, its inner end and the radius of the pad on the summit (blocks). */
const BRIDGE = {half: 1, from: 3, pad: 3.5};
/** Share of planks and rails that have rotted away. */
export const DECAY = 0.12;
/** Posts of a tower stand at the four corners of its three by three; the ladder's cell is the middle, with the boards behind it on the east. */
const TOWER_HALF = 1;

/**
 * Pure function. The block key a scaffold gives a cell, or null: tower posts, platforms with the ladder running through them, ladders, rails round the platforms, lanterns on the posts, crates and barrels at the
 * foot, the catwalk ring between the towers, and the bridge with its pad on top of the nugget. (The caller drops a share of the planks, DECAY, so the old works look rotted.)
 *
 * @param {number} i - cells east of the lens middle's cell @param {number} j - cells south of it @param {number} dy - blocks over the pit's bottom
 * @returns {string|null} a block key of blocks.js
 * @example scaffoldAt(16, 0, 0) // "ladder_w" (tower 0's ladder, at the foot)
 * @example scaffoldAt(17, 0, 3) // "oak_planks" (the boards behind the ladder)
 * @example scaffoldAt(15, 1, 0) // "oak_log" (a post)
 * @example scaffoldAt(16, 1, 5) // "oak_planks" (a platform)
 * @example scaffoldAt(16, 0, 5) // "ladder_w" (the ladder runs through the platform)
 * @example scaffoldAt(0, 16, TOWERS.catwalk) // "bridge_plank" (the catwalk ring)
 * @example scaffoldAt(10, 0, TOWERS.bridge) // "bridge_plank" (the bridge)
 * @example scaffoldAt(0, 0, TOWERS.bridge) // "bridge_plank" (the pad on the summit)
 * @example scaffoldAt(40, 0, 3) // null
 */
export function scaffoldAt(i, j, dy) {
  const r = Math.hypot(i, j);
  if (r > TOWERS.catwalkRadius[1] + TOWER_HALF + 1 || dy < 0 || dy > TOWERS.height) return null;
  const step = TURN / TOWERS.count, k = Math.round(Math.atan2(j, i) / step), ti = Math.round(TOWERS.ring * Math.cos(k * step)), tj = Math.round(TOWERS.ring * Math.sin(k * step));
  const li = i - ti, lj = j - tj;
  if (Math.abs(li) <= TOWER_HALF && Math.abs(lj) <= TOWER_HALF) return towerCell(li, lj, dy); // a tower's own cells come before the walkways, so the ladder's hole stays open
  if (dy === TOWERS.bridge && ((Math.abs(j) <= BRIDGE.half && i >= BRIDGE.from && i <= TOWERS.ring) || r <= BRIDGE.pad)) return "bridge_plank";
  if (dy === TOWERS.catwalk && r >= TOWERS.catwalkRadius[0] && r <= TOWERS.catwalkRadius[1]) return "bridge_plank";
  if (dy === 0 && li === -2 && lj === 0) return "crate";
  if (dy === 0 && li === 2 && lj === -1) return "barrel";
  return null;
}

/** Pure function. One cell of a tower (li, lj in -1..1): see scaffoldAt. @example towerCell(1, 1, 7) // "oak_log" @example towerCell(0, 0, 20) // null */
function towerCell(li, lj, dy) {
  if (Math.abs(li) === TOWER_HALF && Math.abs(lj) === TOWER_HALF) return dy === TOWERS.height ? "lantern" : "oak_log";
  if (dy === TOWERS.height) return null;
  if (li === 0 && lj === 0) return "ladder_w";
  if (li === TOWER_HALF && lj === 0) return "oak_planks";
  if (TOWERS.levels.includes(dy)) return "oak_planks";
  return TOWERS.levels.includes(dy - 1) ? "fence" : null;
}

/**
 * Pure function of the seed and a cell. Whether the old works have rotted away at a cell (a share DECAY of planks, rails and the walkways are gone).
 *
 * @param {number} seed @param {number} x @param {number} y @param {number} z - world cell
 * @returns {boolean}
 * @example typeof rotted(1, 0, 0, 0) // "boolean"
 */
export const rotted = (seed, x, y, z) => rand01(hash3(seed + SALT.decay, x, y, z)) < DECAY;
