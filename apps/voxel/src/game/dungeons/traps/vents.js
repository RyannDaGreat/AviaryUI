/**
 * Updraft vents (agents/plans/dungeons.md section 4, Wind Temple): a grille in the floor blows a column of air straight up, VENT_REACH blocks
 * high or to the first solid block. A body in the column is lifted (faster than it falls) to the top, where it bobs: steer out sideways
 * onto a ledge. A lifted body's fall starts again at the top of its column, so bobbing never adds up into fall damage. The tells: dust drifting up the column and a hollow whistle. Vents are found by the column scans (traps/placed.js); a vent
 * farther than SHOW_RANGE costs one Map entry.
 */
import {solidAt} from "./table.js";
import {Placed} from "./placed.js";
import {VENT_LIFT, GRAVITY} from "../constants.js";

/** Height of a vent's column of air (blocks over the grille), unless a solid block ends it sooner. Covers a tall room's height (TALL_H 11). */
export const VENT_REACH = 12;
/** Upward push (blocks/s^2) on top of cancelling gravity, so a body rises to VENT_LIFT quickly. */
const VENT_PUSH = 24;
/** Dust and whistles only within this many blocks of the player; seconds between two puffs of dust and between two whistles of one vent. */
const SHOW_RANGE = 24, DUST_EVERY = 0.25, WHISTLE_EVERY = 2.5;
/** Dust drifting up a column: colour, count, speed, size, life, lift (game.particles.burst). */
const DUST = [[0.92, 0.94, 0.98], 2, 0.3, 0.05, 1.2, 4];

/**
 * Pure function. How a body's upward speed changes in a vent's column over one step: pushed up (gravity cancelled) to at most VENT_LIFT.
 *
 * @param {number} vy - upward speed (blocks/s)
 * @param {number} dt - seconds
 * @returns {number}
 * @example ventLift(0, 0.1) // 5.4 ((30 + 24) * 0.1, under the VENT_LIFT cap)
 * @example ventLift(20, 0.1) // 20 (already faster than the lift: left alone)
 */
export const ventLift = (vy, dt) => (vy >= VENT_LIFT ? vy : Math.min(VENT_LIFT, vy + (GRAVITY + VENT_PUSH) * dt));

export class Vents extends Placed {
  /** @param {object} game */
  constructor(game) {
    super(game, b => b.trap?.type === "vent");
  }

  /** Pure function. A vent's record: its clocks for dust and whistle, offset by position so a row of vents does not puff in step. */
  make(x, y, z) { return {x, y, z, dust: ((x * 7 + z * 3) & 7) / 8 * DUST_EVERY, whistle: ((x + z * 5) & 7) / 8 * WHISTLE_EVERY}; }

  /** Query. Height (blocks over the grille) of a vent's air column: to VENT_REACH or the first solid block. */
  reachOf(v) {
    for (let k = 1; k <= VENT_REACH; k++) if (solidAt(this.g.world, v.x, v.y + k, v.z)) return k - 1;
    return VENT_REACH;
  }

  /**
   * Command. One frame: vents near the player puff and whistle; the vent under the player lifts them.
   *
   * @param {number} dt
   * @param {object|null} body - the player's body (null when dead, flying or a spectator)
   */
  update(dt, body) {
    const g = this.g, b = g.player.body;
    for (const v of this.items.values()) {
      if (Math.abs(v.x - b.x) > SHOW_RANGE || Math.abs(v.z - b.z) > SHOW_RANGE || Math.abs(v.y - b.y) > SHOW_RANGE) continue;
      if ((v.dust -= dt) <= 0) { v.dust = DUST_EVERY; g.particles.burst([v.x + 0.5, v.y + 1.2, v.z + 0.5], ...DUST); }
      if ((v.whistle -= dt) <= 0) { v.whistle = WHISTLE_EVERY; g.sound("dg_vent", v.x + 0.5, v.y + 1, v.z + 0.5, {volume: 0.5}); }
      if (!body || Math.floor(b.x) !== v.x || Math.floor(b.z) !== v.z) continue;
      const over = b.y - (v.y + 1);
      if (over < -0.01 || over > this.reachOf(v)) continue;
      b.vy = ventLift(b.vy, dt); b.onGround = false; g.player.fallDistance = 0; // the bobs at the top are not a fall
    }
  }

  /** Query. Whether any vent is near enough to tick (the works keep ticking while one is). */
  get busy() { return this.items.size > 0; }
}
