/**
 * The layout of the Glowworm Cave (glowworm_cave.js), as pure geometry in LENS COORDINATES (u = blocks east of the lens middle, v = blocks south of it; the lens is warped,
 * both come from biome/field.js `ox`, `oz`; yr = blocks over the lens middle, which is the water line). Every set piece stands at the same place in every lens, and every
 * slab draws the same cells.
 *
 * A boat ride from the west mouth to the east end (what a river cave of glowworms is, a place you pass through in silence):
 *
 *   mouth -> [ reach: a low tunnel, the river 9 wide ] -> [ CATHEDRAL: a dome 44 blocks high over a round lake, flowstone columns round it ]
 *         -> [ TANGLE: a narrow, low passage hung to the water with snare lines ] -> [ GROTTO: a round chamber, an island with the nest, the queen over it ]
 *
 * The river runs down the middle of all of it (`riverV`), so the cave is one line to follow. Zones: 0 reach, 1 cathedral, 2 tangle, 3 grotto.
 */
import {lerp, smoothstep} from "../../noise.js";

/** The river's centre line v(u): a slow meander. */
export const RIVER = {amp: 15, wave: 31, phase: 0.55};
/** The river's half width in the reach, in the tangle (the boat is 1.1 wide: 3.3 is a squeeze you steer through), and the blocks over which one becomes the other. */
const RIVER_HALF = {reach: 4.6, tangle: 3.3, ease: 14};
/** The tunnel (reach and tangle): half width of the open hall at the mouth and in the tangle, how high its roof stands over the water at its middle in each, where the tangle starts and how far it eases in. */
const TUBE = {halfReach: 13, halfTangle: 8.5, roofReach: 10, roofTangle: 6.5, tangleFrom: 26, ease: 14};
/** The mouth: the tunnel opens from this u, over MOUTH_EASE blocks, and the last u of the tunnel. */
export const MOUTH = -100, MOUTH_EASE = 12;
/** The river bed (blocks under the water line, the roll adds BED_ROLL either way) and the bank (blocks over it, rising BANK_RISE per block out from the water, the roll adds BANK_ROLL). */
const BED = -5, BED_ROLL = 1.2, BANK = 2, BANK_RISE = 0.12, BANK_ROLL = 1.2;
/** The cathedral: the dome's middle u, its radius, the height of its roof over the water (at the middle) and the shape exponent of the dome (under 1 is bulbous). The lake: its radius and depth. */
export const CATHEDRAL = {u: -20, radius: 44, height: 46, shape: 0.6, lake: 27, depth: 8};
/** The grotto: the same, and the island at the middle (radius and the height of its top over the water). */
export const GROTTO = {u: 96, radius: 20, height: 18, shape: 0.6, lake: 12, depth: 5, island: 4.5, islandTop: 2};
/** The grotto's bank: the height at its lake edge and at its dome edge (yr). */
const GROTTO_BANK = [2, 3];
/** The cathedral's bank rises from the lake edge to this height at the dome's edge (yr). */
const DOME_BANK = [1, 5];
/** The roof and floor wobble by up to these many blocks (the rolls are in [-1, 1]). */
const ROOF_ROLL = 3;
/** The roof never stands closer than this over a floor (an open column needs this much air). */
export const MIN_ROOM = 4;
/** Flowstone columns round the lake: how many, the ring (distance from the middle, least and most), their radius (least, most), and the rolls' spread of their angle (radians). */
export const COLUMNS = {count: 9, ring: [CATHEDRAL.lake + 4, CATHEDRAL.radius - 8], radius: [1.8, 3.2], jitter: 0.25};
/** A column keeps this far (blocks) from the river's centre line, so it never closes the way for the boat. */
const COLUMN_CLEAR = RIVER_HALF.reach + 5;
/** The zone codes. */
export const ZONE = {reach: 0, cathedral: 1, tangle: 2, grotto: 3};

/**
 * Pure function. The river's centre line at u.
 *
 * @param {number} u @returns {number} v
 * @example riverV(-96).toFixed(1) // "-8.4"
 * @example Math.abs(riverV(0)) <= RIVER.amp // true
 */
export const riverV = u => RIVER.amp * Math.sin(u / RIVER.wave + RIVER.phase);

/** Pure function. The cathedral's middle (u, v) and the grotto's, both on the river. @example CATHEDRAL_AT[0] // -20 */
export const CATHEDRAL_AT = [CATHEDRAL.u, riverV(CATHEDRAL.u)];
export const GROTTO_AT = [GROTTO.u, riverV(GROTTO.u)];

/**
 * Pure function. The tangle's share at u: 0 in the reach, 1 from TUBE.tangleFrom + TUBE.ease on.
 *
 * @param {number} u @returns {number} 0..1
 * @example tangleShare(0) // 0
 * @example tangleShare(60) // 1
 */
export const tangleShare = u => smoothstep(TUBE.tangleFrom, TUBE.tangleFrom + TUBE.ease, u);

/**
 * Pure function. The river's half width at u.
 *
 * @param {number} u @returns {number} blocks
 * @example riverHalf(-60) // 4.6
 * @example riverHalf(60) // 3.3
 */
export const riverHalf = u => lerp(RIVER_HALF.reach, RIVER_HALF.tangle, tangleShare(u));

/** Pure function. How far a point is from a middle (u0, v0) in radii (1 is the rim). @example radial(10, 0, 0, 0, 20) // 0.5 */
export const radial = (u, v, u0, v0, radius) => Math.hypot(u - u0, v - v0) / radius;

/**
 * Pure function. The tunnel at a column: its floor and roof (yr), or null outside the open hall. The river bed under the water, the banks beside it, an arched roof (an
 * ellipse in section) that is highest over the river. The mouth closes it at the west end.
 *
 * @param {number} u @param {number} v @param {number} rollFloor @param {number} rollRoof - slow noises in [-1, 1]
 * @returns {{floor: number, roof: number}|null}
 * @example tubeAt(-60, riverV(-60), 0, 0).roof // 10
 * @example tubeAt(-60, riverV(-60), 0, 0).floor // -5
 * @example tubeAt(-60, riverV(-60) + 30, 0, 0) // null (a long way from the river)
 * @example tubeAt(-120, riverV(-120), 0, 0) // null (outside the mouth)
 */
export function tubeAt(u, v, rollFloor, rollRoof) {
  const share = tangleShare(u), half = lerp(TUBE.halfReach, TUBE.halfTangle, share), high = lerp(TUBE.roofReach, TUBE.roofTangle, share);
  const a = Math.abs(v - riverV(u)), arch = 1 - (a / half) ** 2, mouth = smoothstep(MOUTH, MOUTH + MOUTH_EASE, u);
  if (arch <= 0 || mouth <= 0) return null;
  const rw = riverHalf(u), bank = BANK + BANK_RISE * Math.max(0, a - rw) + BANK_ROLL * rollFloor;
  const floor = lerp(BED + BED_ROLL * rollFloor, bank, smoothstep(rw - 1.6, rw + 1.4, a));
  const roof = (high + ROOF_ROLL * rollRoof) * Math.sqrt(arch) * mouth;
  return roof >= floor + MIN_ROOM ? {floor, roof} : null;
}

/**
 * Pure function. A round hall (the cathedral or the grotto) at a column: a bowl lake under a dome. Floor: the lake bed inside the lake's radius, a bank rising to the dome's edge
 * outside it. Roof: the dome, (1 - r^2)^shape of its height.
 *
 * @param {{u: number, radius: number, height: number, shape: number, lake: number, depth: number}} hall @param {number[]} at - [u, v] of its middle
 * @param {number} u @param {number} v @param {number} rollFloor @param {number} rollRoof @param {number[]} [bank] - the bank's height at the lake edge and at the dome edge
 * @returns {{floor: number, roof: number}|null}
 * @example domeAt(CATHEDRAL, CATHEDRAL_AT, CATHEDRAL.u, CATHEDRAL_AT[1], 0, 0).roof // 46
 * @example domeAt(CATHEDRAL, CATHEDRAL_AT, CATHEDRAL.u, CATHEDRAL_AT[1], 0, 0).floor // -8.5
 * @example domeAt(CATHEDRAL, CATHEDRAL_AT, CATHEDRAL.u + 60, CATHEDRAL_AT[1], 0, 0) // null
 */
export function domeAt(hall, at, u, v, rollFloor, rollRoof, bank = DOME_BANK) {
  const r = radial(u, v, at[0], at[1], hall.radius);
  if (r >= 1) return null;
  const lake = Math.hypot(u - at[0], v - at[1]) / hall.lake;
  const floor = lake < 1 ? -hall.depth * (1 - lake * lake) - 0.5 : lerp(bank[0], bank[1], smoothstep(hall.lake / hall.radius, 1, r)) + BANK_ROLL * rollFloor;
  const roof = (hall.height + ROOF_ROLL * rollRoof) * (1 - r * r) ** hall.shape;
  return roof >= floor + MIN_ROOM ? {floor, roof} : null;
}

/**
 * Pure function. Whether a cell is in the grotto's island: a low mound at the middle of the lake, its top flat (the nest stands on it).
 *
 * @param {number} u @param {number} v @returns {number} the island's height (yr) at the column, or -Infinity when it is open water
 * @example islandAt(GROTTO_AT[0], GROTTO_AT[1]) // 2
 * @example islandAt(GROTTO_AT[0] + 9, GROTTO_AT[1]) // -Infinity
 */
export function islandAt(u, v) {
  const d = Math.hypot(u - GROTTO_AT[0], v - GROTTO_AT[1]);
  return d >= GROTTO.island ? -Infinity : lerp(GROTTO.islandTop, -1, smoothstep(GROTTO.island * 0.55, GROTTO.island, d));
}

/**
 * Pure function. The open hall at a column: the floor and roof (yr, not rounded) of the best of the tunnel, the cathedral and the grotto (the lowest floor and the highest roof of
 * those that are open: where two halls meet the river bed runs into the lake), the zone, or null when the column is rock.
 *
 * @param {number} u @param {number} v @param {number} rollFloor @param {number} rollRoof - slow noises in [-1, 1]
 * @returns {{floor: number, roof: number, zone: number}|null}
 * @example hallAt(-80, riverV(-80), 0, 0).zone // 0
 * @example hallAt(CATHEDRAL.u, CATHEDRAL_AT[1], 0, 0).zone // 1
 * @example hallAt(60, riverV(60), 0, 0).zone // 2
 * @example hallAt(GROTTO.u + 5, GROTTO_AT[1], 0, 0).zone // 3
 * @example hallAt(0, 300, 0, 0) // null
 */
export function hallAt(u, v, rollFloor, rollRoof) {
  const tube = tubeAt(u, v, rollFloor, rollRoof), cathedral = domeAt(CATHEDRAL, CATHEDRAL_AT, u, v, rollFloor, rollRoof), grotto = domeAt(GROTTO, GROTTO_AT, u, v, rollFloor, rollRoof, GROTTO_BANK);
  const parts = [tube, cathedral, grotto].filter(Boolean);
  if (!parts.length) return null;
  const zone = grotto ? ZONE.grotto : cathedral ? ZONE.cathedral : tangleShare(u) > 0.5 ? ZONE.tangle : ZONE.reach;
  const floor = Math.min(...parts.map(h => h.floor)), roof = Math.max(...parts.map(h => h.roof));
  return {floor: zone === ZONE.grotto ? Math.max(floor, islandAt(u, v)) : floor, roof, zone};
}

/**
 * Pure function. Whether a flowstone column stands at a column (u, v): COLUMNS.count of them in a ring round the lake, each at an angle (evenly spread, jittered by a roll) and a distance
 * from the middle (a roll), with a radius (a roll) that flares by a quarter at the floor and roof; none within COLUMN_CLEAR of the river.
 *
 * @param {number} u @param {number} v @param {(slot: number, k: number) => number} roll - seeded rolls in [0, 1) for each column slot (k 0 angle, 1 distance, 2 radius)
 * @returns {boolean}
 * @example columnAt(CATHEDRAL.u, CATHEDRAL_AT[1], () => 0.5) // false (the middle of the lake)
 * @example columnAt(1000, 1000, () => 0.5) // false
 */
export function columnAt(u, v, roll) {
  const d = Math.hypot(u - CATHEDRAL_AT[0], v - CATHEDRAL_AT[1]);
  if (d < COLUMNS.ring[0] - COLUMNS.radius[1] || d > COLUMNS.ring[1] + COLUMNS.radius[1]) return false;
  for (let i = 0; i < COLUMNS.count; i++) {
    const angle = (i + (roll(i, 0) - 0.5) * 2 * COLUMNS.jitter) / COLUMNS.count * 2 * Math.PI, dist = lerp(COLUMNS.ring[0], COLUMNS.ring[1], roll(i, 1)), radius = lerp(COLUMNS.radius[0], COLUMNS.radius[1], roll(i, 2));
    const cu = CATHEDRAL_AT[0] + dist * Math.cos(angle), cv = CATHEDRAL_AT[1] + dist * Math.sin(angle);
    if (Math.abs(cv - riverV(cu)) < COLUMN_CLEAR) continue;
    if (Math.hypot(u - cu, v - cv) < radius) return true;
  }
  return false;
}
