/**
 * Sounds of Rime Hollows (rime.js), built from the voices of audio.js. Every id starts with `ug_`.
 * The lurker's rattle is the tell, so it is long (a bit under a second): a dry ice crackle that grows.
 */

/**
 * Command. Adds the Rime Hollows sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerRimeSfx(sfx, {tone, noise, grains, modal}) {
  // rime lurker: spikes rattling (the tell and the idle), then a sharp ice crack as it lunges
  sfx("ug_lurker_rattle", v => { grains(v, {n: 22, span: 0.8, f: 5200, q: 3, type: "bandpass", gd: 0.012, g: 0.16, jit: 0.6}); modal(v, {f: 2400, ratios: [1, 1.7, 2.9], d: 0.5, g: 0.05}); }, 0.3);
  sfx("ug_lurker_lunge", v => { noise(v, {a: 0.001, d: 0.12, g: 0.4, filt: [["highpass", 2500, 0.7]]}); modal(v, {f: 1800, ratios: [1, 2.3, 3.7], d: 0.2, g: 0.25}); tone(v, {f: 900, f1: 300, glide: 0.12, d: 0.14, g: 0.15, type: "sawtooth", filt: ["lowpass", 2000, 1]}); }, 0.3);
  // frost wisp: a faint glassy chime now and then, a bright shatter when it bursts
  sfx("ug_wisp_chime", v => { modal(v, {f: 2600, ratios: [1, 2.76, 5.4], d: 0.9, g: 0.08}); tone(v, {f: 1300, f1: 1250, glide: 0.8, a: 0.05, d: 0.7, g: 0.03, type: "sine"}); }, 0.4);
  sfx("ug_wisp_burst", v => { noise(v, {a: 0.001, d: 0.25, g: 0.35, filt: [["highpass", 4000, 0.7]]}); modal(v, {f: 3100, ratios: [1, 1.9, 3.3, 4.6], d: 0.4, g: 0.2}); }, 0.35);
}
