/**
 * Where a player stands on arriving in the Utility Halls, by the way they came: plain data (no block or generator imports), so the Age row
 * (levels/ages.js) can use it. Feet position and yaw (0 looks toward -z, a quarter turn to the right is negative: -PI / 2 looks toward +x).
 */
import {FLOORS, ARRIVAL, ARRIVAL_STOREY, SUMP, LIFT_BAY} from "./terrain.js";

/** Standing height (feet) on the floor of the arrival storey. */
export const ARRIVAL_Y = FLOORS[ARRIVAL_STOREY] + 1;
/** From the Maintenance Chasm's slab door: in the concrete corridor, a few blocks in front of the heavy door, facing along the corridor to the deck. */
export const ARRIVAL_SPOT = {x: ARRIVAL.x0 + 3.5, y: ARRIVAL_Y, z: 0.5, yaw: -Math.PI / 2};
/** From the Stacks: in the freight lift's bay at the bottom of the pipe well, facing the door to the landing (toward -z). */
export const STACKS_SPOT = {x: 0.5, y: SUMP.landing + 1, z: LIFT_BAY.z1 - 1.5, yaw: 0};

/** The level the freight lift's door leads to, by id. Null while that level does not exist: the lift then ends in a plain wall (gen.js). */
export const STACKS_DOOR_TO = "stacks";
