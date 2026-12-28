/**
 * Test cubes. A cube is a one-block assembly (so it draws, collides and carries a rider like any mover) that the runtime moves by hand:
 * it falls under gravity onto the ground below it, or follows the visitor's hand while carried. A carried cube takes no part in collisions.
 */
import {ID, blocks} from "../blocks.js";
import {collisionBoxes} from "../blocks.js";
import {labCue} from "./cues.js";
import {GRAVITY, CARRY_DISTANCE, CUBE_CLEARANCE, CARRY_TILT} from "./constants.js";

/** Cells scanned down when looking for ground under a cube. A cube over a pit falls on to the pit floor or out of the world's reach. */
const SCAN_DEPTH = 48;
/** A cube sinks at most this far into a floor before it rests on it (blocks). */
const SINK = 0.3;
/** A landing slower than LAND_QUIET (blocks per second) is a settle, not a sound; one at LAND_HARD or faster is as loud as a landing gets. */
const LAND_QUIET = 3, LAND_HARD = 20;
/** Shortest carry distance: a cube never comes closer to the eye than this. */
const MIN_CARRY = 0.9;

/**
 * Query. Height of the ground under a point: the top of the first solid block at or below `y` (plus a little sink), or null when the column is not loaded.
 *
 * @param {object} world - World (getBlock)
 * @param {number} x @param {number} y @param {number} z - world position; y is the height of the cube's bottom
 * @returns {number|null} world y of the ground top, `-Infinity` when nothing solid lies in reach
 */
export function groundUnder(world, x, y, z) {
  const fx = (x - Math.floor(x)) * 16, fz = (z - Math.floor(z)) * 16;
  for (let cy = Math.floor(y + SINK); cy > y - SCAN_DEPTH; cy--) {
    const id = world.getBlock(Math.floor(x), cy, Math.floor(z));
    if (id < 0) return null;
    const boxes = id > 0 && blocks[id].solid ? collisionBoxes(id) : null;
    if (!boxes) continue;
    const top = Math.max(...boxes.filter(b => fx >= b[0] && fx <= b[3] && fz >= b[2] && fz <= b[5]).map(b => b[4] / 16), -1);
    if (top >= 0 && cy + top <= y + SINK) return cy + top;
  }
  return -Infinity;
}

/**
 * Pure function. The point a carried cube hangs at: `eye` plus the look direction (its tilt limited to CARRY_TILT) times `dist`, a little below the eye.
 *
 * @param {number[]} eye - [x, y, z]
 * @param {number} yaw - radians, 0 looks toward -z
 * @param {number} pitch - radians, positive up
 * @param {number} dist - blocks in front of the eye
 * @returns {number[]} [x, y, z] centre of the cube
 *
 * @example carryPoint([0, 1.6, 0], 0, 0, 2).map(v => +v.toFixed(2)) // [0, 1.3, -2]
 */
export function carryPoint(eye, yaw, pitch, dist) {
  const p = Math.max(-CARRY_TILT, Math.min(CARRY_TILT, pitch));
  return [eye[0] - Math.sin(yaw) * Math.cos(p) * dist, eye[1] + Math.sin(p) * dist - 0.3, eye[2] - Math.cos(yaw) * Math.cos(p) * dist];
}

export class Cube {
  /**
   * @param {object} game
   * @param {{chamber: number, spawn: number[]}} spec - the hatch record of the plan: `spawn` is the cell the cube appears in
   */
  constructor(game, spec) {
    this.g = game;
    this.spec = spec;
    const [x, y, z] = spec.spawn;
    this.asm = game.assemblies.createAssembly([[x, y, z, ID.lab_cube]], [x, y, z], {kind: "labcube", name: "Test Cube"});
    this.asm.owner = "testlab"; // an assembly with an owner is not saved: the plan makes the cube again
    this.pos = [x, y, z]; // lower corner
    this.vy = 0;
    this.carried = false;
    this.resting = false;
  }

  /** Query. Centre of the cube. */
  get centre() { return [this.pos[0] + 0.5, this.pos[1] + 0.5, this.pos[2] + 0.5]; }

  /** Command. Puts the cube back under its hatch, at rest in the air there (it falls on the next update). */
  respawn() {
    this.drop();
    labCue(this.g, "cube_return", this.centre);
    this.pos = [...this.spec.spawn]; this.vy = 0; this.resting = false;
    this.asm.setPose(this.pos);
  }

  /** Command. One step of falling. A resting cube stays put until the ground goes away. */
  update(dt) {
    if (this.carried) return;
    const world = this.g.world, c = this.centre, ground = groundUnder(world, c[0], this.pos[1], c[2]);
    if (ground === null) return; // the column is not loaded yet
    if (this.resting && ground >= this.pos[1] - 1e-3 && ground <= this.pos[1] + 1e-3) return;
    this.vy -= GRAVITY * dt;
    const next = this.pos[1] + this.vy * dt;
    if (next <= ground) {
      const speed = -this.vy;
      this.pos[1] = ground; this.vy = 0; this.resting = true;
      if (speed > LAND_QUIET) labCue(this.g, "cube_land", this.centre, {strength: Math.min(1, speed / LAND_HARD)});
    } else { this.pos[1] = next; this.resting = false; }
    this.asm.setPose(this.pos);
  }

  /**
   * Command. Takes the cube into the visitor's hands: it leaves the collision set and follows `carry`.
   * @returns {void}
   */
  grab() {
    this.carried = true; this.vy = 0; this.resting = false;
    this.g.assemblies.movers.delete(this.asm);
  }

  /** Command. Lets go of a carried cube: it falls from where it hangs and is solid again. */
  drop() {
    if (!this.carried) return;
    this.carried = false;
    this.g.assemblies.movers.add(this.asm);
  }

  /** Command. Moves a carried cube to the hand point of the player, kept clear of walls by a ray. */
  carry() {
    const p = this.g.player, eye = p.eye;
    let dist = CARRY_DISTANCE;
    const aim = carryPoint(eye, p.yaw, p.pitch, 1), dir = [aim[0] - eye[0], aim[1] + 0.3 - eye[1], aim[2] - eye[2]], len = Math.hypot(...dir);
    const unit = dir.map(v => v / len), hit = this.g.world.raycast(eye, unit, dist + CUBE_CLEARANCE);
    if (hit) dist = Math.max(MIN_CARRY, hit.t - CUBE_CLEARANCE);
    const c = carryPoint(eye, p.yaw, p.pitch, dist);
    this.pos = [c[0] - 0.5, c[1] - 0.5, c[2] - 0.5];
    this.asm.setPose(this.pos);
  }

  /** Command. Removes the cube from the world. */
  dispose() { this.drop(); this.g.assemblies.remove(this.asm); }
}

/**
 * Pure function. The distance along a ray at which it enters a box (slab test), or null.
 *
 * @param {number[]} o - ray origin
 * @param {number[]} d - ray direction (unit)
 * @param {number[]} lo - box lower corner
 * @param {number[]} hi - box upper corner
 * @returns {number|null}
 *
 * @example rayBox([0, 0.5, -5], [0, 0, 1], [-0.5, 0, -0.5], [0.5, 1, 0.5]) // 4.5
 * @example rayBox([0, 3, -5], [0, 0, 1], [-0.5, 0, -0.5], [0.5, 1, 0.5]) // null
 */
export function rayBox(o, d, lo, hi) {
  let near = -Infinity, far = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return null; continue; }
    const a = (lo[i] - o[i]) / d[i], b = (hi[i] - o[i]) / d[i];
    near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
  }
  return near <= far && far >= 0 ? Math.max(near, 0) : null;
}
