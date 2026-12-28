/**
 * The shape of the Sinter Terraces (sinter_terraces.js), as pure functions. Heights are blocks over the lens middle ("rel"): the Great Spring's water surface is rel 0, the first air cell
 * over a floor whose top solid cell is rel f is f + 1. A cell is local (u, v) from the heart's cell: +u points DOWNHILL (the way the terraces step down), v is across.
 *
 * From the heart outward and downhill:
 *  - the Great Spring: a round pool of hot water, SPRING_OUT blocks across at its rim, its bed in six rings of mineral colour (teal, green, yellow, orange, rust) that get deeper and hotter toward the
 *    middle, where a small sinter cone stands with the Old Gusher on it.
 *  - the plateau: a flat floor round the spring on the uphill side (the bathhouse stands on it).
 *  - the terraces: TIERS crescents of rimstone, each a step DROP blocks lower than the one above, each split across into pools by thin walls. A lip bows downhill at the middle, like rimstone does.
 *    Some pools are hot (their bed is yellow or orange sinter), most are warm (teal or green).
 *  - the path: a stair down the side of the terraces (no step higher than one block).
 *  - the run-out: a long white pool under the last lip.
 */
import {hash3, rand01, smoothstep} from "../../noise.js";

/** Bed colour codes of a column (plan.bed): the blocks are named in sinter_terraces.js BED_BLOCKS. 0: the layer's rock. */
export const BED = {none: 0, teal: 1, green: 2, yellow: 3, orange: 4, rust: 5, white: 6, mound: 7};
/** The water level of a column with no water (an Int8 plan array holds it). */
export const NO_WATER = -128;

/** The hall: radius of the round part round the heart, the half width of the fan at the heart's line and how much it widens per block downhill, its length downhill, and the blocks over which its roof meets the floor. */
export const HALL = {radius: 48, fan: 44, flare: 0.1, length: 128, edge: 14};
/** The Great Spring: the radius of the water, of the rim (the rim is the ring between), the wobble of the ring edges (blocks), and the rings: outer edge, bed colour and bed rel (the middle is the sinter cone). */
export const SPRING_R = 22, SPRING_OUT = 24, RING_WOBBLE = 1.6;
export const RINGS = [
  {to: 2.5, code: BED.mound, floor: 4}, {to: 3.7, code: BED.mound, floor: 2}, {to: 7, code: BED.rust, floor: -5}, {to: 10.5, code: BED.orange, floor: -4},
  {to: 14.5, code: BED.yellow, floor: -3}, {to: 18.5, code: BED.green, floor: -2}, {to: SPRING_R, code: BED.teal, floor: -1},
];
/** The plateau's floor rel, and the roof: its height over the ground, how far noise lifts it, and the dome over the spring (its height over the ground and its radius). */
export const PLATEAU = 1, ROOF_OVER = 18, ROOF_LUMP = 2, DOME = {height: 38, radius: 46};
/** The terraces: where the first tier starts (u), a tier's length and drop, how many, how far a lip bows downhill at the middle, the rim's width, the wall between two pools (blocks across; width 1), the width of a pool. */
export const TERRACES = {from: 22, length: 9, drop: 3, count: 9, bow: 4, rim: 1.5, pool: 15};
/** The bank beside the terraces: its width past the basins, the width of the flat shelf next to a basin (the path runs on it), and how fast the bank climbs past the shelf (blocks of height per block across). */
export const BANK = {width: 14, shelf: 5, climb: 0.5};
/** The path: its half width and the distance of its middle from the basins' edge. */
export const PATH = {half: 1.5, off: 3};
/** The share of pools that are hot (a yellow bed: scalding a little; an orange bed: scalding), then the share that is green; the rest are teal. Cumulative shares of one roll. */
export const POOL_ROLLS = {orange: 0.16, yellow: 0.26, green: 0.5};
/** Hash salts of the layout and of a pool. */
const SALT = {layout: 8821, pool: 8822};

/**
 * Pure function. The layout of a hall from its seed and the heart's cell: the direction downhill (0 +x, 1 +z, 2 -x, 3 -z) and the side (-1 or 1) of the terraces the path runs on.
 *
 * @param {number} seed @param {number} cx @param {number} cz - the heart's cell
 * @returns {{dir: number, side: number}}
 * @example layoutOf(1, 10, 20).dir >= 0 // true
 * @example Math.abs(layoutOf(1, 10, 20).side) // 1
 * @example JSON.stringify(layoutOf(1, 10, 20)) === JSON.stringify(layoutOf(1, 10, 20)) // true
 */
export const layoutOf = (seed, cx, cz) => ({dir: Math.floor(rand01(hash3(seed + SALT.layout, cx, 1, cz)) * 4), side: rand01(hash3(seed + SALT.layout, cx, 2, cz)) < 0.5 ? -1 : 1});

/**
 * Pure function. The half width of the hall at a distance downhill (the fan).
 *
 * @example halfWidth(0) // 44
 * @example halfWidth(100) // 54
 */
export const halfWidth = u => HALL.fan + HALL.flare * Math.max(0, u);

/**
 * Pure function. The signed distance (blocks, negative inside) from the edge of the hall: the round part round the heart joined with the fan downhill.
 *
 * @example footprintSd(0, 0) // -48
 * @example footprintSd(0, 48) // 0
 * @example footprintSd(100, 0) // -28
 * @example footprintSd(130, 0) // 2
 */
export function footprintSd(u, v) {
  const circle = Math.hypot(u, v) - HALL.radius, fan = Math.max(Math.abs(v) - halfWidth(u), u - HALL.length, -u);
  return Math.min(circle, fan);
}

/**
 * Pure function. How open the hall is at a signed distance: 1 deeper than HALL.edge inside, 0 at its edge (the roof comes down to the floor).
 *
 * @example openness(-30) // 1
 * @example openness(0) // 0
 * @example openness(-7) // 0.5
 */
export const openness = sd => 1 - smoothstep(-HALL.edge, 0, sd);

/**
 * Pure function. The spring's ring at a distance from the heart (the wobble already added), or null outside the water.
 *
 * @param {number} dd - distance in blocks @returns {{code: number, floor: number}|null}
 * @example ringAt(1).floor // 4 (the cone)
 * @example ringAt(5).code === BED.rust // true
 * @example ringAt(20).code === BED.teal // true
 * @example ringAt(SPRING_R + 1) // null
 */
export const ringAt = dd => RINGS.find(r => dd < r.to) ?? null;

/**
 * Pure function. The smooth ground level at a distance downhill: the plateau up to the first tier, then falling DROP per LENGTH down the terraces and flat from the last one.
 *
 * @example groundAt(0) // 1
 * @example groundAt(TERRACES.from + 9) // -2
 * @example groundAt(500) // -26
 */
export const groundAt = u => PLATEAU - Math.min(Math.max(u - TERRACES.from, 0), TERRACES.length * TERRACES.count) * TERRACES.drop / TERRACES.length;

/**
 * Pure function. The water level of tier i (rel). @example tierLevel(0) // -1 @example tierLevel(2) // -7
 */
export const tierLevel = i => -1 - TERRACES.drop * i;

/**
 * Pure function. The pool of a terrace: which pool across a tier a cell is in (pools are POOL.pool wide, each tier starting its walls at a different offset so they do not line up), and
 * whether the cell is the thin wall between two pools.
 *
 * @param {number} i - tier @param {number} v - cell across
 * @returns {{j: number, wall: boolean}}
 * @example poolOf(0, 0) // {j: 0, wall: false}
 * @example poolOf(0, 14.5).wall // true
 * @example poolOf(0, 14.5).j === poolOf(0, 15.5).j - 1 // true
 */
export function poolOf(i, v) {
  const shifted = v + (i * 7) % TERRACES.pool, j = Math.floor(shifted / TERRACES.pool);
  return {j, wall: shifted - j * TERRACES.pool >= TERRACES.pool - 1};
}

/**
 * Pure function. The bed colour of a pool: most are teal or green and warm, about a quarter are hot (yellow or orange).
 *
 * @param {number} seed @param {number} cx @param {number} cz - the heart's cell @param {number} i - tier @param {number} j - pool
 * @returns {number} a BED code
 * @example [BED.teal, BED.green, BED.yellow, BED.orange].includes(poolBed(1, 0, 0, 2, 3)) // true
 * @example poolBed(1, 0, 0, 2, 3) === poolBed(1, 0, 0, 2, 3) // true
 */
export function poolBed(seed, cx, cz, i, j) {
  const r = rand01(hash3(seed + SALT.pool, cx + i * 31 + j * 7, i, cz + j));
  return r < POOL_ROLLS.orange ? BED.orange : r < POOL_ROLLS.yellow ? BED.yellow : r < POOL_ROLLS.green ? BED.green : BED.teal;
}

/**
 * Pure function. The floor of the path at a distance downhill: one step every 3 blocks, so it falls with the ground.
 *
 * @example pathFloor(TERRACES.from) // 1
 * @example pathFloor(TERRACES.from + 9) // -2
 */
export const pathFloor = u => Math.round(groundAt(u));

/**
 * Pure function. One column of the hall: the top solid cell (rel), the water level (rel, NO_WATER for none) and the bed colour code. A cell is local (u, v); `dd` its distance from the heart with
 * the ring wobble added; `bedOf(i, j)` gives the colour of a pool.
 *
 * @param {number} u @param {number} v @param {number} dd @param {(i: number, j: number) => number} bedOf @param {number} side - which side the path is on (-1 or 1)
 * @returns {{floor: number, water: number, bed: number}}
 * @example columnAt(0, 0, 0, () => BED.teal, 1) // {floor: 4, water: NO_WATER, bed: BED.mound} (the cone)
 * @example columnAt(0, 5, 5, () => BED.teal, 1) // {floor: -5, water: 0, bed: BED.rust} (the Great Spring)
 * @example columnAt(-30, 0, 30, () => BED.teal, 1).floor // 1 (the plateau)
 * @example columnAt(30, 0, 30, () => BED.teal, 1).water // -1 or lower: a terrace pool (the first tier's level is -1)
 * @example columnAt(30, 0, 30, () => BED.orange, 1).bed // BED.orange
 */
export function columnAt(u, v, dd, bedOf, side) {
  if (inBath(u, v)) return {floor: BATH.floor, water: BATH.water, bed: BED.teal};
  if (dd < SPRING_OUT) {
    const ring = ringAt(dd);
    if (!ring) return {floor: PLATEAU, water: NO_WATER, bed: BED.white};
    return {floor: ring.floor, water: ring.floor < 0 ? 0 : NO_WATER, bed: ring.code};
  }
  if (u < TERRACES.from) return {floor: PLATEAU, water: NO_WATER, bed: BED.white};
  const hw = halfWidth(u) - BANK.width, lat = Math.abs(v) - hw;
  const bow = lat > 0 ? 0 : TERRACES.bow * (1 - (v / hw) ** 2), w = (u - TERRACES.from - bow) / TERRACES.length, i = Math.floor(w), f = w - i;
  if (i < 0) return {floor: PLATEAU, water: NO_WATER, bed: BED.white};
  const runout = i >= TERRACES.count, level = tierLevel(Math.min(i, TERRACES.count));
  if (lat > 0) {
    const onPath = Math.abs(lat - PATH.off) <= PATH.half && v * side > 0;
    return {floor: onPath ? pathFloor(u) : level + 1 + Math.round(BANK.climb * Math.max(0, lat - BANK.shelf)), water: NO_WATER, bed: BED.white};
  }
  if (runout) return {floor: level - 2, water: level, bed: BED.white};
  const {j, wall} = poolOf(i, v);
  if (f >= 1 - TERRACES.rim / TERRACES.length || wall) return {floor: level + 1, water: NO_WATER, bed: BED.white};
  const deep = f > 0.25 && f < 0.7 ? 1 : 0;
  return {floor: level - 1 - deep, water: level, bed: bedOf(i, j)};
}

/**
 * Pure function. The roof of a column (rel of its top air cell): ROOF_OVER over the ground (lumpy), a dome over the spring that lifts it by DOME.height in the middle, and  coming down to
 * the floor at the hall's edge (the shaper then leaves the province's own caves).
 *
 * @param {number} u - cell downhill @param {number} d - distance from the heart @param {number} floor - the column's floor rel @param {number} sd - footprintSd @param {number} lump - noise in [-1, 1]
 * @returns {number}
 * @example roofRel(0, 0, 4, -48, 0) // 57 (the dome over the cone: 1 + 18 + 38)
 * @example roofRel(-30, 60, 1, -18, 0) // 19 (over the plateau, past the dome)
 * @example roofRel(0, 70, 1, 0, 0) // 2 (shut at the hall's edge: no air over the floor)
 */
export function roofRel(u, d, floor, sd, lump) {
  const base = groundAt(u) + ROOF_OVER + lump * ROOF_LUMP + DOME.height * (1 - smoothstep(0, DOME.radius, d));
  return Math.round(floor + 1 + (base - floor - 1) * openness(sd));
}

/**
 * The bathhouse on the plateau: its rect in local cells ([least u, most u], [least v, most v]; the front, toward the spring, is +u), the bath in it, the pillars of the bath, the pillars of the front,
 * the counter and where the keeper stands, the benches along one wall, the chest. All local (u, v).
 */
export const HOUSE = {u: [-44, -30], v: [-12, 12], bath: {u: [-40, -34], v: [-3, 3]}, bathPillars: [[-41, -4], [-41, 4], [-33, -4], [-33, 4]], frontPillars: [-9, -5, 5, 9],
  counter: [[-43, 5], [-43, 6], [-43, 7]], keeper: [-42, 6], chest: [-43, -10], benches: [[-42, -11], [-38, -11], [-34, -11]], door: 3};
/** The bath floor and water: one block under the paving, water to the paving's level minus one (rel). */
export const BATH = {floor: PLATEAU - 2, water: PLATEAU - 1};
/** Height of a bathhouse wall in blocks over the paving: its least and its spread (ruined: a hash picks the height of each wall cell's column), and the share of wall columns that are gone. */
export const WALL = {least: 1, spread: 5, gone: 0.2};

/**
 * Pure function. Whether a local cell is inside the bathhouse's rect, and whether it is in the bath.
 *
 * @example inHouse(-40, 0) // true
 * @example inHouse(0, 0) // false
 * @example inBath(-37, 0) // true
 * @example inBath(-37, 5) // false
 */
export const inHouse = (u, v) => u >= HOUSE.u[0] && u <= HOUSE.u[1] && v >= HOUSE.v[0] && v <= HOUSE.v[1];
export const inBath = (u, v) => u >= HOUSE.bath.u[0] && u <= HOUSE.bath.u[1] && v >= HOUSE.bath.v[0] && v <= HOUSE.bath.v[1];

/**
 * Pure function. The height (blocks over the paving) of the ruined wall at a local cell, 0 where there is none: the back wall and the two side walls stand, the front is open except for pillars,
 * and a share of columns are gone. A door gap in the middle of the back wall.
 *
 * @param {number} seed @param {number} cx @param {number} cz @param {number} u @param {number} v
 * @returns {number}
 * @example wallHeight(1, 0, 0, 0, 0) // 0 (not on a wall)
 * @example wallHeight(1, 0, 0, HOUSE.u[0], 0) // 0 (the door gap in the back wall)
 * @example wallHeight(1, 0, 0, HOUSE.u[0], 8) >= 0 // true
 */
export function wallHeight(seed, cx, cz, u, v) {
  const onBack = u === HOUSE.u[0], onSide = Math.abs(v) === HOUSE.v[1];
  if (!inHouse(u, v) || !(onBack || onSide)) return 0;
  if (onBack && Math.abs(v) <= HOUSE.door / 2) return 0;
  const r = rand01(hash3(seed + SALT.layout + 5, cx + u, 3, cz + v));
  return r < WALL.gone ? 0 : WALL.least + Math.floor((r - WALL.gone) / (1 - WALL.gone) * WALL.spread);
}

/**
 * Pure function. The height of a pillar of the bathhouse (rel to the paving): the bath's four stand tall, the front's are broken to different heights.
 *
 * @param {number} u @param {number} v @returns {number} 0 where no pillar
 * @example pillarHeight(-41, -4) // 6
 * @example pillarHeight(-30, 5) // 4
 * @example pillarHeight(0, 0) // 0
 */
export function pillarHeight(u, v) {
  if (HOUSE.bathPillars.some(([pu, pv]) => pu === u && pv === v)) return 6;
  const k = u === HOUSE.u[1] ? HOUSE.frontPillars.indexOf(v) : -1;
  return k < 0 ? 0 : [3, 5, 4, 2][k];
}
