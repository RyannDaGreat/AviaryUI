/**
 * Sounds of the Glowworm Queen (glowworm.js), built from the voices of audio.js. Every id starts with `ug_`. The cave is quiet on purpose, so both are soft: a hum that swells
 * while she flares (the tell, a second long) and a single glassy note now and then.
 */

/**
 * Command. Adds the Glowworm Queen sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerGlowwormSfx(sfx, {tone, modal}) {
  sfx("ug_queen_hum", v => { tone(v, {f: 110, f1: 165, glide: 1.0, a: 0.6, d: 0.6, g: 0.3, type: "triangle", vib: [6, 4], filt: ["lowpass", 600, 1]}); modal(v, {f: 660, ratios: [1, 2.01, 3.02], d: 1.2, g: 0.08}); }, 0.7);
  sfx("ug_queen_note", v => modal(v, {f: 1760, ratios: [1, 2.76, 5.4], d: 1.6, g: 0.06}), 0.8);
}
