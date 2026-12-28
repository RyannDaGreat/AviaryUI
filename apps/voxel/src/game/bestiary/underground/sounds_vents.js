/**
 * Sounds of the lava regions (lava294): the Cinder Shoals' vents (deep/biomes/vents.js: the hiss of a vent that is about to go off, the blast) and Cinder Hopper (hopper.js: chirp, landing), and the Lava Skate of the Lava Lakes (skate.js).
 */

/**
 * Command. Adds the Cinder Shoals sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function}} voices
 */
export function registerVentSfx(sfx, {tone, noise, grains}) {
  // the tell: a long rising hiss of steam over a low rumble
  sfx("ug_vent_hiss", v => { noise(v, {a: 1.2, d: 2.4, g: 0.35, filt: [["highpass", 3600, 0.7]]}); noise(v, {a: 1.5, d: 2, g: 0.2, filt: [["bandpass", 1300, 0.8]]}); tone(v, {f: 48, f1: 70, glide: 3, a: 1.5, d: 2, g: 0.25, type: "sawtooth", filt: ["lowpass", 180, 1]}); }, 0.3);
  // the blast: a crack, a roar of fire and a rain of cinders
  sfx("ug_vent_blast", v => { noise(v, {a: 0.004, d: 1.8, g: 0.6, filt: [["bandpass", 1400, 0.7, 600]]}); tone(v, {f: 130, f1: 40, glide: 1.2, d: 1.6, g: 0.5, type: "sawtooth", filt: ["lowpass", 600, 1]}); grains(v, {n: 18, span: 1.6, f: 3200, q: 2, type: "bandpass", gd: 0.02, g: 0.15, jit: 0.7, at: 0.15}); }, 0.35);
  // the Cinder Hopper: a dry chirp, and the tick of its feet landing on cinder
  sfx("ug_hopper_chirp", v => tone(v, {f: 1500, f1: 2300, glide: 0.08, d: 0.14, g: 0.2, type: "square", filt: ["lowpass", 3000, 1]}), 0.1);
  sfx("ug_hopper_land", v => { noise(v, {a: 0.002, d: 0.12, g: 0.25, filt: [["bandpass", 1800, 1.2, 600]]}); tone(v, {f: 180, f1: 90, glide: 0.1, d: 0.15, g: 0.2, type: "sine"}); }, 0.1);
  // the Lava Skate (skate.js): a long slow hiss for the wake, a flat slam for the leap
  sfx("ug_skate_hiss", v => { noise(v, {a: 0.4, d: 1.4, g: 0.3, filt: [["bandpass", 1800, 0.8, 1200]]}); tone(v, {f: 60, f1: 80, glide: 1.2, a: 0.4, d: 1, g: 0.2, type: "sawtooth", filt: ["lowpass", 220, 1]}); }, 0.25);
  sfx("ug_skate_slam", v => { noise(v, {a: 0.004, d: 0.7, g: 0.5, filt: [["lowpass", 1500, 0.8]]}); tone(v, {f: 110, f1: 40, glide: 0.4, d: 0.6, g: 0.45, type: "sine"}); }, 0.3);
  // the Magma Cave's fissures (vents.js FISSURES): a low rumble and a crackle for the seep, a wet roar and a rain of splashes for the fountain
  sfx("ug_fissure_rumble", v => { tone(v, {f: 38, f1: 62, glide: 3.5, a: 1.5, d: 3, g: 0.45, type: "sawtooth", filt: ["lowpass", 260, 1]}); grains(v, {n: 30, span: 3.4, f: 2400, q: 1.5, type: "bandpass", gd: 0.015, g: 0.12, jit: 0.8, at: 0.2}); }, 0.4);
  sfx("ug_fissure_burst", v => { noise(v, {a: 0.006, d: 2.4, g: 0.55, filt: [["lowpass", 1100, 0.7]]}); tone(v, {f: 90, f1: 34, glide: 1.4, d: 1.8, g: 0.5, type: "sawtooth", filt: ["lowpass", 500, 1]}); grains(v, {n: 40, span: 2.4, f: 1500, q: 2, type: "bandpass", gd: 0.03, g: 0.15, jit: 0.8, at: 0.3}); }, 0.4);
  // the Crust Crawler (crawler.js): the creak of a plate lifting, the slam of its charge
  sfx("ug_crawler_creak", v => { tone(v, {f: 220, f1: 120, glide: 0.6, d: 0.7, g: 0.2, type: "square", filt: ["lowpass", 900, 3]}); noise(v, {a: 0.1, d: 0.5, g: 0.12, filt: [["bandpass", 700, 2, 300]]}); }, 0.3);
  sfx("ug_crawler_slam", v => { noise(v, {a: 0.003, d: 0.5, g: 0.5, filt: [["lowpass", 1200, 0.8]]}); tone(v, {f: 120, f1: 45, glide: 0.3, d: 0.5, g: 0.45, type: "sine"}); }, 0.3);
}
