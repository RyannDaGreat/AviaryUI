/**
 * The Silk Warren's web, as the player meets it (deep/biomes/silk_warren.js): touching the silk sends a tremor through the web, and an egg sac hatches when it is broken or stepped on.
 *
 *  - The tremor: when the player's body enters a silk block (sheet, cable, web) the web twangs (`ug_web_twang`), the view shivers, and every spider within its alarm range crawls toward the
 *    spot (`mobs.silkAlarm`, read by bestiary/underground/spiders.js `alarmFor`). The first one of a world also says so. While you stay in the silk it repeats now and then, because you move in it.
 *  - The egg sac (block option `hatch: {kind, count}`): a break (interact.js `breakAt` calls `onBreak`) or a step onto it lets the spiderlings out round it, angry.
 */
import {blocks, ID} from "../../blocks.js";
import {TREMOR_KEYS} from "./silk_blocks.js";

/** Seconds between two tremors while the player stays in the silk, and how long (s) a spider keeps feeling one. */
export const TREMOR_EVERY = 2.5, TREMOR_LASTS = 25;
/** The view shake of a tremor (game.shakeView, 0 to 1). */
const TREMOR_SHAKE = 0.12;
/** What the world says the first time you touch a web. */
const FIRST_TREMOR = "The web shivers. Something out there felt it.";
/** Heights (share of the body) at which the body is tested for silk: the feet, the middle and the head. */
const BODY_TESTS = [0.1, 0.5, 0.95];
/** The hatching: spiderlings appear within this many blocks of the sac, and the burst of dust (colour, count, speed, size, life, lift). */
const HATCH_SPREAD = 0.8, HATCH_DUST = [[0.9, 0.85, 0.75], 10, 1.2, 0.08, 0.7, 0.3];

/**
 * Pure function. The cells a body overlaps, at the heights tested (each cell once).
 *
 * @param {{x: number, y: number, z: number, h: number}} body - bottom centre and height @returns {number[][]} [x, y, z] cells
 * @example bodyCells({x: 1.5, y: 10, z: 2.5, h: 1.8}) // [[1, 10, 2], [1, 11, 2]]
 */
export const bodyCells = body => [...new Set(BODY_TESTS.map(s => Math.floor(body.y + body.h * s)))].map(y => [Math.floor(body.x), y, Math.floor(body.z)]);

/** Command (keeps state). Watches the silk round the player's body, and hatches egg sacs. */
export class SilkWatch {
  /** @param {object} game - needs `world`, `mobs`, `sim`, `particles.burst`, `sound`, `say`, `shakeView` */
  constructor(game) { this.g = game; this.ids = null; this.inSilk = false; this.since = 0; this.told = false; }

  /** Command. Forgets everything (a world stops or a new one starts). */
  clear() { this.inSilk = false; this.since = 0; this.told = false; }

  /** Query. The ids of the silk blocks (read once the registry is built). */
  tremorIds() { return this.ids ??= new Set(TREMOR_KEYS.map(k => ID[k])); }

  /**
   * Command. One frame. A body in silk: the tremor on entering and every TREMOR_EVERY seconds after; an egg sac in the body's cells hatches.
   *
   * @param {number} dt - seconds @param {object|null} body - the player's body, null when it is not in play (dead, spectator)
   */
  update(dt, body) {
    const w = this.g.world;
    if (!w || !body) { this.inSilk = false; return; }
    this.since += dt;
    let silk = false;
    for (const [x, y, z] of bodyCells(body)) {
      const id = w.getBlock(x, y, z);
      if (id > 0 && this.tremorIds().has(id)) silk = true;
      else if (id > 0 && blocks[id].hatch) this.hatch(blocks[id], x, y, z);
    }
    if (silk && (!this.inSilk || this.since >= TREMOR_EVERY)) this.tremor(body);
    this.inSilk = silk;
  }

  /** Command. The web twangs where the body is: sound, shake, and the alarm the spiders read. */
  tremor(body) {
    const g = this.g;
    this.since = 0;
    g.sound("ug_web_twang", body.x, body.y + 1, body.z);
    g.shakeView(TREMOR_SHAKE);
    if (g.mobs) g.mobs.silkAlarm = {x: body.x, y: body.y, z: body.z, until: g.mobs.time + TREMOR_LASTS};
    if (!this.told) { this.told = true; g.say(FIRST_TREMOR); }
  }

  /**
   * Command. Called by interact.js `breakAt` for every block that is broken: an egg sac hatches.
   *
   * @param {object} def - the block @param {number} x @param {number} y @param {number} z
   */
  onBreak(def, x, y, z) { if (def.hatch) this.hatch(def, x, y, z, false); }

  /**
   * Command. The sac at a cell opens: it is removed (unless the caller already breaks it) and `count` angry spiderlings come out.
   *
   * @param {{hatch: {kind: string, count: number}}} def @param {boolean} [remove] - false when a break is in progress
   */
  hatch(def, x, y, z, remove = true) {
    const g = this.g, {kind, count} = def.hatch;
    if (remove) g.sim.set(x, y, z, 0);
    g.sound("ug_egg_burst", x + 0.5, y + 0.4, z + 0.5);
    g.particles.burst([x + 0.5, y + 0.4, z + 0.5], ...HATCH_DUST);
    if (!g.mobs) return;
    for (let i = 0; i < count; i++) {
      const sx = x + 0.5 + (Math.random() - 0.5) * HATCH_SPREAD, sz = z + 0.5 + (Math.random() - 0.5) * HATCH_SPREAD;
      const m = g.mobs.spawn(kind, sx, y, sz, {home: [x + 0.5, z + 0.5]});
      m.provoked = TREMOR_EVERY * 2;
    }
  }
}
