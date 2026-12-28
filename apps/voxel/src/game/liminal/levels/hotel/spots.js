/**
 * Where a player stands on arriving in the Terror Hotel, and the other places worth a Places row: plain data with no block or generator
 * imports (the Age row, levels/ages.js, uses it). Feet position and yaw (0 looks toward -z; +x is yaw -PI / 2, +z is PI, -x is PI / 2).
 */
import {LOBBY_Y, K_MAX, floorY, SHELL, WING_D, BOILER} from "./plan.js";

/** The open elevator car in the lobby's west wall: stand just inside it, looking out at the lobby. */
export const ELEVATOR_SPOT = {x: -28.5, y: LOBBY_Y + 1, z: 37, yaw: -Math.PI / 2};
/** The lobby's south end, looking up the red runner to the atrium's arch. */
export const LOBBY_SPOT = {x: 0.5, y: LOBBY_Y + 1, z: 62.5, yaw: 0};
/** A balcony high in the atrium, on the north side of the ring, looking across the void. */
export const BALCONY_STOREY = 30;
export const BALCONY_SPOT = {x: 0.5, y: floorY(BALCONY_STOREY) + 1, z: -(SHELL - 2) + 0.5, yaw: Math.PI};
/** The ballroom floor, south of the table, looking north across the hall. */
export const BALLROOM_SPOT = {x: 53.5, y: LOBBY_Y + 1, z: 16.5, yaw: 0};
/** The pool deck's entrance, looking north down the length of the hall. */
export const POOL_SPOT = {x: 0.5, y: floorY(3) + 1, z: -(SHELL + 3) + 0.5, yaw: 0};
/** The boiler hall by the service door: where a player coming from the Stacks arrives, facing into the hall. */
export const BOILER_SPOT = {x: 0.5, y: BOILER.floor + 1, z: 62.5, yaw: 0};
/** The west corridor's far end on a high storey, facing the shaft's open doors. */
export const SHAFT_STOREY = 12;
export const SHAFT_SPOT = {x: -(SHELL + WING_D - 8) + 0.5, y: floorY(SHAFT_STOREY) + 1, z: 0.5, yaw: Math.PI / 2};
/** The top storey's balcony (for the highest view): the same ring, the last storey. */
export const TOP_SPOT = {x: 0.5, y: floorY(K_MAX) + 1, z: -(SHELL - 2) + 0.5, yaw: Math.PI};
/** The bank of elevators seen from across the lobby. */
export const BANK_SPOT = {x: -18.5, y: LOBBY_Y + 1, z: 40.5, yaw: Math.PI / 2};

/** The level the boiler rooms' service door leads to, by id. Null while that level does not exist: the door is then a plain steel wall (boiler.js). */
export const STACKS_DOOR_TO = "stacks";
