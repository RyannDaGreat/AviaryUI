/**
 * Moving block assemblies: the public API.
 *
 *   const asm = game.assemblies.createAssembly(blocks, origin);   // blocks as [x, y, z, id] world cells; origin = pivot cell
 *   asm.setMotion({vel: [0, 2, 0], angVel: [0, 0.3, 0]});         // blocks per second, radians per second (world frame)
 *   asm.setPose(pos, quat);                                       // jump to a pose
 *   asm.setBlock(lx, ly, lz, id);                                 // edit in local space
 *   asm.disassemble(game.world);                                  // put the blocks back into the static world
 *   game.assemblies.liftFromWorld(box) / liftConnected(seed)      // lift blocks out of the world into an assembly
 * See agents/.scratchpad/voxel2/changes2.md ("assemblies") for how to build contraptions on it.
 */
import {Assemblies as BaseAssemblies} from "./manager.js";
import {restoreAirship} from "./airship.js";
import {BOAT_KIND, restoreBoat} from "./boat.js";
import {BALLOON_KIND, restoreBalloon} from "./balloon.js";
import {SUBMARINE_KIND, restoreSubmarine} from "./submarine.js";
import {restoreShip} from "../space/ship.js";
import {restorePlane, PLANE_KIND} from "../fleet/plane.js";
import {restoreWarship} from "../fleet/ship.js";

export {Assembly, gridFromBlocks} from "./assembly.js";
export {VoxelGrid} from "./grid.js";
export {Mover} from "./mover.js";
export {collectConnected} from "./collect.js";

/** The per-world manager with every built-in kind of assembly registered for loading. */
export class Assemblies extends BaseAssemblies {
  /** @param {object} game */
  constructor(game) {
    super(game);
    this.registerKind("airship", restoreAirship);
    this.registerKind(BOAT_KIND, restoreBoat); // boat.js: hulls built of blocks that float
    this.registerKind(BALLOON_KIND, restoreBalloon); // balloon.js: the hot-air balloon
    this.registerKind(SUBMARINE_KIND, restoreSubmarine); // submarine.js: the submarine
    this.registerKind("warship", restoreWarship); // fleet/ship.js: gunboats, destroyers, landing craft
    this.registerKind("spaceship", restoreShip); // space/ship.js: spaceships of every type
    this.registerKind(PLANE_KIND, restorePlane); // fleet/plane.js: planes (the carrier's own are not saved: they have an owner)
  }
}
