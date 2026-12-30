/**
 * The number that names a column of 16 x 16 blocks (the key of the world's column map, of saved edits and of everything keyed by column).
 *
 * Near the origin the key is the old `cx * 65536 + cz`: saves written before keep their meaning. That formula gives two columns the same key
 * once |cz| >= 32768 (524288 blocks), so a column farther out uses a second range of keys that starts at FAR_BASE, above every key of the first range.
 *
 * Hard limit: |cx| and |cz| below 2^25 columns (536 870 912 blocks). The second range packs both into one JS number, which is exact up to 2^53.
 * The world's own integer maths (`x >> 4`, `x & 15` on 32-bit integers) stops at 2^31 blocks, which is farther out than this.
 */

/** Columns per side of the first key range: cz must stay under half of it. */
const NEAR_SPAN = 65536;
/** Half of NEAR_SPAN: the first range holds -NEAR_HALF <= cz < NEAR_HALF. */
const NEAR_HALF = NEAR_SPAN / 2;
/** Largest |cx| of the first range's keys is 2^25 columns, so every first-range key is below 2^25 * 2^16 + 2^15 < 2^42; the second range starts above that. */
const FAR_BASE = 2 ** 45;
/** Added to a column coordinate so it is not negative in the second range. */
const FAR_SHIFT = 2 ** 25;
/** Second range: columns per axis (twice FAR_SHIFT). */
const FAR_SPAN = 2 * FAR_SHIFT;

/**
 * Pure function. Numeric key for a column; unique for |cx|, |cz| < 2^25 (see the header).
 *
 * @param {number} cx - column x (block x >> 4)
 * @param {number} cz - column z
 * @returns {number}
 *
 * @example columnKey(1, 2) // 65538 (the same number saves have always used)
 * @example columnKey(0, 40000) !== columnKey(1, -25536) // true (the old formula gave both 40000)
 */
export const columnKey = (cx, cz) => (cz >= -NEAR_HALF && cz < NEAR_HALF ? cx * NEAR_SPAN + cz : FAR_BASE + (cx + FAR_SHIFT) * FAR_SPAN + (cz + FAR_SHIFT));

/**
 * Pure function. Inverse of columnKey.
 *
 * @param {number} key
 * @returns {number[]} [cx, cz]
 *
 * @example columnFromKey(columnKey(-3, 5)) // [-3, 5]
 * @example columnFromKey(columnKey(700000, -9000000)) // [700000, -9000000]
 */
export const columnFromKey = key => {
  if (key >= FAR_BASE) { const k = key - FAR_BASE, cz = k % FAR_SPAN - FAR_SHIFT; return [(k - k % FAR_SPAN) / FAR_SPAN - FAR_SHIFT, cz]; }
  const cz = ((((key + NEAR_HALF) % NEAR_SPAN) + NEAR_SPAN) % NEAR_SPAN) - NEAR_HALF;
  return [(key - cz) / NEAR_SPAN, cz];
};
