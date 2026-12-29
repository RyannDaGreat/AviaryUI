// Frontier v3 (copied from v2, then changed; report section 20) (copied from v1 so v1 can be deleted alone): deterministic random numbers keyed by (seed, channel, a, b, day), so a draw never depends on iteration order or on how
// many days one step call covers. Only Math.imul and integer ops: bit-identical in every JS engine.

/**
 * Pure function. 32-bit hash of a string (FNV-1a), used to turn a world seed text into a number.
 *
 * @param {string} text
 * @returns {number} unsigned 32-bit integer
 *
 * @example hashString("penguin")  // 788281471 (same on every machine)
 */
export function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/**
 * Pure function. Mixes five integers into one unsigned 32-bit hash (murmur3 finalizer per lane).
 *
 * @param {number} s - seed hash
 * @param {number} c - channel id (one per kind of decision, see CH in v3/data.js)
 * @param {number} a - first key (an npc or town id)
 * @param {number} b - second key
 * @param {number} d - day
 * @returns {number} unsigned 32-bit integer
 *
 * @example mix(1, 2, 3, 4, 5) === mix(1, 2, 3, 4, 5)  // true; mix(1,2,3,4,6) differs
 */
export function mix(s, c, a, b, d) {
  let h = s ^ Math.imul(c + 0x9e3779b9, 0x85ebca6b);
  for (const k of [a, b, d]) {
    h = Math.imul(h ^ (k | 0), 0xcc9e2d51);
    h = (h << 15) | (h >>> 17);
    h = Math.imul(h, 0x1b873593) + 0xe6546b64;
  }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Pure function. A uniform number in [0, 1) from the keyed hash.
 *
 * @example rand(12345, 1, 7, 0, 30)  // 0.195454..., always the same for these keys
 */
export function rand(s, c, a, b, d) {
  return mix(s, c, a, b, d) / 4294967296;
}
