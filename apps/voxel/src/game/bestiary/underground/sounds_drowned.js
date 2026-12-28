/**
 * Sounds of the Flooded Caves creatures (flooded.js), built from the voices of audio.js. Every id starts with `ug_`. The tells are long on purpose: the moray's
 * wet hiss as the jaws open, the anglerfish's deep swell as the water runs into its mouth.
 */

/**
 * Command. Adds the moray and cave anglerfish sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerDrownedSfx(sfx, {tone, noise, modal}) {
  // moray eel (flooded.js): a long wet hiss as the jaws open (the tell), then a hard snap and a rush of water
  sfx("ug_moray_hiss", v => { noise(v, {a: 0.15, d: 0.9, g: 0.22, filt: [["bandpass", 3200, 0.9]]}); tone(v, {f: 180, f1: 120, glide: 0.8, a: 0.1, d: 0.8, g: 0.08, type: "sawtooth", filt: ["lowpass", 500, 1]}); }, 0.5);
  sfx("ug_moray_snap", v => { noise(v, {a: 0.001, d: 0.1, g: 0.5, filt: [["highpass", 1600, 0.7]]}); noise(v, {color: "brown", a: 0.01, d: 0.4, g: 0.3, filt: [["lowpass", 800, 0.8, 300]]}); modal(v, {f: 700, ratios: [1, 2.5], d: 0.1, g: 0.25}); });
  // cave anglerfish (flooded.js): a low hum with its lure; the pull is a deep swell of water run in (the tell); the bite is a boom and a crunch
  sfx("ug_angler_hum", v => { tone(v, {f: 110, a: 0.5, d: 1.8, g: 0.1, vib: [3, 4]}); modal(v, {f: 660, ratios: [1, 1.5, 2.01], d: 1.6, g: 0.05}); }, 0.5);
  sfx("ug_angler_pull", v => { noise(v, {color: "brown", a: 1.0, d: 0.7, g: 0.45, filt: [["lowpass", 700, 0.8, 200]]}); tone(v, {f: 70, f1: 150, glide: 1.4, a: 0.9, d: 0.7, g: 0.3}); modal(v, {f: 1100, ratios: [1, 2.01], d: 1.2, g: 0.05}); }, 0.5);
  sfx("ug_angler_bite", v => { tone(v, {f: 120, f1: 45, glide: 0.3, d: 0.5, g: 0.45, type: "sawtooth", filt: ["lowpass", 500, 1]}); noise(v, {a: 0.001, d: 0.15, g: 0.45, filt: [["bandpass", 1500, 0.8]]}); modal(v, {f: 280, ratios: [1, 2.35, 3.9], d: 0.25, g: 0.3}); });
}
