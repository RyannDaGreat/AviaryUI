/**
 * Sounds of the Glass Hollows (deep/biomes/glass_harp.js, bestiary/underground/glass.js), built from the voices of audio.js. Every id starts with `ug_`.
 *  - `ug_glass_0` .. `ug_glass_7`: the eight notes of the glass harp, a major scale from C5 to C6 (the note of a rod is its colour's number in glass_blocks.js PRISM_COLORS);
 *    a glass bowl rings with its second and third partials well above the note, and they die away faster than the note does.
 *  - `ug_glass_skitter`: a glass skink's feet, small hard ticks.
 */

/** The notes of the eight rods (Hz): C5 D5 E5 F5 G5 A5 B5 C6. */
export const HARP_NOTES = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5];
/** How long a note rings (s), the gain of its fundamental and partial ratios of a bowl with their gains. */
const NOTE_RING = 3.2, NOTE_GAIN = 0.2, PARTIALS = [[2.76, 0.28], [5.4, 0.1]];

/**
 * Command. Adds the Glass Hollows sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerGlassSfx(sfx, {tone, noise}) {
  HARP_NOTES.forEach((f, i) => sfx(`ug_glass_${i}`, v => {
    tone(v, {f, a: 0.004, d: NOTE_RING, g: NOTE_GAIN, type: "sine"});
    for (const [ratio, gain] of PARTIALS) tone(v, {f: f * ratio, a: 0.003, d: NOTE_RING / ratio, g: NOTE_GAIN * gain, type: "sine"});
    noise(v, {a: 0.002, d: 0.05, g: 0.04, filt: [["bandpass", f * 4, 3]]});
  }, 0.8));
  sfx("ug_glass_skitter", v => { for (let i = 0; i < 3; i++) noise(v, {at: i * 0.045, a: 0.001, d: 0.02, g: 0.08, filt: [["bandpass", 3600 + i * 400, 4]]}); }, 0.2);
}
