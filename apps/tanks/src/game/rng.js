/**
 * Seeded random numbers. Everything that changes the game state draws from one Rng, so a snapshot
 * (with its Rng state) replays the same way every time.
 */

/**
 * Pure function. Turns any string or number into a 32-bit unsigned seed.
 *
 * @param {string|number} value
 * @returns {number}
 *
 * @example seedFrom("penguin") // 2961473557 (always the same)
 * @example seedFrom(42) // 42
 */
export function seedFrom(value) {
  if (typeof value === "number") return value >>> 0;
  let h = 2166136261;
  for (const ch of String(value)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Mulberry32 generator with a readable and writable state. */
export class Rng {
  /** Command. Makes a generator; `seed` goes through seedFrom. */
  constructor(seed = 1) { this.s = seedFrom(seed) || 1; }

  /** Command. Next float in [0, 1). Advances the state. */
  next() {
    this.s = (this.s + 0x6D2B79F5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Command. Float in [a, b). */
  range(a, b) { return a + (b - a) * this.next(); }

  /** Command. Integer in [a, b] (both ends included). */
  int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }

  /** Command. True with probability p. */
  chance(p) { return this.next() < p; }

  /** Command. One element of a non-empty array. */
  pick(list) { return list[Math.floor(this.next() * list.length)]; }

  /** Command. Normal distribution with mean 0 and standard deviation 1 (Box-Muller). */
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(2 * Math.PI * this.next()); }

  /** Command. Shuffles an array in place and returns it. */
  shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) { const j = this.int(0, i); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  }
}
