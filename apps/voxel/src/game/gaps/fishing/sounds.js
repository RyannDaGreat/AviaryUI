/**
 * Sounds of fishing, built from the voices of audio.js (`tone`, `noise`): the cast's whip, the bobber landing, a bite, the reel's clicks, a fish
 * landed and the line going slack when one gets away.
 */

/** Seconds between the clicks of the reel, and how many there are. */
const CLICK_GAP = 0.05, CLICKS = 5;

/**
 * Command. Adds the fishing sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function}} voices
 */
export function registerFishingSfx(sfx, {tone, noise}) {
  // the rod whipped forward: a rising rush of air, then the line hissing out
  sfx("rod_cast", v => {
    noise(v, {color: "pink", a: 0.02, d: 0.2, g: 0.3, filt: [["bandpass", 1500, 1.4]]});
    tone(v, {f: 500, f1: 1400, glide: 0.12, d: 0.14, g: 0.07, type: "sine"});
    noise(v, {a: 0.03, d: 0.25, g: 0.1, filt: [["highpass", 5200, 0.7]], at: 0.1});
  }, 0.1);
  // a small weight dropping into water: a plop and a spatter
  sfx("bobber_land", v => {
    tone(v, {f: 460, f1: 170, glide: 0.09, d: 0.13, g: 0.32, type: "sine"});
    noise(v, {color: "pink", a: 0.005, d: 0.18, g: 0.2, filt: [["bandpass", 1900, 1]], at: 0.01});
  }, 0.3);
  // the bobber pulled under: two quick wet dips
  sfx("bobber_bite", v => {
    for (const at of [0, 0.11]) tone(v, {f: 720, f1: 380, glide: 0.07, d: 0.09, g: 0.28, type: "sine", at});
    noise(v, {a: 0.005, d: 0.1, g: 0.12, filt: [["bandpass", 2600, 1.6]], at: 0.01});
  }, 0.25);
  // the reel: a run of dry clicks
  sfx("reel_in", v => {
    for (let i = 0; i < CLICKS; i++) tone(v, {f: 1500 - i * 70, d: 0.02, g: 0.13, type: "square", at: i * CLICK_GAP});
    noise(v, {a: 0.02, d: CLICK_GAP * CLICKS, g: 0.07, filt: [["bandpass", 2200, 2]]});
  }, 0.05);
  // a fish out of the water: a heavy splash and two flops on the surface
  sfx("fish_catch", v => {
    noise(v, {color: "pink", a: 0.01, d: 0.34, g: 0.42, filt: [["bandpass", 1300, 0.9]]});
    tone(v, {f: 300, f1: 110, glide: 0.14, d: 0.2, g: 0.3, type: "sine"});
    for (const at of [0.17, 0.3]) noise(v, {a: 0.004, d: 0.07, g: 0.22, filt: [["lowpass", 900, 0.8]], at});
  }, 0.3);
  // the line goes slack: a falling whisper
  sfx("line_slack", v => {
    tone(v, {f: 620, f1: 230, glide: 0.3, d: 0.36, g: 0.1, type: "sine"});
    noise(v, {a: 0.03, d: 0.3, g: 0.06, filt: [["highpass", 4800, 0.7]]});
  }, 0.2);
}
