/**
 * The layout of Rime Hollows (rime_hollows.js), as pure geometry. Everything here is a function of LENS COORDINATES, so the set pieces stand at the same
 * place in every lens and every slab draws the same cells:
 *   u = blocks east of the lens middle, v = blocks south of it (the lens is warped, so both come from biome/field.js `ox`, `oz`),
 *   yr = blocks above the lens middle height; "floor" is the height of the first air cell over the ground.
 *
 * Seen from the south bank, looking north: a glowing blue lake in the middle, a frozen waterfall pouring off a high shelf into its far shore,
 * a stair of ice up the west side to that shelf, and on the east a monolith of glacier ice with a woolly mammoth frozen standing inside it.
 *
 *        north (-v)
 *     shelf  [ frozen fall ]
 *     ramp   ~~~ lake ~~~     [ mammoth in ice ]
 *     (west)  ~~~~~~~~~~~        (east)
 *        south (+v), where you arrive
 */
import {lerp, smoothstep} from "../../noise.js";

/** The hall (the carved part of the lens): an ellipse centred (u, v) with radii (ru, rv). A lens is at least 85 blocks across, so the hall edge is over 30 blocks from its rim. */
export const HALL = {u: -2, v: -4, ru: 54, rv: 52};
/** The lake: centre, radii, and the depth (blocks under the surface, at its middle) of its bowl. The surface is the lens middle (yr 0). */
export const LAKE = {u: -8, v: -2, ru: 27, rv: 25, depth: 13};
/** The floor over the lens middle: the bank is BANK high with a roll of BANK_ROLL either way (a slow noise). */
const BANK = 5, BANK_ROLL = 4;
/** The beach rises from the lake edge: it is a bowl where the lake distance L is under SHORE_FROM, bank above SHORE_TO, and a smooth rise between. */
const SHORE_FROM = 0.85, SHORE_TO = 1.7, BOWL_EDGE = -2;
/** The high shelf north of the lake: it is PLATEAU blocks above the bank, and its cliff runs from v CLIFF_V[0] (shelf edge, north) to CLIFF_V[1] (foot, south). */
const PLATEAU = 20, CLIFF_V = [-34, -29];
/** The stair up to the shelf on the west side: centred on u, half width, the floor where it starts (v RAMP.v0) and its rise per block going north. */
const RAMP = {u: -40, half: 5.5, soft: 3, v0: -4, base: 2, rise: 0.75};
/** The frozen waterfall: centre u, half width at its top, the v of the cliff face, the height of its top (yr), the lowest cell, thickness at the top, how far the foot flares out, and the cells over which its foot flares. */
export const FALL = {u: -10, half: 7, face: -31, top: 26, bottom: -1, thick: 2.5, flare: 5, flareHalf: 2.5};
/** Fluting of the fall (strands of ice): two sines (amplitude in blocks, wave number, phase). */
const STRANDS = [[1.1, 1.3, 0], [0.6, 3.1, 1]];
/** The monolith of glacier ice that holds the mammoth: centre (u, v), half sizes, the exponent of its squarish footprint, its height over the floor at the middle, how much its top domes at the edge, and the floor level round it. */
export const MONO = {u: 38, v: 6.65, ru: 8, rv: 15.5, power: 4, height: 17.5, dome: 5, floor: 4};
/** The floor flattens to MONO.floor within this many blocks (in footprint units, 1 = the footprint) of the monolith. */
const MONO_APRON = 1.2;
/** The roof: its height over the lens middle, its slow wobble, how much lower it sits at the hall edge, and the least room over any floor. */
const ROOF = 37, ROOF_ROLL = 4, ROOF_EDGE = 12, MIN_ROOM = 10;
/** Ice pillars: a grid of cells PILLAR_CELL wide, one in PILLAR_ONE_IN holds a pillar, of radius PILLAR_RADIUS (least, most). */
export const PILLAR_CELL = 15, PILLAR_ONE_IN = 3, PILLAR_RADIUS = [1.4, 2.8];

/**
 * Pure function. How far a point is from the lake's middle in lake radii (1 is the shore at the water line).
 *
 * @param {number} u @param {number} v
 * @returns {number}
 * @example lakeDistance(LAKE.u, LAKE.v) // 0
 * @example lakeDistance(LAKE.u + LAKE.ru, LAKE.v) // 1
 */
export const lakeDistance = (u, v) => Math.hypot((u - LAKE.u) / LAKE.ru, (v - LAKE.v) / LAKE.rv);

/**
 * Pure function. How far a point is from the middle of the hall in hall radii (1 is the hall's edge).
 *
 * @param {number} u @param {number} v
 * @returns {number}
 * @example hallDistance(HALL.u, HALL.v) // 0
 * @example hallDistance(HALL.u + HALL.ru, HALL.v) // 1
 */
export const hallDistance = (u, v) => Math.hypot((u - HALL.u) / HALL.ru, (v - HALL.v) / HALL.rv);

/**
 * Pure function. The squarish footprint measure of the monolith: under 1 inside it.
 *
 * @param {number} u @param {number} v
 * @returns {number}
 * @example monoFootprint(MONO.u, MONO.v) // 0
 * @example monoFootprint(MONO.u + MONO.ru, MONO.v) // 1
 */
export const monoFootprint = (u, v) => (Math.abs(u - MONO.u) / MONO.ru) ** MONO.power + (Math.abs(v - MONO.v) / MONO.rv) ** MONO.power;

/**
 * Pure function. The height of the first air cell over the ground at a column, relative to the lens middle: the bank (rolling, high), the bowl of the lake, the cliff and
 * shelf to the north, the stair up its west side, and the flat apron round the monolith.
 *
 * @param {number} u @param {number} v @param {number} roll - a slow noise in [-1, 1]
 * @returns {number} blocks over the lens middle
 * @example floorAt(LAKE.u, LAKE.v, 0) // -13 (the deepest part of the lake bed)
 * @example floorAt(0, 40, 0) // 5 (the south bank)
 * @example floorAt(FALL.u, -45, 0) // 25 (the shelf)
 * @example floorAt(MONO.u - 8, MONO.v, 1) // 4 (the apron by the monolith, flat)
 */
export function floorAt(u, v, roll) {
  const calm = 1 - smoothstep(8, 24, Math.hypot(u - FALL.u, v - FALL.face)), L = lakeDistance(u, v);
  let f = BANK + BANK_ROLL * roll * (1 - calm);
  f = lerp(BOWL_EDGE - (LAKE.depth - 2) * Math.max(0, 1 - L * L), f, smoothstep(SHORE_FROM, SHORE_TO, L));
  f += PLATEAU * (1 - smoothstep(CLIFF_V[0], CLIFF_V[1], v));
  if (v < RAMP.v0) f = Math.max(f, lerp(f, RAMP.base + (RAMP.v0 - v) * RAMP.rise, 1 - smoothstep(RAMP.half - RAMP.soft, RAMP.half + RAMP.soft, Math.abs(u - RAMP.u))));
  return lerp(f, MONO.floor, 1 - smoothstep(1, 1 + MONO_APRON, monoFootprint(u, v) ** (1 / MONO.power)));
}

/**
 * Pure function. The height of the roof over the lens middle at a column: a dome that sinks toward the hall edge, never closer than MIN_ROOM over the floor.
 *
 * @param {number} u @param {number} v @param {number} floor - floorAt here @param {number} roll - a slow noise in [-1, 1]
 * @returns {number}
 * @example roofAt(HALL.u, HALL.v, 5, 0) // 37
 * @example roofAt(HALL.u, HALL.v, 40, 0) // 50 (a high floor keeps its room)
 */
export const roofAt = (u, v, floor, roll) => Math.max(ROOF + ROOF_ROLL * roll - ROOF_EDGE * smoothstep(0.7, 1.05, hallDistance(u, v)), floor + MIN_ROOM);

/**
 * Pure function. Whether a cell is in the frozen waterfall: a fluted curtain of ice in front of the cliff face, one cell wider at the top than the strands and flaring
 * out at its foot into an apron, from the lake's surface to the shelf's lip.
 *
 * @param {number} u @param {number} v @param {number} yr
 * @returns {boolean}
 * @example inFall(FALL.u, FALL.face + 1, 12) // true
 * @example inFall(FALL.u + 30, FALL.face + 1, 12) // false
 * @example inFall(FALL.u, FALL.face + 12, 12) // false (a long way out from the cliff)
 */
export function inFall(u, v, yr) {
  if (yr < FALL.bottom || yr > FALL.top) return false;
  const flare = ((FALL.top - yr) / (FALL.top - FALL.bottom)) ** 2, du = u - FALL.u;
  if (Math.abs(du) > FALL.half + FALL.flareHalf * flare) return false;
  const strand = STRANDS.reduce((s, [amp, k, phase]) => s + amp * Math.sin(du * k + phase), 0);
  return v >= FALL.face - 4 && v <= FALL.face + FALL.thick + FALL.flare * flare + strand;
}

/** Pure function. Whether a column may be near the fall: its footprint plus a margin, so a plan can skip the fall test elsewhere. @example nearFall(FALL.u, FALL.face) // true @example nearFall(0, 30) // false */
export const nearFall = (u, v) => Math.abs(u - FALL.u) <= FALL.half + FALL.flareHalf + 1 && v >= FALL.face - 5 && v <= FALL.face + FALL.thick + FALL.flare + 3;

/**
 * Pure function. The top of the monolith over the lens middle at a column (the floor round it plus its height, doming toward its edge), or -Infinity outside it.
 *
 * @param {number} u @param {number} v
 * @returns {number}
 * @example monoTop(MONO.u, MONO.v) // 21.5
 * @example monoTop(0, 0) // -Infinity
 */
export function monoTop(u, v) {
  const q = monoFootprint(u, v);
  return q > 1 ? -Infinity : MONO.floor + MONO.height - MONO.dome * q;
}

/** The mammoth stands in the monolith with its feet on the floor; (a, b, h) are blocks along its body (the head is at +a, the south), across it, and over its feet. */
const MAMMOTH = {u: MONO.u, v: 4};
/** Ellipsoids of the body, as [a, b, h, radius a, radius b, radius h]: the barrel, the shoulder hump, the head and the brow. */
const BLOBS = [[0, 0, 6.5, 7.5, 4.2, 4.6], [2.5, 0, 10.5, 3.2, 3, 2.6], [8.5, 0, 7, 3, 3, 3.4], [9, 0, 9.2, 2.2, 2.4, 2.2]];
/** Capsules, as [a0, b0, h0, a1, b1, h1, radius, kind]: the trunk (fur), the two tusks (kind 2, ivory), the tail. The tusks are mirrored in b. */
const TRUNK = [[10.8, 0, 5.5, 12.2, 0, 3.2, 1.35, 1], [12.2, 0, 3.2, 12.6, 0, 1.2, 1.1, 1], [12.6, 0, 1.2, 11.8, 0, 0.3, 0.9, 1]];
const TUSK = [[9.8, 2.2, 5.8, 11, 3, 4.3, 0.95, 2], [11, 3, 4.3, 12.8, 3.3, 3.8, 0.95, 2], [12.8, 3.3, 3.8, 14.2, 3, 4.8, 0.85, 2], [14.2, 3, 4.8, 14.8, 2.6, 6.2, 0.7, 2]];
const TAIL = [[-7.5, 0, 6, -9.2, 0, 3.4, 0.6, 1]];
/** The legs: [a, b] of each foot, the radius, and the height they reach (the body takes over above it). */
const LEGS = [[4.8, 2.4], [4.8, -2.4], [-4.8, 2.4], [-4.8, -2.4]], LEG_RADIUS = 1.6, LEG_TOP = 4.5;

/**
 * Pure function. The distance from a point to a segment p0 p1 (3D).
 *
 * @example segmentDistance([0, 0, 0], [0, 0, 0], [10, 0, 0]) // 0
 * @example segmentDistance([5, 3, 0], [0, 0, 0], [10, 0, 0]) // 3
 */
export function segmentDistance([a, b, h], [a0, b0, h0], [a1, b1, h1]) {
  const da = a1 - a0, db = b1 - b0, dh = h1 - h0, len2 = da * da + db * db + dh * dh;
  const t = len2 ? Math.max(0, Math.min(1, ((a - a0) * da + (b - b0) * db + (h - h0) * dh) / len2)) : 0;
  return Math.hypot(a - (a0 + t * da), b - (b0 + t * db), h - (h0 + t * dh));
}

/**
 * Pure function. The mammoth's cell at a point in lens coordinates: 0 none, 1 fur, 2 ivory (a tusk). A barrel body with a shoulder hump, a domed head, a trunk curling
 * down, two curved tusks, four stout legs and a tail; its head is toward +v.
 *
 * @param {number} u @param {number} v @param {number} yr - over the lens middle
 * @returns {0|1|2}
 * @example mammothCell(MONO.u, 4, MONO.floor + 6.5) // 1 (the middle of the barrel)
 * @example mammothCell(MONO.u, 4, MONO.floor + 40) // 0
 * @example mammothCell(MONO.u + 3.3, 4 + 12.8, MONO.floor + 3.8) // 2 (a tusk)
 */
export function mammothCell(u, v, yr) {
  const a = v - MAMMOTH.v, b = u - MAMMOTH.u, h = yr - MONO.floor, p = [a, b, h];
  if (h < 0 || a < -10 || a > 16 || Math.abs(b) > 5) return 0;
  for (const t of TUSK) if (segmentDistance(p, t, t.slice(3)) <= t[6] || segmentDistance(p, [t[0], -t[1], t[2]], [t[3], -t[4], t[5]]) <= t[6]) return 2;
  for (const [a0, b0, h0, ra, rb, rh] of BLOBS) if (((a - a0) / ra) ** 2 + ((b - b0) / rb) ** 2 + ((h - h0) / rh) ** 2 <= 1) return 1;
  for (const t of [...TRUNK, ...TAIL]) if (segmentDistance(p, t, t.slice(3)) <= t[6]) return 1;
  for (const [la, lb] of LEGS) if (h <= LEG_TOP && Math.hypot(a - la, b - lb) <= LEG_RADIUS) return 1;
  return 0;
}

/**
 * Pure function. What a cell of the monolith is: 0 outside it, 1 glacier ice, 2 fur, 3 ivory.
 *
 * @param {number} u @param {number} v @param {number} yr
 * @returns {0|1|2|3}
 * @example monolithCell(MONO.u, 4, MONO.floor + 6.5) // 2
 * @example monolithCell(MONO.u + 7, MONO.v, MONO.floor + 3) // 1
 * @example monolithCell(0, 0, 0) // 0
 */
export function monolithCell(u, v, yr) {
  if (yr < MONO.floor - 1 || yr > monoTop(u, v)) return 0;
  const m = mammothCell(u, v, yr);
  return m ? m + 1 : 1;
}

/**
 * Pure function. The pillar (if any) that a column touches, from the cell's hash rolls: a pillar stands in one grid cell in PILLAR_ONE_IN, at a jittered spot.
 * The caller says where pillars may not stand (the lake, the fall, the stair, the monolith).
 *
 * @param {number} u @param {number} v @param {(ix: number, iz: number, k: number) => number} roll - a hash roll in [0, 1) of a grid cell and a slot
 * @returns {boolean}
 * @example pillarAt(0, 0, () => 0.99) // false
 * @example pillarAt(7.5, 7.5, (ix, iz, k) => k === 0 ? 0 : 0.5) // true (a pillar exactly at the cell's middle)
 */
export function pillarAt(u, v, roll) {
  const ix = Math.floor(u / PILLAR_CELL), iz = Math.floor(v / PILLAR_CELL);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const cx = ix + dx, cz = iz + dz;
    if (roll(cx, cz, 0) >= 1 / PILLAR_ONE_IN) continue;
    const pu = (cx + 0.5 + (roll(cx, cz, 1) - 0.5) * 0.6) * PILLAR_CELL, pv = (cz + 0.5 + (roll(cx, cz, 2) - 0.5) * 0.6) * PILLAR_CELL;
    if (Math.hypot(u - pu, v - pv) <= lerp(PILLAR_RADIUS[0], PILLAR_RADIUS[1], roll(cx, cz, 3))) return true;
  }
  return false;
}

/**
 * Pure function. Whether a pillar may stand at a column: not in or at the lake, not on the fall, the stair or the monolith's apron.
 *
 * @param {number} u @param {number} v
 * @returns {boolean}
 * @example pillarAllowed(0, 40) // true
 * @example pillarAllowed(LAKE.u, LAKE.v) // false
 */
export const pillarAllowed = (u, v) => lakeDistance(u, v) > SHORE_TO && !nearFall(u, v) && !(v < RAMP.v0 + 6 && Math.abs(u - RAMP.u) < RAMP.half + RAMP.soft + 3) && monoFootprint(u, v) > 2 ** MONO.power;
