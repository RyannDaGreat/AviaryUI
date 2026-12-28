/**
 * Shape of the Terror Hotel as pure functions and plain data: the storey grid, the atrium's rings, the rectangles of the wings, lobby, ballroom,
 * pool deck and boiler rooms, and the palette of each storey. Nothing here touches blocks (gen.js and the area files turn the answers into columns).
 *
 * Heights: a storey is STOREY blocks tall; storey k has its floor block at y = floorY(k) (the lobby is storey 0), so storey k's open rows are
 * floorY(k) + 1 .. floorY(k) + STOREY - 1 and the next storey's floor is its ceiling. The atrium goes from storey K_MIN (a flooded marble
 * floor) up to storey K_MAX; the skylight is the floor of storey K_MAX + 1.
 *
 * Plan view (x east, z south, the atrium's centre at 0, 0): the atrium is a square tower. Its void is |x|,|z| <= VOID, the balcony ring round it
 * VOID + 1 .. VOID + RING, and its shell wall at SHELL. The lobby lies south of it, the ballroom east, the pool deck north (over storeys 3 and 4),
 * corridor wings leave each side, and the boiler rooms lie under the lobby.
 */
import {hash3, rand01} from "../../../noise.js";

/** Height of every column (a multiple of 16). Technical: the column array is allocated whole (16 x 16 x COLUMN_H cells of 2 bytes); this is the atrium's top (skylight at floorY(K_MAX + 1) = 376). */
export const COLUMN_H = 384;
/** Blocks from one floor to the next; the lobby's floor block; the lowest and highest storey with a balcony ring. */
export const STOREY = 8, LOBBY_Y = 48, K_MIN = -5, K_MAX = 40;
/** The atrium: the void is |x|, |z| <= VOID (33 x 33 blocks), the ring is RING wide, the shell wall is at SHELL. */
export const VOID = 16, RING = 4, SHELL = VOID + RING + 1;
/** Open rows of a corridor, its half width (the corridor is 2 * CORRIDOR_HALF + 1 wide, centred in the wing), and the size of a plain wing in its local frame (u across, v out from the atrium shell). */
export const CORRIDOR_ROWS = 5, CORRIDOR_HALF = 2, WING_W = 21, WING_D = 52;
/** The storeys that have a wing on each side: the lobby and the ballroom take storeys 0 and 1 on the south and east; the pool deck takes the north from storey 3 up. */
export const WING_STOREYS = {west: [-4, K_MAX], north: [-4, 2], east: [2, K_MAX], south: [2, K_MAX]};
/** The storeys the pool deck fills (two storeys: one hall under a glass roof). */
export const POOL_STOREYS = [3, 4];

/** Rectangles [x0, z0, x1, z1] of the wings, with the quarter turns that put v = 0 at the atrium (frame.js). The north wing is wider and deeper: it holds the pool deck. */
export const WINGS = {
  south: {rect: [-10, SHELL + 1, 10, SHELL + WING_D], rot: 0},
  north: {rect: [-30, -SHELL - 60, 30, -SHELL - 1], rot: 2},
  west: {rect: [-SHELL - WING_D, -10, -SHELL - 1, 10], rot: 1},
  east: {rect: [SHELL + 1, -10, SHELL + WING_D, 10], rot: 3},
};
/** The lobby: outer walls [x0, z0, x1, z1] (the interior is one block in), and its floor block. It is two storeys tall: the ceiling slab is floorY(2) - 1. */
export const LOBBY = {rect: [-27, SHELL, 26, 66]};
/** The ballroom: outer rectangle [x0, z0, x1, z1] (walls are four thick on the north, east and south; its west wall is the atrium's shell). */
export const BALLROOM = {rect: [SHELL, -32, 89, 24]};
/** The boiler rooms: outer rectangle under the lobby, the floor block's y (storey -4) and the top of their ceiling mass (the lobby floor is above). */
export const BOILER = {rect: [-27, SHELL, 26, 66], floor: LOBBY_Y - 4 * STOREY, top: LOBBY_Y - 1};
/** The elevator shaft past the west wing's end: interior x range and z range, the pit floor's y, and the pit's water depth. */
export const SHAFT = {x: [-SHELL - 1 - 50, -SHELL - 1 - 48], z: [-1, 1], pit: 4, water: 4};
/** The everything rectangle of the hotel (the column loop skips everything else). */
export const HOTEL_RECT = [-90, -100, 100, 80];

/** Pure function. The y of a storey's floor block. @example floorY(0) // 48 @example floorY(-5) // 8 @example floorY(41) // 376 */
export const floorY = k => LOBBY_Y + STOREY * k;
/** Pure function. The storey a height lies in (its floor block y and the rows above it, up to the next floor). @example storeyOf(48) // 0 @example storeyOf(55) // 0 @example storeyOf(56) // 1 @example storeyOf(47) // -1 */
export const storeyOf = y => Math.floor((y - LOBBY_Y) / STOREY);

/**
 * Pure function. Which part of the atrium a column of cells is: the open void, the balcony ring, the shell wall, or outside.
 *
 * @example atriumPart(0, 0) // "void"
 * @example atriumPart(18, -3) // "ring"
 * @example atriumPart(-21, 5) // "shell"
 * @example atriumPart(30, 0) // null
 */
export function atriumPart(x, z) {
  const d = Math.max(Math.abs(x), Math.abs(z));
  return d <= VOID ? "void" : d <= VOID + RING ? "ring" : d === SHELL ? "shell" : null;
}

/**
 * Pure function. The palette of a storey: the wall block, the carpet, the floor of the balcony ring and the colour of the trim. Different storeys
 * differ so a climb feels like a change of height. Below the lobby the service storeys are plain.
 *
 * @example paletteOf(0).name // "red"
 * @example paletteOf(7).name // "plum"
 * @example paletteOf(-2).name // "service"
 */
export const paletteOf = k => PALETTES[k < 0 ? SERVICE : k % SERVICE];
/** Index of the service palette (the dressed palettes come before it, and storeys repeat them in turn). */
const SERVICE = 4;
export const PALETTES = [
  {name: "red", wall: "lvl_damask_red", carpet: "lvl_carpet_red", ring: "marble", ringAlt: "marble_dark"},
  {name: "green", wall: "lvl_damask_green", carpet: "lvl_carpet_green", ring: "marble", ringAlt: "marble_dark"},
  {name: "blue", wall: "lvl_damask_blue", carpet: "lvl_carpet_blue", ring: "marble", ringAlt: "marble_dark"},
  {name: "plum", wall: "lvl_damask_plum", carpet: "lvl_carpet_plum", ring: "marble", ringAlt: "marble_dark"},
  {name: "service", wall: "lvl_mahogany", carpet: "lvl_carpet_red", ring: "slate_tile", ringAlt: "slate_tile"},
];

/**
 * Pure function. Whether a side of the atrium has a corridor wing on a storey.
 *
 * @example wingOn("west", 10) // true
 * @example wingOn("south", 1) // false (the lobby's mezzanine is there)
 * @example wingOn("north", 3) // false (the pool deck takes its place)
 */
export const wingOn = (side, k) => k >= WING_STOREYS[side][0] && k <= WING_STOREYS[side][1];

/**
 * Pure function. A deterministic number in 0..1 for a storey, a side and a room: which doors are open and what lies behind them.
 *
 * @example roll(1, 2, 3, 4) === roll(1, 2, 3, 4) // true
 * @example roll(1, 2, 3, 4) < 1 // true
 */
export const roll = (seed, k, side, i) => rand01(hash3(seed ^ 0x7073, k, side, i));

/** Share of room doors that open onto a room (the rest are shut walls), and the split of open rooms: bedrooms, the rest bathrooms. */
export const OPEN_ROOM_SHARE = 0.1, BEDROOM_SHARE = 0.65;
/** Rooms along a wing: the first room's v, and the pitch (blocks between partitions). Room i spans v = ROOM_V0 + pitch * i .. + ROOM_INNER - 1. */
export const ROOM_V0 = 2, ROOM_PITCH = 6, ROOM_INNER = 5, ROOMS = 7;

/**
 * Pure function. What lies behind a door: "bedroom", "bathroom" or null (a wall).
 *
 * @example roomKind(1, 3, 0, 2) // null or "bedroom" or "bathroom", always the same for the same arguments
 */
export function roomKind(seed, k, side, i) {
  const r = roll(seed, k, side, i);
  return r >= OPEN_ROOM_SHARE ? null : r < OPEN_ROOM_SHARE * BEDROOM_SHARE ? "bedroom" : "bathroom";
}

/**
 * Pure function. Whether the atrium's shell has a door on a side at a storey: a corridor wing, or the pool deck's entrance.
 *
 * @example opensTo("north", 3) // true (the pool deck)
 * @example opensTo("north", 4) // false
 * @example opensTo("west", 4) // true
 */
export const opensTo = (side, k) => wingOn(side, k) || (side === "north" && k === POOL_STOREYS[0]);

/** Pure function. Whether (x, z) lies in a rectangle [x0, z0, x1, z1]. @example inRect([0, 0, 4, 4], 2, 3) // true @example inRect([0, 0, 4, 4], 5, 3) // false */
export const inRect = (r, x, z) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];

/**
 * Pure function. Whether a point lies in one of the great halls (the atrium, the lobby, the ballroom) rather than a corridor, a room or the boiler rooms.
 *
 * @example inGreatHall(0, 100, 0) // true (the atrium)
 * @example inGreatHall(-50, 100, 0) // false (the west corridor)
 * @example inGreatHall(0, 20, 40) // false (under the lobby: the boiler rooms)
 */
export const inGreatHall = (x, y, z) => y > BOILER.top && (inRect([-SHELL, -SHELL, SHELL, SHELL], x, z) || (y < floorY(2) && (inRect(LOBBY.rect, x, z) || inRect(BALLROOM.rect, x, z))));
