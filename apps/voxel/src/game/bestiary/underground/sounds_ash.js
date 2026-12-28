/**
 * Sounds of the two ash regions (ash294): the gust of an ash storm (deep/biomes/ash_storm.js) and the ash wraith (wraith.js): its wail when it first sees you, its cold touch, and its end.
 */

/**
 * Command. Adds the ash sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function}} voices
 */
export function registerAshSfx(sfx, {tone, noise}) {
  // a gust of an ash storm: a long swell of wind that rises, leans and fades, with a low body
  sfx("ug_ash_gust", v => { noise(v, {color: "pink", a: 0.9, d: 1.8, g: 0.45, filt: [["bandpass", 520, 0.6, 260]]}); noise(v, {color: "brown", a: 0.7, d: 1.9, g: 0.35, filt: [["lowpass", 180, 0.8]]}); }, 0.35, 0.13); // trim: a wind sound, kept under a gale on the ground (sound/windlevel.js; it measured 16 dB over footsteps)
  // the wraith's wail: a thin voice that falls, with breath in it
  sfx("ug_wraith_wail", v => { tone(v, {f: 420, f1: 190, glide: 1.3, a: 0.25, d: 1.4, g: 0.16, type: "sine", vib: [5, 14], filt: ["lowpass", 1400, 1]}); noise(v, {color: "pink", a: 0.3, d: 1.2, g: 0.1, filt: [["bandpass", 900, 2, 500]]}); }, 0.5);
  // its cold touch: a dry rattle and a breath
  sfx("ug_wraith_touch", v => { noise(v, {a: 0.004, d: 0.35, g: 0.3, filt: [["bandpass", 2400, 1.4, 900]]}); tone(v, {f: 160, f1: 90, glide: 0.3, d: 0.4, g: 0.2, type: "triangle", filt: ["lowpass", 500, 1]}); }, 0.3);
  // it comes apart: a long sigh as the ash falls
  sfx("ug_wraith_end", v => { noise(v, {color: "pink", a: 0.05, d: 1.1, g: 0.3, filt: [["bandpass", 700, 0.7, 400]]}); tone(v, {f: 260, f1: 70, glide: 0.9, d: 1, g: 0.16, type: "sine", filt: ["lowpass", 700, 1]}); }, 0.4);
}
