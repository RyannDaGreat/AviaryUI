/**
 * Moving a crew gnome by hand. The creature manager skips a creature with `crew` set (mobs.js update), so the crew runtime walks it: the same
 * steering, gravity, step and jump as a creature's own walk (mobs.js `think`), toward a point, with the world's collision (the real ship's hull and
 * steps included). `pose` then bends the arms and legs for what it is doing, over the walk the manager's `animate` has just drawn.
 */
import {moveBody} from "../../physics.js";
import {clamp} from "../../noise.js";
import {angleDiff} from "../../enemies/kit.js";

/** Steering and falling, as in mobs.js: blocks per second per second on the ground and in the air, gravity, the fastest fall, the jump over a one-block step, the ledge a walk climbs, how fast the body turns (per second). */
const ACCEL_GROUND = 22, ACCEL_AIR = 5, GRAVITY = 26, FALL_MAX = 45, JUMP = 7.4, STEP = 0.6, TURN = 8;
/** A walk has arrived this close (blocks) to its point. */
export const ARRIVED = 0.4;

/**
 * Command. Walks a creature toward a point for one step. Moves the body (physics) and turns it; sets `speedNow` and the walk state for `animate`.
 *
 * @param {object} world - for collision and gravity
 * @param {{body: object, def: {speed: number}, yaw: number, dir: number, state: string, speedNow: number}} m - a creature
 * @param {number} x @param {number} z - the point (world blocks)
 * @param {number} pace - share of the creature's speed (0..1)
 * @param {number} dt - seconds
 * @returns {number} the distance left to the point (blocks, horizontal)
 */
export function steer(world, m, x, z, pace, dt) {
  const b = m.body, dx = x - b.x, dz = z - b.z, left = Math.hypot(dx, dz);
  const speed = left > ARRIVED / 2 ? m.def.speed * pace : 0;
  if (speed > 0) m.dir = Math.atan2(-dx, -dz);
  const wantX = speed ? -Math.sin(m.dir) * speed : 0, wantZ = speed ? -Math.cos(m.dir) * speed : 0, accel = (b.onGround ? ACCEL_GROUND : ACCEL_AIR) * dt;
  b.vx += clamp(wantX - b.vx, -accel, accel); b.vz += clamp(wantZ - b.vz, -accel, accel);
  b.vy = Math.max(b.vy - GRAVITY * (world.terrain?.gravityScale ?? 1) * dt, -FALL_MAX);
  if (b.hitWall && b.onGround && speed > 0.2) { b.vy = JUMP; b.onGround = false; }
  moveBody(world, b, b.vx * dt, b.vy * dt, b.vz * dt, {step: STEP});
  if (b.hitWall) { b.vx *= 0.5; b.vz *= 0.5; }
  turn(m, m.dir, dt);
  m.speedNow = Math.hypot(b.vx, b.vz); m.state = speed ? "walk" : "idle";
  return left;
}

/**
 * Command. Stands still for one step, turning to face a point.
 * @param {object} world @param {object} m @param {number} x @param {number} z - the point to face @param {number} dt
 */
export function stand(world, m, x, z, dt) {
  const b = m.body;
  steer(world, m, b.x, b.z, 0, dt);
  if (x !== undefined && Math.hypot(x - b.x, z - b.z) > 0.01) { m.dir = Math.atan2(-(x - b.x), -(z - b.z)); turn(m, m.dir, dt); }
}

/** Command. Turns a creature's yaw toward a heading. @param {{yaw: number}} m @param {number} heading @param {number} dt */
function turn(m, heading, dt) { m.yaw += angleDiff(heading, m.yaw) * Math.min(1, dt * TURN); }

/** Arm raised, kneeling and the like, in radians of the gnome model's parts (rotation about x: negative swings an arm forward and up). */
const FORWARD = -1.25, RAISED = -2.6, KNEEL_LEG = -1.1, KNEEL_DROP = 0.2;

/**
 * Pure function. What a pose sets, by name and time: `{armL, armR, legs, head, drop}` (radians; head turn about y; drop in blocks) or null for the walk as it is.
 *
 * @param {string} act - a pose name (an errand's act, errands.js)
 * @param {number} t - seconds into the act
 * @param {boolean} carrying - a crate in the arms
 * @returns {{armL?: number, armR?: number, legs?: number, head?: number, drop?: number}|null}
 * @example poseOf("wave", 0).armR // -2.6 (plus a wave of 0.4 around it)
 * @example poseOf("idle", 0, true).armL // -1.25 (the arms hold the crate)
 * @example poseOf("walk", 0, false) // null
 */
export function poseOf(act, t, carrying) {
  const wave = Math.sin(t * 8) * 0.4, slow = Math.sin(t * 2);
  switch (act) {
    case "wave": return {armR: RAISED + wave};
    case "trade": return {armR: FORWARD - 0.3 + wave * 0.5, armL: FORWARD - 0.3 - wave * 0.5};
    case "count": return {armR: -0.9 + Math.sin(t * 5) * 0.25, armL: -0.9 - Math.sin(t * 5) * 0.25, head: 0};
    case "survey": return {armR: FORWARD, head: slow * 0.7};
    case "check": return {armR: FORWARD, head: slow * 0.4};
    case "look": return {armR: RAISED + 0.4, head: slow * 0.9};
    case "point": return {armR: FORWARD - 0.2};
    case "plant": case "sample": return {legs: KNEEL_LEG, drop: KNEEL_DROP, armR: -0.7 + Math.abs(Math.sin(t * 4)) * 0.5, armL: -0.4};
    case "log": return {armR: -1.0 + Math.sin(t * 6) * 0.15, head: 0};
    case "fetch": case "unload": return {armL: FORWARD, armR: FORWARD, legs: KNEEL_LEG * 0.35, drop: KNEEL_DROP * 0.5};
    default: return carrying ? {armL: FORWARD, armR: FORWARD} : null;
  }
}

/**
 * Command. Bends a gnome model into a pose over what `animate` drew. The crate in the arms keeps both arms forward whatever the act.
 *
 * @param {{model: {parts: Record<string, object>, group: object, carrying: string|null}}} m - a creature with a dressed model
 * @param {string} act @param {number} t - seconds into the act @param {boolean} carrying
 */
export function pose(m, act, t, carrying) {
  const p = poseOf(act, t, carrying), P = m.model.parts;
  if (!p) return;
  if (p.armL !== undefined) P.armL.rotation.x = p.armL;
  if (p.armR !== undefined) P.armR.rotation.x = p.armR;
  if (p.legs !== undefined) { P.legL.rotation.x = p.legs; P.legR.rotation.x = p.legs; }
  if (p.head !== undefined) P.head.rotation.y = p.head;
  if (p.drop) m.model.group.position.y -= p.drop;
  if (carrying && p.armL === undefined) { P.armL.rotation.x = FORWARD; P.armR.rotation.x = FORWARD; }
}
