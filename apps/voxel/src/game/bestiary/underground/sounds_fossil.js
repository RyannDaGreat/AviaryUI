/**
 * Sounds of the Fossil Gallery's Giant Trilobite (trilobite.js), built from the voices of audio.js. Every id starts with `ug_`.
 */

/**
 * Command. Adds the trilobite sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function}} voices
 */
export function registerFossilSfx(sfx, {tone, noise, grains}) {
  // the curl (the tell, about 0.6 s): a dry scrape of plates folding, then two hard clacks as the shell shuts
  sfx("ug_trilo_curl", v => {
    noise(v, {color: "pink", a: 0.05, d: 0.35, g: 0.16, filt: [["bandpass", 1800, 1.4, 900]]});
    grains(v, {times: [0.42, 0.52], f: 1500, q: 3, type: "bandpass", gd: 0.02, g: 0.5, jit: 0.1});
  }, 0.15);
  // the roll: a low stony rumble that swells, with a grinding of grit on top
  sfx("ug_trilo_roll", v => {
    noise(v, {color: "brown", a: 0.15, d: 1.2, g: 0.4, filt: [["lowpass", 260, 0.8]]});
    grains(v, {n: 16, span: 1.1, f: 900, q: 1.5, type: "bandpass", gd: 0.04, g: 0.18, jit: 0.4});
    tone(v, {f: 52, f1: 70, glide: 1.1, a: 0.2, d: 1.1, g: 0.2, type: "sawtooth", filt: ["lowpass", 180, 1]});
  }, 0.25);
}
