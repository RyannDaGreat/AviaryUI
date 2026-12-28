/**
 * Sounds of the Vein Terraces and the Salt Bed (vein.js, salt.js), built from the voices of audio.js. Every id starts with `ug_`.
 * The tells are long on purpose (about a second): the goat's scrape and the scorpion's rattle.
 */

/**
 * Command. Adds the Vein Terraces and Salt Bed sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerCrystalSfx(sfx, {tone, noise, grains, modal}) {
  // orebeetle: a dry metal tick, a little different each time
  sfx("ug_orebeetle_tick", v => modal(v, {f: v.r(2200, 2800), ratios: [1, 2.7, 4.6], d: 0.05, g: 0.1}), 0.3);
  // packrat: a quick chitter
  sfx("ug_packrat_chitter", v => grains(v, {n: 9, span: 0.35, f: 3000, q: 3, type: "bandpass", gd: 0.02, g: 0.12, jit: 0.4}), 0.2);
  // ledge goat: a bleat (idle), a hoof scraping stone for most of a second (the tell), a dull knock as the horns land
  sfx("ug_goat_bleat", v => { tone(v, {f: 420, f1: 330, glide: 0.5, a: 0.03, d: 0.5, g: 0.2, type: "sawtooth", vib: [28, 12], filt: ["lowpass", 1400, 1]}); }, 0.25);
  sfx("ug_goat_scrape", v => { grains(v, {n: 12, span: 0.8, f: 900, q: 2, type: "bandpass", gd: 0.05, g: 0.3, jit: 0.3, color: "brown"}); modal(v, {f: 410, ratios: [1, 2.3], d: 0.25, g: 0.05, at: 0.6}); }, 0.25);
  sfx("ug_goat_butt", v => { noise(v, {a: 0.002, d: 0.12, g: 0.4, filt: [["lowpass", 1200, 0.8]]}); modal(v, {f: 260, ratios: [1, 2.1, 3.4], d: 0.2, g: 0.3}); tone(v, {f: 120, f1: 60, glide: 0.2, d: 0.2, g: 0.25}); }, 0.25);
  // rockjaw: a low grunt (idle), a wet crunch of rock teeth on metal (it swallows a nugget)
  sfx("ug_rockjaw_grunt", v => { tone(v, {f: 95, f1: 70, glide: 0.4, a: 0.04, d: 0.45, g: 0.3, type: "square", filt: ["lowpass", 420, 1]}); noise(v, {a: 0.03, d: 0.3, g: 0.05, filt: [["bandpass", 400, 0.8]]}); }, 0.2);
  sfx("ug_rockjaw_munch", v => { grains(v, {n: 7, span: 0.7, f: 700, q: 1.5, type: "bandpass", gd: 0.05, g: 0.25, jit: 0.3, color: "brown"}); modal(v, {f: 1900, ratios: [1, 2.4, 3.9], d: 0.25, g: 0.07, at: 0.2}); }, 0.2);
  // lick hog: a low grunt (idle), a wet lick (a soft smack)
  sfx("ug_hog_grunt", v => { tone(v, {f: 110, f1: 85, glide: 0.3, a: 0.03, d: 0.35, g: 0.3, type: "square", filt: ["lowpass", 500, 1]}); noise(v, {a: 0.02, d: 0.25, g: 0.06, filt: [["bandpass", 600, 0.8]]}); }, 0.2);
  sfx("ug_hog_lick", v => { grains(v, {n: 4, span: 0.4, f: 1800, q: 2, type: "bandpass", gd: 0.04, g: 0.12, jit: 0.3}); noise(v, {a: 0.01, d: 0.18, g: 0.06, filt: [["highpass", 2500, 0.7]]}); }, 0.15);
  // salt scorpion: the rattle shakes for most of a second (the tell), the sting is a quick hiss and a snap
  sfx("ug_scorpion_rattle", v => { grains(v, {n: 28, span: 0.8, f: 5200, q: 1, type: "highpass", gd: 0.02, g: 0.18, jit: 0.1}); tone(v, {f: 300, f1: 420, glide: 0.8, a: 0.2, d: 0.6, g: 0.04, type: "triangle"}); }, 0.2);
  sfx("ug_scorpion_sting", v => { noise(v, {a: 0.001, d: 0.1, g: 0.45, filt: [["highpass", 2400, 0.7]]}); tone(v, {f: 1800, f1: 600, glide: 0.12, d: 0.14, g: 0.2, type: "sawtooth", filt: ["lowpass", 2400, 1]}); }, 0.25);
}
