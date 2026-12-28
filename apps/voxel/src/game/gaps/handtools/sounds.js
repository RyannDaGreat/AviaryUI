/**
 * Sounds of the hand tools, built from the voices of audio.js (`tone`, `noise`): a hoe biting into soil, a flint striking steel, the spyglass
 * sliding open, the Magic Mirror's rising shimmer and its arrival chime, the Depth Meter's gauge tick, the Clock's tick.
 */

/**
 * Command. Adds the hand tool sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function}} voices
 */
export function registerHandToolSfx(sfx, {tone, noise}) {
  // a blade turning dirt: a short scrape, then a soft crumble
  sfx("hoe_till", v => {
    noise(v, {color: "brown", a: 0.01, d: 0.16, g: 0.5, filt: [["lowpass", 1500, 0.8]]});
    noise(v, {a: 0.03, d: 0.2, g: 0.2, filt: [["bandpass", 2400, 1.4]], at: 0.06});
  }, 0.06);
  // steel on flint: a bright scrape, a tick and a fizz of sparks
  sfx("flint_strike", v => {
    noise(v, {a: 0.002, d: 0.07, g: 0.5, filt: [["highpass", 4200, 0.8]]});
    tone(v, {f: 2600, f1: 1900, glide: 0.04, d: 0.05, g: 0.18, type: "triangle", at: 0.03});
    noise(v, {a: 0.01, d: 0.22, g: 0.14, filt: [["bandpass", 6500, 2]], at: 0.05});
  }, 0.08);
  // two brass tubes sliding: a short rasp and a click at the stop
  sfx("spyglass_open", v => {
    noise(v, {a: 0.02, d: 0.14, g: 0.22, filt: [["bandpass", 1800, 2.5]]});
    tone(v, {f: 1500, d: 0.03, g: 0.16, type: "square", at: 0.13});
  }, 0.06);
  // a rising shimmer while the glow builds
  sfx("mirror_glow", v => {
    for (const [f, at] of [[880, 0], [1320, 0.12], [1760, 0.26], [2640, 0.4]]) tone(v, {f, f1: f * 1.02, d: 0.5, g: 0.1, type: "sine", a: 0.05, at});
  }, 0.4);
  // the arrival: two soft bells
  sfx("mirror_arrive", v => {
    tone(v, {f: 1175, d: 0.9, g: 0.22, type: "sine"});
    tone(v, {f: 1760, d: 0.8, g: 0.14, type: "sine", at: 0.09});
    noise(v, {a: 0.02, d: 0.3, g: 0.08, filt: [["highpass", 5000, 0.7]], at: 0.02});
  }, 0.45);
  // the glow gutters out: a falling tone
  sfx("mirror_fade", v => tone(v, {f: 700, f1: 260, glide: 0.35, d: 0.4, g: 0.16, type: "sine"}), 0.2);
  // the gauge's needle settling: a tiny tick and a spring
  sfx("gauge_tick", v => {
    tone(v, {f: 1800, d: 0.025, g: 0.14, type: "square"});
    tone(v, {f: 900, f1: 700, glide: 0.06, d: 0.08, g: 0.08, type: "sine", at: 0.02});
  }, 0.05);
  // a watch: a dry tick and a softer tock
  sfx("clock_tick", v => {
    tone(v, {f: 2200, d: 0.02, g: 0.14, type: "square"});
    tone(v, {f: 1700, d: 0.025, g: 0.1, type: "square", at: 0.28});
  }, 0.05);
}
