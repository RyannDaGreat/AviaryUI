/**
 * Riding an animal: the pure rules (which way the rider wants to go, how the mount speeds up and turns, where the rider gets off) and the
 * command that moves a mount one step. The Farm (runtime.js) owns who rides what and pins the player to the saddle.
 */
import {moveBody} from "../physics.js";
import {angleDiff} from "../enemies/kit.js";
import {findStandSpot, isWaterId} from "../animals.js";
import {clamp} from "../noise.js";
import {takeoffSpeed} from "../jumpfloor.js";

/** Blocks per second squared a mount speeds up with on the ground and in the air. */
const GROUND_ACCEL = 18, AIR_ACCEL = 5;
/** How fast a mount turns toward where it is steered (1 / seconds). */
const TURN_RATE = 7;
/** Gravity of the walkers (blocks per second squared) and the fastest fall; the same as the creatures of mobs.js. */
const GRAVITY = 26, TERMINAL = 45;
/** A mount in water floats up at this speed, and goes at this share of its speed. */
const FLOAT_SPEED = 2.2, WATER_SHARE = 0.5;
/** Running (the sprint key) multiplies the mount's speed by this. */
const GALLOP = 1.35;
/** Highest ledge a mount walks up without a jump (blocks), as the horse of animals.js does. */
const STEP = 1.05;
/** Where a rider gets off, tried in order: right, left, behind, in front (blocks from the mount's middle, along its right and its front). */
const GET_OFF_SIDES = [[1, 0], [-1, 0], [0, 1.2], [0, -1.2]];
/** How far (blocks) above its back a rider is put when nowhere beside the mount is free. */
const GET_OFF_LIFT = 0.3;

/**
 * Pure function. The direction a rider steers: forward and back along the view yaw, left and right across it. Length is 1 (or 0 with no keys).
 *
 * @param {number} yaw - view heading in radians (0 looks toward -z, as the player's)
 * @param {number} fwd - 1 forward, -1 back, 0 none
 * @param {number} side - 1 right, -1 left, 0 none
 * @returns {[number, number]} [x, z] unit vector, or [0, 0]
 *
 * @example wishOf(0, 1, 0) // [0, -1]
 * @example wishOf(0, 0, 1) // [1, -0]
 * @example wishOf(0, 0, 0) // [0, 0]
 */
export function wishOf(yaw, fwd, side) {
  const x = -Math.sin(yaw) * fwd + Math.cos(yaw) * side, z = -Math.cos(yaw) * fwd - Math.sin(yaw) * side, len = Math.hypot(x, z);
  return len > 0 ? [x / len, z / len] : [0, 0];
}

/**
 * Pure function. A value moved toward a target by at most `step`.
 *
 * @example approach(0, 10, 3) // 3
 * @example approach(9, 10, 3) // 10
 * @example approach(5, 0, 2) // 3
 */
export const approach = (value, target, step) => value + clamp(target - value, -step, step);

/**
 * Pure function. The spots beside a mount where a rider may get off, in the order to try them.
 *
 * @param {number} x @param {number} z - the mount's middle
 * @param {number} yaw - the mount's heading
 * @returns {[number, number][]} [x, z] pairs
 *
 * @example getOffSpots(0, 0, 0)[0] // [1, 0]
 * @example getOffSpots(0, 0, 0).length // 4
 */
export function getOffSpots(x, z, yaw) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  return GET_OFF_SIDES.map(([right, back]) => [x + cos * right + sin * back, z - sin * right + cos * back]);
}

/**
 * Query. Where a rider stands after getting off: the first free spot beside the mount, else on top of it.
 *
 * @param {object} world
 * @param {{x: number, y: number, z: number, h: number}} body - the mount's body
 * @param {number} yaw - the mount's heading
 * @returns {[number, number, number]} [x, y, z] feet position
 */
export function getOffAt(world, body, yaw) {
  for (const [x, z] of getOffSpots(body.x, body.z, yaw)) {
    const y = findStandSpot(world, Math.floor(x), Math.floor(body.y), Math.floor(z));
    if (y !== null) return [x, y, z];
  }
  return [body.x, body.y + body.h + GET_OFF_LIFT, body.z];
}

/**
 * Command. Moves a mount one step as its rider steers it: speeds up toward where the rider wants to go, turns to face it, falls, floats in
 * water, jumps when asked. Sets the creature's body, yaw, `dir`, `speedNow` and `state` ("ridden").
 *
 * @param {object} world
 * @param {object} m - the creature (mobs.js Mob)
 * @param {{speed: number, jump: number}} stats - this animal's riding numbers (uses.js rideStats)
 * @param {{wish: [number, number], gallop: boolean, jump: boolean}} steer - what the rider asks for
 * @param {number} dt - seconds
 * @returns {boolean} whether it jumped this step
 */
export function stepMount(world, m, stats, steer, dt) {
  const b = m.body, water = isWaterId(world.getBlock(Math.floor(b.x), Math.floor(b.y + 0.2), Math.floor(b.z)));
  const pace = stats.speed * (steer.gallop ? GALLOP : 1) * (water ? WATER_SHARE : 1), accel = (b.onGround || water ? GROUND_ACCEL : AIR_ACCEL) * dt;
  b.vx = approach(b.vx, steer.wish[0] * pace, accel); b.vz = approach(b.vz, steer.wish[1] * pace, accel);
  if (steer.wish[0] || steer.wish[1]) { m.dir = Math.atan2(-steer.wish[0], -steer.wish[1]); m.yaw += angleDiff(m.dir, m.yaw) * Math.min(1, dt * TURN_RATE); }
  let jumped = false;
  if (water) b.vy = approach(b.vy, FLOAT_SPEED, 20 * dt);
  else b.vy = Math.max(b.vy - GRAVITY * (world.terrain?.gravityScale ?? 1) * dt, -TERMINAL);
  if (steer.jump && b.onGround) { b.vy = takeoffSpeed(stats.jump, GRAVITY, world.terrain?.gravityScale ?? 1); b.onGround = false; jumped = true; }
  moveBody(world, b, b.vx * dt, b.vy * dt, b.vz * dt, {step: m.def.step ?? STEP});
  if (b.hitWall) { b.vx *= 0.5; b.vz *= 0.5; }
  m.speedNow = Math.hypot(b.vx, b.vz); m.state = "ridden";
  return jumped;
}
