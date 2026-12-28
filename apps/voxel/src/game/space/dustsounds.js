/**
 * Sound of the Moon's dust storms (space/dust.js): the soft crackle of charged dust on the suit radio. It comes over the radio, not through air, so it is
 * thin and quiet, a patter of tiny ticks with a little hiss under it.
 */

/** Band (Hz) the hiss sits in, and its width. */
const HISS_BAND = [3200, 0.7, 2400];

/**
 * Command. Adds the dust sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function}} voices
 */
export function registerDustSfx(sfx, {noise, grains}) {
  sfx("moon_dust_crackle", v => {
    grains(v, {n: 14, span: 0.9, f: v.r(2200, 3400), q: 3, gd: 0.012, g: 0.1});
    noise(v, {color: "white", a: 0.05, d: 0.8, g: 0.05, filt: [["bandpass", ...HISS_BAND]]});
  }, 0.05);
}
