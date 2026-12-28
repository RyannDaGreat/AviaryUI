/**
 * Sounds of the Clockwork Ruins (deep/biomes/clockwork_ruins.js, bestiary/underground/clockwork.js, game/clockwork/), built from the voices of audio.js. Every id starts with `ug_`.
 */

/**
 * Command. Adds the Clockwork Ruins sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerClockworkSfx(sfx, {tone, noise, grains, modal}) {
  // a brass man tick: a dry click with a small ring (it slows as the spring runs down)
  sfx("ug_clock_tick", v => { noise(v, {a: 0.001, d: 0.03, g: 0.3, filt: [["bandpass", 3600, 2, 1200]]}); modal(v, {f: 1180, ratios: [1, 2.76], d: 0.12, g: 0.08}); }, 0.15);
  // waking: a ratchet that winds up, many small clicks quickening, then a clunk
  sfx("ug_clock_wake", v => { grains(v, {n: 22, span: 0.9, f: 2400, q: 3, type: "bandpass", gd: 0.012, g: 0.2, jit: 0.3, color: "white"}); tone(v, {f: 60, f1: 90, glide: 0.8, a: 0.3, d: 0.5, g: 0.2, type: "sawtooth", filt: ["lowpass", 260, 1]}); }, 0.25);
  // running down: the ratchet slows and a long sigh of metal
  sfx("ug_clock_down", v => { grains(v, {n: 9, span: 1.6, f: 1800, q: 3, type: "bandpass", gd: 0.02, g: 0.16, jit: 0.1, color: "white"}); tone(v, {f: 150, f1: 48, glide: 1.4, a: 0.05, d: 1.5, g: 0.22, type: "sawtooth", filt: ["lowpass", 420, 1]}); }, 0.3);
  // a swing of an iron fist: a heavy clang
  sfx("ug_clock_clang", v => { modal(v, {f: 210, ratios: [1, 2.32, 4.1], d: 0.7, g: 0.3}); noise(v, {a: 0.002, d: 0.2, g: 0.35, filt: [["bandpass", 2200, 1, 1400]]}); }, 0.3);
  // a gear coming round: a low clunk of a tooth falling into place
  sfx("ug_gear_clunk", v => { tone(v, {f: 95, f1: 55, glide: 0.2, a: 0.002, d: 0.25, g: 0.35, type: "triangle"}); noise(v, {a: 0.001, d: 0.1, g: 0.2, filt: [["lowpass", 900, 0.8]]}); }, 0.3);
  // the pendulum: a deep wooden tock
  sfx("ug_pendulum_tock", v => { tone(v, {f: 130, f1: 70, glide: 0.25, a: 0.002, d: 0.5, g: 0.45, type: "sine"}); modal(v, {f: 260, ratios: [1, 1.5, 2.4], d: 0.4, g: 0.08}); }, 0.4);
  // a dial turned: a ratchet click and a small bell
  sfx("ug_dial_click", v => { noise(v, {a: 0.001, d: 0.05, g: 0.3, filt: [["bandpass", 2800, 2, 1000]]}); modal(v, {f: 880, ratios: [1, 2.4], d: 0.25, g: 0.1}); }, 0.2);
  // the vault door: the gates slide up, a long boom with stone grinding
  sfx("ug_vault_boom", v => { tone(v, {f: 70, f1: 28, glide: 1.4, a: 0.01, d: 2.2, g: 0.6, type: "sine"}); noise(v, {a: 0.1, d: 1.8, g: 0.35, filt: [["lowpass", 500, 0.8]]}); grains(v, {n: 18, span: 1.6, f: 1400, q: 2, type: "bandpass", gd: 0.03, g: 0.15, jit: 0.5, color: "white"}); }, 0.5);
}
