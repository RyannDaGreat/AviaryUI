/**
 * K9's voice, synthesized (no recordings, nothing copied): a flat, buzzy robot "voice" made of a monotone sawtooth through vowel formants (the same `vox` voice the creatures use) with
 * a fast wobble on it, and short beeps and chirps in front. It has six sounds: `k9_beep` (a greeting and the idle report), `k9_happy` (he joined you, he was repaired), `k9_hurt`,
 * `k9_down` (power runs out: the pet is down), `k9_fire` (the nose gun) and `k9_servo` (an ear swivelling).
 * Run from audio.js through sfx/index.js: `registerCrewSfx(group("tardis"), P)`.
 */

/** The pitch (Hz) of K9's flat voice and how fast it wobbles (Hz) and how far (share of the pitch): a monotone, a little shaky, so it sounds like a machine and not a singer. */
const VOICE_HZ = 175, WOBBLE_HZ = 38, WOBBLE_DEPTH = 0.025;

/**
 * Command. Adds K9's effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, vox, modal
 */
export function registerCrewSfx(sfx, {tone, noise, vox, modal}) {
  /** Command. A robot syllable: a flat buzzing vowel that slides from one vowel to another. */
  const syllable = (v, from, to, at, len, g = 0.3) => vox(v, {f0: [VOICE_HZ, VOICE_HZ * 0.94], wave: "sawtooth", from, to, len, g, q: 8, vib: [WOBBLE_HZ, WOBBLE_DEPTH], at});
  /** Command. A short electronic chirp that glides up or down. */
  const chirp = (v, f, f1, at, g = 0.12) => tone(v, {type: "square", f, f1, glide: 0.05, at, d: 0.07, g, filt: ["bandpass", (f + f1) / 2, 2]});

  sfx("k9_beep", v => { chirp(v, 1500, 2100, 0); chirp(v, 1100, 1700, 0.09); syllable(v, "e", "a", 0.2, 0.22); syllable(v, "a", "o", 0.45, 0.2, 0.26); }, 0.12);
  sfx("k9_happy", v => { [1000, 1250, 1500, 2000].forEach((f, i) => chirp(v, f, f * 1.1, i * 0.07, 0.1)); syllable(v, "a", "i", 0.32, 0.25); }, 0.12);
  sfx("k9_hurt", v => {
    noise(v, {a: 0.002, d: 0.06, g: 0.2, filt: [["bandpass", 2600, 1.2]]});
    tone(v, {type: "square", f: 700, f1: 180, glide: 0.2, d: 0.25, g: 0.12, filt: ["lowpass", 1800, 1]});
    vox(v, {f0: [VOICE_HZ * 1.3, VOICE_HZ * 0.5], wave: "sawtooth", from: "a", to: "o", len: 0.3, g: 0.3, q: 8, vib: [WOBBLE_HZ, 0.06]});
  }, 0.1);
  sfx("k9_down", v => { // the power runs out: a long falling whine, a last click
    tone(v, {type: "sawtooth", f: 520, f1: 55, glide: 1.0, d: 1.1, g: 0.14, filt: ["lowpass", 900, 1]});
    vox(v, {f0: [VOICE_HZ, 40], wave: "sawtooth", from: "o", to: "u", len: 0.9, g: 0.22, q: 6, vib: [WOBBLE_HZ, 0.08], r: 0.2});
    modal(v, {f: 220, at: 1.05, ratios: [1, 2.76], d: 0.18, g: 0.2});
  }, 0.2);
  sfx("k9_fire", v => { // a laser: a hard falling zap and a hiss
    tone(v, {type: "sawtooth", f: 2600, f1: 260, glide: 0.14, d: 0.18, g: 0.2, filt: ["bandpass", 1800, 1.5]});
    tone(v, {type: "square", f: 1300, f1: 130, glide: 0.14, d: 0.16, g: 0.08});
    noise(v, {a: 0.001, d: 0.1, g: 0.14, filt: [["highpass", 3500, 0.7]]});
  }, 0.15);
  sfx("k9_servo", v => { tone(v, {type: "sawtooth", f: 820, f1: 1250, glide: 0.18, d: 0.2, g: 0.035, vib: [26, 40], filt: ["bandpass", 1000, 3]}); }, 0.05);
}
