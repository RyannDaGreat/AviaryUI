// Smooth creature motion, shared by every creature that Mobs.animate draws (gnomes, animals, horses, people, enemies).
// It is render-side only: the physics body (m.body) and the AI heading (m.yaw) stay exactly as the AI and moveBody left them. The model follows them:
//  - its heading turns at a stated rate (shortest way round), so a 180 degree turn takes several frames and never wraps the wrong way;
//  - its height eases after a ground-to-ground step (a hop up a block, a drop down a stair) instead of popping, with a small hop arc on the way up;
//  - it stretches when it leaves the ground and squashes when it lands from a drop;
//  - its leg phase is driven by the distance it really moved, so feet do not slide.
// The state lives in `m.motion` (made by newMotion, advanced by stepMotion once per animate).

/** Turn rates of a model's heading, radians per second, by creature class (the class is chosen by body height, see turnRateFor). Small ones are quick, big ones are heavy. A 180 degree turn takes 0.13 s, 0.29 s and 0.52 s. */
export const TURN_RATE = {small: 24, medium: 11, large: 6};
/** Body heights (blocks) that divide the classes: under SMALL_HEIGHT is small (rabbit, bird, puddlehop), from LARGE_HEIGHT up is large (horse 1.7, giants); a gnome (1.25) is medium. */
export const SMALL_HEIGHT = 0.7, LARGE_HEIGHT = 1.5;
/** Proportional gain of the turn (1/s): near the target the heading eases out instead of stopping at the rate cap. */
const TURN_EASE = 16;

/** A height change under one texel (1/16 block) is under a pixel of the block textures: it is not worth easing. */
const TEXEL = 1 / 16;
/** A ground-to-ground height change above this is a teleport (a portal, a respawn, a script), not a walk: the model snaps. The tallest legal step is 1.05 blocks (horses, goats, boulderbacks). */
const SMOOTH_STEP_MAX = 2;
/** Seconds the model takes to catch up with a step: STEP_BASE_TIME plus STEP_TIME_PER_BLOCK per block of height. A half block takes 0.21 s, a whole block 0.32 s. */
const STEP_BASE_TIME = 0.1, STEP_TIME_PER_BLOCK = 0.22;
/** Extra height of the hop arc on a step up, as a fraction of the step: a block step lifts the feet 0.3 blocks above the target on the way up. */
const HOP_FRACTION = 0.3;
/** Slope bounds of the easing curves: smoothstep (the way up) has a peak slope of 1.5, the fall curve s*s (the way down) has 2. Used by offsetRate. */
const UP_PEAK_SLOPE = 1.5, DOWN_PEAK_SLOPE = 2;

/** Moves faster than this over one frame are a teleport: 1 block plus 12 blocks per second (the fastest walker, the Boulderback charge, runs at 11). Falling is allowed 50 blocks per second (the fall speed limit is 45). */
const TELEPORT_BASE = 1, TELEPORT_SPEED = 12, TELEPORT_FALL = 50;

/** A drop lands with a squash only from this fall speed up, blocks per second: the speed after a 1 block fall under gravity 26 (sqrt(2 * 26 * 1) = 7.2). A step down a stair is not a landing. */
const LAND_MIN_SPEED = 7.2;
/** Squash depth per block per second of fall speed, and its ceiling: past 30 % the model would flatten into the floor. */
const SQUASH_PER_SPEED = 0.02, SQUASH_MAX = 0.3;
/** Seconds of the landing squash (down and back) and of the take-off stretch, and the stretch's height gain. */
const SQUASH_TIME = 0.2, STRETCH_TIME = 0.12, STRETCH = 0.1;
/** A squashed model bulges sideways by this share of the squash, so its volume is nearly kept. */
const BULGE = 0.5;

/**
 * Pure function. The heading class of a body height, as a turn rate in radians per second.
 *
 * @param {number} height - body height in blocks
 * @returns {number}
 * @example turnRateFor(0.45) // 24 (a puddlehop)
 * @example turnRateFor(1.25) // 11 (a gnome)
 * @example turnRateFor(1.7) // 6 (a horse)
 */
export const turnRateFor = height => height < SMALL_HEIGHT ? TURN_RATE.small : height < LARGE_HEIGHT ? TURN_RATE.medium : TURN_RATE.large;

/**
 * Pure function. An angle wrapped to [-PI, PI].
 *
 * @param {number} a - radians
 * @returns {number}
 * @example wrap(3 * Math.PI / 2) // -1.5707963267948966
 * @example wrap(-3 * Math.PI) // -3.141592653589793 or 3.141592653589793 (half a turn either way)
 */
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Pure function. One step of a heading towards a target the short way round, at most `rate * dt` radians, easing out near the target.
 * The result is not wrapped: it differs from `cur` by the step.
 *
 * @param {number} cur - heading now, radians (yaw 0 faces -z)
 * @param {number} want - heading wanted, radians (any multiple of a turn)
 * @param {number} rate - fastest turn, radians per second
 * @param {number} dt - seconds
 * @returns {number} the new heading
 * @example turnToward(0, Math.PI, 11, 1 / 60) // 0.18333333333333332 (a 180 degree turn starts at the rate: 11 rad/s)
 * @example turnToward(0, 2 * Math.PI - 0.1, 11, 1 / 60) // -0.026666666666666665 (the short way round: backwards, not 6 radians forwards)
 * @example turnToward(1, 1.001, 11, 1 / 60) // 1.000266 (a tiny difference is closed smoothly, not snapped)
 */
export function turnToward(cur, want, rate, dt) {
  const diff = wrap(want - cur), limit = rate * dt;
  return cur + Math.max(-limit, Math.min(limit, diff * Math.min(1, dt * TURN_EASE)));
}

/**
 * Pure function. The smoothstep curve 0..1.
 * @param {number} s - 0..1
 * @returns {number}
 * @example smooth(0.5) // 0.5
 * @example smooth(0.25) // 0.15625
 */
const smooth = s => s * s * (3 - 2 * s);

/**
 * Pure function. The height of the model above its body at the current moment of a step (negative: below the body, still catching up; positive: above it, still falling).
 * Going up the model rises along a smoothstep and adds a hop arc; going down it falls along s*s (gravity).
 *
 * @param {{start: number, t: number, dur: number, arc: number}} st - the step: height offset at its start, seconds into it, its length in seconds (0 = none), the hop arc height
 * @returns {number} blocks
 * @example stepOffset({start: -1, t: 0, dur: 0.32, arc: 0.3}) // -1 (just stepped up one block: the model still stands on the lower block)
 * @example stepOffset({start: -1, t: 0.16, dur: 0.32, arc: 0.3}) // -0.2 (half way: half the rise and the top of the hop arc)
 * @example stepOffset({start: 0.5, t: 0.1, dur: 0.2, arc: 0}) // 0.375 (a drop of half a block, half way in time: a quarter of the fall is done, falling accelerates)
 * @example stepOffset({start: -1, t: 0, dur: 0, arc: 0}) // 0 (no step)
 */
export function stepOffset({start, t, dur, arc}) {
  if (dur <= 0) return 0;
  const s = Math.min(1, t / dur);
  return start * (1 - (start < 0 ? smooth(s) : s * s)) + arc * Math.sin(Math.PI * s);
}

/**
 * Pure function. The fastest the model's height offset can change, blocks per second, during a step: what the easing bound of the tests is built from.
 *
 * @param {{start: number, dur: number, arc: number}} st
 * @returns {number}
 * @example offsetRate({start: -1, dur: 0.32, arc: 0.3}) // 7.63 (about)
 * @example offsetRate({start: 0, dur: 0, arc: 0}) // 0
 */
export function offsetRate({start, dur, arc}) {
  if (dur <= 0) return 0;
  return ((start < 0 ? UP_PEAK_SLOPE : DOWN_PEAK_SLOPE) * Math.abs(start) + arc * Math.PI) / dur;
}

/**
 * Pure function. Fresh motion state; the first stepMotion call snaps it to the body.
 *
 * @returns {object}
 * @example newMotion().ready // false
 */
export const newMotion = () => ({
  ready: false, x: 0, y: 0, z: 0, ground: false, yaw: 0,
  start: 0, t: 0, dur: 0, arc: 0, offset: 0, stepped: 0, // the height step in progress; `stepped` is the height jump of this frame's body (0 on most frames)
  moved: 0, // blocks walked this frame
  fall: 0, squashT: -1, squashDepth: 0, stretchT: -1, // fall speed of the air time so far; clocks of the landing squash and the take-off stretch (-1 = off)
  scaleY: 1, scaleXZ: 1, scaled: false,
});

/**
 * Command. Moves the motion state one frame on: reads the body's new position, starts a step when the feet jumped, advances the easing, the squash and the heading.
 * Writes only to `st`, never to the body.
 *
 * @param {object} st - newMotion() state, updated in place
 * @param {{x: number, y: number, z: number, onGround: boolean}} body - the physics body, read only
 * @param {number} yaw - heading the AI wants, radians (yaw 0 faces -z)
 * @param {number} rate - turn rate, radians per second
 * @param {number} dt - seconds since the last call
 * @param {{free?: boolean, squash?: boolean}} [opts] - `free`: something else carries this creature (a rider, a sled), so snap to it; `squash`: false for flyers and swimmers
 * @returns {object} st
 */
export function stepMotion(st, body, yaw, rate, dt, {free = false, squash = true} = {}) {
  const dx = body.x - st.x, dz = body.z - st.z, dy = body.y - st.y;
  const walked = Math.hypot(dx, dz);
  const teleported = !st.ready || free || walked > TELEPORT_BASE + TELEPORT_SPEED * dt || Math.abs(dy) > TELEPORT_BASE + TELEPORT_FALL * dt;
  if (teleported) { Object.assign(st, newMotion(), {ready: true, x: body.x, y: body.y, z: body.z, ground: body.onGround, yaw, scaled: st.scaled}) /* the group may still wear our squash: applyScale gives it back */; return st; }
  st.stepped = 0; st.moved = walked;
  const walking = st.ground && body.onGround;
  if (walking && Math.abs(dy) >= TEXEL) { // the feet jumped from one ground to another (a step up, a stair down)
    if (Math.abs(dy) <= SMOOTH_STEP_MAX) {
      st.start = st.offset - dy; st.t = 0; st.dur = STEP_BASE_TIME + STEP_TIME_PER_BLOCK * Math.abs(st.start); st.arc = dy > 0 ? HOP_FRACTION * dy : 0; st.stepped = dy; // the model starts where it was
    } else Object.assign(st, {start: 0, t: 0, dur: 0, arc: 0, offset: 0}); // too big to be a step: it snaps
  }
  if (st.dur > 0) { st.t += dt; if (st.t >= st.dur) st.dur = 0; }
  st.offset = stepOffset(st);
  if (squash) {
    if (st.ground && !body.onGround && dy > 0) st.stretchT = 0; // took off upwards
    if (!body.onGround) st.fall = Math.max(st.fall, -dy / dt);
    else if (!st.ground) { // landed
      if (st.fall >= LAND_MIN_SPEED) { st.squashT = 0; st.squashDepth = Math.min(SQUASH_MAX, st.fall * SQUASH_PER_SPEED); }
      st.fall = 0;
    }
    st.scaleY = 1; st.scaleXZ = 1;
    if (st.stretchT >= 0) { const k = Math.sin(Math.PI * st.stretchT / STRETCH_TIME) * STRETCH; st.scaleY += k; st.scaleXZ -= k * BULGE; st.stretchT = st.stretchT + dt >= STRETCH_TIME ? -1 : st.stretchT + dt; }
    if (st.squashT >= 0) { const k = Math.sin(Math.PI * st.squashT / SQUASH_TIME) * st.squashDepth; st.scaleY -= k; st.scaleXZ += k * BULGE; st.squashT = st.squashT + dt >= SQUASH_TIME ? -1 : st.squashT + dt; }
  }
  st.yaw = turnToward(st.yaw, yaw, rate, dt);
  st.x = body.x; st.y = body.y; st.z = body.z; st.ground = body.onGround;
  return st;
}

/**
 * Command. Puts the squash on a model group: scales it from its feet, and gives the scale back to 1 when the squash ends. A group whose scale something else owns (a capture pop, a boss) is left alone.
 *
 * @param {object} st - motion state
 * @param {{scale: {x: number, y: number, z: number, set: Function}}} group - the model's three.js group (origin at the feet)
 */
export function applyScale(st, group) {
  const active = st.scaleY !== 1 || st.scaleXZ !== 1;
  if (!st.scaled && (group.scale.x !== 1 || group.scale.y !== 1 || group.scale.z !== 1)) return; // somebody else's scale
  if (active) { group.scale.set(st.scaleXZ, st.scaleY, st.scaleXZ); st.scaled = true; }
  else if (st.scaled) { group.scale.set(1, 1, 1); st.scaled = false; }
}
