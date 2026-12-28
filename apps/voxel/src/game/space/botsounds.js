/**
 * Sounds of the Coin-Op Cheese Robot (space/cheesebot.js). It is a machine, so its voices are thin electronic tones (the Moon carries no sound through air):
 * a coin dropping into the slot and the whirr that follows, a rising boot beep that is also the bat's tell, the swing's low whoomp, the fall of a power-down,
 * and a happy three-note jingle when it is fed.
 */

/** Cut-off (Hz) that takes the harsh top off the beeps, and of the swing's whoomp. */
const BEEP_CUTOFF = 3000, WHOOMP_CUTOFF = 260;
/** The jingle's notes (Hz) and the seconds between them. */
const JINGLE = [523, 659, 784], JINGLE_GAP = 0.11;

/**
 * Command. Adds the robot's sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function}} voices
 */
export function registerBotSfx(sfx, {tone, noise, grains}) {
  // a coin falls into the slot and the motor spins up
  sfx("cheesebot_coin", v => {
    tone(v, {f: 2200, f1: 2600, glide: 0.05, d: 0.12, g: 0.14, filt: ["lowpass", BEEP_CUTOFF, 1]});
    tone(v, {f: 3300, at: 0.07, d: 0.2, g: 0.1, filt: ["lowpass", BEEP_CUTOFF, 1]});
    tone(v, {type: "sawtooth", f: 70, f1: 220, glide: 0.9, at: 0.25, d: 1, g: 0.14, filt: ["lowpass", 700, 0.8]});
  }, 0.05);
  // a rising beep: the robot boots, and later the bat goes up
  sfx("cheesebot_boot", v => {
    tone(v, {type: "square", f: 440, f1: 880, glide: 0.25, d: 0.3, g: 0.09, filt: ["lowpass", BEEP_CUTOFF, 1]});
  }, 0.03);
  // the swing: a low whoomp and a rush
  sfx("cheesebot_swing", v => {
    noise(v, {color: "brown", a: 0.04, d: 0.25, g: 0.4, filt: [["lowpass", WHOOMP_CUTOFF, 0.7]]});
    tone(v, {f: 120, f1: 50, glide: 0.2, d: 0.28, g: 0.3, filt: ["lowpass", WHOOMP_CUTOFF, 0.7]});
  }, 0.05);
  // power down: one falling tone and a click
  sfx("cheesebot_down", v => {
    tone(v, {type: "sawtooth", f: 300, f1: 40, glide: 1.1, d: 1.2, g: 0.13, filt: ["lowpass", 900, 0.8]});
    grains(v, {n: 2, span: 0.1, at: 1.2, f: 2400, q: 3, gd: 0.01, g: 0.1});
  }, 0.05);
  // fed: three rising notes
  sfx("cheesebot_happy", v => {
    JINGLE.forEach((f, i) => tone(v, {f, at: i * JINGLE_GAP, d: 0.3, g: 0.12, filt: ["lowpass", BEEP_CUTOFF, 1]}));
  }, 0.08);
}
