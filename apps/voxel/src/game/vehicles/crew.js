/**
 * Crew: enemies at the controls of a vehicle (owner msg 295: "Do they ever drive their tank and try to hurt me?"). A crew is a brain, not a creature: it sets what a driver's hands would set
 * on the vehicle's controller (the keys, the aim, the triggers), so a crewed tank is the same tank you can drive, with the same hull, health, glass and weapons. It waits, parked and silent,
 * until it sees you or is hit, then closes to its range, turns its turret on you, shows a red glint at the muzzle for AIM_TIME seconds (every attack is fair and telegraphed, owner msgs 169/172)
 * and fires a slow shell that blows up where it lands. A hurt vehicle loses its crew (drive.js `bail`): they run out and you can take the vehicle.
 */
import {SOLID} from "../blocks.js";
import {isTargetable} from "../targeting.js";

/** Seconds a crew keeps fighting after it last saw you or was hit, and how far (blocks) it sees. */
const ALERT_HOLD = 14, SIGHT = 90;
/** Seconds of red glint at the muzzle before a cannon shot. */
const AIM_TIME = 1.3;
/** The turret must be this close to the aim (radians) before the cannon fires. */
const ALIGNED = 0.12;
/** Distances (blocks) a kind of vehicle keeps from you: [too close, too far]. Closer than the first it backs off, farther than the second it comes on. */
const KEEP = {tank: [22, 45], jeep: [10, 26], police_car: [8, 22], mech1: [14, 34], mech2: [22, 50], mech3: [32, 70]};
/** The machine gun's range (blocks), seconds between bolts, harm of a bolt and its speed. */
const MG = {range: 30, gap: 0.32, damage: 1.1, speed: 44};
/** A vehicle that has moved less than this (blocks per second) while it drives is stuck after STUCK_AFTER seconds, and then backs away for BACK_FOR seconds. */
const STUCK_SPEED = 0.4, STUCK_AFTER = 2.5, BACK_FOR = 1.6;
/** A vehicle rams you when its nose is this close (blocks beyond its length) at over RAM_SPEED (blocks per second). */
const RAM_REACH = 1.6, RAM_SPEED = 3, RAM_GAP = 1.2;
/** Height of your chest over your feet (blocks): where a crew aims. */
const CHEST = 1.1;
/** After passing a plant the line goes on from this far (blocks) past its face. */
const PLANT_STEP = 0.6;
/** Red of the muzzle glint. */
const GLINT = [1, 0.25, 0.2];

/**
 * Pure function. The heading (yaw; 0 faces -z) that looks from the origin toward (dx, dz).
 *
 * @example bearing(0, -5) // 0
 * @example bearing(-5, 0).toFixed(2) // "1.57" (to the west: yaw turns left, counter-clockwise from above)
 */
export const bearing = (dx, dz) => Math.atan2(-dx, -dz);

/**
 * Pure function. The smallest signed angle from `from` to `to` (radians, -PI..PI).
 *
 * @example angleTo(0, Math.PI / 2).toFixed(2) // "1.57"
 * @example angleTo(3, -3).toFixed(2) // "0.28" (the short way round)
 */
export const angleTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * Pure function. The steering key (-1 right .. 1 left) that turns a heading toward a wanted one: full lock when far off, easing out when close.
 *
 * @example steerKey(0, 1) // 1
 * @example steerKey(0, 0.1).toFixed(2) // "0.40"
 * @example steerKey(0, -2) // -1
 */
export const steerKey = (yaw, wanted) => Math.max(-1, Math.min(1, angleTo(yaw, wanted) * 4));

/**
 * Pure function. The throttle (1 ahead, -1 back, 0 hold) of a vehicle `dist` blocks from you that wants to stay between `keep[0]` and `keep[1]`.
 *
 * @example throttle(60, [22, 45]) // 1
 * @example throttle(30, [22, 45]) // 0
 * @example throttle(10, [22, 45]) // -1
 */
export const throttle = (dist, keep) => (dist > keep[1] ? 1 : dist < keep[0] ? -1 : 0);

/**
 * Pure function. The gun pitch (radians, up is positive) that looks `dy` up over `flat` blocks of ground distance.
 *
 * @example gunElevation(5, 10).toFixed(2) // "0.46"
 * @example gunElevation(-5, 10) < 0 // true
 */
export const gunElevation = (dy, flat) => Math.atan2(dy, flat);

/** Most plants a line may pass before it is given up (each is passed through, a solid block ends the line). */
const MAX_PLANTS = 12;

/**
 * Query. Whether no solid block of the world lies on the straight line between two points (the last block of the line is not counted: a target standing against a wall is seen). Grass, flowers and
 * other things that can be aimed at but not walked into do not hide you from a cab five blocks up.
 *
 * @param {{raycast: function}} world @param {number[]} from @param {number[]} to - [x, y, z]
 */
function lineClear(world, from, to) {
  const d = to.map((v, i) => v - from[i]), len = Math.hypot(...d) || 1, dir = d.map(v => v / len);
  let at = from, left = len - 1;
  for (let i = 0; i < MAX_PLANTS && left > 0; i++) {
    const hit = world.raycast(at, dir, left);
    if (!hit) return true;
    if (SOLID[hit.id]) return false;
    const step = hit.t + PLANT_STEP;
    at = at.map((v, k) => v + dir[k] * step); left -= step;
  }
  return left <= 0;
}

export class Crew {
  /**
   * @param {{kind?: string, size?: number}} spec - `kind`: the creature kind that jumps out when the vehicle is nearly dead; `size`: how many
   */
  constructor(spec = {}) {
    this.kind = spec.kind ?? "bandit_rifleman"; this.size = spec.size ?? 2;
    this.target = [0, 0, 0]; this.alert = 0; this.aimT = 0; this.mgT = 0; this.stuckT = 0; this.backT = 0; this.ramT = 0; this.seen = false;
  }

  /** Query. Plain data for the save. */
  toJSON() { return {kind: this.kind, size: this.size}; }

  /**
   * Command. One frame at the controls: set the controller's keys, aim and triggers from where you are. Fires with `c.fire` (the cannon) and a bolt projectile (the machine gun).
   *
   * @param {number} dt @param {object} c - the vehicle controller (drive.js) @param {object} g - game
   */
  think(dt, c, g) {
    const p = g.player.body, [cx, cy, cz] = c.centre, dx = p.x - cx, dz = p.z - cz, flat = Math.hypot(dx, dz), chest = [p.x, p.y + CHEST, p.z];
    this.seen = flat < SIGHT && isTargetable(g.player) && lineClear(g.world, [cx, cy + c.spec.height - 0.5, cz], chest);
    if (this.seen || (c.hitClock ?? -Infinity) > g.playTime - ALERT_HOLD) this.alert = ALERT_HOLD;
    this.alert = Math.max(0, this.alert - dt);
    if (this.alert <= 0 || !isTargetable(g.player)) { c.occupied = false; c.keys = {fwd: 0, turn: 0, hop: false}; c.fire = false; this.aimT = 0; return; }
    c.occupied = true;
    this.drive(dt, c, flat, bearing(dx, dz));
    this.shoot(dt, c, g, flat, chest, [dx, p.y - cy, dz]);
    this.ram(dt, c, g, flat);
  }

  /** Command. Steering and throttle toward the keep range, backing away from a wall. */
  drive(dt, c, flat, toward) {
    const keep = KEEP[c.kind] ?? KEEP.tank;
    let fwd = throttle(flat, keep), turn = steerKey(c.yaw, toward);
    if (c.spec.tracked !== true && fwd < 0) turn = -turn; // a wheeled car reversing steers the other way round
    this.stuckT = fwd !== 0 && Math.abs(c.speed) < STUCK_SPEED ? this.stuckT + dt : 0;
    if (this.stuckT > STUCK_AFTER) { this.backT = BACK_FOR; this.stuckT = 0; }
    if (this.backT > 0) { this.backT -= dt; fwd = -1; turn = -turn || 1; }
    c.keys = {fwd, turn, hop: false};
  }

  /** Command. Turret on you, a red glint, then a shell; the machine gun when you are near. */
  shoot(dt, c, g, flat, chest, rel) {
    c.aim = {yaw: bearing(rel[0], rel[2]), pitch: gunElevation(rel[1], flat)};
    this.target = chest;
    if (!c.spec.turret) return;
    const aligned = Math.abs(angleTo(c.turretYaw, c.aim.yaw)) < ALIGNED;
    if (!this.seen || !aligned || c.reload > 0) { this.aimT = 0; return; }
    this.aimT += dt;
    if (Math.random() < dt * 25) g.particles.add(c.mgMount().muzzle, [0, 0, 0], GLINT, 0.1, 0.15, 0); // the muzzle glints red before the shot
    if (this.aimT >= AIM_TIME) { c.fire = true; this.aimT = 0; }
    this.mgT -= dt;
    if (flat < MG.range && this.mgT <= 0) {
      this.mgT = MG.gap;
      const {muzzle} = c.mgMount(), d = chest.map((v, i) => v - muzzle[i]), len = Math.hypot(...d) || 1, jitter = () => (Math.random() - 0.5) * 0.08;
      g.projectiles.fire({pos: muzzle, vel: [d[0] / len + jitter(), d[1] / len + jitter(), d[2] / len + jitter()].map(v => v * MG.speed), gravity: 0, damage: MG.damage, owner: "mob", look: "bolt", by: c.kind});
      g.sound("mil_lmg", muzzle[0], muzzle[1], muzzle[2], {volume: 0.6});
    }
  }

  /** Command. A vehicle that drives into you at speed hurts you by its momentum (drive.js `rammingHarm`). */
  ram(dt, c, g, flat) {
    this.ramT = Math.max(0, this.ramT - dt);
    if (this.ramT > 0 || Math.abs(c.speed) < RAM_SPEED || flat > c.spec.halfLen + RAM_REACH) return;
    this.ramT = RAM_GAP;
    g.hurtPlayer(c.spec.mass * Math.abs(c.speed) * 0.05, c.centre[0], c.centre[2], 6, c.kind);
  }
}
