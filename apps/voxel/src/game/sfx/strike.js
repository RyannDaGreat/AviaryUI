/**
 * Impact sounds start at their strike. A tool that meets the work is cued at the frame of the contact (frontier/world/activities.js CONTACTS, the one impact event), so a recorded take
 * must hit within a few milliseconds of its own start, or the sound lands late by the silence and the wind-up in front of the hit (measured on the town takes: a scythe 120 to 190 ms,
 * a seed throw 74 to 282 ms, a coin 9 to 287 ms, a bite 24 to 281 ms). `alignedTake` cuts that lead off a take when its atlas is banked; the recordings are not changed.
 * Every number here is invented and not approved by owner.
 *
 * Glossary: strike = the moment the take's loudness first reaches STRIKE share of its peak (the hit, the first bite, the blade through the stalks); lead = the silence kept in front of the strike.
 */

/** Seconds kept in front of the strike (a hit with no run-up reads as a click), and the ramp up from silence over the cut (a take cut inside a rising sound must not click). */
export const STRIKE_LEAD = 0.004, STRIKE_FADE_IN = 0.003;
/** Seconds of one loudness reading (the take's RMS over a window this long finds the strike). */
const READ_WINDOW = 0.002;
/**
 * Sounds played at an impact, and the share of the take's peak that counts as its strike: a hit (a pick, an axe, a hammer) is its loudest moment, so half the peak; a sound that builds
 * up through the take (a saw, a whoosh, the bites of a meal, a coin) has its start at a tenth of the peak. The names are the recorded sounds and layers (samples/*.js).
 */
export const IMPACT_ALIGN = {
  dig_wood: 0.5, dig_dirt: 0.5, dig_grass: 0.5, dig_stone: 0.5, retake_dig_stone: 0.5, hammer_tap: 0.5, retake_hammer_tap: 0.5, crate_thump: 0.5, retake_crate_thump: 0.5, cup_set_down: 0.5,
  saw_cut: 0.1, coin_clink: 0.1, eat_soft: 0.1, splash: 0.5, town_scythe: 0.1, town_sow: 0.1, town_reel: 0.1, town_fish_flop: 0.5, leaf_rustle: 0.1, page_flip: 0.1, town_paper: 0.1, town_lute: 0.1,
};

/**
 * Pure function. Seconds from the start of a signal to its strike: the first moment the 2 ms RMS reaches `share` of the signal's highest 2 ms RMS.
 *
 * @param {Float32Array} data - samples @param {number} sampleRate - Hz @param {number} share - 0..1 of the peak loudness
 * @returns {number} seconds
 * @example strikeOffset(Float32Array.from({length: 1000}, (_, i) => (i < 500 ? 0 : 1)), 1000, 0.5) // 0.5 (silence, then a hit)
 * @example strikeOffset(Float32Array.from({length: 1000}, () => 0.3), 1000, 0.5) // 0 (loud from the first sample)
 */
export function strikeOffset(data, sampleRate, share) {
  const w = Math.max(1, Math.round(sampleRate * READ_WINDOW)), rms = new Float32Array(Math.max(1, data.length - w + 1));
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    sum += data[i] ** 2;
    if (i >= w) sum -= data[i - w] ** 2;
    if (i >= w - 1) rms[i - w + 1] = Math.sqrt(Math.max(0, sum) / w);
  }
  const peak = rms.reduce((m, x) => Math.max(m, x), 0), at = rms.findIndex(x => x >= share * peak);
  return Math.max(0, at) / sampleRate;
}

/**
 * Pure function. A take [start, duration] (seconds in its atlas) cut so that its strike comes STRIKE_LEAD after its start. A take that already strikes within the lead is returned as it is.
 *
 * @param {number[]} take - [start s, duration s] @param {Float32Array} atlas - the whole atlas, mono @param {number} sampleRate @param {number} share - IMPACT_ALIGN value
 * @returns {number[]} [start s, duration s]
 * @example alignedTake([1, 2], Float32Array.from({length: 4000}, (_, i) => (i < 1500 ? 0 : 1)), 1000, 0.5) // [1.495, 1.505] (the hit is 0.5 s into the take: the first 0.495 s of silence are cut)
 * @example alignedTake([1.5, 1], Float32Array.from({length: 4000}, (_, i) => (i < 1500 ? 0 : 1)), 1000, 0.5) // [1.5, 1] (already strikes at once)
 */
export function alignedTake([start, duration], atlas, sampleRate, share) {
  const view = atlas.subarray(Math.round(start * sampleRate), Math.round((start + duration) * sampleRate)), cut = Math.max(0, strikeOffset(view, sampleRate, share) - STRIKE_LEAD);
  return [start + cut, duration - cut];
}
