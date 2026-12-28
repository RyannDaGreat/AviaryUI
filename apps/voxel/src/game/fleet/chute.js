/**
 * Bailing out: the pilot lets go of the controls, leaves the plane above its roof with its speed, falls free for a moment and then the parachute opens: the fall slows to a gentle
 * sink (the canopy is a ring of white and red puffs over the head) until the feet touch ground or water. The fall damage is cancelled while the canopy is open.
 */
import {planeType} from "./plane.js";

/** Free fall before the canopy opens (seconds), the sink under the canopy (blocks per second, downward), and how fast the pilot's own speed is kept when leaving (share). */
export const CHUTE = {delay: 1.2, sink: 5, keep: 0.7};
/** Where the pilot appears when leaving, in the plane's frame relative to the pilot's standing place: straight up this far unless the type says (`bail`). */
const BAIL_UP = [0, 5, 0];
/** The canopy: puffs, radius, height over the head (blocks), seconds between redraws, puff size and life. */
const CANOPY = {puffs: 12, radius: 2.6, height: 3.4, period: 0.1, size: 0.9, life: 0.25};
const WHITE = [0.95, 0.95, 0.95], RED = [0.85, 0.2, 0.2];
/** Seconds between two redraws of a canopy. */
export const CANOPY_PERIOD = CANOPY.period;

/**
 * Pure function. The puffs of a canopy: a ring of points over a centre, turning slowly with the phase.
 *
 * @param {number[]} centre - [x, y, z] of the pilot's feet @param {number} phase - radians
 * @returns {number[][]} [x, y, z] points, CANOPY.puffs of them, all CANOPY.height over the centre (the first has the red colour: even indices are white, odd red)
 * @example canopyPoints([0, 10, 0], 0).length // 12
 * @example canopyPoints([0, 10, 0], 0)[0] // [2.6, 13.4, 0]
 */
export function canopyPoints(centre, phase) {
  return Array.from({length: CANOPY.puffs}, (_, i) => { const a = phase + i / CANOPY.puffs * Math.PI * 2; return [centre[0] + Math.cos(a) * CANOPY.radius, centre[1] + CANOPY.height, centre[2] + Math.sin(a) * CANOPY.radius]; });
}

/**
 * Pure function. The fall speed under a canopy: the sink speed at most (a faster fall slows to it, a slower one is kept).
 * @param {number} vy - blocks per second, negative falls @param {boolean} open - the canopy is open
 * @example canopyFall(-30, true) // -5
 * @example canopyFall(-30, false) // -30
 * @example canopyFall(2, true) // 2
 */
export const canopyFall = (vy, open) => open ? Math.max(vy, -CHUTE.sink) : vy;

/**
 * Command. Draws a canopy over a falling figure: one ring of puffs (white and red) over its feet.
 *
 * @param {object} g - the game @param {number[]} centre - [x, y, z] of the feet @param {number} phase - radians (age: the canopy turns slowly)
 */
export function puffCanopy(g, centre, phase) {
  if (!g.particles) return;
  canopyPoints(centre, phase).forEach((at, i) => g.particles.add(at, [0, 0, 0], i % 2 ? RED : WHITE, CANOPY.size, CANOPY.life, 0));
}

export class Chute {
  /** @param {object} game */
  constructor(game) { this.g = game; this.on = false; this.open = false; this.age = 0; this.puff = 0; }

  /**
   * Command. The player bails out of a plane he flies: the controls are let go, the player is put above the plane with its speed, and the fall starts.
   * @param {object} asm - the plane the player holds the helm of @returns {boolean} whether he left
   */
  bail(asm) {
    const g = this.g, p = g.player, type = planeType(asm.controller.type);
    if (g.assemblies.helm !== asm) return false;
    g.assemblies.releaseHelmOnUse();
    const [sx, sy, sz] = type.stand, [dx, dy, dz] = type.bail ?? BAIL_UP, at = asm.toWorld([sx + dx, sy + dy, sz + dz]);
    p.teleport(...at);
    const v = asm.vel;
    Object.assign(p.body, {vx: v[0] * CHUTE.keep, vy: Math.max(v[1], 0) * CHUTE.keep + 2, vz: v[2] * CHUTE.keep, onGround: false});
    this.on = true; this.open = false; this.age = 0; this.puff = 0;
    g.say("You bail out. The parachute opens in a moment");
    return true;
  }

  /** Command. One frame: counts the free fall, opens the canopy, slows the fall, draws the puffs; ends on the ground, in water, at death or at a helm. @param {number} dt */
  update(dt) {
    if (!this.on) return;
    const g = this.g, p = g.player, b = p.body;
    if (p.dead || g.assemblies.helm || b.onGround || p.inWater || p.swimming) { if (this.open && b.onGround && !p.dead) g.say("You land under the parachute"); this.on = false; return; }
    this.age += dt;
    if (this.age < CHUTE.delay) return;
    if (!this.open) { this.open = true; g.say("The parachute opens"); }
    b.vy = canopyFall(b.vy, true); p.fallDistance = 0;
    this.puff -= dt;
    if (this.puff > 0) return;
    this.puff = CANOPY.period;
    puffCanopy(g, [b.x, b.y, b.z], this.age);
  }
}
