/**
 * The heart of the Great Beast beats (rib_halls.js, rib_geom.js). While the player is in the Rib Halls, the heart of every beast within SEE blocks thumps on the wall clock, every BEAT.period seconds:
 * a "lub", a "dub" a moment after, a shake of the view that fades with distance, and a puff of red motes from the heart. The Rib Warden is open to a blow in the moments after the first thump
 * (bestiary/underground/ribwarden.js), and the beat is a pure function of the clock (rib_geom.js `sinceThump`), so every player sees and hears the same thump, nothing is saved.
 *
 * game.js makes one `Heartbeat` per world (`game.heartbeat`) and calls `update` every frame; outside the Rib Halls it reads the biome four times a second and does nothing else.
 */
import {ID} from "../../blocks.js";
import {SEA_Y} from "../underworld.js";
import {worldBiomeAt, blobsOfBiome, BIOMES} from "./index.js";
import {warpFor, warpedOrigin} from "./field.js";
import {BEAT, HEART, sinceThump} from "./rib_geom.js";

/** The biome this watches; hearts within SEE blocks of the player beat; the lenses near the player are looked up again every LENS_EVERY seconds; a heart whose block is not loaded is tried again after RETRY seconds. */
const BIOME = "rib_halls", SEE = 90, LENS_EVERY = 5, RETRY = 3;
/** The second thump ("dub") comes this many seconds after the first. */
const DUB_AT = 0.32;
/** The loudest the view shakes at the heart (a share of full) and the distance (blocks) it fades out over. */
const SHAKE = 0.22, SHAKE_FADE = 50;
/** Red motes of a thump: how many, their speed (blocks a second), size, life (seconds), the lift they gain and the colour (linear rgb). */
const MOTES = {count: 18, speed: 3.2, size: 0.4, life: 1.6, gravity: -0.5, rgb: [1, 0.18, 0.12]};

/**
 * Pure function. How hard the view shakes at a distance from the heart: SHAKE at the heart, nothing from SHAKE_FADE blocks out.
 *
 * @param {number} dist - blocks from the heart
 * @returns {number} 0..SHAKE
 * @example shakeAt(0) // 0.22
 * @example shakeAt(25) // 0.11
 * @example shakeAt(60) // 0
 */
export const shakeAt = dist => SHAKE * Math.max(0, 1 - dist / SHAKE_FADE);

/** Command (keeps state). The hearts of a world. */
export class Heartbeat {
  /**
   * @param {object} game - the Game (world, player, particles, sound, shakeView)
   * @param {() => number} [clock] - the wall clock in seconds (tests pass their own)
   */
  constructor(game, clock = () => Date.now() / 1000) {
    this.g = game; this.clock = clock; this.inside = false; this.readT = 0; this.lensT = 0; this.hearts = new Map(); this.cycle = -1; this.dubbed = true;
  }

  /** Command. Forgets everything (a world stops or a new one starts). */
  clear() { this.hearts.clear(); this.inside = false; }

  /** Command. Reads whether the player is in the Rib Halls, four times a second. */
  read(dt) {
    this.readT -= dt;
    if (this.readT > 0) return;
    this.readT = 0.25;
    const b = this.g.player.body;
    this.inside = worldBiomeAt(this.g.world.terrain, b.x, b.y, b.z)?.biome.id === BIOME;
    if (!this.inside) this.hearts.clear();
  }

  /** Command. Looks up the beasts near the player and the cell of each new heart (found by its block, so a lens whose beast was bitten away by another region has none). */
  refresh(now) {
    const g = this.g, b = g.player.body, seed = g.world.terrain.seed, code = BIOMES.findIndex(x => x.id === BIOME) + 1, warp = warpFor(seed);
    for (const blob of blobsOfBiome(seed, code, b.x, b.z, 1)) {
      const [lx, lz] = warpedOrigin(warp, blob.x, blob.z), x = Math.floor(lx), z = Math.floor(lz), key = `${x},${z}`, have = this.hearts.get(key);
      if (Math.hypot(x - b.x, z - b.z) > SEE || (have && (have.ok || now - have.tried < RETRY))) continue;
      const y = SEA_Y + HEART.y, id = g.world.getBlock(x, y, z);
      this.hearts.set(key, {at: [x + 0.5, y + 0.5, z + 0.5], ok: id === ID.heart_tissue, tried: now});
    }
  }

  /** Command. One frame: on a new beat the lub, the shake and the motes, a moment later the dub. Nothing outside the Rib Halls. */
  update(dt) {
    this.read(dt);
    if (!this.inside) return;
    const g = this.g, b = g.player.body, now = this.clock();
    if ((this.lensT -= dt) <= 0) { this.lensT = LENS_EVERY; this.refresh(now); }
    const cycle = Math.floor(now / BEAT.period), since = sinceThump(now);
    if (cycle !== this.cycle) { this.cycle = cycle; this.dubbed = false; this.lub(b); }
    if (!this.dubbed && since >= DUB_AT) { this.dubbed = true; for (const h of this.hearts.values()) if (h.ok) g.sound("ug_heart_dub", ...h.at); }
  }

  /** Command. The first thump of every heart near the player: its sound, the shake, and a puff of motes. */
  lub(b) {
    const g = this.g, pt = g.particles;
    for (const h of this.hearts.values()) {
      if (!h.ok) continue;
      g.sound("ug_heart_lub", ...h.at);
      g.shakeView(shakeAt(Math.hypot(h.at[0] - b.x, h.at[2] - b.z)));
      for (let k = 0; k < MOTES.count; k++) {
        const a = Math.random() * 2 * Math.PI, speed = MOTES.speed * (0.4 + Math.random() * 0.6), lift = (Math.random() - 0.3) * MOTES.speed;
        pt.add(h.at, [Math.cos(a) * speed, lift, Math.sin(a) * speed], MOTES.rgb, MOTES.size * (0.6 + Math.random() * 0.8), MOTES.life * (0.6 + Math.random() * 0.8), MOTES.gravity);
      }
    }
  }
}
