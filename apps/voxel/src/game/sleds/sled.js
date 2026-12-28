/**
 * One sled in the world: its state (position, heading, velocity), the model, and the per-frame step that slides it down the slope, stops it at walls and
 * water, lets it fly off a ledge and lands it. `slide.js` has the physics of the runners (pure), `ground.js` reads the blocks; this file puts them together.
 */
import {groundAt, slopeAt, STEP_UP} from "./ground.js";
import {slideStep, frictionOf, gripOf, SLIDE_GRAVITY, REST_SPEED} from "./slide.js";
import {SHAPES} from "./model.js";

/** A drop of up to this many blocks is ridden down (the sled follows the ground); a bigger one is a ledge and the sled flies off it. A one-block stair of the terrain must not throw it. */
export const GLUE = 1.2;
/** How fast the sled's height follows the ground it rides (per second): fast enough to climb a slab, slow enough that a stair is a ramp. */
const FOLLOW_RATE = 25;
/** Hitting a wall faster than this (blocks per second) is a knock: it costs speed, and the share of the speed that comes back as a bounce. */
export const KNOCK_SPEED = 2, BOUNCE_KEEP = 0.3;
/** How fast the model's tilt follows the slope (per second). */
const TILT_RATE = 10;
/** A body in the air only passes ground this far (blocks) above its height; the same step the ground allows when it rides. */
const AIR_STEP = 0.1;
/** Added so a sled that lands is on the ground, not in it. */
const SKIN = 1e-3;
/** An empty sled that is still is looked at again after this many seconds (a block under it may have changed). */
export const REST_CHECK = 0.5;

/**
 * Pure function. Where a seat is on the ground plane: `along` blocks from the middle toward the tail (negative: toward the nose) on the heading `yaw` (0 faces -z).
 *
 * @param {{x: number, z: number, yaw: number}} at - the sled's middle and heading
 * @param {number} along
 * @returns {number[]} [x, z]
 *
 * @example seatOffset({x: 10, z: 20, yaw: 0}, 0.7) // [10, 20.7]: facing north, the tail is toward +z
 * @example seatOffset({x: 10, z: 20, yaw: Math.PI / 2}, 0.7).map(v => Math.round(v * 10) / 10) // [10.7, 20]: facing west, the tail is toward +x
 * @example seatOffset({x: 10, z: 20, yaw: 1}, 0) // [10, 20]
 */
export const seatOffset = (at, along) => [at.x + Math.sin(at.yaw) * along, at.z + Math.cos(at.yaw) * along];

export class Sled {
  /**
   * @param {{x: number, y: number, z: number, yaw?: number, vx?: number, vz?: number, id?: string, kind?: string}} spec - position of the middle (y: the ground under it), heading (0 faces -z), velocity, kind ("sled", "toboggan")
   * @param {{group: object, body: object, seat: object, lit: object}} part - the model (model.js `buildSled`; the physics tests pass a stand-in)
   */
  constructor(spec, part) {
    this.kind = spec.kind ?? "sled";
    this.shape = SHAPES[this.kind];
    if (!this.shape) throw new Error(`sleds: unknown kind ${this.kind}`);
    this.id = spec.id ?? `${this.kind}:${Math.round(spec.x)},${Math.round(spec.z)},${Math.random().toString(36).slice(2, 6)}`;
    this.state = {x: spec.x, z: spec.z, yaw: spec.yaw ?? 0, vx: spec.vx ?? 0, vz: spec.vz ?? 0};
    this.y = spec.y; this.vy = 0; this.airborne = false; this.airTime = 0;
    this.pitch = 0; this.roll = 0; this.speed = 0; this.material = "snow";
    this.rider = false; this.rest = 0; // seconds until a still, empty sled is looked at again
    this.part = part;
    this.part.group.position.set(this.state.x, this.y, this.state.z);
  }

  /**
   * Query. The world position of a seat surface: [x, y, z]. Seat 0 is the player's; a toboggan has a second behind it.
   * @param {number} [index] - which seat (see model.js SHAPES `seats`)
   */
  seatPosition(index = 0) {
    const [x, z] = seatOffset(this.state, this.shape.seats[index]);
    return [x, this.y + this.shape.deck, z];
  }

  /** Query. Whether this sled needs a step now: a rider, motion, or the time to look at the ground under it again. */
  awake() { return this.rider || this.speed > REST_SPEED || this.airborne || this.rest <= 0; }

  /**
   * Command. One step: slides by slope, surface and keys, moves with collisions, rides or leaves the ground, tilts the model.
   *
   * @param {number} dt - seconds
   * @param {object} world - getBlock, minY
   * @param {{forward: number, turn: number}} cmd
   * @returns {{knock: number, landed: number, material: string}} knock: speed (blocks per second) of a hit on a wall this step, else 0; landed: downward speed of a landing this step, else 0
   */
  step(dt, world, cmd) {
    const st = this.state;
    const here = groundAt(world, st.x, st.z, this.y);
    if (!here || here.unloaded) { this.speed = 0; this.rest = REST_CHECK; return {knock: 0, landed: 0, material: this.material}; } // a hole, or the column is not loaded: it stays
    this.material = here.material;
    const slope = slopeAt(world, st.x, st.z, this.y, here.top);
    if (!this.airborne) Object.assign(st, slideStep(st, {...cmd, turn: cmd.turn * this.shape.steer}, {...slope, friction: frictionOf(here.material), grip: gripOf(here.material)}, dt));
    // move: along the way it goes, else along one axis (sliding along a wall), else not at all
    const reach = this.airborne ? this.y + AIR_STEP : here.top + STEP_UP; // a riding sled is above the ground it follows down a slope: a ledge is measured from the ground, not from the sled
    const free = (x, z) => { const g = groundAt(world, x, z, this.y); return g && !g.unloaded && !g.wet && g.top <= reach ? g : null; };
    const nx = st.x + st.vx * dt, nz = st.z + st.vz * dt;
    let knock = 0, ground = free(nx, nz);
    if (ground) { st.x = nx; st.z = nz; }
    else {
      const hit = Math.hypot(st.vx, st.vz), back = hit > KNOCK_SPEED ? -BOUNCE_KEEP : 0; // a hard hit bounces; a slow push against a wall just stops (no jitter)
      if ((ground = free(nx, st.z))) { st.x = nx; st.vz *= back; }
      else if ((ground = free(st.x, nz))) { st.z = nz; st.vx *= back; }
      else { st.vx *= back; st.vz *= back; ground = here; }
      if (hit > KNOCK_SPEED) knock = hit;
    }
    this.speed = Math.hypot(st.vx, st.vz);
    const landed = this.settle(dt, ground);
    this.tilt(dt, slope);
    this.rest = this.speed > REST_SPEED ? 0 : REST_CHECK;
    return {knock, landed, material: ground.material};
  }

  /**
   * Command. Vertical motion: rides the ground (following it up and down), or flies when the ground falls away by more than GLUE and lands when it meets it again.
   * @returns {number} the downward speed of a landing this step, else 0
   */
  settle(dt, ground) {
    if (this.airborne) {
      this.vy -= SLIDE_GRAVITY * dt; this.airTime += dt;
      this.y += this.vy * dt;
      if (this.y > ground.top) return 0;
      const speed = -this.vy;
      this.y = ground.top + SKIN; this.vy = 0; this.airborne = false; this.airTime = 0;
      return speed;
    }
    if (ground.top < this.y - GLUE) { this.airborne = true; this.vy = 0; return 0; }
    this.y += (ground.top - this.y) * Math.min(1, FOLLOW_RATE * dt);
    return 0;
  }

  /** Command. Eases the pitch (nose up positive) and roll (right side up positive) toward the slope's own along the heading and across it. */
  tilt(dt, slope) {
    const yaw = this.state.yaw, hx = -Math.sin(yaw), hz = -Math.cos(yaw), rx = -hz, rz = hx;
    const ease = Math.min(1, TILT_RATE * dt);
    this.pitch += (Math.atan(slope.gx * hx + slope.gz * hz) - this.pitch) * ease;
    this.roll += (Math.atan(slope.gx * rx + slope.gz * rz) - this.roll) * ease;
  }

  /**
   * Command. Places the model: position, heading, tilt and light.
   * @param {number} sky @param {number} block - light 0..1 at the sled
   */
  placeModel(sky, block) {
    const st = this.state, {group, body, lit} = this.part;
    group.position.set(st.x, this.y, st.z);
    group.rotation.y = st.yaw;
    body.rotation.x = this.pitch; body.rotation.z = this.roll;
    lit.uniforms.uCell.value.set(sky, block, 0);
  }

  /** Query. The saved state: kind, position, heading and velocity. */
  toJSON() { const st = this.state; return {id: this.id, kind: this.kind, x: st.x, y: this.y, z: st.z, yaw: st.yaw, vx: st.vx, vz: st.vz}; }
}
