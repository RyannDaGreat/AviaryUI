/**
 * Sounds of the Buddyballs, built from the voices of audio.js (`tone`, `noise`, `grains`, `modal`): the throw, the ball snapping a creature in,
 * the three shake ticks (each a step higher), the caught chord, the break-out pop, the summon sweep up, the recall sweep down, a faint, a level up.
 */

/** Pitch of the first shake tick (Hz) and the step between ticks (a whole tone). */
const TICK_HZ = 880, TICK_STEP = 2 ** (2 / 12);

/**
 * Command. Adds the Buddyball sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerBuddySfx(sfx, {tone, noise, modal}) {
  sfx("buddy_throw", v => { noise(v, {a: 0.01, d: 0.18, g: 0.35, filt: [["bandpass", 1400, 1.4, 600]]}); tone(v, {f: 300, f1: 520, glide: 0.15, d: 0.16, g: 0.12, type: "triangle"}); }, 0.1);
  // the creature is drawn in: a bright zip up and a soft clap of the shell closing
  sfx("buddy_snap", v => {
    tone(v, {f: 400, f1: 1600, glide: 0.25, d: 0.3, g: 0.3, type: "triangle"});
    noise(v, {a: 0.002, d: 0.3, g: 0.2, filt: [["highpass", 3000, 0.7]]});
    modal(v, {f: 620, ratios: [1, 2.4], d: 0.2, g: 0.25, at: 0.28});
  }, 0.25);
  [0, 1, 2].forEach(i => sfx(`buddy_shake${i + 1}`, v => {
    modal(v, {f: TICK_HZ * TICK_STEP ** i, ratios: [1, 2.76], d: 0.12, g: 0.3});
    noise(v, {color: "brown", a: 0.002, d: 0.08, g: 0.3, filt: [["lowpass", 900, 0.7]]});
  }, 0.1));
  // caught: a rising major arpeggio over a ring, with sparkle
  sfx("buddy_caught", v => {
    [523, 659, 784, 1047].forEach((f, i) => tone(v, {f, at: i * 0.07, d: 0.5, g: 0.18, type: "triangle"}));
    modal(v, {f: 1568, ratios: [1, 2.1, 3.3], d: 0.9, g: 0.08, at: 0.28});
  }, 0.35);
  sfx("buddy_break", v => { noise(v, {a: 0.001, d: 0.22, g: 0.55, filt: [["bandpass", 1800, 0.8]]}); tone(v, {f: 700, f1: 180, glide: 0.2, d: 0.22, g: 0.3, type: "square", filt: ["lowpass", 2000, 0.7]}); }, 0.2);
  sfx("buddy_out", v => {
    tone(v, {f: 220, f1: 880, glide: 0.3, d: 0.35, g: 0.3, type: "sawtooth", filt: ["lowpass", 2400, 0.8]});
    noise(v, {a: 0.05, d: 0.35, g: 0.25, filt: [["bandpass", 2500, 1, 5000]]});
    modal(v, {f: 1046, ratios: [1, 1.5], d: 0.4, g: 0.12, at: 0.3});
  }, 0.3);
  sfx("buddy_in", v => { tone(v, {f: 880, f1: 220, glide: 0.3, d: 0.35, g: 0.28, type: "sawtooth", filt: ["lowpass", 2000, 0.8]}); noise(v, {a: 0.02, d: 0.3, g: 0.2, filt: [["bandpass", 1500, 1, 400]]}); }, 0.25);
  sfx("buddy_faint", v => { tone(v, {f: 330, f1: 110, glide: 0.6, d: 0.7, g: 0.3, type: "triangle"}); tone(v, {f: 262, f1: 98, glide: 0.6, d: 0.7, g: 0.2, type: "sine", at: 0.05}); }, 0.3);
  sfx("buddy_level", v => [784, 988, 1175, 1568].forEach((f, i) => tone(v, {f, at: i * 0.09, d: 0.3, g: 0.16, type: "square", filt: ["lowpass", 3000, 0.7]})), 0.3);
  sfx("buddy_hit", v => { noise(v, {a: 0.001, d: 0.08, g: 0.5, filt: [["lowpass", 1200, 0.8]]}); tone(v, {f: 180, f1: 90, glide: 0.06, d: 0.08, g: 0.35}); }, 0.08);
}
