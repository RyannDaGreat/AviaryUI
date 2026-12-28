/**
 * One boat in the world: its state (position, heading, velocity, stroke clock), the model, and the per-frame step that rows it, carries it with
 * the current, keeps it on the water surface and stops it at the shore. `rowing.js` has the physics (pure); this file puts it in the world.
 */
import {blocks, collisionBoxes} from "../blocks.js";
import {surfaceY} from "../waterline.js";
import {HULL, OarPair, stepBoat} from "./rowing.js";
import {currentAt} from "./current.js";
import {buildRowboat} from "./model.js";
import {seatWorld} from "./seat.js";

/** Probes of the hull's outline against the shore: [along (positive is toward the bow), across (positive is right)] as shares of the half length and half width. */
const PROBES = [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.6, -1], [-0.6, 1], [0.6, -1], [0.6, 1]];
/** A cell blocks a boat when it has a collision box taller than this (in blocks) in the band between the water surface and the top of the hull: a lily pad's sheet does not. */
const BLOCK_MIN_TOP = 0.25;
/** Height band above the water surface a shore block must reach into to stop the hull (blocks): from just above the surface to the top of the sides. */
const HULL_BAND = [0.08, 0.5];
/** Cells below the surface a probe needs water under it for (blocks): a hull in under a foot of water is beached. */
const DRAFT = 0.25;
/** Hitting something faster than this (blocks per second) makes a knock and costs speed; the share of speed a hit keeps (and bounces back). */
const KNOCK_SPEED = 1.5, BOUNCE_KEEP = 0.25;
/** The boat's height follows the water this fast (per second); the bob: amplitude in blocks, rate in radians per second; a rider presses the hull down this far. */
const FOLLOW_RATE = 14, BOB = 0.025, BOB_RATE = 1.7, RIDER_SINK = 0.05;
/** Pitch and roll follow the surface slope under the bow and stern, the two sides; the model tilts at this rate (per second). */
const TILT_RATE = 8;
/** How far from the middle (in blocks) the surface is sampled for pitch and roll. */
const TILT_SAMPLE = 0.8;
/** An empty boat is simulated only while the player is within this many blocks (the world around it is loaded there). */
export const SIM_RADIUS = 80;

/**
 * Query. Whether a hull at a position and heading is clear of the shore and over water (reads blocks through `rawAt`; needs no boat).
 *
 * @param {(x: number, y: number, z: number) => number} rawAt - block id, negative where the column is not loaded
 * @param {number} x @param {number} z - middle of the hull
 * @param {number} yaw - heading
 * @param {number} surface - water surface height at the middle
 * @returns {boolean}
 */
export function hullFree(rawAt, x, z, yaw, surface) {
  const c = Math.cos(yaw), s = Math.sin(yaw), hl = HULL.length / 2, hw = HULL.width / 2;
  // heading h = (-sin, -cos); right r = (cos, -sin) in x and z
  const idAt = (cx, cy, cz) => Math.max(0, rawAt(cx, cy, cz));
  return PROBES.every(([a, b]) => {
    const px = x + (-s) * a * hl + c * b * hw, pz = z + (-c) * a * hl + (-s) * b * hw, cx = Math.floor(px), cz = Math.floor(pz);
    for (let cy = Math.floor(surface + HULL_BAND[0]); cy <= Math.floor(surface + HULL_BAND[1]); cy++) {
      const id = rawAt(cx, cy, cz);
      if (id < 0) return false; // not loaded: a wall
      const boxes = collisionBoxes(id);
      if (boxes && boxes.some(box => cy + box[4] / 16 > surface + HULL_BAND[0] && box[4] / 16 > BLOCK_MIN_TOP && cy + box[1] / 16 < surface + HULL_BAND[1])) return false;
    }
    const under = surfaceY(idAt, px, pz, surface, 1);
    return under !== null && under > surface - DRAFT;
  });
}

export class Boat {
  /**
   * @param {{x: number, z: number, y?: number, yaw?: number, id?: string, key?: string}} spec - position of the middle, heading (0 faces -z), the id (saved) and the found-boat key
   */
  constructor(spec) {
    this.id = spec.id ?? `boat:${Math.round(spec.x)},${Math.round(spec.z)}`;
    this.key = spec.key ?? null;
    this.state = {x: spec.x, z: spec.z, yaw: spec.yaw ?? 0, vx: 0, vz: 0, omega: 0, phase: 0};
    this.y = spec.y ?? 0; this.pitch = 0; this.roll = 0;
    this.clock = Math.random() * 6.28; // the bob starts at a different point for each boat
    this.rider = false;
    this.oarPair = new OarPair(); // which oars take part in the stroke, how far each is in it (rowing.js)
    this.speed = 0; this.part = buildRowboat();
    this.part.group.position.set(this.state.x, this.y, this.state.z);
  }

  /** Query. The boat's pose: the water surface under its middle, heading, pitch and roll (seat.js takes it). */
  pose() { const st = this.state; return {x: st.x, y: this.y, z: st.z, yaw: st.yaw, pitch: this.pitch, roll: this.roll}; }

  /** Query. The world position of the seat surface under the rider: [x, y, z]. Computed from the pose (seat.js), so it is right before the model is first placed too. */
  seatPosition() { return seatWorld(this.pose()); }

  /**
   * Query. Whether the hull at a position and heading is clear of the shore and over water.
   *
   * @param {(x: number, y: number, z: number) => number} rawAt - block id, negative where the column is not loaded
   * @param {number} x @param {number} z - middle of the hull
   * @param {number} yaw - heading
   * @param {number} surface - water surface height at the middle
   * @returns {boolean}
   */
  hullFree(rawAt, x, z, yaw, surface) { return hullFree(rawAt, x, z, yaw, surface); }

  /**
   * Command. One step: rows (when `cmd` asks), carries with the current, moves, stops at the shore, follows the water, and tilts the model.
   *
   * @param {number} dt - seconds
   * @param {object} world - getBlock
   * @param {{forward: number, turn: number}} cmd
   * @returns {{caught: boolean, knock: number, afloat: boolean}} caught: the oars dipped this step; knock: speed (blocks per second) of a hit on the shore this step, else 0; afloat: water under the hull
   */
  step(dt, world, cmd) {
    const rawAt = (x, y, z) => world.getBlock(x, y, z);
    const idAt = (x, y, z) => Math.max(0, rawAt(x, y, z));
    const st = this.state;
    const surface = surfaceY(idAt, st.x, st.z, this.y, 2);
    if (surface === null) { this.speed = 0; return {caught: false, knock: 0, afloat: false}; } // no water under it (the column is gone): it stays
    const cell = [Math.floor(st.x), Math.floor(surface - 0.05), Math.floor(st.z)];
    const out = stepBoat(st, cmd, currentAt(idAt, ...cell), dt);
    const next = out.state;
    let knock = 0;
    const free = (x, z, yaw) => this.hullFree(rawAt, x, z, yaw, surface);
    if (!free(next.x, next.z, next.yaw)) {
      // slide along the shore: keep the move on one axis, else turn on the spot, else stay
      if (free(next.x, st.z, next.yaw)) { next.z = st.z; next.vz *= -BOUNCE_KEEP; knock = Math.abs(st.vz); }
      else if (free(st.x, next.z, next.yaw)) { next.x = st.x; next.vx *= -BOUNCE_KEEP; knock = Math.abs(st.vx); }
      else if (free(st.x, st.z, next.yaw)) { next.x = st.x; next.z = st.z; knock = Math.hypot(st.vx, st.vz); next.vx *= -BOUNCE_KEEP; next.vz *= -BOUNCE_KEEP; }
      else { next.x = st.x; next.z = st.z; next.yaw = st.yaw; next.omega = 0; knock = Math.hypot(st.vx, st.vz); next.vx = -st.vx * BOUNCE_KEEP; next.vz = -st.vz * BOUNCE_KEEP; }
      if (knock < KNOCK_SPEED) knock = 0;
    }
    this.state = next;
    this.speed = Math.hypot(next.vx, next.vz);
    this.clock += dt;
    // follow the water: the surface at the middle, at the bow and stern, at the two sides
    const sm = surfaceY(idAt, next.x, next.z, surface, 1) ?? surface, c = Math.cos(next.yaw), s = Math.sin(next.yaw);
    const sample = (a, b) => surfaceY(idAt, next.x + -s * a + c * b, next.z + -c * a + -s * b, surface, 1) ?? sm;
    const bow = sample(TILT_SAMPLE, 0), stern = sample(-TILT_SAMPLE, 0), right = sample(0, TILT_SAMPLE), left = sample(0, -TILT_SAMPLE);
    const target = sm + BOB * Math.sin(this.clock * BOB_RATE) - (this.rider ? RIDER_SINK : 0);
    this.y += (target - this.y) * Math.min(1, FOLLOW_RATE * dt);
    const ease = Math.min(1, TILT_RATE * dt);
    this.pitch += (Math.atan2(bow - stern, 2 * TILT_SAMPLE) - this.pitch) * ease;
    this.roll += (Math.atan2(left - right, 2 * TILT_SAMPLE) - this.roll) * ease;
    return {caught: out.caught, knock, afloat: true, oars: out.oars};
  }

  /**
   * Command. Places the model: position, heading, tilt, bob and the oars. An oar that is part of the stroke sweeps from the catch (the blade reaches
   * toward the bow, in the water) back through the pull, lifts out and swings forward again; the other oar and both oars at rest stay shipped
   * (angled aft, blades up). The sweep eases in and out so an oar goes smoothly from rest to a stroke.
   *
   * @param {number} dt - seconds
   * @param {{left: number, right: number}} oars - what each oar is asked this step (-1 back, 0 rest, 1 forward)
   * @param {number} sky @param {number} block - light 0..1 at the boat
   */
  placeModel(dt, oars, sky, block) {
    const st = this.state, {group, hull, oars: pivots, lit} = this.part;
    group.position.set(st.x, this.y, st.z);
    group.rotation.y = st.yaw;
    hull.rotation.x = this.pitch; hull.rotation.z = -this.roll; // seat.js: bow up is positive pitch, left side up is positive roll
    const pose = this.oarPair.step(dt, oars, st.phase);
    for (const name of ["left", "right"]) { pivots[name].rotation.y = pose[name].sweep; pivots[name].rotation.z = pose[name].lift; }
    lit.uniforms.uCell.value.set(sky, block, 0);
  }
}
