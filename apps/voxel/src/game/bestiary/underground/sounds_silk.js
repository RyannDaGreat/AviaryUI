/**
 * Sounds of the Silk Warren (deep/biomes/silk_watch.js, bestiary/underground/spiders.js), built from the voices of audio.js. Every id starts with `ug_`.
 */

/**
 * Command. Adds the Silk Warren sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerSilkSfx(sfx, {tone, noise, grains, modal}) {
  // a web you touch: a low twang that rings down the threads, with a thin shiver of silk on top
  sfx("ug_web_twang", v => { tone(v, {f: 118, f1: 96, glide: 1.2, a: 0.004, d: 1.6, g: 0.34, type: "triangle", vib: [11, 5], filt: ["lowpass", 700, 1]}); modal(v, {f: 236, ratios: [1, 2.01, 3.02], d: 1.1, g: 0.12}); noise(v, {a: 0.01, d: 0.5, g: 0.07, filt: [["highpass", 4200, 0.7]]}); }, 0.5);
  // egg sac: a wet pop, and the scatter of many small feet
  sfx("ug_egg_burst", v => { noise(v, {a: 0.002, d: 0.16, g: 0.3, filt: [["lowpass", 1600, 0.8]]}); tone(v, {f: 300, f1: 110, glide: 0.1, a: 0.001, d: 0.15, g: 0.25}); grains(v, {n: 14, span: 0.5, f: 2400, q: 3, type: "bandpass", gd: 0.02, g: 0.14, jit: 0.4, at: 0.12}); }, 0.3);
  // matron: a long dry shriek, her call to her young
  sfx("ug_matron_screech", v => { tone(v, {f: 620, f1: 420, glide: 1.4, a: 0.05, d: 1.5, g: 0.22, type: "sawtooth", vib: [28, 25], filt: ["bandpass", 1800, 1.4]}); noise(v, {a: 0.05, d: 1.3, g: 0.12, filt: [["bandpass", 2600, 0.8, 1400]]}); }, 0.35);
}
