/**
 * How the new rides move: a vehicle that follows a path on the world clock (the tractor train, the ghost train, the log flume boats, the lazy river tubes, the slide
 * rafts, the jousting horses, the swans), the spinning rides (orbiter, flying saucer, flying chairs, teacups), and the go-karts you drive yourself.
 *
 * Everything that is not driven by a player is a pure function of the clock (like the tower and the ship in cycle.js), so every machine sees the same ride in the same place.
 * A seat is a chair block of the assembly; `belted` says whether the seats hold their rider (funfair/runtime.js `seats`).
 */
import {quatFromYaw, quatFromAxisAngle} from "../assembly/math.js";
import {pathPoint, poseFor, yawOfHeading, nearestOnPath} from "./frame.js";
import {bumpCars, CAR} from "../themepark/rides.js";

/**
 * Pure function. Where the front of a train is on its path at a time, and whether it is moving. A `loop` waits `dwell` seconds at arc length 0 (the station), then runs the
 * whole path at `speed`; a `flow` never waits; a `ping` runs an open path out, waits `dwell`, runs back, waits `dwell`.
 *
 * @param {{kind: "loop"|"flow"|"ping", length: number, speed: number, dwell?: number, backSpeed?: number}} c - `backSpeed`: the speed of a ping's way back (default: the same)
 * @param {number} t - seconds on the clock
 * @returns {{s: number, moving: boolean, dir: number}} `dir` is +1 along the path and -1 on the way back of a `ping`
 * @example cycleAt({kind: "loop", length: 100, speed: 5, dwell: 10}, 4) // {s: 0, moving: false, dir: 1}
 * @example cycleAt({kind: "loop", length: 100, speed: 5, dwell: 10}, 20) // {s: 50, moving: true, dir: 1}
 * @example cycleAt({kind: "flow", length: 100, speed: 2}, 30) // {s: 60, moving: true, dir: 1}
 * @example cycleAt({kind: "ping", length: 40, speed: 10, dwell: 5}, 7) // {s: 20, moving: true, dir: 1} (2 s into the run)
 * @example cycleAt({kind: "ping", length: 40, speed: 10, dwell: 5}, 15) // {s: 20, moving: true, dir: -1} (back, 2 s in)
 */
export function cycleAt({kind, length, speed, dwell = 0, backSpeed = speed}, t) {
  if (kind === "flow") return {s: ((t * speed) % length + length) % length, moving: true, dir: 1};
  const run = length / speed, back = length / backSpeed, period = kind === "ping" ? run + back + 2 * dwell : run + dwell, at = ((t % period) + period) % period;
  if (kind === "loop") return at < dwell ? {s: 0, moving: false, dir: 1} : {s: (at - dwell) * speed, moving: true, dir: 1};
  if (at < dwell) return {s: 0, moving: false, dir: 1};
  if (at < dwell + run) return {s: (at - dwell) * speed, moving: true, dir: 1};
  if (at < 2 * dwell + run) return {s: length, moving: false, dir: -1};
  return {s: length - (at - 2 * dwell - run) * backSpeed, moving: true, dir: -1};
}

/** Pure function. The world clock in seconds (the same on every machine). @example clockOf(() => 5000) // 5 */
export const clockOf = (now = Date.now) => now() / 1000;

/**
 * Controller of a vehicle that follows a path in a feature frame. Each vehicle of a train has its own controller with an `offset` (arc length behind the front). The pose is
 * a pure function of the clock. `frame`: {O, centre: [cx, cz], front} of the feature in its park (so the path turns into world coordinates), `lift`: blocks added to the path height.
 */
export class PathCar {
  /**
   * @param {{path: object, cycle: object, offset?: number, frame: {O: number[], centre: number[], front: number}, pivot: number[], lift?: number, now?: () => number}} o
   *   pivot: the local point of the block list that rides on the path (the middle of the floor)
   */
  constructor({path, cycle, offset = 0, frame, pivot, lift = 0, now = Date.now}) {
    Object.assign(this, {path, cycle, offset, frame, pivot, lift, now});
    this.out = [0, 0, 0, 0, 0];
  }

  /** Query. The cycle's state now: {s, moving, dir} (the arc length of this vehicle, whether the train moves, and its direction on the path). */
  state() {
    const c = cycleAt(this.cycle, clockOf(this.now));
    return this.cycle.kind === "ping" ? c : {...c, s: c.s - this.offset};
  }

  /** Query. The pose for an arc length travelled in direction `dir`: {pos, yaw}. */
  poseAt(s, dir = 1) {
    const p = pathPoint(this.path, s, this.out), {O, centre, front} = this.frame;
    const yaw = yawOfHeading(dir * p[3], dir * p[4], front);
    const at = [O[0] + centre[0] + 0.5 + front * p[0], O[1] + p[1] + this.lift, O[2] + centre[1] + 0.5 + p[2]];
    return {pos: poseFor(at, yaw, this.pivot), yaw};
  }

  /** Command. Puts the vehicle where the clock says. */
  update(dt, asm) {
    void dt;
    const {s, dir} = this.state(), {pos, yaw} = this.poseAt(s, dir);
    asm.pos = pos; asm.quat = quatFromYaw(yaw);
  }
}

/** A run speeds up over the first RAMP of its length, cruises, and slows down over the last RAMP; the distance covered in the whole run (in units of full speed times run length). */
const RAMP = 0.2, RAMP_TOTAL = 1 - RAMP;

/**
 * Pure function. The share of a run's turn done at run fraction k (0..1): the integral of a speed that ramps up over the first RAMP, cruises and ramps down over the last RAMP.
 * It is RAMP_TOTAL (0.8) at the end.
 *
 * @example spunFraction(0) // 0
 * @example spunFraction(0.5) // 0.4
 * @example spunFraction(1) // 0.8
 */
export const spunFraction = k => k < RAMP ? k * k / (2 * RAMP) : k > 1 - RAMP ? RAMP_TOTAL - (1 - k) ** 2 / (2 * RAMP) : RAMP / 2 + (k - RAMP);

/**
 * Controller of a ride that turns about the vertical axis of a pivot (orbiter, saucer, flying chairs, teacups): the turn follows the clock, `rise` blocks of bobbing up and down
 * give a saucer its float, and a ride that loads (`dwell`) stands still at the start of each cycle so riders can board.
 */
export class SpinRide {
  /** @param {{spin: number, load?: number, run?: number, bob?: number, pos: number[], pivot?: number[], now?: () => number}} o - spin: radians per second at full speed; load/run: seconds waiting and turning (omit: always turning); bob: blocks of bobbing; pos: the assembly's position, or with `pivot` the world point the local point `pivot` turns about */
  constructor({spin, load = 0, run = 0, bob = 0, pos, pivot = null, now = Date.now}) { Object.assign(this, {spin, load, run, bob, pos, pivot, now}); }

  /**
   * Query. {angle, moving}: the turn now and whether the seats are held. A cycle: `load` s at rest, then `run` s of speeding up, turning and slowing down.
   * The angle is the integral of the speed (see `spunFraction`), plus the turns of the cycles before, so it never jumps.
   */
  state() {
    const t = clockOf(this.now);
    if (!this.run) return {angle: (this.spin * t) % (2 * Math.PI), moving: true};
    const period = this.load + this.run, cycles = Math.floor(t / period), at = t - cycles * period, k = (at - this.load) / this.run;
    const turns = (cycles * RAMP_TOTAL + (k <= 0 ? 0 : spunFraction(k))) * this.spin * this.run;
    return {angle: turns % (2 * Math.PI), moving: k > 0 && k < 1};
  }

  /** Command. Turns the ride where the clock says. */
  update(dt, asm) {
    void dt;
    const {angle} = this.state();
    asm.quat = quatFromYaw(angle);
    const [x, y, z] = this.pos, lift = this.bob ? Math.sin(clockOf(this.now) * 1.3) * this.bob : 0;
    asm.pos = this.pivot ? poseFor([x, y + lift, z], angle, this.pivot) : [x, y + lift, z];
  }
}

/** Controller of a thing that bobs and drifts on a small circle (a swan on the wave pool): a circle about `pos` (world, the middle of the thing's floor) at `radius`, `spin` radians per second, bobbing `bob` blocks; `pivot`: the local point of the block list that is on the circle. */
export class Drift {
  /** @param {{pos: number[], radius: number, spin: number, bob: number, phase?: number, now?: () => number}} o */
  constructor({pos, radius, spin, bob, phase = 0, pivot = [0, 0, 0], now = Date.now}) { Object.assign(this, {pos, radius, spin, bob, phase, pivot, now}); }

  /** Command. Puts the thing on its little circle. */
  update(dt, asm) {
    void dt;
    const a = clockOf(this.now) * this.spin + this.phase, [x, y, z] = this.pos;
    asm.pos = poseFor([x + Math.cos(a) * this.radius, y + Math.sin(a * 2.3) * this.bob, z + Math.sin(a) * this.radius], -a, this.pivot);
    asm.quat = quatFromYaw(-a);
  }
}

/** Controller of a flat disc that tips about a horizontal axis through its pivot (the saucer's lean): an angle that follows the clock. */
export class Tilt {
  /** @param {{pos: number[], axis: number[], amplitude: number, period: number, now?: () => number}} o */
  constructor({pos, axis, amplitude, period, now = Date.now}) { Object.assign(this, {pos, axis, amplitude, period, now}); }

  /** Command. Sets the lean the clock says. */
  update(dt, asm) { void dt; asm.pos = this.pos; asm.quat = quatFromAxisAngle(this.axis, this.amplitude * Math.sin(2 * Math.PI * clockOf(this.now) / this.period)); }
}

/** Go-kart physics: the bumper car's, only faster and grippier. */
export const KART = {...CAR, top: 13, accel: 16, turn: 2.6, drag: 0.9, bounce: 0.5, radius: 1.1};

/**
 * Pure function. One step of a kart on a track: it drives like a bumper car, then the track's walls hold it: when its middle is further than `half` from the track's middle line
 * it is pushed back to the wall and the speed across the wall is kept as a small bounce.
 *
 * @param {object} s - {x, z, vx, vz, yaw} (world blocks) @param {{fwd: number, turn: number}} keys @param {number} dt
 * @param {{path: object, frame: {O: number[], centre: number[], front: number}, half: number}} track - the loop in its frame; `half`: the half width kept (wall minus kart radius)
 * @returns {object} the new state
 */
export function stepKart(s, keys, dt, track) {
  const yaw = s.yaw + keys.turn * KART.turn * dt, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  let vx = s.vx + fx * keys.fwd * KART.accel * dt, vz = s.vz + fz * keys.fwd * KART.accel * dt;
  const keep = Math.max(0, 1 - KART.drag * dt), speed = Math.hypot(vx, vz), cap = speed > KART.top ? KART.top / speed : 1;
  vx *= keep * cap; vz *= keep * cap;
  const moved = {x: s.x + vx * dt, z: s.z + vz * dt, vx, vz, yaw}, {path, frame, half} = track, {O, centre, front} = frame;
  const u = (moved.x - O[0] - centre[0] - 0.5) * front, v = moved.z - O[2] - centre[1] - 0.5;
  const s0 = nearestOnPath(path, u, v), p = pathPoint(path, s0), du = u - p[0], dv = v - p[2], d = Math.hypot(du, dv);
  if (d <= half) return moved;
  const nu = du / d, nv = dv / d, wx = front * nu, wz = nv, along = moved.vx * wx + moved.vz * wz;
  const pushU = p[0] + nu * half, pushV = p[2] + nv * half;
  return {...moved, x: O[0] + centre[0] + 0.5 + front * pushU, z: O[2] + centre[1] + 0.5 + pushV, vx: moved.vx - wx * (along > 0 ? along * (1 + KART.bounce) : 0), vz: moved.vz - wz * (along > 0 ? along * (1 + KART.bounce) : 0)};
}

/**
 * Controller of one go-kart. It is driven from its console (the helm), or follows the track by itself when nobody drives it (steering toward a point a little ahead on the
 * path, easing off in the bends). State is in `s` (x, z, vx, vz, yaw) in world blocks, like the bumper car's, so the car boarding code (`ThemeParks.enterCar`) works for it too.
 */
export class KartController {
  /** @param {{x: number, y: number, z: number, yaw: number}} at - the kart's spot @param {{path: object, frame: object, half: number}} track */
  constructor(at, track) {
    this.y = at.y; this.track = track;
    this.s = {x: at.x, z: at.z, vx: 0, vz: 0, yaw: at.yaw};
    this.keys = {fwd: 0, turn: 0}; this.driven = false; this.ai = {fwd: 0, turn: 0};
    this.hint = "Go-kart: W goes, S backs, A and D turn, right click gets out";
  }

  /** Command. The driver's keys. */
  drive(dt, input) {
    void dt;
    const down = a => input.isDown(a) ? 1 : 0;
    this.keys = {fwd: down("forward") - down("back"), turn: down("left") - down("right")};
    this.driven = true;
  }

  /** Command. Another player drove this kart and let go: it carries on from where it stands. */
  netHanded(asm) { Object.assign(this.s, {x: asm.pos[0], z: asm.pos[2], vx: 0, vz: 0}); }

  /** Command. The driver got out. */
  release() { this.keys = {fwd: 0, turn: 0}; this.driven = false; }

  /** Query. The keys this step: the driver's, or the autopilot's (look ahead on the path, steer toward it, slow when the angle is wide). */
  steer() {
    if (this.driven) return this.keys;
    const {path, frame: {O, centre, front}} = this.track, s = this.s, u = (s.x - O[0] - centre[0] - 0.5) * front, v = s.z - O[2] - centre[1] - 0.5;
    const p = pathPoint(path, nearestOnPath(path, u, v) + AI_LOOKAHEAD), tx = O[0] + centre[0] + 0.5 + front * p[0], tz = O[2] + centre[1] + 0.5 + p[2];
    const want = Math.atan2(-(tx - s.x), -(tz - s.z)), diff = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw));
    this.ai.turn = Math.abs(diff) < AI_DEAD_ANGLE ? 0 : Math.sign(diff); this.ai.fwd = Math.abs(diff) > AI_SLOW_ANGLE ? 0 : 1;
    return this.ai;
  }

  /** Command. Sets the assembly on the state (the field has already stepped it). */
  update(dt, asm) { void dt; asm.pos = [this.s.x, this.y, this.s.z]; asm.quat = quatFromYaw(this.s.yaw); }
}
/** The autopilot looks this far ahead on the path (blocks), steers only when the heading is off by more than the dead angle (radians), and lifts off the throttle beyond the slow angle. */
const AI_LOOKAHEAD = 6, AI_DEAD_ANGLE = 0.08, AI_SLOW_ANGLE = 0.9;

/** The karts of one track stepped together: each drives or follows the track, and they bump each other like bumper cars. */
export class KartField {
  /** @param {{controller: KartController}[]} karts - kart assemblies @param {object} track */
  constructor(karts, track) { this.karts = karts; this.track = track; }

  /** Command. One step of all karts. */
  step(dt) {
    for (const {controller: c} of this.karts) c.s = stepKart(c.s, c.steer(), dt, this.track);
    for (let i = 0; i < this.karts.length; i++) for (let j = i + 1; j < this.karts.length; j++) bumpCars(this.karts[i].controller.s, this.karts[j].controller.s);
  }
}
