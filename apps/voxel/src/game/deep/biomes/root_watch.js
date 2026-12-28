/**
 * The sap of the Root Caverns, as the player meets it (deep/biomes/root_caverns.js): a block with `heals` (Sap) closes cuts while the body stands in it, at that many health points a second.
 * The first time it says so, and each time you step in there is a soft plop. A body that is at full health gets nothing and no bubbles.
 */
import {blocks} from "../../blocks.js";
import {PLAYER} from "../../player.js";
import {bodyCells} from "./silk_watch.js";

/** Seconds between two bubbles rising off a body that is being healed, and the bubbles' colour, count, speed, size, life and lift (game.particles.burst). */
const BUBBLE_EVERY = 0.5, BUBBLES = [[1, 0.7, 0.25], 3, 0.5, 0.07, 0.8, 0.5];
/** What the world says the first time you stand in sap. */
const FIRST_SOAK = "The sap is warm. Your cuts close.";

/**
 * Pure function. The health after a healing source works for `dt` seconds at `rate` points a second, never above `max`.
 *
 * @param {number} health @param {number} rate - points a second @param {number} dt - seconds @param {number} max
 * @returns {number}
 * @example healed(10, 2, 0.5, 20) // 11
 * @example healed(19.5, 2, 1, 20) // 20
 */
export const healed = (health, rate, dt, max) => Math.min(max, health + rate * dt);

/** Command (keeps state). Watches the cells the player's body is in for sap. */
export class SapWatch {
  /** @param {object} game - needs `world`, `player` (health), `particles.burst`, `sound`, `say` */
  constructor(game) { this.g = game; this.inSap = false; this.bubble = 0; this.told = false; }

  /** Command. Forgets everything (a world stops or a new one starts). */
  clear() { this.inSap = false; this.bubble = 0; this.told = false; }

  /**
   * Command. One frame: the best `heals` among the cells of the body heals the player.
   *
   * @param {number} dt - seconds @param {object|null} body - the player's body, null when it is not in play (dead, spectator)
   */
  update(dt, body) {
    const w = this.g.world, p = this.g.player;
    if (!w || !body) { this.inSap = false; return; }
    let rate = 0;
    for (const [x, y, z] of bodyCells(body)) { const id = w.getBlock(x, y, z); if (id > 0) rate = Math.max(rate, blocks[id].heals ?? 0); }
    if (rate && !this.inSap) { this.g.sound("splash_plop", body.x, body.y + 0.5, body.z); if (!this.told) { this.told = true; this.g.say(FIRST_SOAK); } }
    this.inSap = rate > 0;
    if (!rate || p.health >= PLAYER.maxHealth) return;
    p.health = healed(p.health, rate, dt, PLAYER.maxHealth);
    if ((this.bubble -= dt) <= 0) { this.bubble = BUBBLE_EVERY; this.g.particles.burst([body.x, body.y + 0.6, body.z], ...BUBBLES); }
  }
}
