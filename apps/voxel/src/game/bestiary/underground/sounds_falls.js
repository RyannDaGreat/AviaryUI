/**
 * Sounds of Falls Reach (falls.js), built from the voices of audio.js. Every id starts with `ug_`.
 * The crab's clack is the tell, so it is long (0.6 s): hard shell clacks that come faster and faster.
 */

/** When (seconds) each clack of the wind-up sounds: the gaps shrink, so it speeds up. */
const CLACKS = [0, 0.14, 0.26, 0.36, 0.44, 0.51, 0.57];

/**
 * Command. Adds the Falls Reach sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerFallsSfx(sfx, {tone, noise, modal}) {
  // sluice crab: a few wet clicks now and then, a scrape as the claws go up, the clacks of the wind-up (the tell), a hard crack at the snap
  sfx("ug_crab_click", v => [0, 0.09, 0.2].forEach(at => noise(v, {at, a: 0.001, d: 0.035, g: 0.3, filt: [["bandpass", 3000, 3]]})), 0.25);
  sfx("ug_crab_raise", v => { noise(v, {a: 0.03, d: 0.22, g: 0.2, filt: [["bandpass", 1200, 2]]}); noise(v, {at: 0.22, a: 0.001, d: 0.04, g: 0.3, filt: [["bandpass", 2400, 3]]}); }, 0.25);
  sfx("ug_crab_clack", v => CLACKS.forEach((at, i) => { noise(v, {at, a: 0.001, d: 0.03, g: 0.22 + i * 0.03, filt: [["bandpass", 2600 + i * 150, 4]]}); modal(v, {f: 1500 + i * 100, ratios: [1, 2.4], d: 0.05, g: 0.04}); }), 0.3);
  sfx("ug_crab_snap", v => { noise(v, {a: 0.001, d: 0.1, g: 0.5, filt: [["bandpass", 1800, 1.5]]}); tone(v, {f: 140, f1: 60, glide: 0.12, d: 0.18, g: 0.35, type: "sine"}); modal(v, {f: 900, ratios: [1, 2.4, 4.1], d: 0.14, g: 0.15}); }, 0.3);
}
