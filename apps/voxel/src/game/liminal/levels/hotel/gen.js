/**
 * Column generator of the Terror Hotel: the boiler rooms, the ballroom and the lobby, the four corridor wings (the pool deck is one of them),
 * and the atrium last (its shell wall stands where the others meet it). One column at a time, a pure function of (seed, column); each area
 * draws only the part inside the column, and the atrium repeats by storey, so a column costs a few boxes per storey.
 */
import {makeColumn} from "../../../ages/kit.js";
import {COLUMN_H, HOTEL_RECT, LOBBY_Y, WINGS, BOILER} from "./plan.js";
import {drawBoiler, SERVICE_DOOR} from "./boiler.js";
import {drawBallroom} from "./ballroom.js";
import {drawLobby, CAR} from "./lobby.js";
import {drawWing} from "./wing.js";
import {drawAtrium} from "./atrium.js";
import {STACKS_DOOR_TO} from "./spots.js";

/** Pure function. Where a portal block of the hotel leads: the elevator car's back wall (the Yellow Rooms), the boiler rooms' service door (the Stacks, when it exists). @example portalAt(-31, 49, 36).to // "yellowrooms" @example portalAt(0, 30, 0) // null */
export function portalAt(x, y, z) {
  if (x < CAR.x[0] && x >= CAR.x[0] - 2 && z >= CAR.z[0] && z <= CAR.z[1]) return {to: "yellowrooms", text: "The doors close. The car drops for a long time and opens on damp carpet and a low yellow ceiling."};
  if (STACKS_DOOR_TO && z > BOILER.rect[3] && x >= SERVICE_DOOR.x[0] && x <= SERVICE_DOOR.x[1]) return {to: STACKS_DOOR_TO, text: "The service door opens on a stair that goes down between shelves."};
  return null;
}

/**
 * Query. The hotel generator for a seed.
 *
 * @param {number} seed - integer seed
 * @returns {{column: Function, surfaceY: Function, portalAt: Function, terrain: object, seed: number}}
 */
export function hotelGenerator(seed) {
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz, COLUMN_H);
      if (!c.hits(...HOTEL_RECT)) return c.finish();
      drawBoiler(c);
      drawBallroom(c, seed);
      drawLobby(c);
      for (const side of Object.keys(WINGS)) drawWing(c, seed, side);
      drawAtrium(c, seed);
      return c.finish();
    },
    surfaceY: () => LOBBY_Y,
    portalAt,
    terrain: {seed},
    seed,
  };
}
