/**
 * Sounds of the larder, built from the voices of audio.js (`tone`, `noise`): seeds sown into soil, water poured from the can, fertilizer crumbling onto a plant, the bright chime of a Gilded Apple. (Eating uses the bite sounds of sfx/body.js.)
 */

/**
 * Command. Adds the larder sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function}} voices
 */
export function registerLarderSfx(sfx, {tone, noise}) {
  // a pinch of seeds: a handful of dry ticks falling on soil
  sfx("seed_sow", v => {
    for (const at of [0, 0.05, 0.09, 0.15, 0.2]) noise(v, {a: 0.002, d: 0.03, g: 0.18, filt: [["bandpass", 3600 + at * 6000, 2]], at});
    noise(v, {color: "brown", a: 0.02, d: 0.14, g: 0.2, filt: [["lowpass", 900, 0.8]], at: 0.1});
  }, 0.04);
  // water from a rose: a soft hiss with a patter of drops
  sfx("can_pour", v => {
    noise(v, {a: 0.06, d: 0.5, g: 0.22, filt: [["bandpass", 5200, 0.9]]});
    for (const at of [0.12, 0.2, 0.31, 0.4]) tone(v, {f: 1500 + at * 1400, f1: 900, glide: 0.04, d: 0.05, g: 0.07, type: "sine", at});
  }, 0.12);
  // compost onto a plant: a dry crumble and a soft rising shimmer, the plant answering
  sfx("fertilize", v => {
    noise(v, {color: "brown", a: 0.01, d: 0.22, g: 0.34, filt: [["lowpass", 1700, 0.8]]});
    for (const [f, at] of [[660, 0.12], [880, 0.2], [1320, 0.28]]) tone(v, {f, f1: f * 1.01, d: 0.3, g: 0.08, type: "sine", a: 0.03, at});
  }, 0.3);
  // gold on the tongue: two bright bells, a tiny glint over them
  sfx("gilded_chime", v => {
    tone(v, {f: 1319, d: 0.8, g: 0.2, type: "sine"});
    tone(v, {f: 1976, d: 0.7, g: 0.14, type: "sine", at: 0.08});
    tone(v, {f: 3951, d: 0.3, g: 0.05, type: "triangle", at: 0.16});
  }, 0.4);
}
