/**
 * Movement gear at play time. The physics lives in the player (player.js calls body.js); this class gives the player its gear each frame
 * (`gear`), plays the sounds the gear queued (`update`) and draws the flame of Rocket Boots. Nothing here is clicked, so `use` never handles a click.
 */
import {moveGear} from "./rules.js";
import {newAirState} from "./body.js";

/** Flame of Rocket Boots: sparks per second, size, life (seconds), the downward speed they leave at, their sideways spread (blocks per second), and the colour (rgb 0..1). */
const FLAME = {perSecond: 70, size: 0.12, life: 0.35, speed: -3.2, spread: 0.5, rgb: [1, 0.62, 0.2], gravity: 0};
/** Half the width of the patch under the feet the flame comes out of (blocks). */
const NOZZLE_RADIUS = 0.18;

export class MoveGear {
  /** @param {object} game - needs player (body, air), sound(), particles */
  constructor(game) { this.g = game; this.flameDebt = 0; }

  /** Command. Does not handle clicks. */
  use() { return false; }

  /** Command. Forgets what the gear was doing (a new world). */
  clear() { this.g.player.air = newAirState(); this.flameDebt = 0; }

  /**
   * Query. The gear the player reads this frame: the worn effects with the held item's and the status effects' added (rules.js `moveGear`).
   *
   * @param {object} worn - armor/catalog.js `wornEffects`
   * @param {object|null} held - definition of the item in hand
   * @param {{speed: number, jump: number}} [status] - shares from status effects (potions); the one place a status effect system plugs in
   */
  gear(worn, held, status) { return moveGear(worn, held, status); }

  /** Command. One frame: plays the queued sounds, and spits flame while Rocket Boots burn. */
  update(dt) {
    const g = this.g, air = g.player.air, b = g.player.body;
    if (air.events.length) {
      for (const e of air.events) g.sound(e.type, e.x, e.y, e.z);
      air.events.length = 0;
    }
    this.flameDebt = air.thrust ? this.flameDebt + dt * FLAME.perSecond : 0;
    for (; this.flameDebt >= 1; this.flameDebt--) {
      const sideways = () => (Math.random() - 0.5) * FLAME.spread;
      g.particles.add([b.x + (Math.random() - 0.5) * 2 * NOZZLE_RADIUS, b.y + 0.05, b.z + (Math.random() - 0.5) * 2 * NOZZLE_RADIUS], [sideways(), FLAME.speed, sideways()], FLAME.rgb, FLAME.size, FLAME.life, FLAME.gravity);
    }
  }
}
