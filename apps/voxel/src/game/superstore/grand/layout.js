/**
 * The grown Nookery (world era 4 and later): where everything is. Every number lives here so the drawing files only read them.
 *
 * Store frame (u, v, y): u runs along the front wall (-84..84), v runs from the front wall into the building (v = 0 is the front wall, the building
 * is v 0..72), negative v is the car park. y is relative to the ground level L; the ground floor surface is y 0. The frame is the one of the old store
 * (superstore/index.js storeFrameOf), so the approach road still meets the entrance (u -37..-32).
 *
 *   basement 3    y -21 floor .. -15 ceiling     the showroom repeated and stacked (liminal)
 *   basement 2    y -14 floor .. -8              overflow, wet carpet, the same room again and again
 *   basement 1    y  -7 floor .. -1              staff: stock, boiler room, returns, canteen
 *   ground floor  y   0 floor, 1..8 room, 9 is the plate of the showroom (floor of the upper storey)
 *   showroom      y   9 floor, 10..14 room, 15 roof plate; the roof is a car deck (cars on 16), rails to 17, trim 18
 *
 * Ground floor, seen from above (u across, v down):
 *   atrium + entrance hall (u -83..-28)   | checkouts v 1..11, market v 13..71 (u -27..14) | warehouse with racks (u 23..83)
 *   play pit and returns under the apartments (v 44..71)
 * Showroom, seen from above: arrival hall and atrium void (west), four bands of rooms (corridor C0..C3 between two rows of 10 rooms), restaurant and
 * kitchen displays (east). The one-way route: C0 east, C1 west, C2 east, C3 west, with the turns in the spines.
 */

/** Half width of the building (outer walls at u = -HALF and +HALF) and depth (front wall v = 0, back wall v = DEPTH). */
export const HALF = 84, DEPTH = 72;
/** Heights above the ground level L: showroom floor plate, roof plate, top of the deck rail. */
export const PL = 9, RF = 15, RAIL_TOP = 18;
/** Car park depth in front of the entrance (the same as the old store so the frame stands where it always stood). */
export const PARK = 28;
/** Entrance gap in the front wall (ground floor) and exit gap after the checkouts. */
export const ENTRANCE = {u0: -37, u1: -32}, EXIT = {u0: 16, u1: 20};

/** Showroom rooms: interior width and depth (the same as the old rooms so rooms.js sets fit), pitch along u, first room's west edge, rooms per row. */
export const ROOM_W = 7, ROOM_D = 7, ROOM_PITCH = 8, ROOM_U0 = -26, ROOM_COUNT = 10;
/** Bands of rooms: each band is a row of rooms facing south (A), a corridor, and a row facing north (B). Band k starts at v = 1 + BAND_PITCH * k. */
export const BANDS = 4, BAND_PITCH = 18;
/** Room indices (k) where the rows on both sides of a shared back wall leave their middle free for a shortcut doorway. */
export const SHORTCUT_ROOMS = [2, 6];

/**
 * Pure function. The rows of rooms: A rows turn two quarter turns (front toward +v), B rows none (front toward -v).
 *
 * @example ROWS.length // 8
 * @example ROWS[0] // {id: "A0", band: 0, v0: 7, turns: 2, outer: true}
 * @example ROWS[1] // {id: "B0", band: 0, v0: 11, turns: 0, outer: false}
 */
export const ROWS = Array.from({length: BANDS * 2}, (_, i) => {
  const band = i >> 1, a = i % 2 === 0;
  return {id: `${a ? "A" : "B"}${band}`, band, v0: (a ? 7 : 11) + BAND_PITCH * band, turns: a ? 2 : 0, outer: a ? band === 0 : band === BANDS - 1};
});

/**
 * Pure function. The corridor of a band: first and last v and the direction of its arrows (1 east, 3 west).
 *
 * @example corridorOf(0) // {band: 0, v0: 8, v1: 10, dir: 1}
 * @example corridorOf(1) // {band: 1, v0: 26, v1: 28, dir: 3}
 */
export const corridorOf = band => ({band, v0: 8 + BAND_PITCH * band, v1: 10 + BAND_PITCH * band, dir: band % 2 === 0 ? 1 : 3});
/** The corridors in order. */
export const CORRIDORS = Array.from({length: BANDS}, (_, k) => corridorOf(k));
/** v of the shared back walls between band k's B row and band k + 1's A row. */
export const SHARED_WALLS = Array.from({length: BANDS - 1}, (_, k) => 18 + BAND_PITCH * k);

/**
 * Pure function. West edge u of room k of a row.
 *
 * @example roomU(0) // -26
 * @example roomU(9) // 46
 */
export const roomU = k => ROOM_U0 + ROOM_PITCH * k;
/** The last u of the last room's interior, and the u of the wall at the east end of the rooms. */
export const ROOMS_U1 = roomU(ROOM_COUNT - 1) + ROOM_W - 1, ROOMS_WALL_E = ROOMS_U1 + 1;

/**
 * Pure function. Store-local rectangle [u0, v0, u1, v1] of a room, walls not included.
 *
 * @example roomRect(ROWS[1], 0) // [-26, 11, -20, 17]
 * @example roomRect(ROWS[0], 0) // [-26, 1, -20, 7]
 */
export const roomRect = (row, k) => row.turns === 2 ? [roomU(k), row.v0 - ROOM_D + 1, roomU(k) + ROOM_W - 1, row.v0] : [roomU(k), row.v0, roomU(k) + ROOM_W - 1, row.v0 + ROOM_D - 1];

/**
 * Pure function. Store-local origin (u, v) of a room's own frame: local (0, 0) is its front-left cell, local +v goes into the room.
 *
 * @example roomOrigin(ROWS[0], 0) // [-20, 7]
 * @example roomOrigin(ROWS[1], 0) // [-26, 11]
 */
export const roomOrigin = (row, k) => row.turns === 2 ? [roomU(k) + ROOM_W - 1, row.v0] : [roomU(k), row.v0];

/** West spine (arrival hall, atrium, apartments) and east spine (restaurant, kitchens hall): u ranges, both floors. */
export const WEST = {u0: -83, u1: -28}, EAST = {u0: ROOMS_WALL_E + 1, u1: HALF - 1};
/** Atrium void: the plate is cut out over it and a glass roof shows the sky; the bridge crosses it along v at BRIDGE.u. */
export const ATRIUM = {u0: -82, v0: 20, u1: -50, v1: 42};
export const BRIDGE = {u: -66, w: 3};
/** Two escalator flights, an up lane and a down lane side by side, rising toward +v from the ground floor to the plate. */
export const FLIGHT = {up: -49, down: -48, v0: 7};
/** Staircase (open, with a glass rail) on the east side of the atrium to the roof deck and to the showroom: u range, v of the bottom step. */
export const ROOF_RAMP = {u0: 56, u1: 59, vTop: -1};
/** Ground floor zones as [u0, v0, u1, v1]. */
export const ZONES = {
  hall: [WEST.u0, 1, WEST.u1, 43], checkouts: [-27, 1, 14, 11], market: [-27, 13, 14, DEPTH - 1], warehouse: [23, 1, HALF - 1, DEPTH - 1],
  playpit: [WEST.u0, 45, -61, DEPTH - 1], returns: [-59, 45, WEST.u1, DEPTH - 1], bistro: [15, 1, 21, 11], asis: [15, 13, 21, 30], partition: 22,
};
/** Warehouse racks: first rack column, columns per rack pair, rack pairs, rack length along v, the cross aisle and the rack height (7 of the 8 free rows). */
export const RACK = {u0: 26, pitch: 5, pairs: 11, v0: 3, v1: 69, cross: [33, 37], height: 7};
/** Market shelves: first pair u, pair pitch (two shelf columns plus a three block aisle), pairs, rows along v, the cross aisle, stack height. */
export const MARKET = {u0: -26, pitch: 5, pairs: 8, v0: 15, v1: 69, cross: [36, 38], stack: 2};
/** Checkouts: first lane u, pitch, count, v of the till, belt length, first belt v. */
export const CHECKOUT = {u0: -25, pitch: 4, count: 10, till: 4, belt: 3, v0: 5};
/** Car park: bay length along v, bay width along u and the rows of bays (their far edge, the larger v). */
export const BAY = {len: 5, wide: 4, rows: [-24, -14]};

/** Basement: floor to floor (blocks), interior height, and the three levels' floor y (relative to L). */
export const BASE = {pitch: 7, h: 6, levels: 3};
/** Pure function. y of the floor block of basement level n (1..3). @example basementFloor(1) // -7 */
export const basementFloor = n => -BASE.pitch * n;
/** Basement footprints [u0, v0, u1, v1] (outer walls included) per level: staff level under the warehouse, the overflow and the stack narrower below (the stack is only its long hall and three bays). */
export const BASEMENT = {1: [10, 1, HALF - 1, DEPTH - 1], 2: [30, 1, HALF - 1, DEPTH - 1], 3: [44, 50, HALF - 1, 71]};
/** Staff stair (to all three levels) and freight elevator: where they stand (ground floor, warehouse south-east corner). */
export const STAIR = {u: 78, v0: 60, v1: 70}, LIFT = {cu: 70, vBack: 70};

/**
 * Pure function. Whether a store-local cell lies on the footprint of the building (outer wall included).
 *
 * @example inBuilding(0, 10) // true
 * @example inBuilding(0, -3) // false (car park)
 */
export const inBuilding = (u, v) => Math.abs(u) <= HALF && v >= 0 && v <= DEPTH;

/**
 * Pure function. Whether a point [u, v] lies in a rectangle [u0, v0, u1, v1].
 *
 * @example inRect([5, 5], [0, 0, 9, 9]) // true
 */
export const inRect = ([u, v], [u0, v0, u1, v1]) => u >= u0 && u <= u1 && v >= v0 && v <= v1;

/**
 * Pure function. Whether two rectangles [u0, v0, u1, v1] overlap.
 *
 * @example rectsMeet([0, 0, 4, 4], [4, 4, 8, 8]) // true
 * @example rectsMeet([0, 0, 3, 3], [4, 4, 8, 8]) // false
 */
export const rectsMeet = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/** The facade letters (the same as the old store). */
export {GLYPHS, SIGN_TEXT} from "../layout.js";
