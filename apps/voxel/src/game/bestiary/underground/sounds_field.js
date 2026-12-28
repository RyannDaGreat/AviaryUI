/**
 * Sounds of the Geode Field (deep/biomes/geode_crack.js) and of the Crystal Garden's gardener (bestiary/underground/gardener.js), built from the voices of audio.js. Every id starts with `ug_`.
 * Nothing has a hiss or a high noise: crystal here rings, it does not sparkle.
 */

/** The pitch (Hz) of what a tapped geode answers: a bright one rings at BRIGHT_HZ, a rich one rings lower with a second note over it and a long tail. */
const BRIGHT_HZ = 520, RICH_HZ = 262, RICH_OVER = 1.5;
/** Seconds a bright ring and a rich ring last. */
const BRIGHT_RING = 1.3, RICH_RING = 3.2;
/** The gardener: the pitch (Hz) of its hummed note and its length (s), of the trowel's dig and of the planting thud. */
const GARDENER_HZ = 330, GARDENER_HUM = 0.9, DIG_LENGTH = 0.16, PLANT_HZ = 190;
/** The hum a rich geode gives off (Hz) and its length (s). */
const HUM_HZ = 98, HUM_LENGTH = 2.6;

/**
 * Command. Adds the Geode Field and gardener sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerFieldSfx(sfx, {tone, noise, modal}) {
  // a dull geode tapped: a short wooden knock, no ring
  sfx("ug_geode_knock", v => { noise(v, {color: "brown", a: 0.002, d: 0.14, g: 0.5, filt: [["lowpass", 700, 0.8]]}); tone(v, {f: 150, f1: 95, glide: 0.5, a: 0.002, d: 0.16, g: 0.35, type: "triangle"}); }, 0.15);
  // a bright geode: a clear bell, a hollow with crystal in it
  sfx("ug_geode_ring", v => { tone(v, {f: BRIGHT_HZ, a: 0.002, d: BRIGHT_RING, g: 0.3}); modal(v, {f: BRIGHT_HZ, ratios: [2.01, 3.2], d: BRIGHT_RING * 0.5, g: 0.1}); }, 0.5);
  // a rich geode: a deeper bell with a fifth over it, ringing long: a big hollow
  sfx("ug_geode_deep", v => { tone(v, {f: RICH_HZ, a: 0.003, d: RICH_RING, g: 0.3}); tone(v, {f: RICH_HZ * RICH_OVER, a: 0.05, d: RICH_RING * 0.8, g: 0.14}); modal(v, {f: RICH_HZ, ratios: [2, 3.01], d: RICH_RING * 0.5, g: 0.1}); }, 0.7);
  // the crack: a dry snap of rock splitting, with a low thud under it
  sfx("ug_geode_crack", v => { noise(v, {color: "brown", a: 0.001, d: 0.3, g: 0.6, filt: [["bandpass", 900, 0.9, 500]]}); tone(v, {f: 110, f1: 55, glide: 0.4, a: 0.001, d: 0.3, g: 0.45, type: "triangle"}); }, 0.3);
  // a rich geode opened: a soft rising chord
  sfx("ug_geode_find", v => { for (const r of [1, 5 / 4, 3 / 2]) tone(v, {f: RICH_HZ * r, a: 0.25, d: 2.2, g: 0.14}); }, 0.7);
  // a rich geode, from a few blocks away: a low slow hum that swells and fades
  // the gardener humming: two soft notes a third apart
  sfx("ug_gardener_hum", v => { tone(v, {f: GARDENER_HZ, a: 0.08, d: GARDENER_HUM, g: 0.12}); tone(v, {f: GARDENER_HZ * 5 / 4, a: 0.3, d: GARDENER_HUM, g: 0.09}); }, 0.3);
  // the trowel in soil: a short dull scrape
  sfx("ug_gardener_dig", v => { noise(v, {color: "brown", a: 0.01, d: DIG_LENGTH, g: 0.4, filt: [["lowpass", 900, 0.7]]}); }, 0.1);
  // a plant set in the ground: a soft thud and a small bell
  sfx("ug_gardener_plant", v => { tone(v, {f: PLANT_HZ, f1: PLANT_HZ / 2, glide: 0.4, a: 0.002, d: 0.2, g: 0.3, type: "triangle"}); tone(v, {f: BRIGHT_HZ * 2, a: 0.002, d: 0.7, g: 0.06}); }, 0.4);
  sfx("ug_geode_hum", v => { tone(v, {f: HUM_HZ, a: 0.9, d: HUM_LENGTH, g: 0.16, vib: [0.5, 1.5]}); tone(v, {f: HUM_HZ * 2, a: 1.1, d: HUM_LENGTH * 0.8, g: 0.05}); }, 0.6);
}
