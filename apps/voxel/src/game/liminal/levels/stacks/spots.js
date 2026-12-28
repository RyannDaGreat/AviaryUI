/**
 * Where a player stands on arriving in the Stacks, by the way they came, and what the portal closets of the origin junction lead to: plain
 * data (no block or generator imports), so the Age row (levels/ages.js) can use it. Feet position and yaw (0 looks toward -z; pi/2 faces west).
 */
import {STOREY, STOREYS} from "./terrain.js";

/** The levels the closets lead to, by id. Null while that level does not exist: the closet is then a plain, empty one. The roof closet is the way back down the ladder to the Yellow Rooms. */
export const UTILITY_DOOR_TO = "utility", HOTEL_DOOR_TO = "hotel", ROOF_DOOR_TO = "yellowrooms";
/** The storeys of the closets that lead to the utility halls and to the hotel (the roof's is the last storey). */
export const NOOK_STOREYS = {utility: 10, hotel: 30};

/** Pure function. The spot on a storey next to the origin junction's stair tower, in the street, facing the tower. @example spotOnStorey(0).y // 1 */
export const spotOnStorey = k => ({x: 3.5, y: k * STOREY + 1, z: 0.5, yaw: Math.PI / 2});

/** From the ladder in the Yellow Rooms: out on the roof, the top storey. */
export const ROOF_SPOT = spotOnStorey(STOREYS - 1);
/** From the utility halls and from the hotel: out of their closet doors, on their storeys. */
export const UTILITY_SPOT = spotOnStorey(NOOK_STOREYS.utility), HOTEL_SPOT = spotOnStorey(NOOK_STOREYS.hotel);
/** A visit from nowhere (the demo, the Places row): the bottom storey's street, by the water. */
export const BOTTOM_SPOT = spotOnStorey(0);
