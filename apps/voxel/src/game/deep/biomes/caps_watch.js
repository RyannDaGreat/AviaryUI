/**
 * The glow strands of the Hanging Caps (hanging_caps.js) as the player uses them: holding a Glow Strand (block flag `strand`) and pressing Sprint leaps you off, along your view, up a little.
 * It is the way to cross from one cap to the next. A line tells you so the first time you hold a strand.
 */
import {blocks} from "../../blocks.js";

/** The leap: speed along the view's horizontal (blocks per second) and the lift (blocks per second). */
export const LEAP = {speed: 7.5, lift: 6.5};
/** Heights (share of the body) tested for a strand: the middle and the feet (the player's own climb test, physics.js). */
const BODY_TESTS = [0.5, 0.1];
/** What the world says the first time a strand is held. */
const FIRST_HOLD = "A glow strand. Press Sprint to leap off it the way you look.";

/**
 * Pure function. The velocity of a leap for a view direction: its horizontal part scaled to LEAP.speed, plus the lift. A view straight up or down leaps straight up.
 *
 * @param {number[]} dir - the view's unit vector [x, y, z] @returns {{vx: number, vy: number, vz: number}}
 * @example leapVelocity([0, 0, -1]) // {vx: 0, vy: 6.5, vz: -7.5}
 * @example leapVelocity([0, 1, 0]) // {vx: 0, vy: 6.5, vz: 0}
 */
export function leapVelocity([dx, , dz]) {
  const h = Math.hypot(dx, dz);
  return {vx: h ? dx / h * LEAP.speed : 0, vy: LEAP.lift, vz: h ? dz / h * LEAP.speed : 0};
}

/** Command (keeps state). Watches the player's hands on a strand. */
export class CapWatch {
  /** @param {object} game - needs `world`, `input`, `player`, `say` */
  constructor(game) { this.g = game; this.clear(); }

  /** Command. Forgets everything (a world stops or a new one starts). */
  clear() { this.told = false; this.leaping = false; }

  /** Query. Whether the body holds a Glow Strand. @param {object} body */
  holds(body) {
    const w = this.g.world;
    return !!w && BODY_TESTS.some(s => { const id = w.getBlock(Math.floor(body.x), Math.floor(body.y + body.h * s), Math.floor(body.z)); return id > 0 && blocks[id].strand; });
  }

  /**
   * Command. One frame: on a strand, Sprint leaps off (the player's `external` push, consumed by the next player update). The climb sets the body's vertical speed to nothing every frame
   * it is in the strand's cell, so while the body is still in that cell the lift is given again each frame (the sideways speed is kept by the body); once it is out, gravity has it.
   *
   * @param {object|null} body - the player's body, null when it is not in play (dead, spectator)
   */
  update(body) {
    const p = this.g.player, holding = !!body && !p.flying && this.holds(body);
    if (!holding) { this.leaping = false; return; }
    if (!this.told) { this.told = true; this.g.say(FIRST_HOLD); }
    if (this.g.input.wasPressed("sprint")) { this.leaping = true; p.external = leapVelocity(p.dir); }
    else if (this.leaping) p.external = {vx: 0, vy: LEAP.lift, vz: 0};
  }
}
