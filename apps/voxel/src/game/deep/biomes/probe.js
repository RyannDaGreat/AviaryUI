/**
 * The main thread's read of the deep biome the player is in: one biomeAt call PROBE_PERIOD seconds apart (the plan's "one biomeAt call 4 times a
 * second" for hazards and fog, 6.4), kept for everything that cares: the fog tint (game.js), the ambience bed (sound/index.js), and later the
 * hazards. The fog tint eases in and out, so crossing a rim fades the colour instead of switching it.
 *
 * The probe holds the terrain it last read; a new world starts again, and an Age (no deep biomes) never has a hit.
 */
import {lerp} from "../../noise.js";
import {worldBiomeAt, BIOME_EDGE} from "./index.js";
import {pointWeight} from "./field.js";

/** Seconds between reads (one biomeAt call each), and the time constant (seconds) of the fog tint's easing. */
export const PROBE_PERIOD = 0.25, FOG_EASE = 1.5;
/** A flicker never dims the light by more than this share, whatever a biome asks (a flicker is a tremble, not a blackout): the screen would go dark with a bigger one. */
const FLICKER_CEILING = 0.25;
/** The second wave of a flicker runs at this multiple of the first (an irrational ratio, so the two never line up and the flicker never repeats), with this phase. */
const FLICKER_RATIO = 1.618, FLICKER_PHASE = 1.3;

/**
 * Pure function. The factor on the light at a time for a flicker of `amp` and about `hz` beats a second: 1 minus a share (0..amp) that comes from two waves multiplied, so it is
 * mostly small with short dips.
 *
 * @param {number} time - seconds @param {number} amp - the deepest dip (0..1, held under FLICKER_CEILING) @param {number} hz - beats a second
 * @returns {number} in [1 - amp, 1]
 * @example flickerFactor(0, 0, 2) // 1 (no flicker)
 * @example flickerFactor(0.3, 0.1, 2) >= 0.9 // true
 * @example flickerFactor(5, 0.9, 2) >= 0.75 // true (held under the ceiling)
 */
export function flickerFactor(time, amp, hz) {
  const wave = (0.5 + 0.5 * Math.sin(2 * Math.PI * hz * time)) * (0.5 + 0.5 * Math.sin(2 * Math.PI * hz * FLICKER_RATIO * time + FLICKER_PHASE));
  return 1 - Math.min(amp, FLICKER_CEILING) * wave;
}

/** A fog mix under this counts as none: the tint ends exactly (as place fog does) and the base fog is returned as it came. */
const MIX_CLOSE = 0.002;

/** Command (keeps state). Reads and keeps the biome at the player. */
export class DeepBiomeProbe {
  constructor() { this.reset(null); }

  /** Command. Forgets everything and starts on a terrain (null: none yet); the next update reads at once. */
  reset(terrain) {
    this.terrain = terrain; this.clock = PROBE_PERIOD;
    /** The last read: biomeAt's answer or null. */
    this.hit = null;
    /** 0..1: how fully the player is inside the biome (0 at its edge, 1 from BIOME_EDGE blocks in). */
    this.weight = 0;
    /** The fog colour of the last biome that had one, and the eased share of it in the fog now. */
    this.fogTo = null; this.mix = 0;
    /** The factor on the least light of the last biome that had one (biome.ambient), and the eased share of it now. */
    this.ambientTo = 1; this.ambientMix = 0;
    /** The flicker of the last biome that had one ({amp, hz}) and the eased share of it now. */
    this.flickerTo = null; this.flickerMix = 0;
    /** The heat shimmer strength (0..1) of the last biome that had one, and the eased share of it now. */
    this.heatTo = 0; this.heatMix = 0;
    /** The haze (factor on the fog distance, under 1 is denser) of the last biome that had one, and the eased share of it now. */
    this.hazeTo = 1; this.hazeMix = 0;
  }

  /**
   * Command. Advances the clock, reads the biome when it is due, and eases the fog mix.
   *
   * @param {number} dt - seconds @param {{seed: number, age?: object}} terrain - world.terrain @param {number[]} eye - [x, y, z]
   */
  update(dt, terrain, [x, y, z]) {
    if (terrain !== this.terrain) this.reset(terrain);
    this.clock += dt;
    if (this.clock >= PROBE_PERIOD) {
      this.clock = 0;
      this.hit = worldBiomeAt(terrain, x, y, z);
      this.weight = this.hit ? pointWeight(this.hit, y, BIOME_EDGE) : 0;
      if (this.hit?.biome.fog) this.fogTo = this.hit.biome.fog;
      if (this.hit?.biome.ambient) this.ambientTo = this.hit.biome.ambient;
      if (this.hit?.biome.flicker) this.flickerTo = this.hit.biome.flicker;
      if (this.hit?.biome.heat) this.heatTo = this.hit.biome.heat;
      if (this.hit?.biome.haze) this.hazeTo = this.hit.biome.haze;
    }
    const ease = 1 - Math.exp(-dt / FOG_EASE), goal = this.hit?.biome.fog ? this.weight : 0, ambientGoal = this.hit?.biome.ambient ? this.weight : 0;
    this.mix += (goal - this.mix) * ease;
    if (this.mix < MIX_CLOSE && goal === 0) this.mix = 0;
    this.ambientMix += (ambientGoal - this.ambientMix) * ease;
    if (this.ambientMix < MIX_CLOSE && ambientGoal === 0) this.ambientMix = 0;
    const flickerGoal = this.hit?.biome.flicker ? this.weight : 0;
    this.flickerMix += (flickerGoal - this.flickerMix) * ease;
    if (this.flickerMix < MIX_CLOSE && flickerGoal === 0) this.flickerMix = 0;
    const heatGoal = this.hit?.biome.heat ? this.weight : 0;
    this.heatMix += (heatGoal - this.heatMix) * ease;
    if (this.heatMix < MIX_CLOSE && heatGoal === 0) this.heatMix = 0;
    const hazeGoal = this.hit?.biome.haze ? this.weight : 0;
    this.hazeMix += (hazeGoal - this.hazeMix) * ease;
    if (this.hazeMix < MIX_CLOSE && hazeGoal === 0) this.hazeMix = 0;
  }

  /**
   * Query (reads the probe state and the biome's own tables). The current of the water at a point in the biome the player is in (`biome.stream`, the Flooded Caves' tubes), [vx, vz] in
   * blocks per second, or null. game.js hooks it to `world.streamAt` for physics.
   *
   * @param {number} x @param {number} y @param {number} z
   * @returns {number[]|null}
   */
  streamAt(x, y, z) {
    const hit = this.hit;
    return hit?.biome.stream ? hit.biome.stream(this.terrain.seed, hit, x, y, z) : null;
  }

  /**
   * Query (reads the probe state). The deep fog with the biome's colour leaned in: `base` itself when there is no tint.
   *
   * @param {number[]} base - linear [r, g, b] (deep/layers.js deepFogAt)
   * @returns {number[]} linear [r, g, b]
   */
  fog(base) {
    return this.mix === 0 ? base : base.map((v, i) => lerp(v, this.fogTo[i], this.mix));
  }

  /**
   * Query (reads the probe state). The factor on the deep band's least light: 1 outside a biome with an `ambient` (very dark rock keeps its caves readable), eased in and out like the fog.
   *
   * @returns {number}
   */
  ambient() {
    return lerp(1, this.ambientTo, this.ambientMix);
  }

  /**
   * Query (reads the probe state). The factor on all light at a time: 1 outside a biome with a `flicker`, eased in and out like the fog.
   *
   * @param {number} time - seconds (any clock that runs on while playing)
   * @returns {number}
   */
  flicker(time) {
    return this.flickerMix === 0 ? 1 : lerp(1, flickerFactor(time, this.flickerTo.amp, this.flickerTo.hz), this.flickerMix);
  }

  /**
   * Query (reads the probe state). The strength of the heat shimmer (shaders/heat.js): 0 outside a biome with a `heat` (the post pass then skips its work), up to the biome's
   * strength inside, eased in and out like the fog.
   *
   * @returns {number} 0..1
   */
  heat() {
    return this.heatMix * this.heatTo;
  }

  /**
   * Query (reads the probe state). The factor on the fog distance: 1 outside a biome with a `haze` (under 1: denser fog), eased in and out like the fog.
   *
   * @returns {number}
   */
  haze() {
    return lerp(1, this.hazeTo, this.hazeMix);
  }
}
