/**
 * Sounds of the Ember Orchard and the Column Hall (orchard.js, hall.js), built from the voices of audio.js. Every id starts with `ug_`.
 * The tells are long on purpose (about a second): the elk's low call and the adder's hiss.
 */

/**
 * Command. Adds the Ember Orchard and Column Hall sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerBasaltSfx(sfx, {tone, noise, grains, modal}) {
  // lily moth: soft dry wingbeats, a little different each time
  sfx("ug_moth_flutter", v => { grains(v, {n: 10, span: 0.45, f: 4200, q: 2, type: "bandpass", gd: 0.012, g: 0.07, jit: 0.5}); }, 0.2);
  // ember elk: a low call (idle and the tell: it lasts most of a second), then a thud of hooves and a rush as it charges
  sfx("ug_elk_call", v => { tone(v, {f: 150, f1: 105, glide: 0.8, a: 0.12, d: 0.95, g: 0.28, type: "sawtooth", filt: ["lowpass", 700, 1]}); noise(v, {a: 0.15, d: 0.7, g: 0.04, filt: [["bandpass", 400, 0.8]]}); }, 0.3);
  sfx("ug_elk_charge", v => { noise(v, {a: 0.01, d: 0.35, g: 0.3, color: "brown", filt: [["lowpass", 900, 0.8]]}); modal(v, {f: 120, ratios: [1, 1.9, 3.1], d: 0.25, g: 0.3}); tone(v, {f: 90, f1: 55, glide: 0.3, d: 0.3, g: 0.25}); }, 0.25);
  // slag grub: wet munching, then a soft plop as the nugget lands
  sfx("ug_grub_munch", v => { grains(v, {n: 8, span: 1.2, f: 900, q: 2, type: "bandpass", gd: 0.05, g: 0.14, jit: 0.4, color: "brown"}); }, 0.15);
  sfx("ug_nugget_plop", v => { tone(v, {f: 520, f1: 190, glide: 0.1, d: 0.14, g: 0.22}); modal(v, {f: 1500, ratios: [1, 2.4], d: 0.08, g: 0.06}); }, 0.2);
  // column adder: a long dry hiss (the tell and the idle), then a quick snap as it strikes
  sfx("ug_adder_hiss", v => { noise(v, {a: 0.12, d: 0.85, g: 0.25, filt: [["highpass", 3000, 0.7]]}); tone(v, {f: 900, f1: 1300, glide: 0.8, a: 0.2, d: 0.6, g: 0.03, type: "triangle"}); }, 0.2);
  sfx("ug_adder_strike", v => { noise(v, {a: 0.001, d: 0.09, g: 0.45, filt: [["highpass", 2000, 0.7]]}); tone(v, {f: 1400, f1: 400, glide: 0.1, d: 0.12, g: 0.2, type: "sawtooth", filt: ["lowpass", 2200, 1]}); }, 0.25);
}
