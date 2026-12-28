/**
 * The ghost ship: what a spectator flies. A spectator has no ship, but it passes between air and space, crosses the belt and comes down onto other worlds
 * by the same code as a ship (space/index.js: toSpace, stepShip, land, travel), so it gets the same kind of craft with nothing in it: an Assembly of kind
 * "ghost" with no blocks, that is never added to the assembly manager (no meshes, no collision, never saved, no yard or hint counts it) and a
 * ShipController that flies nothing. In the air the ghost follows the player's body, which the spectator's own free flight moves (spectator.js); in space it is the
 * belt state `space` that moves, as for a ship, and the Space runtime drives it with `freeStep` (flight.js).
 */
import {Assembly} from "../assembly/assembly.js";
import {VoxelGrid} from "../assembly/grid.js";
import {quatFromYaw} from "../assembly/math.js";
import {ShipController} from "./ship.js";

/** The ghost's craft type id (ship.js SHIP_TYPES has no row for it: nothing reads a type of a ghost). */
export const GHOST_TYPE = "ghost";

export class GhostController extends ShipController {
  /** @param {object} [state] - saved state (toJSON) */
  constructor(state = {}) {
    super({...state, type: GHOST_TYPE});
    this.hint = ""; this.landed = false; // a ghost is never on the ground (the panel would say "Landed")
  }

  /** Command. Reads the keys of a spectator in space: forward and back, right and left (side, right positive), up and down, and Sprint (warp). */
  drive(dt, input) {
    void dt;
    const down = a => input.isDown(a) || input.isDown(a, "Alt") ? 1 : 0; // Alt holds the aim; the keys still fly (space/index.js steer)
    this.keys = {fwd: down("forward") - down("back"), turn: 0, side: down("right") - down("left"), climb: down("jump") - down("sneak"), boost: down("sprint")};
  }

  /** Command. The ghost makes no sound, no exhaust and no flight of its own: in the air the player's body moves it, in space the Space runtime does. */
  update(dt, asm) {
    void dt;
    this.thrust = 0;
    if (this.mode === "space") asm.vel = [0, 0, 0];
  }
}

/**
 * Command (allocates). A ghost craft at a place, facing a yaw.
 *
 * @param {{x: number, y: number, z: number, yaw?: number, state?: object}} o - world position (the spectator's body), heading, saved controller state
 * @returns {Assembly} kind "ghost", `ghost` true, with a GhostController
 */
export function buildGhost({x, y, z, yaw = 0, state}) {
  const controller = new GhostController({yaw, ...state});
  const asm = new Assembly({grid: new VoxelGrid(VoxelGrid.yOffsetFor(0)), pos: [x, y, z], quat: quatFromYaw(controller.yaw), kind: "ghost", name: "Ghost"});
  asm.controller = controller; asm.ghost = true;
  return asm;
}
