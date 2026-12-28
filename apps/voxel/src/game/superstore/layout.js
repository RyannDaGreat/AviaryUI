/**
 * The Nookery superstore: where everything is. All numbers live here so the drawing files only read them.
 *
 * Store frame (u, v, y): u runs along the front wall (-46..46), v runs from the front wall into the building (v = 0 is the front wall, the
 * building is v 0..36), negative v is the car park. y is relative to the ground level L; the ground floor surface is y 0.
 *
 *   ground floor  y 0 floor, 1..6 room, 7 is the plate of the showroom (floor of the upper storey)
 *   showroom      y 7 floor, 8..12 room, 13 roof
 *
 * Showroom (upper floor), seen from above (u across, v down); the hall is the west end, the cafe the east end:
 *      hall | R1 rooms (open to C1) | cafe
 *           | C1 corridor, one way east
 *           | R2 rooms (open to C1)
 *           | R3 rooms (open to C2)    R2 and R3 share a back wall with two shortcut doorways
 *           | C2 corridor, one way west
 *           | R4 rooms (open to C2)
 */

/** Half width of the building (outer walls at u = -HALF and +HALF) and depth (front wall v = 0, back wall v = DEPTH). */
export const HALF = 46, DEPTH = 36;
/** Car park depth in front of the entrance (v -PARK..-1). */
export const PARK = 28;
/** Heights above the ground level L: showroom floor plate, roof plate, parapet top. */
export const PLATE = 7, ROOF = 13, PARAPET = 14;
/** Rise of one escalator flight: the same as the plate height, one stair block per storey block. */
export const RISE = PLATE;
/** Showroom rooms: interior width and depth, pitch along u (one wall column between rooms), first room's west edge, rooms per row. */
export const ROOM_W = 7, ROOM_D = 7, ROOM_PITCH = 8, ROOM_U0 = -27, ROOM_COUNT = 7;
/** Corridor depth (v) of C1 and C2 and where the room rows start. Rows: R1 1..7, C1 8..10, R2 11..17 (back wall 18), R3 19..25, C2 26..28, R4 29..35. */
export const ROWS = [
  {id: "R1", v0: 7, turns: 2, corridor: "C1", outer: true}, {id: "R2", v0: 11, turns: 0, corridor: "C1"},
  {id: "R3", v0: 25, turns: 2, corridor: "C2"}, {id: "R4", v0: 29, turns: 0, corridor: "C2", outer: true},
];
/** Corridor floors: first and last v, and the direction of the arrows (1 east, 3 west as store-local facings, see arrowFacing). */
export const CORRIDORS = {C1: {v0: 8, v1: 10, dir: 1}, C2: {v0: 26, v1: 28, dir: 3}};
/** The shared back wall of R2 and R3, and the room indices (k) where both rooms leave their middle free for a shortcut doorway. */
export const SHARED_WALL_V = 18, SHORTCUT_ROOMS = [2, 5];
/** West hall (both floors): u range. Escalator lanes (up, down) at u, bottom step v, flight direction +v. */
export const HALL = {u0: -45, u1: -28}, LANES = {up: -35, down: -34}, FLIGHT_V0 = 12;
/** Entrance gap in the front wall (ground floor), exit gap after the checkouts. */
export const ENTRANCE = {u0: -37, u1: -32}, EXIT = {u0: -4, u1: 0};
/** Ground floor zones as [u0, v0, u1, v1]. */
export const ZONES = {
  hall: [HALL.u0, 1, HALL.u1, DEPTH - 1], checkouts: [-27, 1, -1, 9], market: [-27, 11, 8, DEPTH - 1], warehouse: [9, 1, HALF - 1, DEPTH - 1],
};
/** Cafe on the showroom floor. */
export const CAFE = [29, 1, 45, DEPTH - 1];
/** Warehouse racks: first rack column, columns per rack pair, aisle width, rack length along v, and the cross aisle. */
export const RACK = {u0: 12, pitch: 5, pairs: 7, v0: 3, v1: 33, cross: [17, 19], height: 5};
/** Car park: parking bay length along v, bay width along u, and the rows of bays (their far edge, the larger v). */
export const BAY = {len: 5, wide: 4, rows: [-24, -14]};

/**
 * Pure function. Whether a store-local cell lies on the footprint of the building (outer wall included).
 *
 * @example inBuilding(0, 10) // true
 * @example inBuilding(0, -3) // false (car park)
 */
export const inBuilding = (u, v) => Math.abs(u) <= HALF && v >= 0 && v <= DEPTH;

/**
 * Pure function. West edge u of room k (0..ROOM_COUNT - 1) of a row.
 *
 * @example roomU(0) // -27
 * @example roomU(6) // 21
 */
export const roomU = k => ROOM_U0 + ROOM_PITCH * k;

/**
 * Pure function. Store-local rectangle [u0, v0, u1, v1] of a room, walls not included.
 *
 * @example roomRect({v0: 11, turns: 0}, 0) // [-27, 11, -21, 17]
 * @example roomRect({v0: 7, turns: 2}, 0) // [-27, 1, -21, 7]
 */
export const roomRect = (row, k) => row.turns === 2 ? [roomU(k), row.v0 - ROOM_D + 1, roomU(k) + ROOM_W - 1, row.v0] : [roomU(k), row.v0, roomU(k) + ROOM_W - 1, row.v0 + ROOM_D - 1];

/**
 * Pure function. Store-local origin (u, v) of a room's own frame: local (0, 0) is its front-left cell, local +v goes into the room.
 *
 * @example roomOrigin({v0: 7, turns: 2}, 0) // [-21, 7]
 * @example roomOrigin({v0: 11, turns: 0}, 0) // [-27, 11]
 */
export const roomOrigin = (row, k) => row.turns === 2 ? [roomU(k) + ROOM_W - 1, row.v0] : [roomU(k), row.v0];

/**
 * Pure function. Distance in blocks of a point from a rectangle [x0, z0, x1, z1] (0 inside). Used for the terrain blend.
 *
 * @example rectDistance(5, 5, [0, 0, 10, 10]) // 0
 * @example rectDistance(14, 7, [0, 0, 10, 10]) // 4
 * @example rectDistance(13, 14, [0, 0, 10, 10]) // 5
 */
export const rectDistance = (x, z, r) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - z, 0, z - r[3]));

/**
 * Pure function. The k-th letter cell pattern of the facade sign: rows of a 5 x 6 glyph ("#" is a lit cell).
 *
 * @example GLYPHS.N[0] // "#...#"
 */
export const GLYPHS = {
  N: ["#...#", "##..#", "#.#.#", "#.#.#", "#..##", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", ".###."],
  K: ["#...#", "#..#.", "###..", "#..#.", "#...#", "#...#"],
  E: ["#####", "#....", "####.", "#....", "#....", "#####"],
  R: ["####.", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  Y: ["#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "#####"],
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#"],
};
/** The store's name as letters: the real name, IKEA (owner msg 300; the code still calls the store the Nookery). */
export const SIGN_TEXT = "IKEA";
