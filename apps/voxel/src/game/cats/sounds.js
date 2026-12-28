/**
 * Sounds of the cats, synthesized from the voices of audio.js (no recordings). The house cat's meow and purr are in audio.js
 * (`mob_cat_meow`, `mob_cat_purr`); these are the rest. Every name starts with `mob_` so other players hear them (net/online.js SHARED_SOUNDS).
 */

/**
 * Command. Adds the cat sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, vox: Function}} voices
 */
export function registerCatSfx(sfx, {tone, noise, vox}) {
  // a kitten's mew: short, high, thin
  sfx("mob_cat_mew", v => vox(v, {f0: [1100, 1500], from: "i", to: "e", len: 0.16, g: 0.3, q: 8, vib: [9, 0.04], a: 0.03}), 0.08);
  // a hiss: a burst of breath with a rough edge
  sfx("mob_cat_hiss", v => { noise(v, {a: 0.02, d: 0.5, g: 0.4, filt: [["highpass", 3000, 0.8], ["bandpass", 6000, 0.7, 2500]]}); tone(v, {f: 240, f1: 200, glide: 0.4, a: 0.02, d: 0.45, g: 0.05, type: "sawtooth", filt: ["bandpass", 2400, 1]}); }, 0.1);
  // a trill: the short rising chirp of a cat that is glad to see you
  sfx("mob_cat_trill", v => { tone(v, {f: 520, f1: 760, glide: 0.1, d: 0.12, g: 0.25, type: "triangle", vib: [28, 40]}); tone(v, {f: 700, f1: 940, glide: 0.1, at: 0.11, d: 0.14, g: 0.22, type: "triangle", vib: [28, 40]}); }, 0.1);
  // the lynx's yowl: a long falling cry
  sfx("mob_lynx_yowl", v => vox(v, {f0: [620, 380], from: "a", to: "o", len: 0.9, g: 0.4, q: 6, vib: [6, 0.05], a: 0.08}), 0.25);
  // a big cat's growl: a low rough rumble; its roar: long, loud and broken at the edges
  sfx("mob_bigcat_growl", v => { tone(v, {f: 78, f1: 100, glide: 0.8, a: 0.1, d: 1.1, g: 0.45, type: "sawtooth", vib: [26, 10], filt: ["lowpass", 480, 1.2]}); noise(v, {color: "brown", a: 0.1, d: 1, g: 0.2, filt: [["lowpass", 420, 1]]}); }, 0.2);
  sfx("mob_bigcat_roar", v => {
    tone(v, {f: 130, f1: 85, glide: 1, a: 0.04, d: 1.1, g: 0.55, type: "sawtooth", vib: [20, 9], filt: ["lowpass", 1000, 1]});
    noise(v, {a: 0.04, d: 1, g: 0.3, filt: [["bandpass", 650, 0.9, 300]]});
  }, 0.4);
}
