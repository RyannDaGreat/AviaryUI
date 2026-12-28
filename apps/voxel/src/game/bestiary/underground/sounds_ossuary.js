/**
 * Sounds of the Ossuary's dead (ossuary.js: the Skeleton and the Necromancer), built from the voices of audio.js. Every id starts with `ug_`.
 * Nothing is recorded: the rattle is a few dry grains at irregular times, the chant two low sine voices with air.
 */

/**
 * Command. Adds the Ossuary sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerOssuarySfx(sfx, {tone, noise, grains}) {
  // bone rattle (a skeleton rising, and the warning before the bones wake): a dull crack of the floor, then dry clacks that bunch up and thin out
  sfx("ug_bone_rattle", v => {
    noise(v, {color: "brown", a: 0.01, d: 0.28, g: 0.3, filt: [["lowpass", 320, 0.8]]});
    grains(v, {times: [0.02, 0.07, 0.11, 0.15, 0.2, 0.23, 0.31, 0.34, 0.44, 0.58], f: 2900, q: 5, type: "bandpass", gd: 0.014, g: 0.34, jit: 0.45});
  }, 0.2);
  // a blow on bone: one short tick and a thin knock
  sfx("ug_bone_hit", v => {
    grains(v, {times: [0, 0.035, 0.07], f: 2300, q: 4, type: "bandpass", gd: 0.012, g: 0.4, jit: 0.3});
    tone(v, {f: 420, f1: 260, glide: 0.06, d: 0.09, g: 0.16, type: "triangle"});
  }, 0.12);
  // a skeleton falling apart: one brittle crack, then the pile clattering down, a long tail of clacks that slow down
  sfx("ug_bone_clatter", v => {
    noise(v, {a: 0.001, d: 0.06, g: 0.5, filt: [["bandpass", 1900, 1]]});
    grains(v, {n: 22, span: 0.75, decel: true, at: 0.05, f: 2200, q: 4, type: "bandpass", gd: 0.016, g: 0.32, jit: 0.5});
    noise(v, {color: "brown", at: 0.08, a: 0.02, d: 0.3, g: 0.2, filt: [["lowpass", 400, 0.7]]});
  }, 0.25);
  // the Necromancer's chant (the summoning tell, about 1.2 s): two low voices a fifth apart that swell, with a breath of air over them
  sfx("ug_necro_chant", v => {
    tone(v, {f: 98, f1: 92, glide: 1.1, a: 0.45, d: 1.25, g: 0.26, type: "sine", vib: [5, 4], filt: ["lowpass", 520, 1]});
    tone(v, {f: 147, f1: 138, glide: 1.1, a: 0.5, d: 1.2, g: 0.18, type: "triangle", vib: [4.6, 5], filt: ["lowpass", 700, 1]});
    noise(v, {color: "pink", a: 0.5, d: 0.8, g: 0.08, filt: [["bandpass", 480, 1.2]]});
  }, 0.5);
}
