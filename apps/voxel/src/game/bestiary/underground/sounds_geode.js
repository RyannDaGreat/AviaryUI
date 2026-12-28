/**
 * Sounds of the Crystal Geode Hall (deep/biomes/geode_ring.js), built from the voices of audio.js. Every id starts with `ug_`.
 * A note is one clean bell at a base pitch; the game plays it at a pitch from deep/biomes/geode_geom.js PITCH (a pentatonic scale), so any strike is music.
 */

/** Base pitch (Hz) of the note a Great Crystal rings (the lowest hue; the highest is an octave over it), and how long (s) a note rings. */
const NOTE_HZ = 330, NOTE_RING = 2.4;
/** The heart's hum (Hz) and the root of its chord. */
const HUM_HZ = 70, CHORD_HZ = 165;

/**
 * Command. Adds the Crystal Geode Hall sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerGeodeSfx(sfx, {tone, modal}) {
  // a great crystal struck: a soft bell with a pure body, no hiss (no sparkle)
  sfx("ug_crystal_note", v => { tone(v, {f: NOTE_HZ, a: 0.003, d: NOTE_RING, g: 0.3}); modal(v, {f: NOTE_HZ, ratios: [2, 3.01, 4.2], d: NOTE_RING * 0.6, g: 0.12}); }, 0.6);
  // a wrong note: two low tones a semitone apart beat against each other
  sfx("ug_crystal_sour", v => { tone(v, {f: 150, f1: 140, glide: 0.8, a: 0.01, d: 0.9, g: 0.25, type: "triangle", filt: ["lowpass", 600, 1]}); tone(v, {f: 159, f1: 148, glide: 0.8, a: 0.01, d: 0.9, g: 0.25, type: "triangle", filt: ["lowpass", 600, 1]}); }, 0.4);
  // the song played back right: a full chord that swells, then rings out
  sfx("ug_heart_chord", v => { for (const r of [1, 5 / 4, 3 / 2, 2, 3]) tone(v, {f: CHORD_HZ * r, a: 0.5, d: 4, g: 0.16}); modal(v, {f: CHORD_HZ, ratios: [1, 2, 3, 4], d: 4, g: 0.12, a: 0.4}); }, 0.7);
  // the heart humming: a deep, slowly swaying tone
  sfx("ug_heart_hum", v => { tone(v, {f: HUM_HZ, a: 1.2, d: 4, g: 0.3, vib: [0.6, 2]}); tone(v, {f: HUM_HZ * 1.5, a: 1.5, d: 3.5, g: 0.08, vib: [0.4, 1.5]}); }, 0.7);
}
