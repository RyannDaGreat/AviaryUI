/**
 * Beds of rock. A mountain's rock lies in beds of unequal hardness. Weathering wears the soft beds back in a gentle slope and leaves the hard
 * beds standing as a cliff, so a mountain side climbs in steps: a slope, a cliff, a slope, a cliff. This file is that stair as a function of
 * one number, the bed coordinate `u`, and the inverse (which bed lies at a height), so the ground height and the block picker agree about
 * where every bed is without the terrain keeping a table of beds.
 *
 * A bed is one period P of u. Inside it the ground first rises along the slope (the soft part, a share 1 - c of the period) and then climbs
 * the cliff (the hard part, a share c of the period). The cliff takes the share `rise` of the bed's height. A hard bed has a thick cliff that
 * takes most of the height; a soft bed has a thin cliff and the slope takes most of it. The ground's own slope (dh/dB where B is the smooth
 * ground before weathering) is multiplied by `rise / c` on the cliff and by `(1 - rise) / (1 - c)` on the slope, so flat land gets no steps
 * (a flat bed stays flat: both factors multiply zero) and steep land gets cliffs. `w` (0..1) blends the stair in, so beds fade out at the
 * foot of a massif.
 */
import {hash3, rand01} from "../noise.js";

/** Salt of the bed hash. */
const BED_SALT = 5301;
/** A bed's cliff takes CLIFF_BASE .. CLIFF_BASE + CLIFF_HARD of its period (thicker for hard beds). */
const CLIFF_BASE = 0.18, CLIFF_HARD = 0.2;
/** A bed's cliff takes RISE_BASE .. RISE_BASE + RISE_HARD of its height. */
const RISE_BASE = 0.3, RISE_HARD = 0.55;

/**
 * Pure function. Hardness 0..1 of bed number k of a massif (0 shale, 1 hard sandstone or granite).
 *
 * @param {number} id - the massif's hash
 * @param {number} k - bed number (whole number, may be negative)
 * @returns {number}
 *
 * @example hardnessOf(7, 3) === hardnessOf(7, 3) // true
 * @example hardnessOf(7, 3) >= 0 && hardnessOf(7, 3) < 1 // true
 */
export const hardnessOf = (id, k) => rand01(hash3(id, k, 0, BED_SALT));

/** Pure function. Share of a bed's period taken by its cliff. @example cliffShare(0) // 0.18 */
export const cliffShare = hd => CLIFF_BASE + CLIFF_HARD * hd;
/** Pure function. Share of a bed's height taken by its cliff. @example cliffRise(1) // 0.85 */
export const cliffRise = hd => RISE_BASE + RISE_HARD * hd;

/**
 * Pure function. How far weathering moves the ground from the smooth ground, in blocks (positive up).
 * Zero at every bed boundary, so the ground stays continuous.
 *
 * @param {number} u - bed coordinate: the smooth ground height minus the bed offset
 * @param {number} P - bed period in blocks
 * @param {number} w - 0..1, how much of the stair shows
 * @param {number} id - the massif's hash
 * @returns {number} blocks
 *
 * @example ledge(0, 12, 1, 7) // 0 (a bed boundary)
 * @example ledge(12, 12, 1, 7) // 0 (the next bed boundary)
 * @example ledge(5, 12, 0, 7) // 0 (w = 0: no stair)
 * @example ledge(9, 12, 1, 7) < 0 // true (just under the cliff the ground is lower than the smooth ground)
 */
export function ledge(u, P, w, id) {
  const k = Math.floor(u / P), phi = u / P - k, hd = hardnessOf(id, k), c = cliffShare(hd), rise = cliffRise(hd);
  const s = phi < 1 - c ? (1 - rise) * phi / (1 - c) : (1 - rise) + rise * (phi - (1 - c)) / c;
  return w * P * (s - phi);
}

/**
 * Pure function. Which bed a height lies in, and whether it lies on the bed's cliff or on its slope. The inverse of `ledge`.
 *
 * @param {number} v - height minus the bed offset
 * @param {number} P - bed period in blocks
 * @param {number} w - 0..1, the stair weight of the column
 * @param {number} id - the massif's hash
 * @returns {{k: number, cliff: boolean, hd: number}} k: bed number; cliff: the height is on the cliff part; hd: hardness of the bed
 *
 * @example bedAt(0.5, 12, 1, 7).k // 0
 * @example bedAt(-0.5, 12, 1, 7).k // -1
 * @example bedAt(11.9, 12, 1, 7).cliff // true (the top of every bed is its cliff, whatever w is: the cliff share is at least 0.18)
 * @example bedAt(0.1, 12, 1, 7).cliff // false (the foot of a bed is its slope)
 */
export function bedAt(v, P, w, id) {
  const k = Math.floor(v / P), psi = v / P - k, hd = hardnessOf(id, k), c = cliffShare(hd), rise = cliffRise(hd);
  const boundary = (1 - c) + w * (c - rise); // where the slope ends in output height, as a share of the period
  return {k, cliff: psi >= boundary, hd};
}
