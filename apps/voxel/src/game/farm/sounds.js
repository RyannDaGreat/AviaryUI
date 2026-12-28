/**
 * Sounds of the farm work, built from the voices of audio.js (`tone`, `noise`): leather and a buckle for a saddle, shears, milk in a pail, a lead, an egg.
 */

/**
 * Command. Adds the farm sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function}} voices
 */
export function registerFarmSfx(sfx, {tone, noise}) {
  // a saddle thrown over a back: a soft leather slap, a creak, and the small click of the buckle
  sfx("farm_saddle", v => {
    noise(v, {color: "brown", a: 0.004, d: 0.14, g: 0.4, filt: [["lowpass", 900, 0.8]]});
    noise(v, {a: 0.05, d: 0.22, g: 0.12, filt: [["bandpass", 1500, 4]], at: 0.05});
    tone(v, {f: 2600, f1: 2200, glide: 0.01, d: 0.03, g: 0.12, type: "square", at: 0.2});
  }, 0.1);
  // shears: two quick metal snips, each a short bright tick over a thin scrape
  sfx("farm_shear", v => {
    for (const at of [0, 0.11]) {
      tone(v, {f: 3400, f1: 2200, glide: 0.03, d: 0.05, g: 0.14, type: "square", at});
      noise(v, {a: 0.002, d: 0.06, g: 0.2, filt: [["highpass", 3000, 1]], at});
    }
  }, 0.08);
  // milk into a bucket: a few low wet streams, rising as it fills
  sfx("farm_milk", v => {
    for (let i = 0; i < 5; i++) tone(v, {f: 260 + i * 55, f1: 330 + i * 60, glide: 0.05, d: 0.07, g: 0.1, type: "sine", at: i * 0.09});
    noise(v, {color: "brown", a: 0.02, d: 0.5, g: 0.1, filt: [["bandpass", 700, 2]]});
  }, 0.1);
  // a lead clipped on: rope rustle and a small metal click
  sfx("farm_lead", v => {
    noise(v, {a: 0.03, d: 0.18, g: 0.2, filt: [["bandpass", 1800, 1.5]]});
    tone(v, {f: 2000, f1: 1500, glide: 0.01, d: 0.04, g: 0.14, type: "square", at: 0.15});
  }, 0.08);
  // an egg dropped: a soft thud and a thin tick of shell
  sfx("farm_egg", v => {
    tone(v, {f: 180, f1: 90, glide: 0.06, d: 0.1, g: 0.3, type: "sine"});
    noise(v, {a: 0.001, d: 0.03, g: 0.2, filt: [["highpass", 4500, 1]], at: 0.01});
  }, 0.08);
}
