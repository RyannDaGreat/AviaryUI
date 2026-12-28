/**
 * Sounds of the throwables, built from the voices of audio.js (`tone`, `noise`): the soft swish of a throw, the packed-snow thud and crunch
 * of a snowball landing, and the scoop of a hand into snow.
 */

/**
 * Command. Adds the throwable sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function}} voices
 */
export function registerThrowableSfx(sfx, {tone, noise}) {
  // the arm swing: a short airy swish that rises a little
  sfx("snowball_throw", v => {
    noise(v, {a: 0.03, d: 0.16, g: 0.32, filt: [["bandpass", 900, 1.2, 1800]]});
    noise(v, {a: 0.01, d: 0.08, g: 0.12, filt: [["highpass", 3500, 0.7]]});
  }, 0.08);
  // landing: a dull thud under a dry crunch that breaks into crumbs
  sfx("snowball_hit", v => {
    tone(v, {f: 150, f1: 70, glide: 0.08, d: 0.09, g: 0.3, type: "sine"});
    noise(v, {color: "brown", a: 0.002, d: 0.12, g: 0.45, filt: [["lowpass", 1400, 0.8]]});
    noise(v, {a: 0.004, d: 0.18, g: 0.22, filt: [["bandpass", 3200, 1.6]], at: 0.02});
  }, 0.12);
  // a hand pressing into snow and packing it
  sfx("snowball_scoop", v => {
    noise(v, {color: "brown", a: 0.04, d: 0.22, g: 0.35, filt: [["lowpass", 1100, 0.8]]});
    noise(v, {a: 0.06, d: 0.2, g: 0.16, filt: [["bandpass", 2600, 2]], at: 0.08});
  }, 0.1);
}
