/**
 * Sounds of the Moon's creatures (space/creatures.js), made with the voices of audio.js and registered from audio.js with one call.
 * The Moon has no air, so none of these is a call: each is a thump or a thrum that comes up through the ground into your boots, low and dull,
 * with nothing above a few hundred hertz.
 */

/** Cut-offs (Hz) of the low-pass filters: the dull ground thump, and the thin rattle of grit shaken on rock. */
const THUMP_CUTOFF = 180, RATTLE_CUTOFF = 420;

/**
 * Command. Adds the Moon creature sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerMoonSfx(sfx, {tone, noise, grains}) {
  // a landing or a hurt: one soft hit in the ground
  sfx("moon_thump", v => {
    tone(v, {f: 72, f1: 36, glide: 0.18, d: 0.24, g: 0.55, filt: ["lowpass", THUMP_CUTOFF, 0.7]});
    noise(v, {color: "brown", a: 0.004, d: 0.14, g: 0.35, filt: [["lowpass", THUMP_CUTOFF, 0.7]]});
  });
  // grit shaken on rock: a creature's idle, and the Gritback's tell
  sfx("moon_rattle", v => {
    grains(v, {n: 9, span: 0.4, f: v.r(200, 300), q: 2, gd: 0.03, g: 0.3});
    noise(v, {color: "brown", a: 0.02, d: 0.3, g: 0.25, filt: [["lowpass", RATTLE_CUTOFF, 0.6]]});
  });
  // a held low note you feel in your chest: the Wisp's idle and the tell of both hunters
  sfx("moon_hum", v => {
    tone(v, {f: 52, f1: 58, glide: 0.8, a: 0.25, d: 0.9, g: 0.45, filt: ["lowpass", THUMP_CUTOFF, 0.6], vib: [6, 4]});
    tone(v, {f: 104, f1: 112, glide: 0.8, a: 0.3, d: 0.8, g: 0.12, filt: ["lowpass", RATTLE_CUTOFF, 0.6]});
  }, 0.1);
  // the Wisp's dive: a short buzz in the ground
  sfx("moon_zap", v => {
    tone(v, {type: "sawtooth", f: 140, f1: 60, glide: 0.2, d: 0.22, g: 0.3, filt: ["lowpass", RATTLE_CUTOFF, 0.8]});
    noise(v, {a: 0.002, d: 0.08, g: 0.2, filt: [["lowpass", 600, 0.7]]});
  });
  // a death: a crack in the rock and a long fall in pitch
  sfx("moon_crack", v => {
    noise(v, {color: "brown", a: 0.001, d: 0.22, g: 0.5, filt: [["lowpass", 500, 0.7]]});
    tone(v, {f: 110, f1: 28, glide: 0.5, d: 0.6, g: 0.45, filt: ["lowpass", THUMP_CUTOFF, 0.7]});
  }, 0.15);
}
