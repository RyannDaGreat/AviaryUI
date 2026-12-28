/**
 * The cold of the ice caves (Rime Hollows, deep/biomes/rime_hollows.js). A biome with `cold: {rate}` drains the player's health (`rate` points a second at its heart, less toward its rim)
 * unless the player is warm:
 *  - warm clothes: a worn piece with `warm` (the Fur Parka keeps all of it out; a Hide Vest half) takes that share off;
 *  - a fire: standing within FIRE_REACH blocks of a campfire, forge or kiln (or FLAME_REACH of a torch or lantern) stops it, and a camp with a fire is a place to recover;
 *  - water makes it WET_FACTOR times worse, and the ice creatures' bites leave a chill that goes on hurting for a few seconds.
 * It is the same kind of slow harm as the Moon's radiation (space/radiation.js): `player.drain` takes health with no flash and no knock, and stops healing for a moment.
 *
 * Nothing is saved: the rate comes from the biome the player stands in, the rest from what the player wears and stands near.
 */
import {blocks} from "../../blocks.js";

/** Health points a second that a chill adds (before the share warm clothes take off) while it lasts; and the factor that water multiplies the biome's cold by. */
export const CHILL_DRAIN = 0.35, WET_FACTOR = 3;
/** Seconds of chill a creature's hit adds (by the tag game.hurtPlayer is given). */
export const CHILLING = {rime_lurker: 8, frost_wisp: 6, frost_hulk: 10};
/** A chill fades this many times as fast beside a fire. */
export const FIRE_CHILL_FADE = 4;
/** Share of the cold that existing chest pieces keep out (the new Fur Parka says its own in its item row). The hot-country mantles are lined and warm too. */
export const WARM_PIECES = {hide_vest: 0.5, ember_coat: 0.6, ash_mantle: 0.7, eelscale_mantle: 0.7};
/** Blocks (horizontal radius) round the player that a big fire warms, a small flame warms, and the heights above and below the feet looked at. Seconds between looks. */
export const FIRE_REACH = 5, FLAME_REACH = 2, FIRE_UP = 2, FIRE_DOWN = 1, LOOK_PERIOD = 0.5;
/** The block keys of big fires and of small flames. */
export const FIRES = new Set(["campfire", "forge", "kiln", "lava_8", "furnace"]), FLAMES = new Set(["torch", "lantern", "hang_lantern", "emberlamp"]);
/** The drain (points a second) at which the screen is fully frosted at the edges. */
export const FROST_FULL = 0.5;

/**
 * Pure function. Health points a second the cold takes.
 *
 * @param {{rate: number, weight: number, warm: number, fire: boolean, wet: boolean, chill: number}} s - the biome's rate, how fully the player is inside it (0..1), the share of the cold warm clothes keep out (0..1),
 *   whether a fire is near, whether the player is in water, seconds of chill left
 * @returns {number}
 * @example coldDrain({rate: 0.2, weight: 1, warm: 0, fire: false, wet: false, chill: 0}) // 0.2
 * @example coldDrain({rate: 0.2, weight: 1, warm: 1, fire: false, wet: false, chill: 0}) // 0 (a parka)
 * @example coldDrain({rate: 0.2, weight: 1, warm: 0, fire: true, wet: false, chill: 5}) // 0 (by a fire)
 * @example coldDrain({rate: 0.2, weight: 1, warm: 0.5, fire: false, wet: true, chill: 0}) // 0.3
 * @example coldDrain({rate: 0, weight: 0, warm: 0, fire: false, wet: false, chill: 3}) // 0.35 (a chill follows you out)
 */
export function coldDrain({rate, weight, warm, fire, wet, chill}) {
  if (fire) return 0;
  return (rate * weight * (wet ? WET_FACTOR : 1) + (chill > 0 ? CHILL_DRAIN : 0)) * (1 - warm);
}

/**
 * Pure function. Seconds of chill left after `dt`.
 *
 * @param {number} chill @param {number} dt @param {boolean} fire
 * @returns {number}
 * @example chillAfter(5, 1, false) // 4
 * @example chillAfter(5, 1, true) // 1
 * @example chillAfter(0.5, 1, false) // 0
 */
export const chillAfter = (chill, dt, fire) => Math.max(0, chill - dt * (fire ? FIRE_CHILL_FADE : 1));

/**
 * Pure function. The chill a creature's hit adds, in seconds (0 for a tag that does not chill).
 *
 * @param {string} tag
 * @returns {number}
 * @example chillOf("rime_lurker") // 8
 * @example chillOf("zombie") // 0
 */
export const chillOf = tag => CHILLING[tag] ?? 0;

/**
 * Pure function. How frosted the screen is for a drain: 0 for none up to 1 at FROST_FULL.
 *
 * @param {number} drain
 * @returns {number}
 * @example frostLevel(0) // 0
 * @example frostLevel(0.25) // 0.5
 * @example frostLevel(2) // 1
 */
export const frostLevel = drain => Math.min(1, drain / FROST_FULL);

/**
 * Query (reads blocks). Whether a fire warms a spot: a big fire within FIRE_REACH blocks or a small flame within FLAME_REACH, a few blocks up and down from the feet.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock - block id at a cell (negative where not loaded)
 * @param {number} x @param {number} y @param {number} z - the player's feet cell
 * @returns {boolean}
 * @example fireNear((x, y, z) => x === 3 && y === 0 && z === 0 ? ID.campfire : 0, 0, 0, 0) // true
 */
export function fireNear(getBlock, x, y, z) {
  for (let dy = -FIRE_DOWN; dy <= FIRE_UP; dy++) for (let dz = -FIRE_REACH; dz <= FIRE_REACH; dz++) for (let dx = -FIRE_REACH; dx <= FIRE_REACH; dx++) {
    const id = getBlock(x + dx, y + dy, z + dz);
    if (id <= 0) continue;
    const key = blocks[id].key, near = Math.max(Math.abs(dx), Math.abs(dz));
    if (FIRES.has(key) || (FLAMES.has(key) && near <= FLAME_REACH)) return true;
  }
  return false;
}

/**
 * Command. Gives the existing warm chest pieces their `warm` share (the Fur Parka has its own in its item row). Call once, at the end of items.js.
 *
 * @param {object[]} items - items.js item definitions by id @param {Record<string, number>} ITEM - key to id
 */
export function registerColdGear(items, ITEM) {
  for (const [key, warm] of Object.entries(WARM_PIECES)) {
    if (ITEM[key] === undefined) throw new Error(`deep/biomes/cold.js: no item ${key} to make warm`);
    items[ITEM[key]].warm = warm;
  }
}

/** The text of the first cold of a visit. */
const FIRST_COLD = "It is freezing in here. Your health drains. Warm clothes or a fire stop it.";
/** Seconds out of the cold before the message is given again on the next visit. */
const FORGET_AFTER = 20;

/** Command (keeps state). The cold at run time, one per game (game.cold): drains health while the player is cold, keeps the chill from ice creatures, and gives the HUD its frost. */
export class Cold {
  /** @param {object} game */
  constructor(game) { this.g = game; this.reset(); }

  /** Command. Forgets everything about the last world. */
  reset() { this.chill = 0; this.fire = false; this.wet = false; this.drain = 0; this.look = LOOK_PERIOD; this.told = false; this.away = 0; }

  /** Command. An ice creature hurt the player (game.hurtPlayer): a chill begins or is topped up. @param {string} tag */
  struck(tag) { this.chill = Math.max(this.chill, chillOf(tag)); }

  /** Command. One game step. @param {number} dt - seconds */
  update(dt) {
    const g = this.g, p = g.player;
    if (g.world !== this.world) { this.reset(); this.world = g.world; } // a new world starts warm
    if (!p || g.loading || p.dead || p.mode !== "survival") { this.drain = 0; return; }
    const probe = g.deepBiome, rate = probe.hit?.biome.cold?.rate ?? 0, weight = rate ? probe.weight : 0;
    this.look += dt;
    if (this.look >= LOOK_PERIOD) {
      this.look = 0;
      const b = p.body;
      this.fire = (rate > 0 || this.chill > 0) && fireNear((x, y, z) => g.world.getBlock(x, y, z), Math.floor(b.x), Math.floor(b.y), Math.floor(b.z));
      this.wet = !!(p.inWater || p.underwater);
    }
    this.chill = chillAfter(this.chill, dt, this.fire);
    this.drain = coldDrain({rate, weight, warm: p.gear.warm, fire: this.fire, wet: this.wet, chill: this.chill});
    if (rate) this.away = 0; else this.away += dt;
    if (this.away > FORGET_AFTER) this.told = false;
    if (this.drain <= 0) return;
    if (!this.told && rate && weight > 0) { this.told = true; g.say(FIRST_COLD); }
    g.hitBy = "cold"; // a death names its cause (mobs.js causeName)
    p.drain(this.drain * dt, (type, data) => g.playerEvent(type, data));
    g.hitBy = null;
  }

  /** Query. What the HUD shows: the frost on the screen's edges, or null when the player is warm. @returns {{level: number, chill: number}|null} */
  hud() { return this.drain > 0 ? {level: frostLevel(this.drain), chill: this.chill} : null; }
}
