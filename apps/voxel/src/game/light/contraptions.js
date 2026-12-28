/**
 * Beam-driven moving contraptions: a thin adapter between the light engine and the moving block assemblies (`../assembly/`).
 * A "Contraption Drive" part sits on the kinetic network. While a shaft turns it, it lifts the blocks in its envelope into an assembly
 * and moves that assembly at a speed taken from the shaft (and the other way when the shaft turns backwards). When the drive is at rest
 * at its start for a moment, the assembly is put back into the static world, so a contraption that is not moving is just blocks.
 *
 *   facing UP        elevator: the 3x3x3 box above the drive rises while the shaft turns, up to the world ceiling
 *   facing N/E/S/W   drawbridge: the 3 wide strip of blocks in front of the drive, as long as the unbroken line of blocks there (bridgeLength), hinges up to 90 degrees
 *
 * To add a contraption, add a mode to `MODES` (envelope box, how `t` maps to a pose) and a facing for it in the part spec. Nothing here
 * builds assemblies: it uses `game.assemblies.liftFromWorld`, `asm.vel`, `asm.angVel`, `asm.disassemble` only.
 */
import {blocks} from "../blocks.js";
import {DIR_DX, DIR_DZ, UP} from "./constants.js";
import {SOURCE_SPEED} from "./kinetics.js";
import {IDENTITY_QUAT} from "../assembly/math.js";
import {MAX_Y} from "../constants.js";

/** Elevator: blocks risen at full shaft speed per second. It has no stroke of its own: it rises until its top layer reaches the last row under the world ceiling (MAX_Y), because blocks cannot be put above it. */
const ELEVATOR_RATE = 1;
/** Drawbridge: radians per second at full shaft speed (a quarter turn in 3 s) and the largest angle (vertical: past it the bridge would fold over onto the drive). It has no length limit. */
const BRIDGE_RATE = Math.PI / 6, BRIDGE_MAX = Math.PI / 2;
/** Half the width (blocks) of the elevator platform and of the bridge. */
const HALF_WIDTH = 1;
/** Layers of the elevator envelope above the drive. */
const ELEVATOR_HEIGHT = 3;
/** Seconds a contraption waits at its start, stopped, before it becomes plain blocks again. */
const REST_SECONDS = 1.5;
/** Assembly kind of every contraption this adapter makes. */
export const DRIVE_KIND = "drive";

/**
 * Pure function. The envelope of a drive: the world box whose blocks move, the cell that becomes the assembly origin, and the rotation axis (drawbridge).
 *
 * @param {{x: number, y: number, z: number, facing: number}} part
 * @param {number} [bridgeBlocks] - drawbridge only: its length in blocks (bridgeLength); the box matters only when blocks are lifted, so 0 is fine for the rest
 * @returns {{mode: string, box: object, origin: number[], axis?: number[], max: number}}
 *
 * @example envelope({x: 10, y: 0, z: 10, facing: UP}).box // {x0: 9, y0: 1, z0: 9, x1: 11, y1: 3, z1: 11}
 * @example envelope({x: 10, y: 1, z: 10, facing: 0}).axis // [1, 0, 0] (north bridge hinges about x)
 * @example envelope({x: 10, y: 1, z: 10, facing: 2}).origin // [11, 1, 10] (east bridge: hinge at the east face of the drive)
 */
export function envelope(part, bridgeBlocks = 0) {
  const {x, y, z, facing} = part;
  if (facing === UP) {
    const box = {x0: x - HALF_WIDTH, y0: y + 1, z0: z - HALF_WIDTH, x1: x + HALF_WIDTH, y1: y + ELEVATOR_HEIGHT, z1: z + HALF_WIDTH};
    return {mode: "elevator", box, origin: [box.x0, box.y0, box.z0], max: Math.max(0, MAX_Y - 1 - box.y1)};
  }
  const fx = DIR_DX[facing], fz = DIR_DZ[facing];
  const x1 = x + fx * bridgeBlocks, z1 = z + fz * bridgeBlocks;
  const cx = fx === 0 ? HALF_WIDTH : 0, cz = fz === 0 ? HALF_WIDTH : 0;
  const box = {
    x0: Math.min(x + fx, x1) - cx, x1: Math.max(x + fx, x1) + cx, y0: y, y1: y,
    z0: Math.min(z + fz, z1) - cz, z1: Math.max(z + fz, z1) + cz,
  };
  const origin = [fx > 0 ? x + 1 : x, y, fz > 0 ? z + 1 : z]; // the hinge is the drive's face toward the bridge
  return {mode: "drawbridge", box, origin, axis: hingeAxis(fx, fz), max: BRIDGE_MAX};
}

/**
 * Pure function. Axis a bridge hinges about so that its far end rises: facing x up.
 *
 * @example hingeAxis(1, 0) // [0, 0, 1] (an east bridge turns about +z: +x goes to +y)
 * @example hingeAxis(0, -1) // [1, 0, 0] (a north bridge turns about +x: -z goes to +y)
 */
export const hingeAxis = (fx, fz) => [0 - fz, 0, fx];

/** Pure function. Whether a block may ride a contraption: anything solid-ish that is not a light part or a liquid. @example rides(0) // false */
const rides = id => id > 0 && !blocks[id].part && !blocks[id].liquid;

/**
 * Query. How long a drawbridge is: the blocks in an unbroken line from the drive's face, along its facing, that may ride. A gap or an unloaded column ends it.
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world - getBlock gives -1 where nothing is loaded
 * @param {{x: number, y: number, z: number, facing: number}} part - the drive
 * @returns {number} blocks
 *
 * @example bridgeLength(world, {x: 10, y: 5, z: 10, facing: 2}) // 20 for a line of 20 planks east of the drive
 * @example bridgeLength(world, {x: 10, y: 5, z: 10, facing: 0}) // 0 when the cell north of the drive is empty
 */
export function bridgeLength(world, part) {
  const fx = DIR_DX[part.facing], fz = DIR_DZ[part.facing];
  let n = 0;
  while (rides(world.getBlock(part.x + fx * (n + 1), part.y, part.z + fz * (n + 1)))) n++;
  return n;
}

/** Command. Runs every drive of a light net each frame. One instance per Light. */
export class Contraptions {
  /** @param {import("./index.js").Light} light */
  constructor(light) { this.light = light; this.resting = new Map(); }

  /** Query. The assembly of a drive part, or undefined. */
  assemblyOf(part) { return this.light.g.assemblies?.list.find(a => a.kind === DRIVE_KIND && a.state.key === part.key); }

  /**
   * Command. One frame: sets the speed of each drive's assembly from its shaft, lifts blocks when a drive first turns, puts them back when it rests.
   * @param {number} dt - seconds
   */
  update(dt) {
    const asms = this.light.g.assemblies, net = this.light.net;
    if (!asms) return;
    for (const asm of [...asms.list]) { // a drive broken while its assembly lives: put the blocks back where they are
      if (asm.kind === DRIVE_KIND && net.parts.get(asm.state.key)?.kind !== "drive") asm.disassemble(this.light.g.world, {force: true});
    }
    for (const part of net.parts.values()) {
      if (part.kind !== "drive" || this.light.g.world.getBlock(part.x, part.y, part.z) < 0) continue;
      const speed = net.speedOf(part);
      let asm = this.assemblyOf(part);
      if (!asm) {
        if (!speed) continue;
        const length = part.facing === UP ? 0 : bridgeLength(this.light.g.world, part);  // read once, when the blocks are lifted
        if (part.facing !== UP && !length) continue;  // no bridge in front of the drive
        const lift = envelope(part, length);
        asm = asms.liftFromWorld(lift.box, {origin: lift.origin, take: rides, kind: DRIVE_KIND, name: lift.mode === "elevator" ? "Elevator" : "Drawbridge"});
        if (!asm) continue;
        asm.state = {key: part.key, mode: lift.mode, t: 0};
      }
      const env = envelope(part);
      this.drive(asm, env, speed, dt);
      this.rest(asm, part, speed, dt);
    }
  }

  /** Command. Sets the assembly's velocity for this frame from the shaft speed, stopping it at the ends of its travel. */
  drive(asm, env, speed, dt) {
    const rate = (speed / SOURCE_SPEED) * (env.mode === "elevator" ? ELEVATOR_RATE : BRIDGE_RATE);
    const t0 = asm.state.t, t1 = Math.min(env.max, Math.max(0, t0 + rate * dt));
    asm.state.t = t1;
    const actual = dt > 0 ? (t1 - t0) / dt : 0;
    if (env.mode === "elevator") asm.setMotion({vel: [0, actual, 0], angVel: [0, 0, 0]});
    else asm.setMotion({vel: [0, 0, 0], angVel: env.axis.map(a => a * actual)});
    if (t1 === 0 || t1 === env.max) { // snap exactly at the ends so nothing drifts
      const home = env.origin;
      if (env.mode === "elevator") asm.setPose([home[0], home[1] + t1, home[2]]);
      else if (t1 === 0) asm.setPose(home, IDENTITY_QUAT);
    }
  }

  /** Command. A stopped contraption at its start becomes plain blocks again after a moment. */
  rest(asm, part, speed, dt) {
    if (asm.state.t > 0 || speed) { this.resting.delete(part.key); return; }
    const waited = (this.resting.get(part.key) ?? 0) + dt;
    if (waited < REST_SECONDS) { this.resting.set(part.key, waited); return; }
    this.resting.delete(part.key);
    asm.disassemble(this.light.g.world, {force: true});
  }
}
