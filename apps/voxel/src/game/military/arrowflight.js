/**
 * The flight and the blow of a projectile, with no game object in it: how one frame of it moves (gravity, then short steps along the line, stopped by the first
 * block or creature), what a hit does, and which way a shot leaves a bow for a target. The player's guns (guns.js) and the villagers' bows (actor/arrows.js)
 * both use these, so an arrow flies and hits the same for both. Everything here takes its world as arguments (`probes`).
 */
import {pelletDamage, isHeadshot, currentSpread, coneDirection, viewAxes} from "./data.js";
import {ballisticAim} from "../arsenal/sights.js";

/** Where a shot visibly leaves when no gun model says: relative to the eye (blocks forward, right, down). */
export const MUZZLE = {forward: 0.9, right: 0.24, down: 0.2};
/** Headshot damage factor (a gun's perk may set its own). */
export const HEAD_BONUS = 2;
/** Projectile step length (blocks) for hit tests, so a fast one does not skip a thin wall. */
export const PROJECTILE_STEP = 0.5;
/** A creature that takes a hit cannot attack for this long (seconds). */
export const STAGGER = 0.45;
/** How an arrow is drawn: [colour, x, y, z size in blocks]. */
export const ARROW_LOOK = [0xc8b080, 0.07, 0.07, 0.6];
/** Knockback speed of a hit: this much, plus this much per point of damage. */
export const KNOCK_BASE = 1.5, KNOCK_PER_DAMAGE = 0.12;

/**
 * Pure function. Knockback speed of a hit of `damage` points.
 *
 * @example knockOf(10) // 2.7
 */
export const knockOf = damage => KNOCK_BASE + damage * KNOCK_PER_DAMAGE;

/**
 * Pure function. Damage of one bullet or arrow that hit a body at `point` after flying `distance` blocks, and whether it was a headshot (the top fifth of the body).
 *
 * @param {object} gun @param {object} ammo
 * @param {number} distance
 * @param {number[]} point - [x, y, z] where it hit
 * @param {{y: number, h: number}} body - feet height and height of the creature
 * @returns {{damage: number, head: boolean}}
 *
 * @example blowDamage({dmg: 13, falloff: null}, {dmg: 1}, 10, [0, 0.5, 0], {y: 0, h: 1}) // {damage: 13, head: false}
 * @example blowDamage({dmg: 13, falloff: null}, {dmg: 1}, 10, [0, 0.9, 0], {y: 0, h: 1}) // {damage: 26, head: true}
 */
export function blowDamage(gun, ammo, distance, point, body) {
  const head = isHeadshot(body.y, point[1], body.h);
  return {damage: pelletDamage(gun, ammo, distance) * (head ? gun.perk?.headBonus ?? HEAD_BONUS : 1), head};
}

/**
 * Command. Moves a projectile through one frame: gravity pulls its speed down, then it goes along its line in steps of PROJECTILE_STEP, stopping at the first block or
 * creature. A strike is handed to `onMob` / `onBlock`, which say whether the projectile is finished; a finished one stops moving. Changes `p.pos` and `p.vel`.
 *
 * @param {{pos: number[], vel: number[], spec: {gravity: number}}} p - position [x, y, z] and velocity (blocks per second)
 * @param {number} dt - seconds
 * @param {{rayShot: Function, rayHit: Function, carry?: Function}} probes - rayShot(origin, dir, len) -> block hit {t, ...} or null; rayHit(origin, dir, len) -> {mob, t} or null; carry(p, dir, len, reach) -> true when something (a portal) took the step
 * @param {{onMob: (p: object, hit: {mob: object, t: number}, dir: number[]) => boolean, onBlock: (p: object, block: object) => boolean}} strikes
 * @returns {boolean} whether the projectile is finished
 *
 * @example flyFrame({pos: [0, 0, 0], vel: [10, 0, 0], spec: {gravity: 10}}, 0.1, {rayShot: () => null, rayHit: () => null}, {}) // false: it flew on, p.pos is now [1, -0.1, 0] to within a step
 */
export function flyFrame(p, dt, {rayShot, rayHit, carry = () => false}, {onMob, onBlock}) {
  p.vel[1] -= p.spec.gravity * dt;
  const speed = Math.hypot(...p.vel), steps = Math.max(1, Math.ceil(speed * dt / PROJECTILE_STEP)), h = dt / steps;
  let done = false;
  for (let s = 0; s < steps && !done; s++) {
    const len = speed * h, dir = p.vel.map(v => v / (speed || 1));
    const block = rayShot(p.pos, dir, len), mob = rayHit(p.pos, dir, block ? Math.min(len, block.t) : len);
    if (carry(p, dir, len, Math.min(block ? block.t : len, mob ? mob.t : len))) continue;
    if (mob) { p.pos = p.pos.map((v, i) => v + dir[i] * mob.t); done = onMob(p, mob, dir); }
    else if (block) { p.pos = p.pos.map((v, i) => v + dir[i] * block.t); done = onBlock(p, block); }
    else p.pos = p.pos.map((v, i) => v + dir[i] * len);
  }
  return done;
}

/**
 * Pure function. Yaw and pitch (radians) of a direction, as player.js reads them (yaw 0 looks toward -z, pitch up is positive).
 *
 * @example viewOf([0, 0, -1]) // {yaw: 0, pitch: 0}
 * @example viewOf([-1, 0, 0]) // {yaw: Math.PI / 2, pitch: 0}
 */
export const viewOf = dir => ({yaw: Math.atan2(-dir[0], -dir[2]) || 0, pitch: Math.asin(Math.max(-1, Math.min(1, dir[1] / Math.hypot(...dir))))});

/**
 * Pure function. The direction a standing shooter looses an arrow so it falls onto `target` (its drop worked out, as the player's aim does) and then the spread of the gun
 * (standing still, no bloom, no scope: the cone the player has when he does not move) is applied with two uniform numbers in -1..1. Looking straight when the target is out
 * of the bow's range.
 *
 * @param {object} gun - a GUNS entry with proj {speed, gravity}
 * @param {object} ammo - an AMMO entry (spread share)
 * @param {number[]} muzzle - [x, y, z]
 * @param {number[]} target - [x, y, z]
 * @param {number} a @param {number} b - uniform in -1..1
 * @returns {number[]} unit direction [x, y, z]
 *
 * @example shotDirection({spread: 0, proj: {speed: 60, gravity: 0}}, {}, [0, 0, 0], [0, 0, -10], 0, 0) // [0, 0, -1]
 */
export function shotDirection(gun, ammo, muzzle, target, a, b) {
  const aim = ballisticAim(muzzle, target, gun.proj.speed, gun.proj.gravity) ?? target.map((v, i) => v - muzzle[i]).map((v, _, d) => v / Math.hypot(...d));
  const {yaw, pitch} = viewOf(aim), {right, up} = viewAxes(yaw, pitch);
  return coneDirection(aim, right, up, currentSpread(gun, {ammoSpread: ammo.spread ?? 1}), a, b);
}

/** How far (blocks) out of a wall's face a landed arrow is put, so that it lies in the open cell and not inside the block. Not approved by the owner. */
export const OUT_OF_WALL = 0.15;
/** Height (blocks) above a creature's feet at which an arrow that hit it comes to lie (the drops of a kill are put there too, mobs.js kill). Not approved by the owner. */
export const ARROW_AT_FEET = 0.4;

/**
 * Pure function. Where a landed arrow is put: pushed out of the face it struck along the face's normal; where it ran out of flight, as it is.
 *
 * @param {number[]} pos - [x, y, z]
 * @param {{nx: number, ny: number, nz: number}|null} face
 * @returns {number[]}
 *
 * @example landingPoint([1, 2, 3], {nx: -1, ny: 0, nz: 0}) // [0.85, 2, 3]
 * @example landingPoint([1, 2, 3], null) // [1, 2, 3]
 */
export const landingPoint = (pos, face) => face ? [pos[0] + face.nx * OUT_OF_WALL, pos[1] + face.ny * OUT_OF_WALL, pos[2] + face.nz * OUT_OF_WALL] : [...pos];
