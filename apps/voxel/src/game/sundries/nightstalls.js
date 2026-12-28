/**
 * The traders of the night markets (sundries/nightmarket.js draws the stalls). The generator reports each stall as a `night_stall` record;
 * from NIGHT_OPEN to NIGHT_CLOSE a trader stands at every stall near you, at dawn they pack up and go. A trader you hurt off is gone until
 * the next night. Cost: O(stalls known) once a second.
 */
import {nightOpen} from "./nightwares.js";

/** Seconds between checks; traders appear at stalls within STALL_NEAR blocks (inside the despawn distance of mobs.js, 72). */
const STALL_EVERY = 1, STALL_NEAR = 48;
/** How far (blocks) a trader strays from its stall. */
const TRADER_REACH = 1.5;
/** Puff when a trader packs up at dawn: colour, count, speed, size, life. */
const PUFF_RGB = [0.8, 0.8, 0.9], PUFF = [10, 1.4, 0.1, 0.6];

export class NightStalls {
  /** @param {object} g - the game */
  constructor(g) { this.g = g; this.start(); }

  /** Command. Forgets every stall (a new world). */
  start() { this.stalls = new Map(); this.timer = 0; this.toldNight = -1; }

  /**
   * Command. Takes the night stall records out of a generated column's spawn list (game.js `onSpawns`) and returns the rest.
   * @param {object[]} list
   * @returns {object[]}
   */
  take(list) {
    const rest = [];
    for (const s of list) {
      if (s.kind !== "@prop" || s.prop !== "night_stall") { rest.push(s); continue; }
      const key = `${Math.floor(s.x)},${Math.floor(s.y)},${Math.floor(s.z)}`;
      if (!this.stalls.has(key)) this.stalls.set(key, {x: s.x, y: s.y, z: s.z, shop: s.shop, trader: null, gone: -1});
    }
    return rest;
  }

  /**
   * Command. Once a second: at night a trader stands at each stall near you; by day they leave. Says so when a market near you opens.
   * @param {number} dt
   * @param {number} day - whole days since the world began (a night is counted with the day it began)
   */
  update(dt, day) {
    if ((this.timer += dt) < STALL_EVERY) return;
    this.timer = 0;
    const g = this.g, p = g.player.body, open = nightOpen(g.timeOfDay);
    for (const s of this.stalls.values()) {
      if (s.trader?.removed) { if (s.trader.health <= 0) s.gone = day; s.trader = null; }
      if (!open) { if (s.trader) this.packUp(s); continue; }
      if (s.trader || s.gone === day || Math.hypot(s.x - p.x, s.z - p.z) > STALL_NEAR) continue;
      if (!g.world.column(Math.floor(s.x) >> 4, Math.floor(s.z) >> 4)?.ready) continue;
      s.trader = g.mobs.spawn("gnome", s.x, s.y, s.z, {home: [s.x, s.z], shop: s.shop});
      s.trader.homeRadius = TRADER_REACH;
      if (this.toldNight !== day) { this.toldNight = day; g.sound("night_market", s.x, s.y + 1, s.z); g.say("The night market is open"); }
    }
  }

  /** Command. A trader leaves at dawn: a puff of dust where it stood. */
  packUp(s) {
    const b = s.trader.body;
    this.g.particles.burst([b.x, b.y + b.h / 2, b.z], PUFF_RGB, ...PUFF);
    this.g.mobs.remove(s.trader);
    s.trader = null;
  }
}
