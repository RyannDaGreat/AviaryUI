/**
 * Sounds of the note block: four instruments with a fixed base pitch (the voice's `pitch` option moves it by semitones, see runtime.js playNote).
 * The block under a note block picks the instrument: stone a bass, wood a pluck, glass a chime, metal a bell.
 */

/** Base pitch of each instrument in Hz: the note block's setting 12 (F sharp 4) plays it at this pitch times 1. */
const BASE = {bell: 740, chime: 1480, bass: 185, pluck: 370};

/**
 * Command. Adds the note block instruments. Registered once from sfx/index.js.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, modal, pluck
 */
export function registerSignalSfx(sfx, {tone, noise, modal, pluck}) {
  sfx("note_bell", v => modal(v, {f: BASE.bell, ratios: [1, 2.4, 4.1], d: 1, g: 0.3, cents: 3}), 0.35);
  sfx("note_chime", v => modal(v, {f: BASE.chime, ratios: [1, 2.756, 5.404], d: 0.7, g: 0.24, tilt: 0.55}), 0.4);
  sfx("note_bass", v => { tone(v, {type: "sine", f: BASE.bass, d: 0.45, a: 0.004, g: 0.5}); noise(v, {a: 0.001, d: 0.02, g: 0.1, filt: [["lowpass", 700, 0.8]]}); }, 0.1);
  sfx("note_pluck", v => pluck(v, {f: BASE.pluck, ring: 0.6, rho: 0.985, pos: 0.12, bright: 0.8, g: 0.35}), 0.25);
}
