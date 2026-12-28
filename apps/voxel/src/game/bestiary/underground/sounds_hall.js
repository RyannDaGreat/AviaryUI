/**
 * Sounds of the Column Hall (deep/biomes/hall_watch.js, temple_guardian.js), built from the voices of audio.js. Every id starts with `ug_`.
 */

/** The four glyphs' notes (Hz): a chime for each plinth, in the order sun, eye, snake, feather. */
const GLYPH_NOTES = [392, 466, 587, 698];

/**
 * Command. Adds the Column Hall sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerHallSfx(sfx, {tone, noise, grains, modal}) {
  // a glyph plinth pressed: a clear stone chime with a soft low thud under it
  GLYPH_NOTES.forEach((f, n) => sfx(`ug_glyph_${n}`, v => { modal(v, {f, ratios: [1, 2.76, 5.4], d: 1.2, g: 0.28}); tone(v, {f: f / 4, f1: f / 5, glide: 0.2, d: 0.25, g: 0.2}); }, 0.5));
  // a wrong glyph: the plinths sink back with a dull grind and a low buzz
  sfx("ug_glyph_wrong", v => { noise(v, {a: 0.01, d: 0.5, g: 0.2, color: "brown", filt: [["lowpass", 500, 0.8]]}); tone(v, {f: 90, f1: 60, glide: 0.5, d: 0.5, g: 0.22, type: "sawtooth", filt: ["lowpass", 300, 1]}); }, 0.3);
  // the sarcophagus lid slides: a long scrape of stone on stone, then a hollow boom as it stops
  sfx("ug_lid_grind", v => { noise(v, {a: 0.3, d: 2.4, g: 0.3, color: "brown", filt: [["bandpass", 260, 0.7]]}); grains(v, {n: 40, span: 2.2, f: 700, q: 3, type: "bandpass", gd: 0.04, g: 0.12, jit: 0.5, color: "brown"}); tone(v, {f: 70, f1: 40, glide: 0.4, a: 0.001, d: 0.6, g: 0.4, at: 2.5}); }, 0.6);
  // a guardian wakes: dust shaken loose, a deep crack, then the long grind of a stone limb turning
  sfx("ug_guardian_wake", v => { noise(v, {a: 0.002, d: 0.35, g: 0.38, color: "brown", filt: [["lowpass", 900, 0.8]]}); tone(v, {f: 80, f1: 45, glide: 0.5, d: 0.7, g: 0.4}); noise(v, {a: 0.2, d: 1.4, g: 0.16, color: "brown", filt: [["bandpass", 320, 0.9]], at: 0.3}); }, 0.5);
  // a guardian's idle: a short dry grate of stone on stone
  sfx("ug_guardian_grind", v => { noise(v, {a: 0.05, d: 0.7, g: 0.2, color: "brown", filt: [["bandpass", 420, 1.1]]}); grains(v, {n: 10, span: 0.6, f: 900, q: 3, type: "bandpass", gd: 0.03, g: 0.08, jit: 0.5}); }, 0.4);
}
