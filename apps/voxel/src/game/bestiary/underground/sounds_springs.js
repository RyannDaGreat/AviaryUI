/**
 * Sounds of the Sinter Terraces (deep/biomes/hot_water.js, vents.js GEYSERS): the rumble before the Old Gusher goes, its roar, and the hiss of scalding water on skin.
 */

/**
 * Command. Adds the Sinter Terraces sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function}} voices
 */
export function registerSpringSfx(sfx, {tone, noise, grains}) {
  // the tell: a long low rumble that climbs, with bubbling over it, so you have the seconds to step away
  sfx("ug_geyser_rumble", v => { tone(v, {f: 34, f1: 60, glide: 6, a: 3, d: 5, g: 0.5, type: "sawtooth", filt: ["lowpass", 220, 1]}); noise(v, {a: 4, d: 4, g: 0.14, filt: [["lowpass", 520, 0.7]]}); grains(v, {n: 60, span: 7, f: 900, q: 2, type: "bandpass", gd: 0.03, g: 0.1, jit: 0.8, at: 0.5}); }, 0.4);
  // the blast: a wet roar of water and steam, falling off
  sfx("ug_geyser_roar", v => { noise(v, {a: 0.05, d: 5.5, g: 0.55, filt: [["bandpass", 1800, 0.5, 1200]]}); tone(v, {f: 95, f1: 48, glide: 4, d: 5, g: 0.4, type: "sawtooth", filt: ["lowpass", 420, 1]}); grains(v, {n: 40, span: 5, f: 1400, q: 2, type: "bandpass", gd: 0.04, g: 0.12, jit: 0.8, at: 0.3}); }, 0.4);
  // scalding: a short sharp hiss
  sfx("ug_scald_hiss", v => noise(v, {a: 0.01, d: 0.6, g: 0.3, filt: [["highpass", 2600, 0.7]]}), 0.2);
}
