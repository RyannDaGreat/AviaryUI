/**
 * The hangar elevator: a platform in the carrier's bow deck that rides between the flight deck and the hangar (the shaft is part of the ship model, carrier.js).
 * Sit at its console (right click it) and W raises it, S lowers it. A parked plane standing on it rides along. The platform is owned by the fleet (not saved);
 * a deck that is near the player gets its platform made (runtime.js).
 */
import {Assembly} from "../assembly/assembly.js";
import {VoxelGrid} from "../assembly/grid.js";
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {SHIP, LIFT} from "./place.js";
import {PLANE_KIND} from "./plane.js";

/** Kind name of the platform assembly (not "lift": other kinds of that name run their own code). */
export const LIFT_KIND = "deck_lift";
/** How fast the platform rides (blocks per second), and how close to a plane's middle (blocks, along u and v) the platform's middle must be for the plane to ride on it. */
const LIFT_SPEED = 4, RIDE_U = LIFT.u1 - LIFT.u0 + 1, RIDE_V = 2 * LIFT.half + 1;

/**
 * Pure function. The platform's vertical speed: the wanted direction at LIFT_SPEED, cut so that it stops exactly at the top or the bottom.
 *
 * @param {number} y - platform height now @param {number} dir - 1 up, -1 down, 0 stay @param {number} dt - seconds
 * @param {number} bottom @param {number} top - the heights it travels between
 * @returns {number} blocks per second
 * @example liftVelocity(10, 1, 0.1, 2, 20) // 4
 * @example liftVelocity(10, -1, 0.1, 2, 20) // -4
 * @example liftVelocity(19.9, 1, 0.1, 2, 20) // 1 (arrives in this step: 0.1 block in 0.1 s)
 * @example liftVelocity(20, 1, 0.1, 2, 20) // 0
 */
export function liftVelocity(y, dir, dt, bottom, top) {
  return Math.max((bottom - y) / dt, Math.min((top - y) / dt, dir * LIFT_SPEED));
}

/**
 * Pure function. Whether a plane at (x, z) stands on a platform with its middle at (cx, cz).
 * @example onPlatform([5, 3], [4, 0]) // true
 * @example onPlatform([30, 3], [4, 0]) // false
 */
export const onPlatform = ([x, z], [cx, cz]) => Math.abs(x - cx) <= RIDE_U / 2 && Math.abs(z - cz) <= RIDE_V / 2;

/** The platform's heights (the plate's cell): flush with the deck at the top, flush with the hangar floor at the bottom. */
export const LIFT_TOP = SEA + SHIP.deckH, LIFT_BOTTOM = SEA + LIFT.bottomH;

/** The controller of the platform: W and S at the console move it; the planes on it ride along. */
export class LiftController {
  constructor() { this.keys = {dir: 0}; this.carry = []; this.hint = "Lift: W raises, S lowers, right click lets go"; }

  /** Command. Reads the keys. */
  drive(dt, input) { this.keys.dir = (input.isDown("forward") ? 1 : 0) - (input.isDown("back") ? 1 : 0); }

  /** Command. The rider let go: the platform stops. */
  release() { this.keys.dir = 0; }

  /** Command. One step: the platform's speed, and the planes that ride with it (taken up when it starts to move). */
  update(dt, asm) {
    const vy = liftVelocity(asm.pos[1], this.keys.dir, dt, LIFT_BOTTOM, LIFT_TOP);
    asm.vel = [0, vy, 0];
    if (!vy) { this.carry = []; return; }
    if (!this.carry.length) {
      const middle = [asm.pos[0] + RIDE_U / 2, asm.pos[2] + RIDE_V / 2];
      this.carry = asm.manager.list.filter(a => a.kind === PLANE_KIND && a.controller.landed && !a.controller.brain && onPlatform([a.pos[0], a.pos[2]], middle));
    }
    for (const plane of this.carry) if (!plane.dead) plane.setPose([plane.pos[0], plane.pos[1] + vy * dt, plane.pos[2]]);
  }
}

/** Query. The platform's blocks: dark plates with a yellow rim, and the console (a pilot seat and a screen) in the corner. */
function liftGrid() {
  const grid = new VoxelGrid(VoxelGrid.yOffsetFor(-1)), lu = LIFT.u1 - LIFT.u0, lv = 2 * LIFT.half;
  for (let x = 0; x <= lu; x++) for (let z = 0; z <= lv; z++) grid.set(x, 0, z, x === 0 || z === 0 || x === lu || z === lv ? ID.concrete_yellow : ID.hull_dark);
  grid.set(1, 1, 1, ID.pilot_seat); grid.set(2, 1, 1, ID.hull_console);
  return grid;
}

/**
 * Command. Builds the platform for a carrier at the deck's height (not added to the manager yet).
 * @param {{x: number, z: number}} anchorage @returns {Assembly}
 */
export function buildLift(anchorage) {
  const asm = new Assembly({grid: liftGrid(), pos: [anchorage.x + LIFT.u0, LIFT_TOP, anchorage.z - LIFT.half], kind: LIFT_KIND, name: "Hangar Elevator"});
  asm.controller = new LiftController();
  asm.owner = "fleet";
  return asm;
}
