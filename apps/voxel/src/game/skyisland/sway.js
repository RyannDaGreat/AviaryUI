/**
 * How a sky island moves. Held by chains it sways: a spring pulls it back to its rest pose while the wind pushes it around (the more chains
 * are cut, the weaker the spring and the wider the sway). Cutting a chain unbalances the pull of the rest: the island tilts so that the side of the chains still holding
 * goes down (the cut side rises), shifts toward them, and rises a little as they take its whole lift. With every chain cut it is free: it rises to a cruise altitude, then drifts on the wind.
 */
import {quatFromAxisAngle, quatMul, quatNormalize} from "../assembly/math.js";

/** Spring: stiffness per second squared with all chains on, damping per second, wind offset (blocks) the spring settles at, and the wind's slow waves (radians per second). */
const STIFFNESS = 0.55, DAMPING = 0.42, WIND_AMPLITUDE = 1.1, WIND_WAVES = [0.37, 0.91, 0.29, 0.83];
/** Bob (blocks, radians per second), lean (radians per block of sway) and turn (radians, radians per second) of a held island. */
const BOB = 0.18, BOB_RATE = 0.8, LEAN_PER_BLOCK = 0.012, TURN_AMPLITUDE = 0.006, TURN_RATE = 0.23;
/** Free flight: climb acceleration (blocks per second squared), top climb speed, cruise height above the old rest height (blocks), drift speed (blocks per second), how fast the drift picks up. */
const RISE_ACCEL = 0.7, RISE_SPEED = 3, CRUISE_RISE = 70, DRIFT_SPEED = 1.5, DRIFT_EASE = 0.15;
/** Wind power: extra drift speed (blocks per second) per block of sail cloth, the most that adds, and how fast (radians per second) the island turns to run before the wind. */
const SAIL_SPEED = 0.12, SAIL_SPEED_MAX = 6, SAIL_TURN = 0.25;
/** The helm: radians per second the island turns with A or D held, and how fast (per second) W and S pull the sail in or let it out (trim 0 spilled .. 1 full). */
const HELM_TURN = 0.35, TRIM_RATE = 0.4;
/** Seconds a stand-in island (another player has the helm) is estimated from its last step: the shortest step that gives a speed. */
const MIN_STEP = 1e-4;
/** A free island keeps this much of the lean and the bob of a held one: nothing holds it, so it floats level. */
const FREE_LEAN = 0.4, FREE_BOB = 0.5;
/** Seconds over which a freed island eases from the held lean and bob to the free ones (a sudden change moved its rim, and anyone on it, by up to a block in one step). */
const FREE_EASE = 4;
/** Share of its swing speed a held island keeps, the other way, when it swings into the terrain or another island. */
const BOUNCE = 0.3;
/** Cut chains: the tilt (radians) when one chain holds alone on one side, how far (blocks) the island is pulled toward the chains that still hold, how far (blocks) it rises when one chain
 * carries its whole lift, and how fast (per second) the rise follows. The tilt follows its target through a spring that overshoots (stiffness and damping per second), so a snap rocks the island. */
const CUT_TILT = 0.1, CUT_SHIFT = 3, CUT_RISE = 0.8, RISE_RATE = 1.2, TILT_STIFFNESS = 5, TILT_DAMPING = 1.5;

/**
 * Pure function. The wind offset (blocks, [x, z]) at a time: two slow waves per axis that do not repeat soon.
 *
 * @example windAt(0, [0, 0, 0, 0]).length // 2
 */
export function windAt(t, phases) {
  const w = WIND_WAVES;
  return [Math.sin(w[0] * t + phases[0]) + 0.6 * Math.sin(w[1] * t + phases[1]), Math.sin(w[2] * t + phases[2]) + 0.5 * Math.sin(w[3] * t + phases[3])].map(v => v * WIND_AMPLITUDE / 1.6);
}

/**
 * Pure function. The drift direction after dt seconds of turning toward the way the wind blows (at most `rate` radians per second, the short way round). A calm wind keeps it.
 *
 * @param {number[]} drift - unit [x, z] @param {number[]} wind - [vx, vz] the wind blows toward, any length @param {number} rate - radians per second @param {number} dt
 * @returns {number[]} unit [x, z]
 *
 * @example steerDrift([1, 0], [0, 1], 0.5, 1).map(v => v.toFixed(2)).join() // "0.88,0.48": turned 0.5 radians of the quarter turn the wind wants
 * @example steerDrift([1, 0], [0, 0], 0.5, 1).join() // "1,0": no wind, no change
 */
export function steerDrift(drift, wind, rate, dt) {
  const speed = Math.hypot(wind[0], wind[1]);
  if (speed === 0) return drift;
  const have = Math.atan2(drift[1], drift[0]), want = Math.atan2(wind[1], wind[0]);
  const gap = Math.atan2(Math.sin(want - have), Math.cos(want - have)), turn = Math.max(-rate * dt, Math.min(rate * dt, gap));
  return [Math.cos(have + turn), Math.sin(have + turn)];
}

/**
 * Pure function. Turns a drift direction by the helm: `turn` is 1 for left (A), -1 for right (D), 0 for none (yaw 0 faces -z and grows toward -x, as everywhere).
 *
 * @param {number[]} drift - unit [x, z] @param {number} turn - -1, 0 or 1 @param {number} dt - seconds
 * @returns {number[]} unit [x, z]
 *
 * @example turnDrift([0, -1], 1, 1).map(v => v.toFixed(2)).join() // "-0.34,-0.94": a second of left from heading -z swings it toward -x
 * @example turnDrift([0, -1], 0, 1).join() // "0,-1" (a heading with no turn is kept; -0 prints as 0)
 */
export function turnDrift(drift, turn, dt) {
  const yaw = Math.atan2(-drift[0], -drift[1]) + turn * HELM_TURN * dt;
  return [-Math.sin(yaw), -Math.cos(yaw)];
}

/**
 * Pure function. The drift speed (blocks per second) of a free island under sail: the plain drift plus SAIL_SPEED per block of cloth (at most SAIL_SPEED_MAX more), times the trim
 * (0 spilled .. 1 full) and the share the wind gives on this course: all of it running before the wind, half across it, none head to wind.
 *
 * @param {number} area - blocks of cloth @param {number} trim - 0..1 @param {number[]} drift - unit [x, z] heading @param {number[]} wind - [vx, vz] the wind blows toward
 * @returns {number}
 *
 * @example sailSpeed(10, 1, [1, 0], [2, 0]) // 2.7: running before the wind with a full sail
 * @example sailSpeed(10, 1, [0, 1], [2, 0]) // 2.1: across the wind, half the push
 * @example sailSpeed(10, 0, [1, 0], [2, 0]) // 1.5: sail spilled, the plain drift
 */
export function sailSpeed(area, trim, drift, wind) {
  const w = Math.hypot(wind[0], wind[1]), along = w === 0 ? 1 : (drift[0] * wind[0] + drift[1] * wind[1]) / w;
  return DRIFT_SPEED + Math.min(SAIL_SPEED_MAX, SAIL_SPEED * area) * trim * (0.5 + 0.5 * along);
}

/**
 * Pure function. How unevenly the chains still holding pull an island: the mean horizontal direction (a unit vector from the island's middle to where the chain meets it) of the chains that
 * hold, minus the mean of all of them (the pull the island already hangs in at rest). It points to the side that is pulled down; [0, 0] when all or none hold, or the chains are balanced.
 *
 * @param {number[][]} attach - local [x, y, z] where each chain meets the island @param {boolean[]} alive - which chains still hold
 * @returns {number[]} [x, z]
 *
 * @example chainLean([[10, 0, 0], [-10, 0, 0]], [true, true]) // [0, 0]: balanced
 * @example chainLean([[10, 0, 0], [-10, 0, 0]], [true, false]) // [1, 0]: only the +x chain holds, so +x is pulled down
 * @example chainLean([[10, 0, 0], [0, 0, 10], [-10, 0, 0], [0, 0, -10]], [true, true, true, false]).map(v => +v.toFixed(2)) // [0, 0.33]: the +z side is pulled down a third as hard
 */
export function chainLean(attach, alive) {
  const dirs = attach.map(([x, , z]) => { const d = Math.hypot(x, z) || 1; return [x / d, z / d]; });
  const held = dirs.filter((_, i) => alive[i]);
  if (!held.length || held.length === dirs.length) return [0, 0];
  const mean = list => [0, 1].map(k => list.reduce((sum, d) => sum + d[k], 0) / list.length), now = mean(held), rest = mean(dirs);
  return [now[0] - rest[0], now[1] - rest[1]].map(v => v + 0); // + 0: no -0
}

/** Pure function. Linear blend from a to b by t (0..1). @example blend(1, 0.4, 0.5) // 0.7 */
export const blend = (a, b, t) => a + (b - a) * t;

export class SwayController {
  /**
   * @param {object} island - {site, free, tethers, held (number of chains holding), total}
   * @param {object} [saved] - {off, vel, t, drift} from toJSON
   */
  constructor(island, saved = {}) {
    this.island = island;
    this.t = saved.t ?? 0;
    this.off = saved.off ?? [0, 0]; this.vel = saved.vel ?? [0, 0];
    this.phases = [0, 1, 2, 3].map(i => (island.site.seed >>> (i * 5)) % 628 / 100);
    this.drift = saved.drift ?? [Math.cos(this.phases[0]), Math.sin(this.phases[0])];
    this.flightSpeed = saved.flightSpeed ?? 0;
    /** Sail trim 0..1 (set at the helm), and the helm's keys while a player holds it: {turn, trim} or null. */
    this.trim = saved.trim ?? 1; this.helm = null;
    this.hint = "Island helm: A and D turn it, W and S trim the sail, right click lets go. It only sails once every chain is cut";
    /** 0 while held, rising to 1 over FREE_EASE seconds once free: blends the lean and the bob. */
    this.freed = saved.freed ?? (island.free ? 1 : 0);
    this.bob = 0;
    /** Cut chains: the rotation vector [x, z] (radians) the island is tilted by and its speed, and how far it is raised above the held pose (blocks, see CUT_RISE). */
    this.tilt = saved.tilt ?? [0, 0]; this.tiltVel = [0, 0]; this.rise = saved.rise ?? 0;
  }

  /** Command. The player's keys while at the helm (assembly/manager.js calls it every frame). */
  drive(dt, input) {
    void dt;
    const down = a => input.isDown(a) ? 1 : 0;
    this.helm = {turn: down("left") - down("right"), trim: down("forward") - down("back")};
  }

  /** Command. The player let go of the helm. */
  release() { this.helm = null; }

  /** Query. Whether a player holds the helm here (the island is shared online while they do: net/vehicles.js). */
  get helmed() { return this.helm !== null; }

  /**
   * Command. Another player let go of the helm of this island (net/things.js hands the stand-in back): free flight carries on from the pose it was left in, with the
   * heading and speed of its last step.
   *
   * @param {object} asm - the island's assembly, still at the last pose the network gave it
   */
  netHanded(asm) {
    const isl = this.island;
    if (!isl.free) return;
    isl.free = {x: asm.pos[0] - this.off[0], y: asm.pos[1] - this.bob - this.rise, z: asm.pos[2] - this.off[1], vy: 0};
    const dx = asm.pos[0] - asm.prevPos[0], dz = asm.pos[2] - asm.prevPos[2], step = Math.hypot(dx, dz), dt = Math.max(asm.followDt ?? MIN_STEP, MIN_STEP);
    if (step > MIN_STEP * 0.01) { this.drift = [dx / step, dz / step]; this.flightSpeed = step / dt; }
  }

  /** Command. Moves the assembly one step (the assembly calls this before it applies its own velocity). */
  update(dt, asm) {
    const isl = this.island, step = Math.min(dt, 0.05);
    this.t += step;
    const held = isl.heldCount(), strength = held / isl.total;
    const wind = windAt(this.t, this.phases);
    const lean = held > 0 ? chainLean(isl.tethers.chains.map(c => c.attach), isl.tethers.chains.map(c => c.alive)) : [0, 0];
    if (held > 0) {
      const k = STIFFNESS * strength, target = wind.map((w, a) => w / Math.max(strength, 0.05) + CUT_SHIFT * lean[a]);
      for (let a = 0; a < 2; a++) {
        const acc = k * (target[a] - this.off[a]) - DAMPING * this.vel[a];
        this.vel[a] += acc * step; this.off[a] += this.vel[a] * step;
      }
    }
    if (held === 0) this.freed = Math.min(1, this.freed + step / FREE_EASE);
    const leanPerBlock = LEAN_PER_BLOCK * blend(1, FREE_LEAN, this.freed);
    const rest = held === 0 ? this.fly(isl, step) : isl.rest;
    this.bob = BOB * blend(1, FREE_BOB, this.freed) * Math.sin(BOB_RATE * this.t);
    this.rise += ((held > 0 ? CUT_RISE * (1 - strength) : 0) - this.rise) * Math.min(1, RISE_RATE * step);
    // the side of the chains that still hold goes down: a rotation about the horizontal axis (lean z, 0, -lean x)
    const tiltTo = [CUT_TILT * lean[1], -CUT_TILT * lean[0]];
    for (let a = 0; a < 2; a++) { this.tiltVel[a] += (TILT_STIFFNESS * (tiltTo[a] - this.tilt[a]) - TILT_DAMPING * this.tiltVel[a]) * step; this.tilt[a] += this.tiltVel[a] * step; }
    asm.pos = [rest[0] + this.off[0], rest[1] + this.bob + this.rise, rest[2] + this.off[1]];
    const angle = Math.hypot(...this.tilt), cut = angle > 1e-9 ? quatFromAxisAngle([this.tilt[0] / angle, 0, this.tilt[1] / angle], angle) : [0, 0, 0, 1];
    const sway = quatMul(quatFromAxisAngle([0, 0, 1], -this.off[0] * leanPerBlock), quatFromAxisAngle([1, 0, 0], this.off[1] * leanPerBlock));
    asm.quat = quatNormalize(quatMul(quatFromAxisAngle([0, 1, 0], TURN_AMPLITUDE * Math.sin(TURN_RATE * this.t + this.phases[1])), quatMul(cut, sway)));
    asm.updateTransform();
  }

  /**
   * Command. After the assembly's step (and its sweep against the terrain and other islands, assembly.js `settle`): when the move was cut back, the spring or the
   * flight takes the pose the island really has, so it never jumps to where it would have been. A held island swings back; a free one drifts off the other way
   * along each blocked axis (and stops climbing under an overhang). Then the chains follow the final pose.
   *
   * @param {number} dt
   * @param {object} asm
   * @param {{axes: boolean[], turn: boolean}|null} blocked
   */
  settled(dt, asm, blocked) {
    const isl = this.island;
    if (blocked) {
      const [bx, by, bz] = blocked.axes;
      if (isl.free) {
        const f = isl.free;
        f.x = asm.pos[0] - this.off[0]; f.y = asm.pos[1] - this.bob - this.rise; f.z = asm.pos[2] - this.off[1];
        if (by) f.vy = 0;
        if (bx) this.drift[0] = -this.drift[0];
        if (bz) this.drift[1] = -this.drift[1];
      } else {
        this.off = [asm.pos[0] - isl.rest[0], asm.pos[2] - isl.rest[2]];
        if (bx) this.vel[0] *= -BOUNCE;
        if (bz) this.vel[1] *= -BOUNCE;
      }
    }
    isl.tethers.update(dt);
  }

  /** Command. Free flight: climbs to the cruise height, then drifts (before the wind with a sail up: faster with more cloth). Returns the rest position. */
  fly(isl, dt) {
    const f = isl.free, cruise = isl.site.pos[1] + CRUISE_RISE;
    f.vy = Math.min(RISE_SPEED, f.vy + RISE_ACCEL * dt);
    const room = cruise - f.y;
    if (room < f.vy * f.vy / (2 * RISE_ACCEL)) f.vy = Math.sqrt(2 * RISE_ACCEL * Math.max(room, 0));  // brake in time to stop at the cruise height
    f.y += f.vy * dt;
    const drifting = Math.max(0, 1 - Math.max(0, cruise - f.y) / CRUISE_RISE), area = isl.sailArea();
    const wind = isl.windAt(f.y);
    if (this.helm) { this.drift = turnDrift(this.drift, this.helm.turn, dt); this.trim = Math.max(0, Math.min(1, this.trim + this.helm.trim * TRIM_RATE * dt)); } // a player at the helm sets the course and the trim
    else if (area > 0) this.drift = steerDrift(this.drift, wind, SAIL_TURN, dt); // a sail with nobody at the helm runs before the wind
    this.flightSpeed += (sailSpeed(area, this.trim, this.drift, wind) * drifting - this.flightSpeed) * Math.min(1, DRIFT_EASE * dt);
    f.x += this.drift[0] * this.flightSpeed * dt; f.z += this.drift[1] * this.flightSpeed * dt;
    return [f.x, f.y, f.z];
  }

  /** Query. State for saves. */
  toJSON() { return {t: this.t, off: this.off, vel: this.vel, drift: this.drift, flightSpeed: this.flightSpeed, freed: this.freed, trim: this.trim, tilt: this.tilt, rise: this.rise}; }
}
