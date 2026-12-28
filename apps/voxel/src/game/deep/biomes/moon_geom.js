/**
 * The shape of the Moon Meadow (moon_meadow.js), as pure functions. Heights are blocks over the lens middle ("rel"). A floor rel is the rel of the top solid block; the first air cell is one higher.
 *
 * From the middle (the heart) outward:
 *  - the Moon: a stone-white orb ORB.r blocks across hangs from the roof over the heart (the roof is flat and low there). A cone of pale light, the moonbeam, falls from it to the pond.
 *  - the island: a round paved islet, ISLAND_R blocks wide, one block over the water. A ruined pavilion stands on it (four pillars, two with a lintel) and a picnic is laid out under the beam.
 *  - the pond: round, still, up to BED_DEEP + 2 blocks deep, with a line of stepping stones from the shore to the island (one stone every second block, so every gap is one block of water).
 *  - the bank: sand and gravel that rise from the pond bed to the meadow.
 *  - the meadow: soft hills of turf in a wide bowl that rises toward the rim of the lens; under a roof about ROOF_GAP high.
 */
import {hash3, rand01, smoothstep} from "../../noise.js";

/** The meadow's floor rel (the pond's bank and the island's top), and the rel of the top water cell (one under the floor: the water is a block under the bank). */
export const FLOOR = -10, WATER = FLOOR - 1;
/** The pond: radius (blocks) and how far the noise moves it, the island's radius, the width of the bank, and how deep the bed goes under the shore line in its middle ring. */
export const POND_R = 17, POND_WOBBLE = 2, ISLAND_R = 6, BANK = 5, BED_DEEP = 4;
/** Meadow hills: the most they lift or lower the floor (blocks), the bowl's rise toward the rim (blocks) and the distance from the heart where it is full. */
export const HILL = 2.5, BOWL_RISE = 10, BOWL_REACH = 260;
/** The air over the meadow floor: [least, most] blocks, and the distance (blocks) over which the hills and the roof ease in from the pond's bank. */
export const ROOF_GAP = [30, 42], EASE_IN = 14;
/** The Moon: the orb's middle rel and radius, the flat roof's rel over the heart and the radius (blocks) of that flat roof. */
export const ORB = {y: 23, r: 5}, HEART_ROOF = 27, HEART_ROOF_R = 14;
/** The moonbeam: the radius (blocks) of its cone at the orb's foot (top) and at the pond (bottom). Its cells run from the first air cell over the island to the orb's foot. */
export const BEAM = {top: 2.2, bottom: 4.6};
/** The pavilion on the island: the pillars stand at (+-PILLAR_AT, +-PILLAR_AT) (local cells), a whole one is WHOLE_HEIGHT tall, a broken one BROKEN_HEIGHT [least, most]. */
export const PILLAR_AT = 4, WHOLE_HEIGHT = 6, BROKEN_HEIGHT = [2, 4];
/** Hash salts. */
const SALT = {layout: 9501, pillar: 9502};

/**
 * Pure function. The layout of a meadow from the seed and the heart's cell: which of the four directions (0 +x, 1 +z, 2 -x, 3 -z) the stepping stones come in from, which side
 * of the pavilion still has its lintel (0 the +u side, 1 the -u side), and the height of each of the four pillars (corners (+,+), (+,-), (-,+), (-,-); the standing side's are whole).
 *
 * @param {number} seed @param {number} cx @param {number} cz - the heart's cell
 * @returns {{path: number, lintel: number, pillars: number[]}}
 * @example layoutOf(1, 10, 20).pillars.length // 4
 * @example layoutOf(1, 10, 20).pillars.filter(h => h === WHOLE_HEIGHT).length // 2 (the side with the lintel)
 */
export function layoutOf(seed, cx, cz) {
  const path = Math.floor(rand01(hash3(seed + SALT.layout, cx, 1, cz)) * 4), lintel = Math.floor(rand01(hash3(seed + SALT.layout, cx, 2, cz)) * 2);
  const pillars = [0, 1, 2, 3].map(i => i >> 1 === lintel ? WHOLE_HEIGHT : BROKEN_HEIGHT[0] + Math.floor(rand01(hash3(seed + SALT.pillar, cx + i, 3, cz)) * (BROKEN_HEIGHT[1] - BROKEN_HEIGHT[0] + 1)));
  return {path, lintel, pillars};
}

/**
 * Pure function. A cell's offset from the heart's cell turned so that +u points along the stepping stones, out of the pond (the way the path leaves).
 *
 * @param {number} dx @param {number} dz - cell offset from the heart's cell @param {number} path - 0..3
 * @returns {[number, number]} [u, v]
 * @example localCell(3, 0, 0) // [3, 0]
 * @example localCell(3, 0, 1) // [0, -3]
 * @example localCell(3, 0, 2) // [-3, 0]
 */
export const localCell = (dx, dz, path) => { const c = [1, 0, -1, 0][path], s = [0, 1, 0, -1][path]; return [dx * c + dz * s || 0, dz * c - dx * s || 0]; };

/**
 * Pure function. The pond's radius at a spot of the wobble noise.
 *
 * @param {number} wobble - noise in [-1, 1] @returns {number}
 * @example pondRadius(0) // 17
 * @example pondRadius(1) // 19
 */
export const pondRadius = wobble => POND_R + POND_WOBBLE * wobble;

/**
 * Pure function. Whether a local cell holds a stepping stone: on the axis, one in two cells from just off the island to just past the pond's widest edge.
 *
 * @param {number} u @param {number} v - local cell (localCell)
 * @returns {boolean}
 * @example stepStone(ISLAND_R + 1, 0) // true
 * @example stepStone(ISLAND_R + 2, 0) // false
 * @example stepStone(ISLAND_R + 1, 1) // false
 */
export const stepStone = (u, v) => v === 0 && u > ISLAND_R && u <= POND_R + POND_WOBBLE + 1 && (u - ISLAND_R) % 2 === 1;

/**
 * Pure function. The rel of the floor block of a column.
 *
 * @param {number} d - blocks from the heart @param {number} pondR - the pond's radius there @param {number} hill - hill noise in [-1, 1]
 * @param {boolean} stone - a stepping stone stands here
 * @returns {number} rel
 * @example floorRel(0, 17, 0, false) // -10 (the island)
 * @example floorRel(11, 17, 0, false) // -14 (the pond's bed, the middle ring)
 * @example floorRel(11, 17, 0, true) // -10 (a stepping stone: a pillar from the bed)
 * @example floorRel(200, 17, 0, false) // -4 (the bowl has risen)
 */
export function floorRel(d, pondR, hill, stone) {
  if (d < ISLAND_R) return FLOOR;
  if (d < pondR) {
    if (stone) return FLOOR;
    const t = (d - ISLAND_R) / (pondR - ISLAND_R);
    return FLOOR - 2 - Math.round(BED_DEEP * Math.sin(Math.PI * t));
  }
  const shore = pondR + BANK, bowl = BOWL_RISE * smoothstep(shore + EASE_IN, BOWL_REACH, d);
  if (d < shore) return Math.round(FLOOR - 2 + 2 * (d - pondR) / BANK);
  return Math.round(FLOOR + HILL * hill * smoothstep(shore, shore + EASE_IN, d) + bowl);
}

/**
 * Pure function. The rel of the roof (the last air cell) of a column: the meadow floor under it plus the gap, flat and low over the heart where the Moon hangs.
 *
 * @param {number} d - blocks from the heart @param {number} ground - the floor the roof stands over (the bank's, not the pond bed's) @param {number} gap - noise in [0, 1]
 * @returns {number} rel
 * @example roofRel(0, -10, 0.5) // 27
 * @example roofRel(100, -10, 0) // 20
 * @example roofRel(100, -10, 1) // 32
 */
export function roofRel(d, ground, gap) {
  const open = Math.round(ground + ROOF_GAP[0] + (ROOF_GAP[1] - ROOF_GAP[0]) * gap), flat = smoothstep(HEART_ROOF_R + EASE_IN, HEART_ROOF_R, d);
  return Math.round(open + (HEART_ROOF - open) * flat);
}

/**
 * Pure function. Whether a cell is inside the Moon: its centre is within ORB.r of the orb's middle.
 *
 * @param {number} dx @param {number} dz - the cell's centre offset from the heart (blocks, as dx = x + 0.5 - heart.x) @param {number} rel - the cell's rel
 * @returns {boolean}
 * @example inOrb(0, 0, ORB.y) // true
 * @example inOrb(0, 0, ORB.y + ORB.r + 1) // false
 * @example inOrb(ORB.r, 0, ORB.y) // false (the edge of a cell centre at exactly the radius is outside: strict)
 */
export const inOrb = (dx, dz, rel) => Math.hypot(dx, rel + 0.5 - ORB.y, dz) < ORB.r;

/**
 * Pure function. The radius of the moonbeam's cone at a rel: narrow at the orb, wide at the pond. Zero outside the beam's rel range.
 *
 * @param {number} rel @returns {number}
 * @example beamRadius(ORB.y - ORB.r - 1) // 2.2
 * @example beamRadius(FLOOR + 1) // 4.6
 * @example beamRadius(ORB.y) // 0
 */
export function beamRadius(rel) {
  const top = ORB.y - ORB.r - 1, bottom = FLOOR + 1;
  if (rel > top || rel < bottom) return 0;
  return BEAM.top + (BEAM.bottom - BEAM.top) * (top - rel) / (top - bottom);
}

/**
 * Pure function. What the island's cells hold, at local cell (u, v) over the island's floor (relUp = 1 is the first air cell): a block key or null. The paving is the floor
 * (moon_meadow.js wall); this is what stands on it: four pillars (the standing side joined by a lintel at the pillars' top), the picnic (a checked cloth of 3 x 3 cells with a
 * hamper in the middle, a cake and a candle on it, two stools), and nothing else.
 *
 * @param {number} u @param {number} v - local cell @param {number} relUp - blocks over the floor block (1 = the first air cell)
 * @param {{lintel: number, pillars: number[]}} layout
 * @returns {string|null}
 * @example islandCell(0, 0, 1, {lintel: 0, pillars: [6, 6, 3, 3]}) // "picnic_hamper"
 * @example islandCell(4, 4, 6, {lintel: 0, pillars: [6, 6, 3, 3]}) // "pillar_chalk_brick"
 * @example islandCell(-4, -4, 6, {lintel: 0, pillars: [6, 6, 3, 3]}) // null (a broken pillar)
 * @example islandCell(4, 1, 7, {lintel: 0, pillars: [6, 6, 3, 3]}) // "chalk_brick"
 */
export function islandCell(u, v, relUp, layout) {
  const au = Math.abs(u), av = Math.abs(v);
  if (au === PILLAR_AT && av === PILLAR_AT) {
    const height = layout.pillars[(u > 0 ? 0 : 2) + (v > 0 ? 0 : 1)];
    return relUp <= height ? (height === WHOLE_HEIGHT ? "pillar_chalk_brick" : "pillar_mossy_brick") : null;
  }
  if (au === PILLAR_AT && av < PILLAR_AT && relUp === WHOLE_HEIGHT + 1 && (u > 0 ? 0 : 1) === layout.lintel) return "chalk_brick";
  if (relUp === 1 && au <= 1 && av <= 1) return u === 0 && v === 0 ? "picnic_hamper" : u === 1 && v === 0 ? "cake" : u === -1 && v === 1 ? "candle_holder" : (u + v) % 2 === 0 ? "carpet_red" : "carpet_white";
  if (relUp === 1 && u === 0 && av === 3) return "stool_oak";
  return null;
}
