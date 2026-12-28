/**
 * The geometry of the Lodestone Mass (lode_mass.js), as pure functions of the seed and a position, so every window of the world draws the same cavern (decorate.js slab independence).
 *
 *  - The hall: a dome cavern round the lens middle, its floor a little under the middle and its roof a dome.
 *  - The Mass: a huge lump of lodestone that hangs in the air in the middle of the hall (MASS.radius, lumpy, MASS.up over the lens middle), clear of the floor and the roof.
 *  - The filings: iron needles stand on the floor all round it, tallest nearest the Mass. They are cones, and their tips stop short of the Mass. They are the lines of its field.
 *
 * Heights called `rel` are blocks over the middle of the lens; offsets `dx`, `dz` are blocks east and south of it (cell middles).
 */
import {hash3, rand01, smoothstep} from "../../noise.js";

/** The hall: its radius at the floor, the width over which its wall eases in, the floor's level (rel), the roof's level over the middle and over its edge (rel). */
export const HALL = {radius: 58, ease: 10, floor: -14, roofMiddle: 50, roofEdge: 24};
/** The Mass: its mean radius, the height of its middle (rel), the size of its lumps (blocks) and the scale of the lump waves (blocks per radian). */
export const MASS = {radius: 13, up: 4, lump: 2.6, wave: 5};
/** The filings: lattice step (blocks), share of lattice cells that hold a needle, jitter (share of the step), needle radius (blocks), tallest needle (blocks), the field's reach from the Mass's axis (blocks), and the clear ring round the axis (blocks, for the hoard chest). */
export const NEEDLES = {step: 4, odds: 0.62, jitter: 0.3, radius: 1.25, tallest: 26, reach: 38, clear: 3};
/** The glowing veins of the Mass: the sine's period (blocks per radian), the share of a period they fill, and the direction the bands run across (a plane's normal, in blocks). */
const VEINS = {period: 2.4, width: 0.16, normal: [0.9, 0.5, 0.7]};
/** The needles stop this many blocks under the Mass. */
const TIP_GAP = 3;
/** Hash salt of the needle lattice. */
const SALT = {needle: 9821};

/**
 * Pure function. How far inside the Mass a point is: the lumpy radius there minus the distance to its middle (blocks; positive inside).
 *
 * @param {number} dx @param {number} rel @param {number} dz - from the lens middle (rel is over it)
 * @returns {number}
 * @example massDepth(0, MASS.up, 0) > MASS.radius - MASS.lump - 0.01 // true (the middle)
 * @example massDepth(MASS.radius + 10, MASS.up, 0) < 0 // true
 */
export function massDepth(dx, rel, dz) {
  const x = dx, y = rel - MASS.up, z = dz, w = MASS.wave;
  const lump = MASS.lump * Math.sin(x / w + 1.3) * Math.sin(y / w + 0.7) * Math.sin(z / w + 2.1);
  return MASS.radius + lump - Math.hypot(x, y, z);
}

/** Pure function. Whether a point is inside the Mass. @example inMass(0, MASS.up, 0) // true @example inMass(0, HALL.floor, 0) // false */
export const inMass = (dx, rel, dz) => massDepth(dx, rel, dz) > 0;

/**
 * Pure function. The hall's floor and roof at a distance from the middle (rel): the floor is level inside the hall and rises to meet the rock at its wall; the roof is a dome.
 *
 * @param {number} d - blocks from the lens middle
 * @returns {{floor: number, roof: number}}
 * @example hallFloorRoof(0) // {floor: -14, roof: 50}
 * @example hallFloorRoof(HALL.radius + HALL.ease).roof === HALL.floor + 2 // true (closed at the wall)
 */
export function hallFloorRoof(d) {
  const wall = smoothstep(HALL.radius - HALL.ease, HALL.radius + HALL.ease, d), dome = smoothstep(0, HALL.radius, d);
  const roof = Math.round(HALL.roofMiddle + (HALL.roofEdge - HALL.roofMiddle) * dome);
  return {floor: HALL.floor, roof: Math.round(roof + (HALL.floor + 2 - roof) * wall)};
}

/**
 * Pure function of the seed. The needle that stands in a lattice cell, or null: its middle (blocks east and south of the lens middle's cell) and its own height factor.
 *
 * @param {number} seed @param {number} i @param {number} j - lattice cell
 * @returns {{x: number, z: number, k: number}|null}
 * @example needleCell(1, 0, 0) === null || needleCell(1, 0, 0).k <= 1 // true
 */
export function needleCell(seed, i, j) {
  const h = hash3(seed + SALT.needle, i, 0, j), roll = n => rand01(hash3(h, n, 0, 0));
  if (roll(0) >= NEEDLES.odds) return null;
  return {x: (i + 0.5 + (roll(1) - 0.5) * 2 * NEEDLES.jitter) * NEEDLES.step, z: (j + 0.5 + (roll(2) - 0.5) * 2 * NEEDLES.jitter) * NEEDLES.step, k: 0.6 + 0.4 * roll(3)};
}

/**
 * Pure function of the seed. The height (blocks over the floor) of the iron filings at a column: a cone round the nearest needle, tallest for needles nearest the Mass's axis, and never
 * reaching within TIP_GAP blocks of the Mass.
 *
 * @param {number} seed @param {number} dx @param {number} dz - the column's middle from the lens middle
 * @returns {number} whole blocks, 0 for none
 * @example needleHeight(1, 1000, 1000) // 0 (out of the field)
 * @example needleHeight(1, 0.5, 0.5) // 0 (the clear ring)
 * @example needleHeight(1, 3, 3) >= 0 // true
 */
export function needleHeight(seed, dx, dz) {
  const axis = Math.hypot(dx, dz);
  if (axis > NEEDLES.reach || axis < NEEDLES.clear) return 0;
  const i0 = Math.floor(dx / NEEDLES.step), j0 = Math.floor(dz / NEEDLES.step);
  let best = 0;
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
    const n = needleCell(seed, i, j);
    if (!n) continue;
    const s = Math.hypot(dx - n.x, dz - n.z);
    if (s >= NEEDLES.radius) continue;
    const reach = Math.hypot(n.x, n.z), field = Math.max(0, 1 - reach / NEEDLES.reach) ** 0.8, tall = NEEDLES.tallest * field * n.k, cone = tall * (1 - s / NEEDLES.radius);
    best = Math.max(best, Math.floor(Math.min(cone, underMass(axis) - HALL.floor - TIP_GAP)));
  }
  return Math.max(0, best);
}

/** Pure function. The height (rel) of the underside of the Mass at a distance from its axis (Infinity outside its radius). @example underMass(0) // -9 */
export const underMass = d => d >= MASS.radius ? Infinity : MASS.up - Math.sqrt(MASS.radius ** 2 - d ** 2);

/**
 * Pure function. Whether a cell of the Mass is on one of its glowing veins: slanted bands, a few blocks apart, that run all round it (a function of the cell's world position, so every window agrees).
 *
 * @param {number} x @param {number} y @param {number} z - the cell's middle, world blocks
 * @returns {boolean}
 * @example veinAt(0, 0, 0) // true (the band through the origin)
 * @example veinAt(0, 0, 3.2) // false
 */
export const veinAt = (x, y, z) => Math.abs(Math.sin((x * VEINS.normal[0] + y * VEINS.normal[1] + z * VEINS.normal[2]) / VEINS.period)) < VEINS.width;
