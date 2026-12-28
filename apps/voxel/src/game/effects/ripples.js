/**
 * Ripples: the small array of rings and plunge pools the water shader draws on the surface (`uFx`, see rush.js). The first slots hold
 * the plunge pools of the nearest waterfalls (rewritten every frame); the rest are a ring buffer of splashes and wakes that grow and fade.
 */
import {MAX_RIPPLES, RIPPLE} from "./rush.js";

/** Slots for plunge pools; the other slots take splashes and wakes. */
export const PLUNGE_SLOTS = 6;
/** Pool radius in blocks for a fall of strength 0..1: the foam disc is this wide. */
const POOL_RADIUS_MIN = 1.1, POOL_RADIUS_SPAN = 1.6;

export class RippleSet {
  /** @param {object} renderer - the Renderer (its `uniforms.uFx` array and its clock `time`) */
  constructor(renderer) {
    this.renderer = renderer;
    this.slots = renderer.uniforms.uFx.value;
  }

  /** Command. Sets the plunge pools (the nearest falls). Slots beyond the list are emptied. @param {{x:number,y:number,z:number,strength:number}[]} pools */
  setPools(pools) {
    for (let i = 0; i < PLUNGE_SLOTS; i++) {
      const p = pools[i], a = this.slots[i * 2], b = this.slots[i * 2 + 1];
      if (p) { a.set(p.x, p.y, p.z, 0); b.set(p.strength, RIPPLE.PLUNGE, POOL_RADIUS_MIN + POOL_RADIUS_SPAN * p.strength, 0); }
      else b.set(0, 0, 0, 0);
    }
  }

  /**
   * Command. Starts a ring on the water surface at a point; the oldest ring is replaced when all slots are busy.
   * @param {number[]} at - [x, y, z] with y the water surface
   * @param {{strength: number, radius: number, life: number}} ring - strength 0..1, final radius in blocks, seconds
   */
  ring([x, y, z], {strength, radius, life}) {
    const i = PLUNGE_SLOTS + weakestRing(this.slots, this.renderer.time);
    this.slots[i * 2].set(x, y, z, this.renderer.time);
    this.slots[i * 2 + 1].set(strength, RIPPLE.RING, radius, life);
  }

  /** Command. Empties every slot. */
  clear() { for (let i = 0; i < MAX_RIPPLES; i++) this.slots[i * 2 + 1].set(0, 0, 0, 0); }
}

/**
 * Pure function. How strong a fall is, 0..1, from its length in blocks: a two block fall is a weak one, ten blocks and more are full.
 * @example fallStrength(2) // 0.33
 * @example fallStrength(10) // 1
 */
export const fallStrength = length => Math.max(0.25, Math.min(1, 0.25 + 0.75 * (length - 1) / 9));

/**
 * Query. Which ring slot (0-based among the ring slots) a new ring takes: an empty or finished one, else the ring that has the least left to show
 * (strength times the share of its life remaining), so a fresh splash never wipes out a strong young ring while an old faint one is still drawn.
 * Rings overlap on the surface (the shader adds their slopes), so many sources look like interference, not like a flicker of replaced circles.
 *
 * @param {{x: number, y: number, z: number, w: number}[]} slots - the `uFx` array: pairs (position + start time, strength + kind + radius + life)
 * @param {number} now - renderer clock, seconds
 * @returns {number}
 *
 * @example const s = Array.from({length: 24}, () => ({x: 0, y: 0, z: 0, w: 0})); weakestRing(s, 5) // 0: all empty
 */
export function weakestRing(slots, now) {
  let best = 0, least = Infinity;
  for (let j = 0; j < MAX_RIPPLES - PLUNGE_SLOTS; j++) {
    const a = slots[(PLUNGE_SLOTS + j) * 2], b = slots[(PLUNGE_SLOTS + j) * 2 + 1];
    const left = b.x > 0 && b.w > 0 ? b.x * Math.max(0, 1 - (now - a.w) / b.w) : 0;
    if (left < least) { least = left; best = j; }
  }
  return best;
}
