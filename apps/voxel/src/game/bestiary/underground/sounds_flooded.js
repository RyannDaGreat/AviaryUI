/**
 * Sounds of the Still Cenote and the Root Mat (cenote.js, root_mat.js), built from the voices of audio.js. Every id starts with `ug_`.
 * The tells are long on purpose (a second or so): the clam's double click, the pike's falling tone, the snare's creak.
 */

/**
 * Command. Adds the Still Cenote and Root Mat sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerFloodedSfx(sfx, {tone, noise, grains, modal}) {
  // pearl clam: a double click when you come near (the tell), then a dull crack as the shell shuts
  sfx("ug_clam_click", v => { modal(v, {f: 2400, ratios: [1, 2.4], d: 0.05, g: 0.28}); modal(v, {f: 2650, ratios: [1, 2.4], d: 0.05, g: 0.28, at: 0.22}); noise(v, {a: 0.001, d: 0.02, g: 0.1, filt: [["highpass", 4000, 0.7]]}); }, 0.4);
  sfx("ug_clam_snap", v => { noise(v, {a: 0.001, d: 0.09, g: 0.5, filt: [["highpass", 1800, 0.7]]}); modal(v, {f: 900, ratios: [1, 2.76, 5.4], d: 0.14, g: 0.3}); tone(v, {f: 200, f1: 80, glide: 0.15, d: 0.15, g: 0.3, type: "triangle"}); }, 0.4);
  // glimmer pike: the lure hums like a soft glass bell; the tell is a tone that falls as the lure dims; the lunge is a rush of water
  sfx("ug_pike_lure", v => { modal(v, {f: 880, ratios: [1, 2.01, 3.2], d: 1.4, g: 0.12}); tone(v, {f: 440, a: 0.3, d: 1.2, g: 0.06, vib: [5, 3]}); }, 0.5);
  sfx("ug_pike_dim", v => { tone(v, {f: 900, f1: 220, glide: 0.95, a: 0.05, d: 1.0, g: 0.2}); modal(v, {f: 1320, ratios: [1, 2.01], d: 0.9, g: 0.06}); }, 0.5);
  sfx("ug_pike_lunge", v => { noise(v, {color: "brown", a: 0.01, d: 0.5, g: 0.4, filt: [["lowpass", 900, 0.8, 300]]}); tone(v, {f: 140, f1: 60, glide: 0.4, d: 0.4, g: 0.25, type: "sawtooth", filt: ["lowpass", 400, 1]}); }, 0.4);
  // glass shrimp: a tiny tick
  sfx("ug_shrimp_tick", v => modal(v, {f: v.r(3200, 4200), ratios: [1, 2.3], d: 0.03, g: 0.06}), 0.3);
  // root snare: wood creaks for a second (the tell), then a knock and a crack as the roots close
  sfx("ug_snare_creak", v => { grains(v, {n: 14, span: 0.9, f: 240, q: 6, type: "bandpass", gd: 0.05, g: 0.3, jit: 0.35, color: "brown"}); tone(v, {f: 90, f1: 140, glide: 0.9, a: 0.2, d: 0.8, g: 0.15, type: "sawtooth", vib: [6, 4], filt: ["lowpass", 400, 1]}); }, 0.2);
  sfx("ug_snare_snap", v => { noise(v, {a: 0.001, d: 0.12, g: 0.55, filt: [["bandpass", 1400, 0.8]]}); modal(v, {f: 320, ratios: [1, 2.35, 3.9], d: 0.2, g: 0.35}); tone(v, {f: 110, f1: 60, glide: 0.2, d: 0.25, g: 0.3}); }, 0.25);
  // pale frog: a short, low croak that comes in two parts
  sfx("ug_frog_croak", v => { tone(v, {f: 240, f1: 170, glide: 0.3, a: 0.01, d: 0.12, g: 0.2, type: "triangle", vib: [28, 12]}); tone(v, {f: 260, f1: 180, glide: 0.3, a: 0.01, d: 0.14, g: 0.2, type: "triangle", vib: [28, 12], at: 0.16}); }, 0.4);
  // litter beetle: a light scuttle
  sfx("ug_beetle_scuttle", v => grains(v, {n: 6, span: 0.25, f: 4200, q: 1.5, type: "bandpass", gd: 0.01, g: 0.08, jit: 0.3}), 0.15);
}
