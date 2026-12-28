/**
 * The ash storms of the Ash Dunes (ash_dunes.js). Every few minutes a storm blows across the dunes along the wind: the haze thickens until you can see a few blocks, a gale shoves you
 * downwind, the screen trembles and gusts roar. A storm is a pure function of the wall clock (`stormAt`), so nothing is saved and everyone in the dunes sees the same storm.
 *
 *  - The way to live in one is shelter: stand on the lee side of a dune crest, a ruin wall or a bone, and the gale does not reach you (`sheltered`).
 *  - The dune worms hear the storm: they sense you from farther and run faster (bestiary/underground/ash.js reads `stormAt` too).
 *  - No particles: a storm is haze, wind and sound only (the owner dislikes white specks, msg 295).
 *
 * game.js makes one `AshStorm` per world (`game.ashStorm`) and calls `update` every frame; outside the dunes it reads the probe's last answer and does nothing else.
 */
import {blocks} from "../../blocks.js";
import {lerp, smoothstep} from "../../noise.js";
import {TOWER_WIND} from "../underworld.js";

/** One cycle in seconds, how long the storm takes to rise, hold at full and fall (the rest is calm). */
export const STORM = {period: 360, rise: 25, hold: 40, fall: 30};
/** Where the cycle's storm begins, in seconds into the period: late, so a visitor who arrives at a wall-clock zero meets a calm first. */
const STORM_AT = 200;
/** The wind: the direction the dunes' crests were built by (underworld.js TOWER_WIND, a unit vector (x, z)); the gale's push (blocks per second squared) at full strength; the fog distance share left at full strength. */
export const WIND = TOWER_WIND, PUSH = 9, FOG_LEFT = 0.3;
/** Shelter: a solid block this near upwind (blocks) at the chest or the head breaks the gale. */
const SHELTER_REACH = 5, CHEST = 1.1, HEAD = 1.7;
/** Gusts: seconds between two gust sounds at full strength, and the share of full strength under which there are none. The screen shake at full strength. */
const GUST_EVERY = 2.2, GUST_FROM = 0.25, SHAKE = 0.07;

/**
 * Pure function. The strength of the storm (0 calm, 1 full) at a time of the wall clock.
 *
 * @param {number} seconds - the clock
 * @returns {number} 0..1
 * @example stormAt(0) // 0 (calm)
 * @example stormAt(STORM_AT + STORM.rise + 1) // 1 (full)
 * @example stormAt(STORM_AT + STORM.rise / 2) // 0.5 (rising)
 * @example stormAt(STORM_AT + STORM.rise + STORM.hold + STORM.fall + 1) // 0 (over)
 */
export function stormAt(seconds) {
  const t = ((seconds % STORM.period) + STORM.period) % STORM.period - STORM_AT;
  if (t < 0 || t > STORM.rise + STORM.hold + STORM.fall) return 0;
  return t < STORM.rise ? smoothstep(0, STORM.rise, t) : t < STORM.rise + STORM.hold ? 1 : 1 - smoothstep(0, STORM.fall, t - STORM.rise - STORM.hold);
}

/**
 * Pure function. The factor on the fog distance at a storm strength: 1 when calm, FOG_LEFT at full strength.
 *
 * @example fogFactor(0) // 1
 * @example fogFactor(1) // 0.3
 */
export const fogFactor = strength => lerp(1, FOG_LEFT, strength);

/**
 * Query (reads blocks). Whether a body at (x, y, z) is out of the wind: a solid block within SHELTER_REACH upwind at the height of the chest or the head.
 *
 * @param {{getBlock: Function}} world @param {number} x @param {number} y @param {number} z - the feet
 * @returns {boolean}
 */
export function sheltered(world, x, y, z) {
  for (let d = 1; d <= SHELTER_REACH; d++) for (const h of [CHEST, HEAD]) {
    const b = blocks[world.getBlock(Math.floor(x - WIND[0] * d), Math.floor(y + h), Math.floor(z - WIND[1] * d))];
    if (b?.solid && !b.liquid) return true;
  }
  return false;
}

/** Command (keeps state). The ash storms of a world. */
export class AshStorm {
  /**
   * @param {object} game - the Game (world, player, deepBiome, sound, shakeView)
   * @param {() => number} [clock] - the wall clock in seconds (tests pass their own)
   */
  constructor(game, clock = () => Date.now() / 1000) { this.g = game; this.clock = clock; this.s = 0; this.gustT = 0; }

  /** Query. The strength of the storm over the player now (0 outside the dunes, eased in over the biome's rim like the fog). */
  strength() {
    const probe = this.g.deepBiome;
    return probe.hit?.biome.storm ? stormAt(this.clock()) * probe.weight : 0;
  }

  /** Query. The factor on the fog distance (game.js hands it to the renderer with the biome's own haze). */
  fogFactor() { return fogFactor(this.s); }

  /** Command. One frame: the strength, the shove of the gale (unless sheltered), the tremble and the gusts. */
  update(dt) {
    this.s = this.strength();
    if (this.s <= 0) return;
    const g = this.g, b = g.player.body;
    if (!g.player.dead && !sheltered(g.world, b.x, b.y, b.z)) g.player.push(WIND[0] * PUSH * this.s * dt, 0, WIND[1] * PUSH * this.s * dt);
    g.shakeView(SHAKE * this.s);
    if (this.s < GUST_FROM) return;
    this.gustT -= dt;
    if (this.gustT <= 0) { this.gustT = GUST_EVERY / this.s; g.sound("ug_ash_gust", b.x, b.y + 1, b.z); }
  }
}
