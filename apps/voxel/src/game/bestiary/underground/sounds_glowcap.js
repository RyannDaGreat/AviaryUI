/**
 * Sounds of the Moon Meadow and the Hanging Caps (meadow.js, hanging.js), built from the voices of audio.js. Every id starts with `ug_`.
 * The tells are long on purpose (about a second): the owl's beak clack and the jelly's swelling with its slow drips.
 */

/**
 * Command. Adds the Moon Meadow and Hanging Caps sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerGlowcapSfx(sfx, {tone, noise, grains, modal}) {
  // capback: a low soft call (idle), the snip of shears at its cap
  sfx("ug_capback_call", v => { tone(v, {f: 190, f1: 150, glide: 0.5, a: 0.06, d: 0.6, g: 0.2, type: "triangle", vib: [18, 6], filt: ["lowpass", 900, 1]}); }, 0.35);
  sfx("ug_capback_snip", v => { grains(v, {n: 3, span: 0.25, f: 4200, q: 3, type: "bandpass", gd: 0.03, g: 0.2, jit: 0.2}); modal(v, {f: 1900, ratios: [1, 2.4], d: 0.08, g: 0.1}); }, 0.2);
  // glow hare: a dull thump of a hind foot, as it bolts
  sfx("ug_hare_thump", v => { tone(v, {f: 140, f1: 60, glide: 0.1, a: 0.002, d: 0.14, g: 0.4}); noise(v, {a: 0.002, d: 0.06, g: 0.15, filt: [["lowpass", 700, 0.8]]}); }, 0.15);
  // dusk owl: a dry beak clack for most of a second (the tell), a soft rushing of air for the swoop
  sfx("ug_owl_clack", v => { grains(v, {n: 6, span: 0.8, f: 1500, q: 4, type: "bandpass", gd: 0.012, g: 0.3, jit: 0.15}); modal(v, {f: 700, ratios: [1, 2.9], d: 0.05, g: 0.12, at: 0.4}); }, 0.2);
  sfx("ug_owl_swoop", v => { noise(v, {a: 0.15, d: 0.7, g: 0.25, filt: [["bandpass", 1400, 0.6]]}); tone(v, {f: 500, f1: 220, glide: 0.6, a: 0.1, d: 0.6, g: 0.06, type: "sine"}); }, 0.3);
  // moonflowers opening: three soft bell notes, rising, far apart
  sfx("ug_moon_bloom", v => { for (const [i, f] of [660, 880, 990].entries()) modal(v, {f, ratios: [1, 2.01], d: 1.4, g: 0.08, at: i * 0.35}); }, 0.7);
  // hang sloth: a low grunt
  sfx("ug_sloth_grunt", v => { tone(v, {f: 95, f1: 120, glide: 0.4, a: 0.05, d: 0.5, g: 0.28, type: "sawtooth", filt: ["lowpass", 420, 1]}); noise(v, {a: 0.05, d: 0.3, g: 0.05, filt: [["bandpass", 500, 0.8]]}); }, 0.25);
  // cap jelly: a slow drip (idle, and through the tell), the swelling for a second (the tell), the wet slap of the leap
  sfx("ug_jelly_drip", v => { tone(v, {f: v.r(900, 1100), f1: 380, glide: 0.12, a: 0.002, d: 0.22, g: 0.22}); modal(v, {f: 520, ratios: [1, 1.8], d: 0.3, g: 0.06, at: 0.05}); }, 0.5);
  sfx("ug_jelly_bulge", v => { tone(v, {f: 110, f1: 190, glide: 1, a: 0.4, d: 0.8, g: 0.18, type: "triangle", vib: [9, 8]}); grains(v, {n: 10, span: 0.9, f: 700, q: 2, type: "bandpass", gd: 0.05, g: 0.07, jit: 0.4, color: "brown"}); }, 0.4);
  sfx("ug_jelly_leap", v => { noise(v, {a: 0.003, d: 0.2, g: 0.4, filt: [["lowpass", 1500, 0.8]]}); tone(v, {f: 260, f1: 90, glide: 0.2, d: 0.22, g: 0.3}); }, 0.3);
}
