/**
 * Sounds of the Fire Elemental (elemental.js), built from the voices of audio.js: a low crackle for its idle, a rising roar for the wind-up of the fireball and
 * the stomp, the fireball, the stomp, the hiss of being doused and the flare of the relight.
 */

/**
 * Command. Adds the Fire Elemental's sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function}} voices
 */
export function registerElementalSfx(sfx, {tone, noise, grains}) {
  // idle: a low rumble under a crackle of burning grains
  sfx("ug_elem_crackle", v => { grains(v, {n: 16, span: 1.3, f: 2600, q: 2.5, type: "bandpass", gd: 0.015, g: 0.2, jit: 0.8, color: "white"}); tone(v, {f: 52, f1: 44, glide: 1.2, a: 0.3, d: 1.1, g: 0.22, type: "sawtooth", filt: ["lowpass", 160, 1]}); }, 0.2);
  // wind-up of the fireball and the stomp: a roar that climbs for most of a second
  sfx("ug_elem_cast", v => { noise(v, {a: 0.7, d: 0.3, g: 0.3, filt: [["bandpass", 500, 1, 2600]]}); tone(v, {f: 70, f1: 220, glide: 0.9, a: 0.5, d: 0.4, g: 0.25, type: "sawtooth", filt: ["lowpass", 700, 1]}); }, 0.25);
  // the fireball leaves its hands: a burst and a falling whoosh
  sfx("ug_elem_fireball", v => { noise(v, {a: 0.005, d: 0.45, g: 0.5, filt: [["bandpass", 2400, 0.8, 500]]}); tone(v, {f: 320, f1: 110, glide: 0.35, d: 0.45, g: 0.3, type: "sawtooth", filt: ["lowpass", 900, 1]}); }, 0.3);
  // the stomp: a deep thud and a shower of cinders
  sfx("ug_elem_stomp", v => { tone(v, {f: 90, f1: 34, glide: 0.35, d: 0.6, g: 0.55, type: "sine"}); noise(v, {a: 0.003, d: 0.5, g: 0.45, filt: [["lowpass", 700, 0.8]]}); grains(v, {n: 10, span: 0.5, f: 3000, q: 2, type: "bandpass", gd: 0.02, g: 0.15, jit: 0.6, at: 0.05}); }, 0.3);
  // doused: a long hiss of steam
  sfx("ug_elem_douse", v => { noise(v, {a: 0.05, d: 1.5, g: 0.4, filt: [["highpass", 3800, 0.7]]}); noise(v, {a: 0.1, d: 1.0, g: 0.2, filt: [["bandpass", 1200, 0.8]]}); tone(v, {f: 140, f1: 60, glide: 1, d: 1, g: 0.15, type: "sawtooth", filt: ["lowpass", 300, 1]}); }, 0.3);
  // relit: a soft flare
  sfx("ug_elem_relight", v => { noise(v, {a: 0.02, d: 0.6, g: 0.35, filt: [["bandpass", 900, 0.9, 2200]]}); tone(v, {f: 110, f1: 260, glide: 0.4, d: 0.6, g: 0.25, type: "sawtooth", filt: ["lowpass", 800, 1]}); }, 0.25);
}
