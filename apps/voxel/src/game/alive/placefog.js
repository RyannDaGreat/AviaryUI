/**
 * Fog by place, thin over the peaks (living-world plan C3, agents/plans/alive.md). A bog closes the view in to about a third, forests
 * to about two thirds; plains, desert, snow and peaks stay open. The extra fog lies low: it is full up to the fog floor (the middle height
 * of the land around) and gone FOG_RISE blocks above it, judged at the lower of the eye and the thing seen, so from a summit the valleys sit under
 * the fog while far peaks stay sharp, and from a valley floor everything is in it. The renderer folds the eye's share into its fog
 * distance (so every simple material follows) and the terrain shader adds the rest per fragment (shaders/lighting.js applyFog).
 * Computed from world positions only, so the picture does not shift when the view turns. The "Place fog" setting turns it off.
 */
import {BIOMES} from "../biomes.js";
import {SEA} from "../constants.js";

/** Fog distance scale by biome key (1 = the clear view). Owner decision O7 (art direction): shorter view in bogs and forests. */
export const PLACE_FOG = {bog: 0.35, hollow: 0.55, woods: 0.67, needle: 0.67, taiga: 0.67, weald: 0.75, glade: 0.8};
/** Blocks above the fog floor where the place fog is gone. */
export const FOG_RISE = 40;
/** Rings sampled around the player for the place and the floor (blocks); the centre counts once more, so the ground you stand on leads. */
const SAMPLE_RINGS = [48, 128], SAMPLE_DIRS = 8, CENTRE_WEIGHT = 8;
/** Seconds between samples, and the time constant of the easing toward a new sample (walking over a border fades the fog in). */
const SAMPLE_PERIOD = 1, EASE_SECONDS = 4;
/** The eased scale snaps to its goal this close to it (so the clear view ends exactly at 1). */
const CLOSE = 0.002;

/**
 * Pure function. The place fog scale at a height: the place's scale at or below the floor, 1 from FOG_RISE above it, smooth between.
 * @param {number} scale - the place's scale (PLACE_FOG)
 * @param {number} floor - the fog floor (y)
 * @param {number} y - height
 * @returns {number}
 * @example placeScaleAt(0.35, 60, 50) // 0.35 (in the valley)
 * @example placeScaleAt(0.35, 60, 80).toFixed(2) // "0.68" (halfway up)
 * @example placeScaleAt(0.35, 60, 120) // 1 (on the peak)
 */
export function placeScaleAt(scale, floor, y) {
  const t = Math.min(1, Math.max(0, (y - floor) / FOG_RISE)), s = t * t * (3 - 2 * t); // GLSL smoothstep
  return scale + (1 - scale) * s;
}

/**
 * Query. The place fog around a point from the terrain profile: the weighted mean scale of the samples, and the median height of the
 * land under them as the floor (never below the sea), so a summit sees the valleys around it under the fog.
 * @param {{profile: Function}} gen - terrain generator (profile(x, z) gives `biome` and `h`)
 * @param {number} x @param {number} z
 * @returns {{scale: number, floor: number}}
 * @example placeFogAround(gen, 0, 0) // {scale: 0.67, floor: 63} in a wood in a valley
 */
export function placeFogAround(gen, x, z) {
  const centre = gen.profile(x, z);
  const heights = [centre.h];
  let sum = CENTRE_WEIGHT * scaleOf(centre.biome), n = CENTRE_WEIGHT;
  for (const r of SAMPLE_RINGS) for (let i = 0; i < SAMPLE_DIRS; i++) {
    const a = (i / SAMPLE_DIRS) * Math.PI * 2, p = gen.profile(x + r * Math.cos(a), z + r * Math.sin(a));
    sum += scaleOf(p.biome); n++;
    heights.push(p.h);
  }
  heights.sort((a, b) => a - b);
  return {scale: sum / n, floor: Math.max(SEA, heights[heights.length >> 1])};
}

/** Pure function. The fog scale of a biome id (1 for biomes without a row). @example scaleOf(BIOME.BOG) // 0.35 */
const scaleOf = biome => PLACE_FOG[BIOMES[biome]?.key] ?? 1;

/** The place fog of the player, sampled once a second and eased. */
export class PlaceFog {
  constructor() {
    this.scale = 1; this.floor = SEA;
    this.target = null;
    this.sampleIn = 0;
  }

  /**
   * Command. Samples the place around (x, z) once a SAMPLE_PERIOD and eases toward it; `on` false eases back to the clear view.
   * @param {number} dt @param {object} gen - terrain generator @param {number} x @param {number} z @param {boolean} on
   */
  update(dt, gen, x, z, on) {
    this.sampleIn -= dt;
    if (this.sampleIn <= 0) { this.sampleIn = SAMPLE_PERIOD; this.target = on ? placeFogAround(gen, x, z) : null; }
    const k = 1 - Math.exp(-dt / EASE_SECONDS), goal = this.target?.scale ?? 1;
    this.scale = Math.abs(goal - this.scale) < CLOSE ? goal : this.scale + (goal - this.scale) * k;
    if (this.target) this.floor += (this.target.floor - this.floor) * k;
  }

  /** Query. Renderer arguments: `placeFog` {scale, floor}, or nothing when the view is clear. */
  renderArgs() {
    return this.scale < 1 ? {placeFog: {scale: this.scale, floor: this.floor}} : {};
  }
}
