/**
 * What lightning is used for. When a Lightning Rod is struck, the Storm Orbs and Patched Tables within the rod's cover (the same SPHERE reach that
 * protects the ground) answer:
 *
 *   Storm Orb      fills with light for ORB_GLOW seconds (a lamp that is not a block, and rising sparks). Right click it while it glows to take a charged shard
 *                  (an Azure Shard, an item that already exists); it then goes dark until the next strike.
 *   Patched Table  the figure on it comes to life: the table becomes a Lab Table (a saved block edit) and a Patchwork Golem stands up from it.
 *   Scientist      a gnome with the role "scientist" (the lab's keeper) goes to the lab when a storm is about, as gnomes go indoors in the rain.
 *
 * Nothing here is saved but the table's change: a glow is only seconds long, a golem is a creature like any other.
 */
import {blocks, ID} from "../blocks.js";
import {ITEM} from "../items.js";
import {SPHERE} from "./targeting.js";

/** Seconds an orb glows after a strike (a minute and a half: long enough to climb the stairs and take the charge). */
export const ORB_GLOW = 90;
/** The lamp of a glowing orb: packed light levels r << 8 | g << 4 | b (0..15 each), azure. */
const ORB_LAMP = (6 << 8) | (10 << 4) | 15;
/** Sparks of a glowing orb: seconds between puffs, and the orb is only tended within this many blocks of the player (further ones glow, no sparks). */
const SPARK_PERIOD = 0.3, SPARK_RANGE = 60;
/** Azure Shards a charged orb gives. */
const SHARDS = 2;
/** Storm charge (the weather's `charge`, 0..1) above which a scientist goes to the lab, and the share of the map's storm charge that counts as a storm about. */
const STORM_CHARGE = 0.2;
/** Seconds the Patched Table's figure takes between the strike and standing up (the golem appears after this). */
const WAKE_DELAY = 1.2;

/**
 * Pure function. A glow after `dt` seconds.
 *
 * @param {number} left - seconds of glow left
 * @param {number} dt
 * @returns {number} seconds left, never below 0
 *
 * @example glowAfter(90, 30) // 60
 * @example glowAfter(0.1, 1) // 0
 */
export const glowAfter = (left, dt) => Math.max(0, left - dt);

/**
 * Pure function. Whether a scientist should be at the lab: a storm is about (the local charge is up, or any cell of the map is charged) and it is not the middle of the day with nothing in the sky.
 *
 * @param {number} localCharge - 0..1 at the scientist's place @param {number} mapCharge - the strongest charge anywhere on the weather map
 * @returns {boolean}
 *
 * @example scientistHome(0.5, 0.5) // true
 * @example scientistHome(0, 0) // false
 */
export const scientistHome = (localCharge, mapCharge) => localCharge > STORM_CHARGE || mapCharge > STORM_CHARGE;

/** The storm works of one world. */
export class StormWorks {
  /**
   * @param {object} g - the game (world, mobs, sim, inventory, particles, sound, say, weather)
   * @param {import("./index.js").Rods} rods
   */
  constructor(g, rods) {
    this.g = g; this.rods = rods;
    /** @type {Map<string, {x: number, y: number, z: number, left: number, spark: number}>} glowing orbs by "x,y,z" */
    this.glow = new Map();
    /** @type {Array<{x: number, y: number, z: number, left: number}>} tables waiting to wake */
    this.waking = [];
  }

  /**
   * Command. A rod was struck: its orbs fill and the patched tables near it wake.
   *
   * @param {{x: number, y: number, z: number}} rod
   */
  struck(rod) {
    const at = [rod.x + 0.5, rod.z + 0.5];
    for (const o of this.rods.nearMarks("orb", at[0], at[1], SPHERE)) this.glow.set(`${o.x},${o.y},${o.z}`, {x: o.x, y: o.y, z: o.z, left: ORB_GLOW, spark: 0});
    for (const t of this.rods.nearMarks("table", at[0], at[1], SPHERE)) {
      if (this.waking.some(w => w.x === t.x && w.y === t.y && w.z === t.z)) continue;
      this.waking.push({x: t.x, y: t.y, z: t.z, left: WAKE_DELAY});
      this.g.particles.burst([t.x + 0.5, t.y + 1, t.z + 0.5], [0.7, 0.85, 1], 40, 4, 0.08, 0.8, 4);
    }
  }

  /**
   * Command. Right click on a block: takes the charge of a glowing orb, or says what a dark one needs.
   *
   * @param {{id: number, x: number, y: number, z: number}} t
   * @returns {boolean} whether the click was used
   */
  use(t) {
    if (blocks[t.id].stormMark !== "orb") return false;
    const g = this.g, key = `${t.x},${t.y},${t.z}`, lit = this.glow.get(key);
    if (!lit) { g.say("The orb is dark. It fills with light when a Lightning Rod nearby is struck."); return true; }
    this.glow.delete(key);
    g.particles.burst([t.x + 0.5, t.y + 0.6, t.z + 0.5], [0.5, 0.8, 1], 24, 2, 0.08, 0.7, -1);
    g.sound("zap_chain", t.x + 0.5, t.y + 0.5, t.z + 0.5, {volume: 0.5});
    const left = g.inventory.add(ITEM.shard_azure, SHARDS);
    g.say(left ? "You take the charge. Your pack is full." : `You take the charge: ${SHARDS} Azure Shards.`);
    return true;
  }

  /**
   * Command. One step: counts the glows and the waking tables down, keeps the orbs' lamps, sparks them, and sends scientists home in a storm.
   *
   * @param {number} dt - seconds
   */
  update(dt) {
    const g = this.g, b = g.player.body, lamps = [];
    for (const [key, o] of this.glow) {
      o.left = glowAfter(o.left, dt);
      if (o.left <= 0 || blocks[g.world.getBlock(o.x, o.y, o.z)]?.stormMark !== "orb") { this.glow.delete(key); continue; }
      lamps.push(o.x, o.y, o.z, ORB_LAMP);
      o.spark -= dt;
      if (o.spark <= 0 && Math.hypot(o.x - b.x, o.z - b.z) < SPARK_RANGE) { o.spark = SPARK_PERIOD; g.particles.burst([o.x + 0.5, o.y + 0.8, o.z + 0.5], [0.5, 0.8, 1], 2, 0.8, 0.06, 0.9, -1); }
    }
    g.world.setLamps("storm_orbs", lamps);
    for (const w of [...this.waking]) {
      w.left -= dt;
      if (w.left > 0) continue;
      this.waking = this.waking.filter(x => x !== w);
      this.wake(w);
    }
    this.sendScientists();
  }

  /** Command. A patched table's figure stands up: the table becomes a Lab Table and a Patchwork Golem stands there. */
  wake(w) {
    const g = this.g;
    if (g.world.getBlock(w.x, w.y, w.z) !== ID.patch_table) return;
    g.sim.set(w.x, w.y, w.z, ID.lab_table);
    g.mobs.spawn("patchwork", w.x + 0.5, w.y + 1.1, w.z + 0.5, {home: [w.x + 0.5, w.z + 0.5]});
    g.sound("zap_chain", w.x + 0.5, w.y + 1, w.z + 0.5, {volume: 0.9});
    g.particles.burst([w.x + 0.5, w.y + 1.2, w.z + 0.5], [0.8, 0.9, 1], 50, 3, 0.1, 1, 0);
    if (Math.hypot(w.x - g.player.body.x, w.z - g.player.body.z) < SPARK_RANGE) g.say("The patched figure twitches, sits up and looks around. It is alive.");
  }

  /** Command. A scientist (a gnome with the role "scientist") goes to its lab while a storm is about: its shelter spot is its home. */
  sendScientists() {
    const g = this.g, w = g.weather, storm = scientistHome(w.local.charge, w.map.anyCharge);
    for (const m of g.mobs.list) {
      if (m.role !== "scientist") continue;
      if (storm) m.spots.shelter = [m.home[0], m.home[1]];
      else if (m.spots.shelter && m.spots.shelter[0] === m.home[0] && m.spots.shelter[1] === m.home[1]) m.spots.shelter = null;
    }
  }

  /** Command. Forgets everything (a new world) and puts the lamps out. */
  clear() { this.glow.clear(); this.waking = []; }
}
