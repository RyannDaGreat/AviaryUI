/**
 * Variety helpers for the sound effect library: round-robin picking that never repeats the last choice, random spreads, and
 * the small curves the sounds share. Nothing here makes sound; the effect files (materials.js, items.js, ...) use it.
 */

/** Last index handed out per key (round-robin memory). */
const LAST = new Map();

/**
 * Command (remembers the last pick per key). Picks an index in [0, n) uniformly among all indices except the previous pick for this
 * key, so the same variant never plays twice in a row.
 *
 * @param {string} key - what is being varied ("stone/step")
 * @param {number} n - number of variants
 * @param {() => number} rand - uniform random in [0, 1)
 * @returns {number}
 * @example pickRound("a", 3, () => 0.99) // 2, then another call with the same key never returns 2 again
 */
export function pickRound(key, n, rand) {
  const prev = LAST.get(key) ?? -1, skip = n > 1 && prev >= 0 ? 1 : 0;
  let i = Math.floor(rand() * (n - skip));
  if (skip && i >= prev) i++;
  LAST.set(key, i);
  return i;
}

/**
 * Command. Forgets the round-robin memory (tests use it so runs repeat).
 */
export function resetRounds() { LAST.clear(); }

/**
 * Pure function. Limits x to [lo, hi].
 *
 * @example clamp(5, 0, 1) // 1
 */
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/**
 * Pure function. Factor for a symmetric random spread: 1 +- spread.
 *
 * @param {() => number} rand
 * @param {number} spread - 0.05 gives 0.95..1.05
 * @example spread(() => 1, 0.05) // 1.05
 * @example spread(() => 0, 0.05) // 0.95
 */
export const spread = (rand, s) => 1 - s + 2 * s * rand();

/**
 * Pure function. Semitones to a frequency factor.
 *
 * @example semis(12) // 2
 * @example semis(-12) // 0.5
 */
export const semis = n => 2 ** (n / 12);

/**
 * Pure function. Length-and-pitch scaling from an object size (1 = a normal block or body): bigger rings lower and longer.
 *
 * @param {number} size - 0.3 (pebble) .. 4 (boulder)
 * @returns {{pitch: number, time: number}} pitch factor (size^-0.4) and time factor (size^0.5)
 * @example sizeScale(1) // {pitch: 1, time: 1}
 * @example sizeScale(4).pitch // about 0.57
 */
export function sizeScale(size) {
  return {pitch: size ** -0.4, time: size ** 0.5};
}

/**
 * Pure function. Pentatonic scale note (semitones above the root) for any integer degree, so chimes and clicks never clash.
 *
 * @example pentatonic(0) // 0
 * @example pentatonic(5) // 12
 * @example pentatonic(-1) // -3
 */
export function pentatonic(degree) {
  const steps = [0, 2, 4, 7, 9], octave = Math.floor(degree / 5);
  return octave * 12 + steps[((degree % 5) + 5) % 5];
}

/**
 * Pure function. Time stamps of an accelerating or slowing ratchet (a click train whose gaps shrink or grow by a ratio).
 *
 * @param {number} n - clicks
 * @param {number} first - gap before the second click, seconds
 * @param {number} ratio - each gap is the previous times this (below 1 accelerates)
 * @returns {number[]} click times from 0
 * @example ratchetTimes(4, 0.1, 0.5) // [0, 0.1, 0.15, 0.175]
 */
export function ratchetTimes(n, first, ratio) {
  const times = [0];
  let gap = first;
  for (let i = 1; i < n; i++) { times.push(times[i - 1] + gap); gap *= ratio; }
  return times;
}
