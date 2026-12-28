/**
 * Where a player stands on arriving in the Maintenance Chasm, by the way they came: plain data (no block or generator imports), so the Age row
 * (levels/ages.js) can use it. Feet position and yaw (0 looks toward -z).
 */
import {PLATEAU as P} from "./terrain.js";

/** From a fall out of the Yellow Rooms: the household room under the gallery's stair room, facing the long stair. */
export const HOUSE_SPOT = {x: 14.5, y: P - 12 + 1, z: -20.5, yaw: Math.PI / 2};
/** From the Yellow Rooms' fire stairs: in front of the hall's fire door, facing down the hall. */
export const FIRE_SPOT = {x: 0.5, y: P + 1, z: -50.5, yaw: Math.PI};
/** A visit from nowhere (the demo, the Places row): the hall's south end, looking at the far wall. */
export const TERRACE_SPOT = {x: 0.5, y: P + 1, z: 50.5, yaw: Math.PI};

/** The level the slab's door leads to, by id. Null while that level does not exist: the corridor then ends in a plain wall (gen.js portalWall). */
export const SLAB_DOOR_TO = "utility";
