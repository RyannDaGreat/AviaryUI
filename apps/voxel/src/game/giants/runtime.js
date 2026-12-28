/**
 * The beanstalk and the cloud realm at run time (a part of vast/runtime.js): planting a Magic Bean, the harp, and the realm's people.
 * A planted bean grows by sim.js (growth.js); nothing here runs per frame except one cheap look, once a second, for the nearest realm.
 *
 * A part runtime has start(spec), stop(), update(dt), use(target, held) -> handled (vast/runtime.js).
 */
import {blocks, ID} from "../blocks.js";
import {HARP_SOUNDS} from "./sounds.js";
import {SEA} from "../constants.js";
import {realmOps, REALM_OVER} from "./realm.js";

/** Seconds between two looks for the nearest realm, and how far (blocks, over the ground) under the cloud surface the player must be before its people are made. */
const SEARCH_PERIOD = 1, REALM_ABOVE = 150;
/** Blocks (sideways) from the stalk within which the nearest realm is looked for. */
const REALM_NEAR = 90;
/** The lowest a realm's cloud surface can be (the least ground level plus the climb): under it (less REALM_ABOVE) nothing is looked for, so the walk on the ground costs nothing. */
const LOWEST_REALM_Y = SEA + REALM_OVER;
/** Blocks of soil a bean can be planted in, by block key: the grounds saplings and flowers grow on (vignettes/scenery.js PLANTABLE) and tilled soil. */
const SOIL = new Set(["dirt", "grass", "turf_lush", "turf_dry", "turf_cool", "humus", "snowdirt", "tilled", "tilled_wet"]);
/** The harp: seconds before it can be played again (one phrase runs about 1.6 s). */
const HARP_COOLDOWN = 2.5;

export class GiantsRuntime {
  /** Command. @param {object} host - the Vast runtime (host.g is the game) */
  constructor(host) { this.host = host; this.reset(); }

  /** Command. Forgets the realms made so far. */
  reset() { this.search = 0; this.made = new Set(); this.harpCooldown = 0; this.phrase = 0; }

  /** Command. A world starts. */
  start() { this.reset(); }

  /** Command. The world stops. */
  stop() { this.reset(); }

  /**
   * Command. One frame: now and then, when the player is high over a realm (on the way up), puts the realm's giant and goose in the world as spawn points.
   * @param {number} dt
   */
  update(dt) {
    const g = this.host.g, b = g.player.body;
    this.harpCooldown = Math.max(0, this.harpCooldown - dt);
    this.search -= dt;
    if (this.search > 0) return;
    this.search = SEARCH_PERIOD;
    if (b.y < LOWEST_REALM_Y - REALM_ABOVE) return;
    const site = g.world.terrain.vast.nearest("beanstalk", b.x, b.z);
    if (!site || Math.hypot(site.x - b.x, site.z - b.z) > REALM_NEAR || b.y < site.realmY - REALM_ABOVE) return;
    const key = `${site.x},${site.z}`;
    if (this.made.has(key)) return;
    this.made.add(key);
    g.mobs.addSpawnPoints(realmOps(site).spawns);
  }

  /**
   * Command. Right click: plant a Magic Bean on soil, or play the harp.
   *
   * @param {{x: number, y: number, z: number, id: number}|null} t - the block aimed at
   * @param {object|null} held - item definition in hand
   * @returns {boolean} true when handled
   */
  use(t, held) {
    if (!t) return false;
    const g = this.host.g;
    if (blocks[t.id].harp) return this.play(t);
    if (!held?.bean || !SOIL.has(blocks[t.id].key) || g.world.getBlock(t.x, t.y + 1, t.z) !== 0) return false;
    g.sim.set(t.x, t.y + 1, t.z, ID[held.bean]);
    g.sound("seed_sow", t.x + 0.5, t.y + 1, t.z + 0.5);
    if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
    return true;
  }

  /** Command. The harp plays one of its phrases, the next each time. @returns {boolean} true */
  play(t) {
    if (this.harpCooldown > 0) return true;
    this.harpCooldown = HARP_COOLDOWN;
    this.host.g.sound(HARP_SOUNDS[this.phrase++ % HARP_SOUNDS.length], t.x + 0.5, t.y + 0.5, t.z + 0.5);
    return true;
  }
}
