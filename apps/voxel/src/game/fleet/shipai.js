/**
 * The ship brain: steers and fires a ship nobody holds the helm of, over the same controller the player sails (ship.js). Every THINK_PERIOD seconds it picks a
 * target and a heading. Roles: "patrol" (an enemy: hunts the player's side, closes to its keep distance and shells it, else circles its anchor) and "guard" (a
 * friend: holds near its berth, shells and shoots whatever comes near; it steps aside when you take the helm) and "hunter" (a submarine: runs submerged, where shells
 * and bullets do not reach it, and surfaces to shell a foe once its gun is ready). A ship with depth charges (`depth` in its row) listens for submarines of the other side
 * within SONAR_RANGE: it turns on one and drops charges over it.
 */
import {bearing} from "./ai.js";
import {ballisticPitch, SHELL, sideOf, shoot} from "./combat.js";
import {shipType, DIVE_WATER, DIVE_PROBE} from "./ship.js";
import {SEA} from "../constants.js";
import {blocks} from "../blocks.js";
import {isTargetable} from "../targeting.js";

/** Seconds between two decisions. */
const THINK_PERIOD = 0.2;
/** A ship sees another ship (or the player) within SIGHT blocks and shells it within GUN_RANGE; planes are shot at by anti-air guns within AA_RANGE. */
const SIGHT = 320, GUN_RANGE = 240, AA_RANGE = 230;
/** A patrol ship closes to this many blocks of its target and holds there. It circles its anchor at CIRCLE_RADIUS, at this share of full throttle. */
const KEEP_DISTANCE = 120, CIRCLE_RADIUS = 160, CRUISE = 0.6;
/** Sonar: a ship with depth charges hears a submarine within SONAR_RANGE blocks (flat) and drops a charge when it is within DROP_RANGE. A hunter surfaces to fire when its foe is within SURFACE_RANGE. */
const SONAR_RANGE = 60, DROP_RANGE = 14, SURFACE_RANGE = 150;
/** Gun aim error (radians). Anti-air: seconds between bullets and the spread (radians). */
const GUN_SPREAD = 0.035, AA_EVERY = 0.2, AA_SPREAD = 0.04;
/** A ship stuck this many seconds turns about (radians) and tries again. */
const STUCK_SECONDS = 1.2, TURN_ABOUT = 2.6;

/**
 * Query. Whether there is water enough to dive at a point: the sea's cell DIVE_WATER blocks down is liquid at the point and at DIVE_PROBE blocks to each side (unloaded
 * ground reads as air, so a submarine over unloaded sea stays on the surface).
 * @param {object} world @param {number} x @param {number} z
 */
export const canDive = (world, x, z) => [[0, 0], [DIVE_PROBE, 0], [-DIVE_PROBE, 0], [0, DIVE_PROBE], [0, -DIVE_PROBE]].every(([dx, dz]) => blocks[world.getBlock(Math.floor(x + dx), SEA - DIVE_WATER, Math.floor(z + dz))]?.liquid);

export class ShipBrain {
  /** @param {{role: "patrol"|"guard"|"hunter", anchor: number[]}} o - anchor: [x, y, z] */
  constructor({role, anchor}) { this.role = role; this.anchor = anchor; this.clock = Math.random() * THINK_PERIOD; this.turnAbout = 0; }

  /** Command. Called every step by the controller; decides every THINK_PERIOD. Sets the controller's keys, aim and gun aim; the anti-air guns fire here. */
  think(dt, asm, c) {
    const g = asm.manager.g;
    if (asm === g.assemblies.helm) return; // the player has the helm
    this.clock -= dt;
    if (this.clock > 0 || c.dying) return;
    this.clock = THINK_PERIOD;
    const type = shipType(c.type), foe = this.foeShip(asm, c, g);
    let heading = c.yaw, throttle = 0;
    c.keys.drop = 0;
    if (this.role === "hunter") {
      c.submerged = !(foe && foe.dist < SURFACE_RANGE && c.reloadClock <= 0) && canDive(g.world, asm.pos[0], asm.pos[2]);
      if (foe && foe.dist > KEEP_DISTANCE) { heading = foe.yaw; throttle = CRUISE; }
      else if (foe) heading = foe.yaw + Math.PI / 2;
      else { const a = Math.atan2(asm.pos[2] - this.anchor[2], asm.pos[0] - this.anchor[0]) + 0.5; heading = bearing(asm.pos, [this.anchor[0] + Math.cos(a) * CIRCLE_RADIUS, 0, this.anchor[2] + Math.sin(a) * CIRCLE_RADIUS]).yaw; throttle = CRUISE; }
    } else if (this.role === "patrol") {
      if (foe && foe.dist > KEEP_DISTANCE) { heading = foe.yaw; throttle = 1; }
      else if (foe) heading = foe.yaw + Math.PI / 2; // broadside, keeps way on
      else { const a = Math.atan2(asm.pos[2] - this.anchor[2], asm.pos[0] - this.anchor[0]) + 0.5; heading = bearing(asm.pos, [this.anchor[0] + Math.cos(a) * CIRCLE_RADIUS, 0, this.anchor[2] + Math.sin(a) * CIRCLE_RADIUS]).yaw; throttle = CRUISE; }
      if (foe && foe.dist <= KEEP_DISTANCE) throttle = CRUISE / 2;
    }
    const sub = type.depth ? this.listenForSub(asm, c, g) : null;
    if (sub) { heading = sub.yaw; throttle = sub.dist > DROP_RANGE ? 1 : CRUISE / 2; c.keys.drop = sub.dist <= DROP_RANGE ? 1 : 0; }
    if (this.turnAbout > 0) { heading = c.yaw + TURN_ABOUT; throttle = CRUISE; this.turnAbout -= THINK_PERIOD; }
    else if (c.stuck > STUCK_SECONDS) this.turnAbout = 1.5;
    c.aim = {yaw: heading, pitch: 0};
    c.keys.throttle = throttle > c.throttle + 0.05 ? 1 : throttle < c.throttle - 0.05 ? -1 : 0;
    this.aimGun(asm, c, type, foe);
    if (type.aa) this.antiAir(g, asm, c, type);
  }

  /** Query. The nearest submarine of the other side within SONAR_RANGE (flat, whatever its depth): {pos, yaw, dist, ship}, or null. */
  listenForSub(asm, c, g) {
    let best = null;
    for (const o of g.fleet.ships()) {
      if (!shipType(o.controller.type).dive || sideOf(o.controller.team) === sideOf(c.team)) continue;
      const b = bearing(asm.pos, o.pos);
      if (b.dist < SONAR_RANGE && (!best || b.dist < best.dist)) best = {pos: o.pos, ...b, ship: o};
    }
    return best;
  }

  /** Query. The nearest other-side ship (or the player on foot when this ship is an enemy) within SIGHT: {pos, yaw, dist, ship?}, or null. */
  foeShip(asm, c, g) {
    let best = null;
    for (const o of g.fleet.ships()) {
      if (o === asm || o.controller.dying || sideOf(o.controller.team) === sideOf(c.team)) continue;
      if (o === g.fleet.sailed && !isTargetable(g.player)) continue; // a creative or spectator captain is not hunted
      const b = bearing(asm.pos, o.pos);
      if (b.dist < SIGHT && (!best || b.dist < best.dist)) best = {pos: o.pos, ...b, ship: o};
    }
    const p = g.player.body;
    if (sideOf(c.team) === "enemy" && isTargetable(g.player) && !g.fleet.piloted) {
      const b = bearing(asm.pos, [p.x, p.y + p.h / 2, p.z]);
      if (b.dist < SIGHT && (!best || b.dist < best.dist)) best = {pos: [p.x, p.y, p.z], ...b};
    }
    return best;
  }

  /** Command. Aims the deck gun at the foe (a ballistic arc with some error) and fires it when in range. */
  aimGun(asm, c, type, foe) {
    c.keys.fire = 0; c.gunAim = null;
    if (!type.gun || !foe || foe.dist > GUN_RANGE) return;
    const flat = Math.hypot(foe.pos[0] - asm.pos[0], foe.pos[2] - asm.pos[2]), pitch = ballisticPitch(flat, foe.pos[1] - (asm.pos[1] + type.gun.at[1]), SHELL.speed, SHELL.gravity);
    c.gunAim = {yaw: foe.yaw + (Math.random() - 0.5) * 2 * GUN_SPREAD, pitch: pitch + (Math.random() - 0.5) * 2 * GUN_SPREAD};
    c.keys.fire = 1;
  }

  /** Command. The anti-air guns shoot the nearest plane of the other side in range, every AA_EVERY seconds. */
  antiAir(g, asm, c, type) {
    if (c.aaClock > 0) return;
    let best = null, bestD = AA_RANGE;
    for (const p of g.fleet.planes()) {
      if (sideOf(p.controller.team) === sideOf(c.team)) continue;
      const d = Math.hypot(p.pos[0] - asm.pos[0], p.pos[1] - asm.pos[1], p.pos[2] - asm.pos[2]);
      if (d < bestD) { best = p; bestD = d; }
    }
    if (!best) return;
    c.aaClock = AA_EVERY;
    const from = asm.toWorld(type.aa[Math.floor(Math.random() * type.aa.length)]), v = [best.pos[0] - from[0], best.pos[1] - from[1], best.pos[2] - from[2]], len = Math.hypot(...v);
    shoot(g, asm, from, v.map(x => x / len + (Math.random() - 0.5) * 2 * AA_SPREAD));
  }
}
