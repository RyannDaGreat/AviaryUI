/**
 * The shape of Downhold, the buried silo city: pure geometry shared by the generator (kind.js, paint.js), the floor plans (plan.js), the
 * runtime (porters on the stair) and the tests. Coordinates are offsets (dx, dz) from the middle of the shaft; the octagon distance d8
 * (vast/kit.js) makes every round-ish form a stepped octagon (NO ROUND THINGS).
 *
 * Rings from the middle out (d8): the open well (< CORE_R), the spiral stair (CORE_R .. STAIR_OUT), an open gap (.. WELL_R), the well rail,
 * the street ring of each floor (.. BAND_IN), the band zone where each floor band builds its rooms (.. SHAFT_R), the shaft wall (.. OUTER_R).
 * The stair turns once per floor; its landing on every floor is the bridge on the +x side.
 */
import {d8, angleOf} from "../kit.js";

/**
 * Rows from one floor to the next: a slab and four clear rows. Four clear rows hold two-row doors and bunks with room over a standing
 * gnome; one stair turn per floor at the stair's mean radius then gives treads about 7 blocks long (a gentle walk), and 140 floors of 5
 * fit between the surface (about y 45) and the Underworld roof (y -864) with room for the foundation.
 */
export const PITCH = 5;
/** Floors of the city (0 is the top). */
export const FLOORS = 140;
/** Rings (octagon distance from the middle): open well, stair outer edge, floor edge, street ring outer edge, shaft inner face, wall outer face. */
export const CORE_R = 3.5, STAIR_OUT = 8, WELL_R = 10, BAND_IN = 15, SHAFT_R = 27, OUTER_R = 30;
/** Largest |dx| or |dz| a cell of the shaft can have (the wall's outer face is d8 < OUTER_R). */
export const HALF = OUTER_R - 1;
/** Side of the square that holds the shaft (a floor volume is SIDE x rows x SIDE). */
export const SIDE = 2 * HALF + 1;
/** Rows of the concrete cap over floor 0, and the least soil over the cap (so the shaft stays buried under any ground it is under). */
export const CAP_ROWS = 2, COVER = 4;
/** Rows of the concrete foundation under the bottom floor. */
export const FOUNDATION = 3;
/** Half width of the bridge (landing) from the stair to the street ring, on the +x side (|dz| <= this). */
export const BRIDGE_HALF = 1;
/** The stair's mean octagon radius: where porters walk (between the inner and the outer rail). */
export const STAIR_MID = (CORE_R + 1 + STAIR_OUT - 1) / 2;

/** Zone codes of a cell (zoneOf). */
export const Z_OUT = 0, Z_WALL = 1, Z_VOID = 2, Z_STAIR = 3, Z_RAIL = 4, Z_STREET = 5, Z_BAND = 6, Z_BRIDGE = 7, Z_FACE = 8;

/** Pure function. Whether a cell lies on the landing line (+x side, |dz| <= BRIDGE_HALF). @example onLanding(9, 1) // true @example onLanding(-9, 0) // false */
export const onLanding = (dx, dz) => dx > 0 && Math.abs(dz) <= BRIDGE_HALF;

/**
 * Pure function. The zone of a cell of the shaft (see the ring constants).
 *
 * @param {number} dx @param {number} dz - offset from the middle
 * @returns {number} a Z_ code
 * @example zoneOf(0, 0) // Z_VOID (2)
 * @example zoneOf(5, 0) // Z_STAIR (3)
 * @example zoneOf(9, 0) // Z_BRIDGE (7): the landing crosses the gap
 * @example zoneOf(0, 9) // Z_VOID (2): the gap elsewhere
 * @example zoneOf(0, 10) // Z_RAIL (4)
 * @example zoneOf(12, 0) // Z_STREET (5)
 * @example zoneOf(20, 3) // Z_BAND (6)
 * @example zoneOf(27, 0) // Z_FACE (8)
 * @example zoneOf(29, 0) // Z_WALL (1)
 * @example zoneOf(25, 25) // Z_OUT (0)
 */
export function zoneOf(dx, dz) {
  const d = d8(dx, dz);
  if (d >= OUTER_R) return Z_OUT;
  if (d >= SHAFT_R + 1) return Z_WALL;
  if (d >= SHAFT_R) return Z_FACE;
  if (d >= BAND_IN) return Z_BAND;
  if (d >= WELL_R + 1) return Z_STREET;
  if (d >= WELL_R) return onLanding(dx, dz) ? Z_STREET : Z_RAIL;
  if (d >= STAIR_OUT) return onLanding(dx, dz) ? Z_BRIDGE : Z_VOID;
  if (d >= CORE_R) return Z_STAIR;
  return Z_VOID;
}

/**
 * Pure function. The stair step of a direction: 0 at the landing (+x), counting down one row per step as the angle grows (toward +z);
 * PITCH steps make one turn, which goes down one floor.
 *
 * @example stepOf(5, 0) // 0
 * @example stepOf(0, 5) // 1 (a quarter turn)
 * @example stepOf(-5, 0) // 2
 * @example stepOf(5, -1) // 4 (just before the landing: the last step up to it)
 */
export const stepOf = (dx, dz) => Math.min(PITCH - 1, Math.floor(angleOf(dx, dz) * PITCH / (2 * Math.PI)));

/**
 * Pure function. The row (0 = the floor slab, 1..PITCH-1 above it) of a floor where the stair tread of a step lies. The tread of step s
 * on floor n is s rows under the landing of floor n, which is in the rows of floor n + 1 for s > 0.
 *
 * @example treadRow(0) // 0 (level with the floor)
 * @example treadRow(1) // 4 (one row under the floor above: the first step up, going the other way)
 * @example treadRow(4) // 1
 */
export const treadRow = s => (PITCH - s) % PITCH;

/** Pure function. Whether a stair cell carries a rail: the inner edge, and the outer edge away from the landing. @example stairRail(4, 0) // true @example stairRail(6, 0) // false @example stairRail(7, 0) // false (landing) @example stairRail(0, 7) // true */
export const stairRail = (dx, dz) => { const d = d8(dx, dz); return d < CORE_R + 1 || (d >= STAIR_OUT - 1 && !onLanding(dx, dz)); };

/** Pure function. The y of the slab of floor n. @example floorTop(30, 0) // 30 @example floorTop(30, 2) // 20 */
export const floorTop = (t0, n) => t0 - n * PITCH;

/**
 * Pure function. The floor whose rows (slab and the PITCH - 1 rows over it) hold a y, and the row in it.
 *
 * @param {number} t0 - y of floor 0's slab
 * @param {number} y
 * @returns {[number, number]} [floor, row]
 * @example floorAt(30, 30) // [0, 0]
 * @example floorAt(30, 34) // [0, 4]
 * @example floorAt(30, 29) // [1, 4]
 * @example floorAt(30, 35) // [-1, 0] (the cap)
 */
export function floorAt(t0, y) {
  const n = Math.floor((t0 + PITCH - 1 - y) / PITCH);
  return [n, y - floorTop(t0, n)];
}

/**
 * Pure function. A point of the stair walk: `phi` radians of turning down from the landing of floor `n0` (negative goes up). Gives the
 * feet position as an offset, the floor whose landing was passed last, and the direction of travel's yaw (0 looks toward -z).
 *
 * @param {number} t0 - y of floor 0's slab
 * @param {number} n0 - floor of phi = 0
 * @param {number} phi - radians turned (down when growing)
 * @param {number} dir - +1 walking down, -1 walking up (for the yaw)
 * @returns {{dx: number, dz: number, y: number, floor: number, yaw: number}}
 * @example stairPoint(30, 0, 0, 1).y // 31 (on floor 0's landing)
 * @example stairPoint(30, 0, 2 * Math.PI, 1).y // 26 (one turn: floor 1's landing)
 * @example Math.round(stairPoint(30, 0, Math.PI / 2, 1).dz) // 6 (a quarter turn toward +z, at the stair's middle)
 */
export function stairPoint(t0, n0, phi, dir) {
  const turns = Math.floor(phi / (2 * Math.PI)), theta = phi - turns * 2 * Math.PI;
  const c = Math.cos(theta), s = Math.sin(theta), r = STAIR_MID / d8(c, s);
  const step = Math.min(PITCH - 1, Math.floor(theta * PITCH / (2 * Math.PI))), floor = n0 + turns;
  return {dx: c * r, dz: s * r, y: floorTop(t0, floor) - step + 1, floor, yaw: Math.atan2(s * dir, -c * dir)};
}

/**
 * Pure function. Turns a canonical offset (u, v) by q quarter turns (from +x toward +z) into (dx, dz).
 *
 * @example turn(0, 20, 3) // [20, 3]
 * @example turn(1, 20, 3) // [-3, 20] (east turns to south)
 * @example turn(2, 20, 3) // [-20, -3]
 */
export const turn = (q, u, v) => (q === 0 ? [u, v] : q === 1 ? [-v, u] : q === 2 ? [-u, -v] : [v, -u]);

/** Pure function. A world facing (0 -z, 1 +x, 2 +z, 3 -x) turned by q quarter turns. @example turnFacing(1, 1) // 2 @example turnFacing(3, 2) // 1 */
export const turnFacing = (f, q) => (f + q) % 4;
