/**
 * The flight models of the two gliders. The leaf glider (an elytra): the wings change a steep descent to speed, and speed to height. There are no flaps and no
 * speed limit. Drag is what slows you. Pitch is the only control: look down to gain speed, look up to trade speed for height.
 * Rates were tuned at 20 steps a second and are written per second, so the flight is the same at any frame rate (see `glideStep`).
 * The hang glider (further down) is a rigid wing with lift, drag, a stall, banking turns and thermals.
 */
import {hash3, rand01, smoothstep, lerp} from "./noise.js";

/** Seconds per internal step: one call integrates in steps of at most this, so a slow frame flies like a fast one. */
export const GLIDE_STEP = 1 / 60;
/** The tick rate the drag and turning shares below were tuned at (steps per second). */
const TUNING_RATE = 20;
/** Share of gravity the wings cancel when looking along the ground (cos(pitch)^2 scales it down in a dive or a climb). */
const WING_SUPPORT = 0.75;
/** While falling, share of the fall speed per second that the wings turn into forward speed and lift (scaled by cos(pitch)^2). */
const FALL_TO_FORWARD = 2;
/** While looking up, per second: share of horizontal speed turned into height, and how much extra height one unit of lost speed buys. */
const PULL_UP = 0.8, PULL_UP_HEIGHT_GAIN = 3.2;
/** Share (per tuning step) by which the heading follows where you look: the flight path bends toward the look direction. */
const HEADING_FOLLOW = 0.1;
/** Drag: share of speed kept per tuning step, sideways and up/down (air pushes harder against a fall or a climb than a run). */
const KEEP_HORIZONTAL = 0.99, KEEP_VERTICAL = 0.98;
/** A firework rocket pulls the speed toward this many blocks per second along the look direction, at this rate per second (about 34 b/s for 1.2 s). */
export const BOOST_SPEED = 34, BOOST_RATE = 10;
/** Seconds one firework rocket pushes. */
export const BOOST_TIME = 1.2;

/**
 * Pure function. The velocity pulled toward `BOOST_SPEED` along the look direction for `dt` seconds (a firework rocket pushing a glide, either wing).
 *
 * @param {number[]} v - [vx, vy, vz] blocks per second
 * @param {number[]} look - unit look direction
 * @param {number} dt - seconds
 * @returns {number[]} the new [vx, vy, vz]
 *
 * @example boosted([0, 0, 0], [0, 0, -1], 0.05) // [0, 0, -17]: half way to the boost speed in one 0.05 s step
 */
export function boosted(v, look, dt) {
  const k = Math.min(1, BOOST_RATE * dt);
  return v.map((c, i) => c + (look[i] * BOOST_SPEED - c) * k);
}

/**
 * Pure function. One glide step of at most `GLIDE_STEP` seconds. Velocity in blocks per second, `look` a unit vector.
 *
 * @param {number[]} v - [vx, vy, vz] blocks per second
 * @param {number[]} look - unit look direction [x, y, z] (y up)
 * @param {number} dt - seconds
 * @param {number} gravity - blocks per second squared
 * @param {boolean} [boost] - a firework rocket is pushing
 * @returns {number[]} the new [vx, vy, vz]
 *
 * @example glideStep([0, -3, 0], [0, 0, -1], 0.05, 30) // about [0, -2.98, -0.30]: looking level while falling, the wings turn a little of the fall into forward speed
 */
export function glideStep(v, look, dt, gravity, boost = false) {
  let [vx, vy, vz] = v;
  const c = Math.hypot(look[0], look[2]), c2 = c * c; // c = cos(pitch)
  const hSpeed = Math.hypot(vx, vz);
  vy -= gravity * (1 - WING_SUPPORT * c2) * dt;
  if (c > 0) {
    const hx = look[0] / c, hz = look[2] / c;
    if (vy < 0) { const lift = -vy * FALL_TO_FORWARD * c2 * dt; vx += hx * lift; vy += lift; vz += hz * lift; }
    if (look[1] > 0) { const lift = hSpeed * look[1] * PULL_UP * dt; vx -= hx * lift; vy += lift * PULL_UP_HEIGHT_GAIN; vz -= hz * lift; }
    const follow = 1 - Math.pow(1 - HEADING_FOLLOW, TUNING_RATE * dt);
    vx += (hx * hSpeed - vx) * follow; vz += (hz * hSpeed - vz) * follow;
  }
  if (boost) [vx, vy, vz] = boosted([vx, vy, vz], look, dt);
  const kh = Math.pow(KEEP_HORIZONTAL, TUNING_RATE * dt), kv = Math.pow(KEEP_VERTICAL, TUNING_RATE * dt);
  return [vx * kh, vy * kv, vz * kh];
}

/**
 * Pure function. Flies `dt` seconds in steps of at most `GLIDE_STEP`.
 *
 * @param {number[]} v - [vx, vy, vz] blocks per second
 * @param {number[]} look - unit look direction
 * @param {number} dt - seconds
 * @param {number} gravity
 * @param {boolean} [boost]
 * @returns {number[]} the new [vx, vy, vz]
 *
 * @example glide([0, 0, -6], [0, -0.5, -0.866], 2, 30)[2] // about -16.8: two seconds of a 30 degree dive take 6 b/s forward to nearly 17
 */
export function glide(v, look, dt, gravity, boost = false) {
  let out = v;
  for (let left = dt; left > 1e-9; left -= GLIDE_STEP) out = glideStep(out, look, Math.min(left, GLIDE_STEP), gravity, boost);
  return out;
}

/*
 * The hang glider: a rigid wing. It has lift and drag, so it flies at a speed of its own and stalls when it is too slow. Pitch (the look direction) sets
 * the angle of attack: nose below the flight path gives less lift (the wing dives and speeds up), nose above gives more (it zooms up and slows down),
 * and too far above or too slow the lift is gone (a stall: the wing drops until the speed is back). Bank (A and D) turns the heading and costs a little speed.
 * Air that rises (a thermal, see `thermalAt`) lifts the wing: all forces use the speed through the air, which is the ground speed minus the air's own motion.
 */

/** Speed (blocks/s) at which the wing carries the whole weight when the nose is along the flight path, and the glide ratio there (blocks forward per block of height lost). */
export const HANG_TRIM_SPEED = 34, HANG_GLIDE_RATIO = 7;
/** Below this speed (blocks/s) the wing starts to stall; at 60% of it the lift is gone. */
export const HANG_STALL_SPEED = 20, STALL_FLOOR = 0.6;
/** Angle of attack (radians, nose above the flight path) that doubles the lift, the most the lift grows to (times the weight at trim speed), and the angles between which a pitch stall fades the lift out. */
const ALPHA_DOUBLE = 0.25, LIFT_MAX = 1.8, ALPHA_STALL = [0.9, 1.4];
/** Share (per tuning step) by which the heading follows where you look: looser than the leaf wing, since a rigid wing turns by banking. */
const HANG_HEADING_FOLLOW = 0.08;
/** Share of speed lost per second while turning at the full bank (a turn bleeds speed). */
const TURN_DRAG = 0.1;
/** Turn rate (radians per second) at full bank, used by the player for A and D. */
export const HANG_TURN_RATE = 1.1;
/** Speed (blocks/s) at which the wing's own flutter drag equals gravity (it grows with the fifth power of the speed, so a dive tops out below it). */
export const HANG_DIVE_SPEED = 80, DIVE_DRAG_POWER = 5;
/** Horizontal speed (blocks/s) a launch gives along the heading: the run down the ramp, so the wing starts above its stall speed. */
export const HANG_LAUNCH_SPEED = 24;

/**
 * Pure function. The lift factor of a wing at an angle of attack and a speed: 1 at zero angle and trim speed, growing with the angle up to LIFT_MAX, gone in a stall
 * (nose far above the path, or speed below HANG_STALL_SPEED).
 *
 * @param {number} alpha - radians, positive is the nose above the flight path
 * @param {number} speed - blocks per second through the air
 * @returns {number} 0..LIFT_MAX
 *
 * @example hangLift(0, HANG_TRIM_SPEED) // 1: level at trim speed
 * @example hangLift(0.25, HANG_TRIM_SPEED) // 1.8: nose up gives more lift, up to the cap
 * @example hangLift(-0.3, HANG_TRIM_SPEED) // 0: nose well down, no lift
 * @example hangLift(0, 5) // 0: too slow, the wing has stalled
 * @example hangLift(0.8, HANG_TRIM_SPEED) // 1.8: a steep angle still lifts (a dive pulls out when you look down)
 * @example hangLift(1.6, HANG_TRIM_SPEED) // 0: nose far above the path, the wing has stalled
 */
export function hangLift(alpha, speed) {
  const growth = Math.min(LIFT_MAX, Math.max(0, 1 + alpha / ALPHA_DOUBLE));
  const pitchStall = 1 - smooth01((alpha - ALPHA_STALL[0]) / (ALPHA_STALL[1] - ALPHA_STALL[0]));
  const slowStall = smooth01((speed - HANG_STALL_SPEED * STALL_FLOOR) / (HANG_STALL_SPEED * (1 - STALL_FLOOR)));
  return growth * pitchStall * slowStall;
}

/** Pure function. A smooth 0..1 ramp of x (0 below 0, 1 above 1). @example smooth01(0.5) // 0.5 */
const smooth01 = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/**
 * Pure function. One step of the hang glider of at most `GLIDE_STEP` seconds. Velocity in blocks per second, `look` a unit vector (y up).
 *
 * @param {number[]} v - [vx, vy, vz] blocks per second (ground speed)
 * @param {number[]} look - unit look direction
 * @param {number} dt - seconds
 * @param {number} gravity - blocks per second squared
 * @param {object} [opts]
 * @param {number} [opts.turn] - bank, -1 (left) to 1 (right): costs speed
 * @param {number} [opts.rise] - blocks per second the air itself moves up (a thermal)
 * @param {boolean} [opts.boost] - a firework rocket is pushing
 * @returns {number[]} the new [vx, vy, vz]
 *
 * @example hangStep([0, 0, -34], [0, 0, -1], 0.05, 30) // [0, 0, -33.76]: at trim speed with the nose level the lift carries the weight; only the drag slows it
 * @example hangStep([0, -2, -4], [0, 0, -1], 0.05, 30)[1] // -3.50: far too slow, the wing is stalled and the fall speeds up
 */
export function hangStep(v, look, dt, gravity, {turn = 0, rise = 0, boost = false} = {}) {
  let [vx, vy, vz] = v;
  const ay = vy - rise, speed = Math.hypot(vx, ay, vz); // through the air
  if (speed > 1e-6) {
    const dx = vx / speed, dy = ay / speed, dz = vz / speed, c = Math.hypot(look[0], look[2]);
    const q = (speed / HANG_TRIM_SPEED) ** 2;
    let growth = 0; // lift factor before the stalls, for the drag
    if (c > 1e-6) {
      const nx = -look[1] * look[0] / c, ny = c, nz = -look[1] * look[2] / c; // the wing's up: the look direction pitched up by a quarter turn
      const along = nx * dx + ny * dy + nz * dz, across = Math.sqrt(1 - along * along); // how much of it is across the flight path
      if (across > 1e-3) {
        const alpha = Math.asin(Math.max(-1, Math.min(1, -along))); // positive: the air meets the wing from below (the nose is above the path)
        const lift = gravity * q * hangLift(alpha, speed) * dt / across;
        growth = Math.min(LIFT_MAX, Math.max(0, 1 + alpha / ALPHA_DOUBLE));
        vx += (nx - along * dx) * lift; vy += (ny - along * dy) * lift; vz += (nz - along * dz) * lift; // lift acts across the path
      }
    }
    const drag = Math.min(speed / dt, gravity * ((1 + growth * growth) * q / (2 * HANG_GLIDE_RATIO) + (speed / HANG_DIVE_SPEED) ** DIVE_DRAG_POWER) + TURN_DRAG * Math.abs(turn) * speed) * dt / speed;
    vx -= vx * drag; vy -= ay * drag; vz -= vz * drag;
  }
  vy -= gravity * dt;
  const hSpeed = Math.hypot(vx, vz), c = Math.hypot(look[0], look[2]);
  if (c > 0 && hSpeed > 0) {
    const follow = 1 - Math.pow(1 - HANG_HEADING_FOLLOW, TUNING_RATE * dt);
    vx += (look[0] / c * hSpeed - vx) * follow; vz += (look[2] / c * hSpeed - vz) * follow;
  }
  return boost ? boosted([vx, vy, vz], look, dt) : [vx, vy, vz];
}

/**
 * Pure function. Flies the hang glider `dt` seconds in steps of at most `GLIDE_STEP`.
 *
 * @param {number[]} v - [vx, vy, vz] blocks per second
 * @param {number[]} look - unit look direction
 * @param {number} dt - seconds
 * @param {number} gravity
 * @param {object} [opts] - as `hangStep`
 * @returns {number[]} the new [vx, vy, vz]
 *
 * @example hang([0, 0, -34], [0, -0.12, -0.99], 10, 30) // [0, -4.87, -31.45]: ten seconds of a gentle nose-down glide: about 32 blocks/s forward, 5 down (6.5 to 1)
 */
export function hang(v, look, dt, gravity, opts) {
  let out = v;
  for (let left = dt; left > 1e-9; left -= GLIDE_STEP) out = hangStep(out, look, Math.min(left, GLIDE_STEP), gravity, opts);
  return out;
}

/*
 * Thermals: columns of rising air over sunlit ground. A pure function of the position, the clock and the sun, so every player in a world feels the same ones and nothing is stored.
 * The world is cut in square cells; a share of them hold one thermal (a round column that swells and fades with a slow pulse).
 */

/** Size (blocks) of a thermal cell; the largest thermal radius (a column never leaves its cell: its centre keeps this far from the cell edge). */
export const THERMAL_CELL = 64, THERMAL_RADIUS = [10, 20];
/** Share of cells that hold a thermal, the speed (blocks/s) the air rises at the middle at the strongest, and the length of a pulse in seconds (shortest, longest). */
const THERMAL_SHARE = 0.4, THERMAL_PEAK = 7, THERMAL_PULSE = [40, 90];
/** Height above the ground (blocks) where thermals begin to fade and where they are gone. */
export const THERMAL_FADE = [120, 260];

/**
 * Pure function. How fast the air rises (blocks/s) at a point: 0 outside a thermal, at night, and under a cloud-free sun it can reach THERMAL_PEAK at the middle.
 *
 * @param {number} x @param {number} z - world position
 * @param {number} seconds - the clock (thermals pulse)
 * @param {number} sun - daylight 0..1 (0 at night: the ground has not warmed)
 * @param {number} [seed] - world seed as an integer
 * @returns {number} blocks per second, 0..THERMAL_PEAK
 *
 * @example thermalAt(0, 0, 0, 0) // 0: night
 * @example thermalAt(-296, -1192, 20, 1, 3) // 6.71: the middle of a strong thermal (seed 3, 20 s into the game, full sun)
 * @example thermalAt(-296, -1192, 20, 0.5, 3) // 3.35: half the sun, half the lift
 */
export function thermalAt(x, z, seconds, sun, seed = 0) {
  if (sun <= 0) return 0;
  const cx = Math.floor(x / THERMAL_CELL), cz = Math.floor(z / THERMAL_CELL), roll = k => rand01(hash3(seed, cx, cz, 7100 + k));
  if (roll(0) >= THERMAL_SHARE) return 0;
  const radius = lerp(THERMAL_RADIUS[0], THERMAL_RADIUS[1], roll(1)), room = THERMAL_CELL - 2 * THERMAL_RADIUS[1];
  const mx = (cx + (THERMAL_RADIUS[1] + room * roll(2)) / THERMAL_CELL) * THERMAL_CELL, mz = (cz + (THERMAL_RADIUS[1] + room * roll(3)) / THERMAL_CELL) * THERMAL_CELL;
  const edge = smoothstep(radius, 0, Math.hypot(x - mx, z - mz));
  if (edge === 0) return 0;
  const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * (seconds / lerp(THERMAL_PULSE[0], THERMAL_PULSE[1], roll(4)) + roll(5)));
  return THERMAL_PEAK * (0.5 + 0.5 * roll(6)) * edge * pulse * sun;
}

/**
 * Pure function. Share (0..1) of a thermal that is left at a height above the ground: full near the ground, gone at THERMAL_FADE[1].
 *
 * @example thermalFade(50) // 1
 * @example thermalFade(190) // 0.5
 * @example thermalFade(400) // 0
 */
export const thermalFade = height => 1 - smoothstep(THERMAL_FADE[0], THERMAL_FADE[1], height);
