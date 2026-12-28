/**
 * The mine cage: a cart rolls through a gate onto the cage rail of an elevator cab (elevator/, rails/pieces.js `cage_rail_*`), the rider presses W (up) or S (down), the cab carries
 * the cart to another landing and the cart rolls out through the gate there. A cart is a point on a track with no collision of its own, so while the cab moves (it is lifted out of the
 * world into an assembly, and its rail blocks go with it) the cart is carried: its height follows the cab and it takes no physics step. When the cab lands, the cart is put back onto the
 * cage rail of the new landing.
 *
 * Used by rails/runtime.js (`Rails.update`).
 */
import {blocks} from "../blocks.js";
import {collectCab} from "../elevator/logic.js";
import {DX, DZ} from "./pieces.js";

/** Seconds a cart waits in the cage at a landing before it rolls out the way it came (W or S held off: the rider chose to leave), seconds between two calls to a cab from a closed gate, and the speed (blocks per second) under which a cart at a gate counts as waiting. */
const SHAFT_REACH = 2; // the cab's rail column is at most this many cells from the cage rail cell it carries (a 2 x 3 cab plus its rail)
export const CAGE = {dwell: 3, callGap: 3};

/** Pure function. Whether a block id is a closed cage gate. @example isGate(-1) // false */
export const isGate = id => id > 0 && !!blocks[id].gateAxis && !blocks[id].rail;

/**
 * Query. The moving cab whose footprint holds the column (x, z).
 *
 * @param {object} lifts - the Elevators runtime @param {number} x @param {number} z
 * @returns {object|undefined} the elevator assembly
 */
export function liftingAt(lifts, x, z) {
  for (const s of lifts.sessions.values()) if (s.stage === "moving" && s.asm.state.cols.some(c => c[0] === x && c[1] === z)) return s.asm;
  return undefined;
}

/**
 * Query. The closed cage gate a cart faces: the gate block in the cell its heading points at from the cell it stands in, or null.
 *
 * @param {(x: number, y: number, z: number) => number} get @param {object} cart
 * @returns {{x: number, y: number, z: number}|null}
 */
export function gateAhead(get, cart) {
  const cell = cart.track.flags.cell;
  if (!cell) return null;
  const h = cart.heading();
  for (let k = 0; k < 4; k++) {
    if (DX[k] * h[0] + DZ[k] * h[2] < 0.5) continue;
    const x = cell[0] + DX[k], z = cell[2] + DZ[k];
    if (isGate(get(x, cell[1], z))) return {x, y: cell[1], z};
  }
  return null;
}

/**
 * Query. True while the cab beside cell (x, z) is called but not moving yet (its doors are clearing or closing).
 *
 * @param {object} lifts - the Elevators runtime @param {number} x @param {number} z
 * @returns {boolean}
 */
function tripPending(lifts, x, z) {
  for (const s of lifts.sessions.values()) if ((s.stage === "clear" || s.stage === "closing") && Math.abs(s.shaft.x - x) <= SHAFT_REACH && Math.abs(s.shaft.z - z) <= SHAFT_REACH) return true;
  return false;
}

/** Command. Puts the cart back on the cage rail of the landing the cab came to; the cart then waits CAGE.dwell seconds before it rolls out. Derails the cart when the rail is not there. */
function land(rails, r) {
  const cart = r.cart, c = r.carried, [x, y, z] = c.cell, to = y + (c.asm.pos[1] - c.from0), cell = rails.net.pieceAt(x, to, z);
  r.carried = null; cart.lift = 0;
  if (cell?.piece.kind !== "cage") { cart.derail("the cage rail is gone"); return; }
  const track = rails.net.cellTrack(cell, c.a, c.b);
  cart.track = track; cart.s = c.s; cart.v = 0;
  cart.station = {zone: track.zones[0], track, hold: CAGE.dwell, dir: c.dir};
  cart.refresh();
}

/**
 * Command. The cage's part of a rider's frame, before the cart's own step. Returns true while the cart is carried by a moving cab (the caller skips the physics step).
 * A cart held on a cage rail: W asks the cab for the next landing up, S for the next down. A cart at a closed gate calls the cab.
 *
 * @param {object} rails - the Rails runtime @param {{cart: object}} r - the ride @param {object} input @param {number} dt
 */
export function cageStep(rails, r, input, dt) {
  const cart = r.cart, lifts = rails.g.elevators, get = (x, y, z) => rails.g.world.getBlock(x, y, z);
  if (!lifts) return false;
  if (r.carried) {
    if (!r.carried.asm.dead) { cart.lift = r.carried.asm.pos[1] - r.carried.from0; cart.refresh(); return true; }
    land(rails, r);
    return false;
  }
  r.callT = (r.callT ?? 0) - dt;
  const st = cart.station;
  if (!st?.zone.cage) {
    const gate = gateAhead(get, cart);
    if (gate && r.callT <= 0) { r.callT = CAGE.callGap; lifts.call(gate); }
    return false;
  }
  const [x, y, z] = cart.track.flags.cell, asm = liftingAt(lifts, x, z);
  if (tripPending(lifts, x, z)) st.hold = Math.max(st.hold, CAGE.dwell); // the doors are still closing: the cart waits for the trip, not for the dwell
  if (asm) { r.carried = {asm, from0: asm.state.from0, cell: [x, y, z], a: cart.track.flags.a, b: cart.track.flags.b, s: cart.s, dir: st.dir}; return true; }
  const half = input.wasPressed("forward") ? 1 : input.wasPressed("back") ? -1 : 0;
  if (half) lifts.pressInCab(collectCab(get, x, y, z), half, false);
  return false;
}
