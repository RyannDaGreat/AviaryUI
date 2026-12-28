/**
 * An elevator for a generated building, made of exactly the blocks a player builds one from (rails, car plates, a console, doors): nothing here is generator-only.
 * It writes into a structure frame (structures/kit.js `makeFrame`): local u runs across the building, v from the front (-v) to the back wall (+v).
 *
 * Layout, seen from above (the back wall of the building is at v = vBack + 1):
 *
 *        rail  car  car  car  rail      v = vBack       the cab: 3 wide, 2 deep, console in its back right corner
 *        rail  car  car  car  rail      v = vBack - 1
 *        pier door door door pier       v = vBack - 2   doors on the two rows above every landing; a call console stands in front
 */
import {ID} from "../blocks.js";
import {furnKey} from "../furniture/blockdefs.js";
import {doorKey} from "./pieces.js";

/** Cab width (blocks across u) and depth (blocks along v). The rails stand on both sides of it. */
export const CAB_WIDTH = 3, CAB_DEPTH = 2;
/** Cells from the middle of the cab to the rails and the wall piers beside the doors. */
export const SIDE = 2;
/** Rows of a landing door above its floor plate, and the row of the lamp over it (the lintel row). */
const DOOR_ROWS = 2, LAMP_ROW = 3;
/** Rows the rails and the walls go on above the roof plate (the roof landing is a floor like the others), and the row of the penthouse slab. */
const ABOVE_ROOF = 3, SLAB_ROW = 4;
/** Local facings (the front of a piece): 0 north (toward -v, the landing), 1 east (+u), 2 south, 3 west (-u). */
const NORTH = 0, EAST = 1, WEST = 3;
/** The styles a building gets, picked by where it stands (steel twice as often: most lifts are plain). See pieces.js STYLES. */
const STYLE_PICK = ["steel", "service", "steel", "glass", "brass"];
/** Multipliers that mix a building's position into a style pick. */
const HASH_X = 73856093, HASH_Z = 19349663;

/**
 * Pure function. The style of the lift of a building at world position (ox, oz): the same building always gets the same lift.
 *
 * @example styleAt(0, 0) // "steel"
 * @example STYLE_PICK.includes(styleAt(-120, 4096)) // true
 */
export const styleAt = (ox, oz) => STYLE_PICK[Math.abs(Math.imul(ox | 0, HASH_X) ^ Math.imul(oz | 0, HASH_Z)) % STYLE_PICK.length];

/**
 * Pure function. The local rectangle [u0, v0, u1, v1] a shaft takes: both rail columns, the front wall, the back wall.
 *
 * @param {number} cu - u of the middle of the cab
 * @param {number} vBack - v of the back row of the cab
 * @returns {number[]}
 *
 * @example shaftRect(0, 6) // [-2, 4, 2, 7]
 */
export const shaftRect = (cu, vBack) => [cu - SIDE, vBack - CAB_DEPTH, cu + SIDE, vBack + 1];

/**
 * Command. Draws the elevator of a building: rails and piers up the shaft, a car parked at the lowest landing with its doors open, shut doors, a lamp,
 * a call console at every other landing, a penthouse over the roof landing.
 *
 * @param {object} f - frame (structures/kit.js)
 * @param {object} s
 * @param {number} s.cu - u of the middle of the cab
 * @param {number} s.vBack - v of the back row of the cab (the building's back wall is at vBack + 1)
 * @param {number} s.L - y of the lowest landing's floor plate
 * @param {number} s.step - blocks between two landings
 * @param {number} s.count - landings above the lowest (the highest is the roof)
 * @param {number} s.pier - block id of the wall piers
 * @param {string} [s.style] - "steel", "service", "brass" or "glass" (pieces.js STYLES); by default picked from the building's position (`styleAt`)
 */
export function drawShaft(f, s) {
  const {cu, vBack, L, step, count, pier} = s, vFront = vBack - CAB_DEPTH, top = L + step * count, uL = cu - SIDE, uR = cu + SIDE, style = s.style ?? styleAt(f.ox, f.oz);
  if (!f.hitsLocal(...shaftRect(cu, vBack))) return;
  /** Query. The block of a piece with its front toward a local facing. */
  const piece = (key, local) => ID[furnKey(key, f.face(local))];
  f.fill(uL, L, vFront + 1, uL, top + ABOVE_ROOF, vBack, ID.elevator_rail); // the rails are the side walls of the shaft
  f.fill(uR, L, vFront + 1, uR, top + ABOVE_ROOF, vBack, ID.elevator_rail);
  f.fill(uL, L + 1, vFront, uR, top + ABOVE_ROOF, vFront, pier); // the front wall; the doors are cut into it
  f.fill(uL, top + ABOVE_ROOF, vBack + 1, uR, top + SLAB_ROW, vBack + 1, pier); // the back wall over the roof parapet
  f.fill(uL, top + SLAB_ROW, vFront, uR, top + SLAB_ROW, vBack, pier); // the penthouse slab
  f.fill(cu - 1, L + 1, vFront + 1, cu + 1, top + ABOVE_ROOF, vBack, 0); // the shaft inside
  f.fill(cu - 1, L - 1, vFront + 1, cu + 1, L - 1, vBack, ID.polished); // the pit under the lowest landing
  f.fill(cu - 1, L, vFront + 1, cu + 1, L, vBack, ID.elevator_car); // the car, parked at the lowest landing
  drawCabInside(f, {cu, vFront, vBack, L, style, piece});
  for (let k = 0; k <= count; k++) {
    const y = L + step * k, parked = k === 0;
    if (!parked) f.fill(cu - 1, y, vFront + 1, cu + 1, y, vBack, 0); // no floor where the car is not
    for (let row = 1; row <= DOOR_ROWS; row++) f.fill(cu - 1, y + row, vFront, cu + 1, y + row, vFront, ID[doorKey(style, parked ? "open" : "closed", row === DOOR_ROWS ? "top" : "bot", f.face(NORTH))]);
    f.set(cu, y + LAMP_ROW, vFront, piece(parked ? "elevator_lantern_lit" : "elevator_lantern_off", NORTH)); // the hall lantern: lit where the car stands
    f.set(uR, y + 1, vFront - 1, piece("elevator_call", NORTH)); // the call button, on the wall by the door
  }
}

/**
 * Command. The inside of the parked cab: wall panels (a low one with a handrail, a high one with a lit ceiling edge) on the west, east and back sides, a mirror on the back wall,
 * the car button panel in the back east corner, one lit ceiling cell over the open front. The pieces are the same blocks a player builds with.
 *
 * @param {object} f - frame
 * @param {{cu: number, vFront: number, vBack: number, L: number, style: string, piece: Function}} s
 */
function drawCabInside(f, {cu, vFront, vBack, L, style, piece}) {
  const wall = (kind, local) => piece(`elevator_wall_${style}_${kind}`, local), upperBack = style === "steel" ? piece("elevator_wall_mirror", NORTH) : wall("hi", NORTH);
  for (let v = vFront + 1; v <= vBack; v++) {
    f.set(cu - 1, L + 1, v, wall("lo", EAST)); f.set(cu - 1, L + 2, v, wall("hi", EAST));
    f.set(cu + 1, L + 1, v, v === vBack ? piece("elevator_cop", NORTH) : wall("lo", WEST)); f.set(cu + 1, L + 2, v, wall("hi", WEST));
  }
  f.set(cu, L + 1, vBack, wall("lo", NORTH)); f.set(cu, L + 2, vBack, upperBack);
  f.set(cu, L + 2, vFront + 1, ID.elevator_cab_light);
}
