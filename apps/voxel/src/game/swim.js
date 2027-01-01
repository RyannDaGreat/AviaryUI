/**
 * Fast swimming, the convention of block games: sprint in water (double-tap forward, or hold the sprint key, while moving forward) and the player
 * lies flat and swims where they look, up and down too. Lying flat the body is SWIM.height tall, so it fits through a gap one block high; it
 * stands up again only where there is room (out of water in a low gap it crawls: Sneak at the mouth of a one block gap lies the player down, `lowGapAhead`). Without sprint the player treads water as before (player.js):
 * jump rises, sneak sinks.
 *
 * player.js calls `updateSwim` once a step (after the sprint state is known) and `swimVelocity` for the motion; the eye and the camera bob come
 * from `swimEye` and `swimBob`; each stroke is reported as a "swim_stroke" event, and the game plays the sound and the bubbles (`strokeEffects`).
 */
import {fitsAt} from "./physics.js";

export const SWIM = {
  /** Body height while lying flat (blocks): below one block, so a one-block gap of water is passable. */
  height: 0.6,
  /** Eye height above the feet while lying flat (blocks). */
  eye: 0.4,
  /** Top speed along the look direction (blocks per second): faster than walking (4.4), slower than a sprint on land (6.6). */
  speed: 5.4,
  /** How quickly the velocity follows the swimmer's wish (1 / seconds): the water's drag. About 0.75 s to full speed, as long to glide to a stop. */
  response: 4,
  /** Strokes per second at top speed (the camera bob and the stroke sound follow it). */
  strokes: 1.3,
  /** Camera bob of a stroke, blocks up and down. */
  bob: 0.05,
};
/** Bubbles of an underwater stroke: count, spread speed (blocks per second), size, life (seconds), and how fast they rise (negative gravity). */
const BUBBLES = {count: 5, speed: 0.6, size: 0.07, life: 1.4, lift: -3, rgb: [0.78, 0.9, 1]};
/** Volume of the stroke sound under water and at the surface. */
const STROKE_VOLUME = {under: 0.35, surface: 0.6};

/**
 * Pure function. The swimmer's wished velocity: along the look direction for forward, sideways in the level plane for strafing, at `speed`.
 * At the surface (head out of the water) it does not climb: the swimmer skims along instead of leaping out.
 *
 * @param {number[]} dir - unit look direction [x, y, z]
 * @param {number} yaw - radians (0 looks toward -z)
 * @param {number} fwd - 1 forward, -1 back, 0 none
 * @param {number} side - 1 right, -1 left, 0 none
 * @param {number} speed - blocks per second
 * @param {boolean} headOut - the head is above the water
 * @returns {number[]} [vx, vy, vz]
 *
 * @example swimWish([0, 0, -1], 0, 1, 0, 5, false) // [0, 0, -5]: straight ahead
 * @example swimWish([0, -0.6, -0.8], 0, 1, 0, 5, false).map(v => +v.toFixed(2)) // [0, -3, -4]: looking down, it dives
 * @example swimWish([0, 0.6, -0.8], 0, 1, 0, 5, true).map(v => +v.toFixed(2)) // [0, 0, -4]: at the surface it does not climb out
 */
export function swimWish(dir, yaw, fwd, side, speed, headOut) {
  const sx = Math.cos(yaw) * side, sz = -Math.sin(yaw) * side;
  let x = dir[0] * fwd + sx, y = dir[1] * fwd, z = dir[2] * fwd + sz;
  const len = Math.hypot(x, y, z);
  if (len > 1) { x /= len; y /= len; z /= len; }
  if (headOut && y > 0) y = 0;
  return [x * speed, y * speed, z * speed];
}

/**
 * Pure function. The velocity after `dt` seconds of drag toward a wished velocity: an exponential approach, so speeding up and gliding to a stop are both smooth and
 * the same at any frame rate.
 *
 * @param {number[]} v - [vx, vy, vz] now
 * @param {number[]} wish - [vx, vy, vz] wished
 * @param {number} dt - seconds
 * @param {number} [response] - 1 / seconds
 * @returns {number[]}
 *
 * @example swimVelocity([0, 0, 0], [0, 0, -5], 1, 3).map(v => +v.toFixed(2)) // [0, 0, -4.75]: about 95 % of the way in one second (response 3)
 * @example swimVelocity([0, 0, -5], [0, 0, 0], 0.05).map(v => +v.toFixed(2)) // [0, 0, -4.09]: it glides on when you stop
 */
export function swimVelocity(v, wish, dt, response = SWIM.response) {
  const k = 1 - Math.exp(-response * dt);
  return [v[0] + (wish[0] - v[0]) * k, v[1] + (wish[1] - v[1]) * k, v[2] + (wish[2] - v[2]) * k];
}

/**
 * Treading water (swimming without the fast swim): vertical speeds (blocks per second) the body aims for, and how fast it gets there (blocks per second squared).
 * Jump rises, sneak sinks fast, and with neither the body sinks slowly. Shared by the player (player.js) and the villagers' bodies (frontier/world/bodies.js).
 */
export const TREAD = {rise: 3.2, sink: 1.8, sneakSink: 3.6, accel: 26};
/** Pulling out onto a bank: a block this high above the feet (and a little ahead) with room above it, the swimmer is pulled out with this upward speed (blocks per second): enough for a jump of a bit over a block. */
export const POOL_EXIT = {rise: 1.05, reach: 0.3, speed: 9};

/**
 * Pure function. A value moved toward a target by at most `accel * dt`: the linear approach the player's walk and swim use for each velocity component.
 *
 * @param {number} v - now @param {number} target @param {number} accel - per second squared @param {number} dt - seconds
 * @returns {number}
 *
 * @example approachVelocity(0, 2.4, 9, 0.1) // 0.9: nine blocks per second squared for a tenth of a second
 * @example approachVelocity(2, 2.4, 9, 0.1) // 2.4: it arrives, it does not overshoot
 */
export function approachVelocity(v, target, accel, dt) {
  const step = accel * dt;
  return v + Math.max(-step, Math.min(step, target - v));
}

/**
 * Pure function. The vertical speed of a body treading water after `dt` seconds: it aims for TREAD.rise with jump, -TREAD.sneakSink with sneak, else -TREAD.sink.
 *
 * @param {number} vy - blocks per second @param {boolean} jump @param {boolean} sneak @param {number} dt - seconds
 * @returns {number}
 *
 * @example treadVy(0, false, false, 0.05) // -1.3: a body at rest starts to sink (26 * 0.05)
 * @example treadVy(0, true, false, 1) // 3.2: jump held, it rises at 3.2
 */
export function treadVy(vy, jump, sneak, dt) {
  return approachVelocity(vy, jump ? TREAD.rise : sneak ? -TREAD.sneakSink : -TREAD.sink, TREAD.accel, dt);
}

/**
 * Pure function. One step of a body treading water: horizontal velocity approaches `wish * speed` (plus the stream that carries it) at `accel`, vertical velocity by `treadVy`.
 * The player and a villager's body both move this way in water (it is the player's own rule, taken out of player.js).
 *
 * @param {number[]} v - [vx, vy, vz] now
 * @param {{stream: number[]|null}} env - surroundings (physics.js); stream = [vx, vz] of running water
 * @param {{x: number, z: number, jump: boolean, sneak: boolean}} wish - x, z the horizontal direction wished (length 0..1), jump and sneak as held keys
 * @param {number} dt - seconds
 * @param {{speed: number, accel: number}} p - top speed and acceleration in water (PLAYER.swim, PLAYER.waterAccel)
 * @returns {number[]} [vx, vy, vz]
 *
 * @example swimStep([0, 0, 0], {stream: null}, {x: 1, z: 0, jump: false, sneak: false}, 0.1, {speed: 2.4, accel: 9}).map(v => +v.toFixed(2)) // [0.9, -1.8, 0]
 * @example swimStep([2.4, 0, 0], {stream: [0, 1]}, {x: 1, z: 0, jump: true, sneak: false}, 1, {speed: 2.4, accel: 9}) // [2.4, 3.2, 1]: the stream carries it sideways
 */
export function swimStep(v, env, wish, dt, {speed, accel}) {
  const stream = env.stream ?? [0, 0];
  return [approachVelocity(v[0], wish.x * speed + stream[0], accel, dt), treadVy(v[1], wish.jump, wish.sneak, dt), approachVelocity(v[2], wish.z * speed + stream[1], accel, dt)];
}

/**
 * Query. Whether a body swimming against a bank is pulled out onto it: it fits POOL_EXIT.rise higher and POOL_EXIT.reach ahead (the block ahead has a top within reach and room over it).
 *
 * @param {object} world - for the room test @param {object} body - {x, y, z, w, h} @param {number} ux @param {number} uz - the horizontal direction wished
 * @returns {boolean}
 * @example canPullOut(world, {x: 5.5, y: 39, z: 5.5, w: 0.6, h: 1.25}, 1, 0) // true when the cell east of it is a bank one block up with air over it (untested here: needs a world)
 */
export function canPullOut(world, body, ux, uz) {
  return fitsAt(world, body, ux * POOL_EXIT.reach, POOL_EXIT.rise, uz * POOL_EXIT.reach);
}

/**
 * Pure function. The camera bob of a swim stroke at a stroke phase (0..1 is one stroke), blocks.
 *
 * @example swimBob(0) // 0
 * @example swimBob(0.25) // 0.05: the top of a stroke
 */
export const swimBob = phase => SWIM.bob * Math.sin(phase * Math.PI * 2);

/**
 * Pure function. Whether a player starts fast swimming this step: in water, sprinting forward (double tap or the sprint key), not sneaking or flying, not too hungry.
 *
 * @param {{inWater: boolean, sprintHeld: boolean, fwd: number, sneaking: boolean, flying: boolean, fed: boolean}} s
 * @returns {boolean}
 *
 * @example startsSwim({inWater: true, sprintHeld: true, fwd: 1, sneaking: false, flying: false, fed: true}) // true
 * @example startsSwim({inWater: false, sprintHeld: true, fwd: 1, sneaking: false, flying: false, fed: true}) // false: on land it is a sprint
 */
export const startsSwim = s => s.inWater && s.sprintHeld && s.fwd > 0 && !s.sneaking && !s.flying && s.fed;

/** How far ahead (blocks) a sneaking player looks for a gap one block high to crawl into: past the body's own half width, so the mouth of the gap is in reach. */
const CRAWL_REACH = 0.7;

/**
 * Query. Whether the body, moving where it faces, meets a gap too low to stand in but high enough to lie in (a vent, a crawl space): a flat body fits one
 * step ahead and a standing body does not.
 *
 * @param {object} world - for the room test
 * @param {{x: number, y: number, z: number, w: number}} body - feet position and width
 * @param {number} yaw - facing (0 looks toward -z)
 * @param {number} standHeight - the standing body height
 * @returns {boolean}
 * @example lowGapAhead(world, {x: 5.5, y: 41, z: 5.5, w: 0.6}, 0, 1.8) // true when the cell north of it is open one block high only (untested here: needs a world)
 */
export function lowGapAhead(world, body, yaw, standHeight) {
  const dx = -Math.sin(yaw) * CRAWL_REACH, dz = -Math.cos(yaw) * CRAWL_REACH;
  return fitsAt(world, {...body, h: SWIM.height}, dx, 0, dz) && !fitsAt(world, {...body, h: standHeight}, dx, 0, dz);
}

/**
 * Command. One step of the swim state of a player: starts and ends fast swimming, lies the body flat or stands it up (only where a full-height body fits),
 * advances the stroke phase and reports strokes ("swim_stroke" {underwater, x, y, z}).
 * Changes player.swimming, player.swimPhase, player.body.h.
 *
 * @param {object} player - Player (body, swimming, swimPhase, underwater, flying, sneaking)
 * @param {object} world - for the room test
 * @param {{water: boolean}} env - surroundings of the body (physics.js)
 * @param {{fwd: number, sprintHeld: boolean, fed: boolean, standHeight: number, dt: number, emit: (type: string, data?: object) => void}} o
 */
export function updateSwim(player, world, env, {fwd, sprintHeld, fed, standHeight, dt, emit}) {
  const b = player.body;
  player.swimming = startsSwim({inWater: env.water, sprintHeld, fwd, sneaking: player.sneaking, flying: player.flying, fed}); // the same test keeps it going: it ends when sprint or forward is let go, or the water is left
  const gap = b.onGround && !player.flying && !env.water && lowGapAhead(world, b, player.yaw, standHeight), crawling = player.sneaking && gap; // Shift at the mouth of a one block gap: lie down and crawl in
  if (gap && !player.sneaking && !player.crawlHinted) { player.crawlHinted = true; emit("crawl_gap"); } // said once a session, to whoever walks up to a vent
  if (player.swimming || crawling) b.h = SWIM.height;
  else if (b.h !== standHeight && fitsAt(world, {...b, h: standHeight}, 0, 0, 0)) b.h = standHeight; // stands up only where it fits: in a low gap it stays flat (and crawls on land)
  if (!player.swimming) { player.swimPhase = 0; return; }
  const before = player.swimPhase, speed = Math.hypot(b.vx, b.vy, b.vz);
  player.swimPhase += dt * SWIM.strokes * Math.min(1, speed / SWIM.speed);
  if (Math.floor(player.swimPhase) > Math.floor(before)) emit("swim_stroke", {underwater: player.underwater, x: b.x, y: b.y, z: b.z});
}

/**
 * Pure function. Whether a body lies flat (lower than standing), from its height.
 *
 * @param {{h: number}} body
 * @param {number} standHeight
 * @returns {boolean}
 *
 * @example lyingFlat({h: 0.6}, 1.8) // true
 */
export const lyingFlat = (body, standHeight) => body.h < standHeight;

/**
 * Command. Sound and bubbles of one stroke (the game's "swim_stroke" player event): a splash at the surface, a muffled stroke and a few rising bubbles under water.
 *
 * @param {object} game - needs sound(name, x, y, z, opts) and particles.burst(p, rgb, count, speed, size, life, gravity)
 * @param {{underwater: boolean, x: number, y: number, z: number}} data
 */
export function strokeEffects(game, data) {
  game.sound("swim", data.x, data.y, data.z, {volume: data.underwater ? STROKE_VOLUME.under : STROKE_VOLUME.surface});
  if (data.underwater) game.particles.burst([data.x, data.y + SWIM.eye, data.z], BUBBLES.rgb, BUBBLES.count, BUBBLES.speed, BUBBLES.size, BUBBLES.life, BUBBLES.lift);
}
