/**
 * The visiting ship as a real thing: while it stands on a pad (parked and with its engines warming) it is an Assembly of blocks (the same shuttle
 * as the player's, buildShip), so it is solid, you can walk up its steps through the door and sit at the console. In descent and ascent it is
 * only drawn (space/show.js), because nothing can stand on a ship that flies a hundred blocks up.
 *
 * A visiting assembly has `owner = "visitor"`: the save skips it (it comes back with the yard's cycle) and the chart skips it. When the player
 * takes the helm it stops being a visitor (`release`): it is the player's ship from then on and is saved like one.
 */
import {buildShip} from "../ship.js";
import {restingY} from "../yard.js";

/** The owner tag of a visiting ship (assembly/manager.js leaves owned assemblies out of the save). */
export const VISITOR = "visitor";
/**
 * Boxes round the ship (ship-local blocks) where the ship will not lift off while the player stands: the cabin with its roof and steps, and the
 * ground behind the engines, where the exhaust goes. [x0, x1, y0, y1, z0, z1].
 */
const CABIN_BOX = [-7, 5.5, -0.5, 8, -10.5, 9.5], EXHAUST_BOX = [-5, 6, -0.5, 6, 9.5, 20];
/** A player this close to a pad's middle (blocks, horizontal) keeps a landing ship hovering instead of coming down on them. */
export const LANDING_CLEAR = 15;
/** A ship of another kind of ownership this close to the pad's middle (blocks) counts as parked on it. */
const PARKED_RADIUS = 14;

/**
 * Command. Builds the visiting ship as an assembly standing on a pad and adds it to the game.
 *
 * @param {object} g - the game (assemblies)
 * @param {{x: number, y: number, z: number}} pad - the pad's middle and floor height (the ship stands on the block above)
 * @param {number} heading - yaw (radians, 0 faces north)
 * @returns {object} the assembly
 */
export function buildVisitor(g, pad, heading) {
  const asm = g.assemblies.add(buildShip({x: pad.x, y: restingY(pad.y), z: pad.z, yaw: heading}));
  asm.owner = VISITOR; asm.visitor = true;
  return asm;
}

/**
 * Query. Whether a point (world) is in a box of the ship's local frame.
 *
 * @param {object} asm - assembly (toLocal)
 * @param {number[]} p - world point [x, y, z]
 * @param {number[]} box - [x0, x1, y0, y1, z0, z1]
 * @returns {boolean}
 */
export function inBox(asm, p, box) {
  const [x, y, z] = asm.toLocal(p);
  return x >= box[0] && x <= box[1] && y >= box[2] && y <= box[3] && z >= box[4] && z <= box[5];
}

/**
 * Query. Whether the player stands where a lifting ship would hurt or carry them: in or on the hull, or in the exhaust behind it.
 *
 * @param {object} asm @param {{x: number, y: number, z: number}} body - the player's body
 * @returns {boolean}
 */
export const playerInZone = (asm, body) => {
  const p = [body.x, body.y + 0.1, body.z];
  return inBox(asm, p, CABIN_BOX) || inBox(asm, p, EXHAUST_BOX);
};

/**
 * Query. Whether a ship that is not a visitor stands on a pad (the player parked theirs there): a visiting ship does not come down on it.
 *
 * @param {object} g - the game (assemblies) @param {{x: number, z: number}} pad
 * @returns {boolean}
 */
export const parkedOn = (g, pad) => g.assemblies.list.some(a => a.kind === "spaceship" && !a.visitor && !a.dead && standsOn(a, pad));

/**
 * Pure function. Whether a ship (its local origin) is within PARKED_RADIUS of a pad's middle, horizontally.
 * @example standsOn({pos: [10, 50, 20]}, {x: 12, z: 21}) // true
 * @example standsOn({pos: [10, 50, 20]}, {x: 40, z: 21}) // false
 */
export const standsOn = (asm, pad) => Math.hypot(asm.pos[0] - pad.x, asm.pos[2] - pad.z) < PARKED_RADIUS;

/** Query. Whether the player holds the helm of the assembly. @param {object} g @param {object} asm */
export const flownByPlayer = (g, asm) => g.assemblies.helm === asm;

/**
 * Command. Makes the ship the player's: no longer a visitor (the save keeps it, the chart lists it).
 * @param {object} asm
 */
export function release(asm) { asm.owner = undefined; asm.visitor = false; asm.onSeat = null; } // no more fares on its passenger seat (crew/ride.js)

/**
 * Where the shuttle's door is, in ship-local blocks [x, z]: just inside the door, the sill (the door's own cell) and the foot of the steps. The
 * door is the two cells at z 1 and 2 of the left wall; the left wing hangs over the second, so the way in is the strip z 1..2 (middle 1.5).
 */
export const DOOR = {inside: [-2.5, 1.5], sill: [-4.5, 1.5], foot: [-7.5, 1.5]};
