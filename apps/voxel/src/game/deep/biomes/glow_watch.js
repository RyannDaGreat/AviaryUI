/**
 * The tangle of the Glowworm Cave (deep/biomes/glowworm_cave.js), as the player meets it: the snare lines of the passage stick to a body that passes through them.
 *
 *  - On foot the block's own `slow` does it (physics.js). A rider in a boat is pinned to the seat, so the walk's slow does not reach the boat: while the rider's body is in a snare line
 *    the boat loses SNARE_DRAG of its speed each second, and the rowing has to pull against it.
 *  - Touching a line rings the grotto: the queen feels it (`mobs.glowAlarm`, read by bestiary/underground/glowworm.js) for ALARM_LASTS seconds, and the lines twang now and then
 *    while you stay in them. The first one of a world says so.
 */
import {ID} from "../../blocks.js";
import {bodyCells} from "./silk_watch.js";

/** Seconds between two twangs while the body stays in the lines, and how long (s) the queen keeps feeling a touch. */
export const TWANG_EVERY = 3, ALARM_LASTS = 20;
/** Share of its speed a boat loses each second while its rider is in a line (the boat's own water drag is 0.65 a second: a line is a strong brake). */
export const SNARE_DRAG = 2.2;
/** What the world says the first time you are caught. */
const FIRST_CATCH = "The lines stick to you. Somewhere ahead, something felt them.";
/** The twang's volume and the view shake of a catch (game.shakeView, 0 to 1). */
const TWANG_VOLUME = 0.5, CATCH_SHAKE = 0.05;

/**
 * Pure function. The share of a speed that is left after `dt` seconds in the lines (a boat's velocity is multiplied by it).
 *
 * @param {number} dt - seconds @returns {number} 0..1
 * @example boatKeep(0) // 1
 * @example boatKeep(0.1).toFixed(2) // "0.78"
 * @example boatKeep(1) // 0 (stopped dead)
 */
export const boatKeep = dt => Math.max(0, 1 - SNARE_DRAG * dt);

/** Command (keeps state). Watches the snare lines round the player's body. */
export class GlowWatch {
  /** @param {object} game - needs `world`, `mobs`, `boats`, `sound`, `say`, `shakeView` */
  constructor(game) { this.g = game; this.caught = false; this.since = 0; this.told = false; }

  /** Command. Forgets everything (a world stops or a new one starts). */
  clear() { this.caught = false; this.since = 0; this.told = false; }

  /**
   * Command. One frame. A body in a snare line: the first touch rings the alarm and the boat it rides is braked; the lines twang every TWANG_EVERY seconds while it stays.
   *
   * @param {number} dt - seconds @param {object|null} body - the player's body, null when it is not in play (dead, spectator)
   */
  update(dt, body) {
    const w = this.g.world;
    if (!w || !body) { this.caught = false; return; }
    this.since += dt;
    const snared = bodyCells(body).some(([x, y, z]) => w.getBlock(x, y, z) === ID.glow_snare);
    if (snared) this.touch(dt, body);
    this.caught = snared;
  }

  /** Command. The body is in a line: brake the boat, ring the alarm, twang now and then. */
  touch(dt, body) {
    const g = this.g, boat = g.boats?.riding;
    if (boat) { const k = boatKeep(dt); boat.state.vx *= k; boat.state.vz *= k; }
    if (g.mobs) g.mobs.glowAlarm = {x: body.x, y: body.y, z: body.z, until: g.mobs.time + ALARM_LASTS};
    if (!this.caught || this.since >= TWANG_EVERY) {
      this.since = 0;
      g.sound("ug_web_twang", body.x, body.y + 1, body.z, {volume: TWANG_VOLUME});
      g.shakeView(CATCH_SHAKE);
    }
    if (!this.told) { this.told = true; g.say(FIRST_CATCH); }
  }
}
