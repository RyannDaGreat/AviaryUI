/**
 * The plan of the Orbital Station's world (orbital.js draws it): deck height, bay and rooms, the spawn. Plain data and pure functions with no
 * block registry, so the Age catalog can import it without an import cycle (catalog -> space/ages -> here).
 */
import {SEA} from "../constants.js";

/** Deck height: the sea level of every world, so the belt maps the station world the same way (space/belt.js worldToBelt). */
export const DECK_Y = SEA;
/** Half side of the docking bay (blocks): the shuttle (about 13 by 19, space/ship.js) fits with room to walk round it. */
export const BAY_HALF = 16;
/** Ring corridor width, arm length and half width, room half side, room height (blocks). */
export const RING = 7, ARM = 12, ARM_HALF = 3, ROOM_HALF = 8, ROOM_H = 6;
/** The solar wings: how far past the rooms they reach, their half width, the gap between panels (blocks). */
export const WING = 40, WING_HALF = 6, WING_GAP = 4;
/** Roof lights every LIGHT_STEP blocks. */
export const LIGHT_STEP = 4;
/** The arm directions (unit x, z) and the room at the end of each. */
const ARMS = [[0, -1, "books"], [1, 0, "store"], [-1, 0, "control"], [0, 1, "gallery"]];

/**
 * Pure function. Where the station's rooms are: the middle of each room (x, z) and its kind.
 * @example rooms()[0] // {x: 0, z: -43, kind: "books", dx: 0, dz: -1}
 */
export function rooms() {
  const d = BAY_HALF + RING + ARM + ROOM_HALF;
  return ARMS.map(([dx, dz, kind]) => ({x: dx * d, z: dz * d, kind, dx, dz}));
}

/**
 * Pure function. The station's spawn (feet) for someone who comes by book: in the book room, facing its lecterns.
 * @example stationSpawn() // [0.5, 33, -41.5]
 */
export function stationSpawn() {
  const r = rooms()[0];
  return [r.x + 0.5, DECK_Y + 1, r.z + 1.5];
}
