/**
 * The haze of the Spore Maze (spore_maze.js) as the player meets it: standing in a Spore Haze block (block flag `daze`), or taking a spore ball from the Maze Keeper, makes your head swim.
 *
 *  - While dazed the view sways (game.shakeView), the Pointer's needle drifts off true (`needleSway`), and a line says what is going on, once per world.
 *  - The daze runs down a second a second; standing in haze tops it up to DAZE_HAZE seconds, a spore ball to DAZE_BALL.
 *  - Nothing is taken from you: it is a bad sense of where you are, in a place built to lose you.
 */
import {blocks} from "../../blocks.js";

/** Seconds of daze a stay in the haze and a spore ball give (the least the daze is topped up to). */
export const DAZE_HAZE = 2.5, DAZE_BALL = 5;
/** The view shake of a dazed player (game.shakeView, 0 to 1), and the seconds between two shakes. */
const DAZE_SHAKE = 0.1, SHAKE_EVERY = 0.35;
/** The needle's swing (radians) and the speed (radians a second) of its wobble while dazed. */
const NEEDLE_SWING = 1.8, NEEDLE_RATE = 2.3;
/** Heights (share of the body) at which the body is tested for haze: the feet, the middle and the head. */
const BODY_TESTS = [0.1, 0.5, 0.95];
/** What the world says the first time the spores get you. */
const FIRST_DAZE = "The spores make your head swim. Keep a hand on a wall.";

/**
 * Pure function. The pointer needle's offset (radians) for a daze left and a time: zero when the daze is over, else a slow wobble that grows with what is left of it.
 *
 * @param {number} daze - seconds of daze left @param {number} time - seconds on any running clock
 * @returns {number}
 * @example needleSway(0, 3) // 0
 * @example Math.abs(needleSway(5, 1)) <= 1.8 // true
 */
export const needleSway = (daze, time) => daze > 0 ? NEEDLE_SWING * Math.min(1, daze) * Math.sin(time * NEEDLE_RATE) : 0;

/** Command (keeps state). Watches the haze round the player's body. */
export class SporeWatch {
  /** @param {object} game - needs `world`, `say`, `shakeView` */
  constructor(game) { this.g = game; this.clear(); }

  /** Command. Forgets everything (a world stops or a new one starts). */
  clear() { this.daze = 0; this.clock = 0; this.shakeIn = 0; this.told = false; }

  /** Command. Tops the daze up to at least `seconds` (the Maze Keeper's spore ball calls this through combat.js). */
  dazeFor(seconds) {
    this.daze = Math.max(this.daze, seconds);
    if (!this.told) { this.told = true; this.g.say(FIRST_DAZE); }
  }

  /** Query. The Pointer needle's swing now (radians), added to its bearing by interact.js. */
  needle() { return needleSway(this.daze, this.clock); }

  /**
   * Command. One frame: a body in haze tops the daze up; a dazed player's view sways.
   *
   * @param {number} dt - seconds @param {object|null} body - the player's body, null when it is not in play (dead, spectator)
   */
  update(dt, body) {
    this.clock += dt;
    if (!body) { this.daze = 0; return; }
    const w = this.g.world;
    if (w && BODY_TESTS.some(s => { const id = w.getBlock(Math.floor(body.x), Math.floor(body.y + body.h * s), Math.floor(body.z)); return id > 0 && blocks[id].daze; })) this.dazeFor(DAZE_HAZE);
    if (this.daze <= 0) return;
    this.daze = Math.max(0, this.daze - dt);
    this.shakeIn -= dt;
    if (this.shakeIn <= 0) { this.shakeIn = SHAKE_EVERY; this.g.shakeView(DAZE_SHAKE); }
  }
}
