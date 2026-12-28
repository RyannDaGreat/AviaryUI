/**
 * Depth charges: the weapon against submarines (ship.js `dive` types), which are out of reach of shells and bullets while they are submerged. A ship with `depth` in its
 * registry row drops one from its stern rack with the drop key (Q); a bomb that falls into water becomes one too (combat.js Bombs). A charge falls, sinks, and goes off
 * at its fuse depth, on the seabed, or when it comes close to a ship of the other side; its blast harms every such ship within DEPTH.radius, less with the distance.
 */
import {SEA} from "../constants.js";
import {SOLID} from "../blocks.js";
import {hurtShip, sideOf} from "./combat.js";
import {SHIP_KIND} from "./ship.js";

/**
 * The charge: gravity in the air (blocks per second squared), sinking speed in water, the depth under the surface where it goes off (blocks), the blast radius, the harm at the
 * centre, seconds between two drops of one ship, the longest life (seconds: a charge over unloaded sea would sink for ever, a technical limit), and how near (blocks) to a hostile ship's
 * middle it goes off.
 */
export const DEPTH = {gravity: 25, sink: 7, fuse: 6, radius: 11, damage: 120, period: 1.2, life: 8, contact: 4};
/** The splash colour, particle count and speed of a blast. */
const SPLASH_RGB = [0.85, 0.93, 1], SPLASH_COUNT = 50, SPLASH_SPEED = 9;
/** A submarine's middle lies this many blocks under its floor layer (the hull's middle row), for the distance of a blast. */
const HULL_DROP = 2;

/**
 * Pure function. The harm of a blast to a ship at a distance from it: DEPTH.damage at the centre, falling in a straight line to nothing at DEPTH.radius.
 *
 * @param {number} d - distance (blocks)
 * @returns {number}
 * @example depthHarm(0) // 120
 * @example depthHarm(DEPTH.radius / 2) // 60
 * @example depthHarm(DEPTH.radius) // 0
 */
export const depthHarm = d => d >= DEPTH.radius ? 0 : DEPTH.damage * (1 - d / DEPTH.radius);

export class DepthCharges {
  /** @param {object} game */
  constructor(game) { this.g = game; this.list = []; }

  /**
   * Command. Adds a charge at a point with a velocity (the ship's rack, or a bomb that reached the water).
   * @param {number[]} pos @param {number[]} vel @param {object} by - the craft that dropped it (its side decides whom the blast harms)
   */
  add(pos, vel, by) { this.list.push({pos: [...pos], vel: [...vel], by, age: 0, wet: false}); }

  /**
   * Command. A ship drops a charge from its stern rack.
   * @param {object} asm - ship assembly @param {number[]} rack - local cell
   * @returns {number} seconds until this ship may drop the next (it keeps them in `ShipController.depthClock`)
   */
  drop(asm, rack) {
    this.add(asm.toWorld(rack), asm.vel.map(v => v * 0.5), asm);
    this.g.sound("explosion_small", asm.pos[0], asm.pos[1], asm.pos[2], {volume: 0.3});
    return DEPTH.period;
  }

  /** Query. The nearest ship of the other side (and the distance) whose middle is within DEPTH.contact of a point, or null. */
  contact(at, by) {
    for (const asm of this.g.assemblies.list) {
      if (asm.kind !== SHIP_KIND || asm.controller.dying || sideOf(asm.controller.team) === sideOf(by.controller.team)) continue;
      if (Math.hypot(asm.pos[0] - at[0], asm.pos[1] - HULL_DROP - at[1], asm.pos[2] - at[2]) < DEPTH.contact) return asm;
    }
    return null;
  }

  /** Command. One frame: charges fall, sink and go off. */
  update(dt) {
    const g = this.g;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      c.age += dt;
      if (!c.wet && c.pos[1] < SEA + 1) { c.wet = true; g.particles.burst([c.pos[0], SEA + 1, c.pos[2]], SPLASH_RGB, 10, 3, 0.5, 0.8, 8); }
      if (c.wet) { const keep = Math.max(0, 1 - 2 * dt); c.vel = [c.vel[0] * keep, -DEPTH.sink, c.vel[2] * keep]; } else c.vel[1] -= DEPTH.gravity * dt;
      c.pos = c.pos.map((v, k) => v + c.vel[k] * dt);
      const floor = SOLID[g.world.getBlock(Math.floor(c.pos[0]), Math.floor(c.pos[1]), Math.floor(c.pos[2]))];
      if (c.age > DEPTH.life || (c.wet && (c.pos[1] <= SEA - DEPTH.fuse || floor || this.contact(c.pos, c.by)))) { this.list.splice(i, 1); this.blast(c.pos, c.by); }
    }
  }

  /** Command. A charge goes off: a column of spray, and harm to the ships of the other side within the radius. @param {number[]} at @param {object} by */
  blast(at, by) {
    const g = this.g;
    g.particles.burst([at[0], SEA + 1, at[2]], SPLASH_RGB, SPLASH_COUNT, SPLASH_SPEED, 0.9, 1.6, 10);
    g.sound("explosion_small", at[0], at[1], at[2], {volume: 0.8});
    for (const asm of g.assemblies.list) {
      if (asm.kind !== SHIP_KIND || asm.controller.dying || sideOf(asm.controller.team) === sideOf(by.controller.team)) continue;
      const harm = depthHarm(Math.hypot(asm.pos[0] - at[0], asm.pos[1] - HULL_DROP - at[1], asm.pos[2] - at[2]));
      if (harm > 0) hurtShip(asm, harm, true);
    }
  }
}
