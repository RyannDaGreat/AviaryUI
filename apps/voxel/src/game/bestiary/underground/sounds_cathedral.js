/**
 * Sounds of the Flooded Cathedral (deep/biomes/organ.js, bestiary/underground/depthkeepers.js `drowned_bishop`), built from the voices of audio.js. Every id starts with `ug_`.
 *  - `ug_organ_0` .. `ug_organ_5`: the six keys of the organ, a pentatonic scale from low to high (the key's hue is its number in cathedral_blocks.js HUES);
 *  - `ug_organ_hymn`: the chord that closes the hymn and opens the crypt gate;
 *  - `ug_bishop_toll`: the Drowned Bishop's call: one slow bell stroke under a wet groan.
 */

/** The notes of the six keys (Hz): C3 D3 E3 G3 A3 C4. */
const KEY_NOTES = [130.81, 146.83, 164.81, 196, 220, 261.63];
/** The chord of the hymn's close (Hz): C3 G3 C4 E4 G4 under one long tone. */
const HYMN_CHORD = [130.81, 196, 261.63, 329.63, 392];
/** How long an organ note rings and how long the hymn's chord does (seconds). */
const NOTE_RING = 2.4, HYMN_RING = 4.2;

/**
 * Command. Adds the Flooded Cathedral sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerCathedralSfx(sfx, {tone, noise, modal}) {
  KEY_NOTES.forEach((f, i) => sfx(`ug_organ_${i}`, v => {
    // an organ pipe: the note, its octave and its twelfth, a soft breath of wind at the start, a long fall
    tone(v, {f, a: 0.05, d: NOTE_RING, g: 0.26, type: "triangle", vib: [5.2, 1.2]});
    tone(v, {f: f * 2, a: 0.07, d: NOTE_RING * 0.8, g: 0.14, type: "sine"});
    tone(v, {f: f * 3, a: 0.09, d: NOTE_RING * 0.6, g: 0.07, type: "sine"});
    noise(v, {a: 0.04, d: 0.3, g: 0.05, filt: [["bandpass", f * 4, 2]]});
  }, 0.7));
  sfx("ug_organ_hymn", v => {
    HYMN_CHORD.forEach((f, i) => tone(v, {f, at: i * 0.12, a: 0.12, d: HYMN_RING, g: 0.16, type: "triangle", vib: [4.8, 1.4]}));
    tone(v, {f: 65.4, a: 0.3, d: HYMN_RING, g: 0.28, type: "sine"});
    noise(v, {a: 0.3, d: HYMN_RING, g: 0.06, color: "brown", filt: [["lowpass", 260, 1]]});
  }, 0.8);
  sfx("ug_bishop_toll", v => {
    modal(v, {f: 98, ratios: [0.5, 1, 1.2, 1.5, 2, 2.5, 3.1], amps: [0.5, 1, 0.6, 0.4, 0.3, 0.2, 0.15], d: 4, tilt: 0.8, g: 0.45, cents: 4});
    tone(v, {f: 74, f1: 52, glide: 1.6, a: 0.25, d: 2, g: 0.2, type: "sawtooth", vib: [6, 4], filt: ["lowpass", 320, 1]});
  }, 0.7);
}
