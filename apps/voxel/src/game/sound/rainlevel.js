/**
 * How loud the rain is for the listener: the levels of the three parts of the rain bed (sound/ambience.js `rain`) and the rate of the roof ticks, from what
 * covers the listener (weather/cover.js `coverAt`: `{open, roof, leaf}`). Under the open sky it is the full rain; under a roof it is the muffled patter on
 * that roof (`muffled`), quieter the thicker and higher the roof is; in a cave it is silent.
 */

/** Level of the muffled patter bed at roof level 1 (a thin roof right over the head), and how loud that dull sound reads next to open rain at the same gain (it is low-passed). */
export const ROOF_BED_GAIN = 0.8, MUFFLED_LOUDNESS = 0.5;
/** Roof ticks per second (a drop on a roof is a tick) at full rain and roof level 1, and the share of the open rain's gain that leaves take. */
export const ROOF_TICKS = 480, LEAF_SHARE = 0.6;

/**
 * Pure function. The gains of the three parts of the rain bed.
 *
 * @param {{open: number, roof: number}} cover - from `coverAt`
 * @param {number} leafy - 0..1, how much of the place around is leaves
 * @returns {{open: number, leaf: number, muffled: number}}
 *
 * @example rainBedGains({open: 1, roof: 0}, 0) // {open: 1, leaf: 0, muffled: 0}
 * @example rainBedGains({open: 0, roof: 0.68}, 0).muffled // 0.544 (under a plank roof)
 * @example rainBedGains({open: 0, roof: 0}, 0) // {open: 0, leaf: 0, muffled: 0} (a cave)
 */
export const rainBedGains = (cover, leafy) => ({open: cover.open * (1 - LEAF_SHARE * leafy), leaf: cover.open * leafy, muffled: cover.roof * ROOF_BED_GAIN});

/**
 * Pure function. One number for how loud a bed sounds: open and leaf parts at their gain, the muffled part at MUFFLED_LOUDNESS of its gain.
 *
 * @example bedLoudness({open: 1, leaf: 0, muffled: 0}) // 1
 * @example bedLoudness({open: 0, leaf: 0, muffled: 0.544}) // 0.272
 */
export const bedLoudness = g => g.open + g.leaf + g.muffled * MUFFLED_LOUDNESS;

/**
 * Pure function. Roof ticks per second.
 *
 * @param {number} rain - 0..1
 * @param {{roof: number}} cover
 * @example roofTickRate(1, {roof: 0.5}) // 240
 * @example roofTickRate(1, {roof: 0}) // 0
 */
export const roofTickRate = (rain, cover) => ROOF_TICKS * rain * cover.roof;
