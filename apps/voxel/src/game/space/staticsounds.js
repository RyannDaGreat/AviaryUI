/**
 * Sounds of the Moon's static electricity (space/staticfx.js): the tick of a spark and the hum of charged metal. Both come through the suit, so they
 * are thin and quiet.
 */

/** Cut-off (Hz) of the hum (low and soft) and the highest the spark's tick goes. */
const HUM_CUTOFF = 220, TICK_TOP = 6000;

/**
 * Command. Adds the static sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function}} voices
 */
export function registerStaticSfx(sfx, {tone, noise}) {
  // one spark: a tiny bright tick
  sfx("moon_spark", v => {
    noise(v, {color: "white", a: 0.001, d: 0.04, g: 0.18, filt: [["highpass", 2500, 0.7], ["lowpass", TICK_TOP, 0.7]]});
  }, 0.02);
  // charged metal: a steady mains-like hum with a slow wobble
  sfx("moon_static_hum", v => {
    tone(v, {f: 100, a: 0.25, d: 1.4, g: 0.18, filt: ["lowpass", HUM_CUTOFF, 0.7], vib: [4, 2]});
    tone(v, {f: 200, a: 0.3, d: 1.2, g: 0.06, filt: ["lowpass", HUM_CUTOFF * 2, 0.7]});
  }, 0.08);
}
