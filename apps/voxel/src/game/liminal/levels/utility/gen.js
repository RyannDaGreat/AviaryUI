/**
 * Column generator of the Utility Halls: the parking decks everywhere (decks.js), the designed places drawn over them where a column touches
 * them (the arrival corridor, the pipe well with its lift bay, the pipe tunnels and the electrical station). One column at a time, a pure function of (seed, column).
 */
import {makeColumn} from "../../../ages/kit.js";
import {COLUMN_H, FLOORS, ARRIVAL, ARRIVAL_STOREY, WELL_AREA, LIFT_BAY, SUMP, TUNNELS, STATION} from "./terrain.js";
import {deckIds, drawDecks} from "./decks.js";
import {drawArrival, portalCells} from "./arrival.js";
import {drawWell} from "./well.js";
import {drawTunnels} from "./tunnels.js";
import {drawStation} from "./station.js";
import {STACKS_DOOR_TO} from "./spots.js";

/** Pure function. A rectangle {x0, z0, x1, z1} as the argument list of the column's `hits`. @example rectArgs({x0: 1, z0: 2, x1: 3, z1: 4}) // [1, 2, 3, 4] */
const rectArgs = r => [r.x0, r.z0, r.x1, r.z1];

/** The cells of the freight lift's doors (a portal while its level exists): x range, the z of the back wall, and the two rows above the landing. */
export const LIFT_DOOR = {x0: -1, x1: 1, z: LIFT_BAY.z1 + 1, y0: SUMP.landing + 1, y1: SUMP.landing + 2};

/**
 * Query. The Utility Halls generator for a seed.
 *
 * @param {number} seed - integer seed
 * @returns {{column: Function, surfaceY: Function, portalAt: Function, seed: number}}
 */
export function utilityGenerator(seed) {
  const ids = deckIds();
  const door = portalCells();
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz, COLUMN_H);
      drawDecks(c, seed, ids);
      if (c.hits(...rectArgs(ARRIVAL))) drawArrival(c, ids);
      if (c.hits(...rectArgs(WELL_AREA))) drawWell(c, seed, STACKS_DOOR_TO !== null);
      if (c.hits(...rectArgs(TUNNELS))) drawTunnels(c, seed);
      if (c.hits(...rectArgs(STATION))) drawStation(c, seed);
      return c.finish();
    },
    surfaceY: () => FLOORS[ARRIVAL_STOREY] + 1,
    /** Query. Where a portal block leads: the heavy door of the arrival corridor goes back to the chasm, the freight lift's doors (when its level exists) to the Stacks. */
    portalAt(x, y, z) {
      if (x === door.x && z >= door.z0 && z <= door.z1) return {to: "chasm", text: "The door opens on wind and a long way down. You are back in the doorway of the great wall."};
      const L = LIFT_DOOR;
      if (STACKS_DOOR_TO && z === L.z && x >= L.x0 && x <= L.x1 && y >= L.y0 && y <= L.y1) return {to: STACKS_DOOR_TO, text: "The lift doors slide open."};
      return null;
    },
    seed,
  };
}
