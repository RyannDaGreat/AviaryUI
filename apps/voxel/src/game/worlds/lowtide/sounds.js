/**
 * Sounds of Low Tide, made with the voices of audio.js (`tone`, `noise`, `modal`, `grains`) and registered from audio.js with one call:
 * the far horn of day 6, the tide clock's tick, gulls, the chime of bone coral, the sea coming in, the hull groaning, the drip still,
 * and the voices of the Mudlarks, the Moored and the Stiltwalkers.
 */

/**
 * Command. Adds the Low Tide sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerLowTideSfx(sfx, {tone, noise, grains, modal}) {
  // the horn: two detuned low saws held far too long, a slow swell, filtered as if heard through miles of air
  sfx("lt_horn", v => {
    for (const [f, g] of [[46.2, 0.22], [46.9, 0.2], [92.6, 0.07]]) tone(v, {type: "sawtooth", f, f1: f * 0.985, glide: 7, a: 2.2, hold: 4.5, d: 3, g, filt: ["lowpass", 240, 0.8], vib: [0.3, 1.5]});
    noise(v, {color: "brown", a: 2, hold: 4, d: 3, g: 0.06, filt: [["lowpass", 160, 0.7]]});
  }, 0.9);
  sfx("lt_tick", v => { modal(v, {f: 1800, ratios: [1, 2.7], d: 0.035, g: 0.22}); noise(v, {a: 0.001, d: 0.008, g: 0.12, filt: [["highpass", 4000, 0.7]]}); }, 0.05);
  sfx("lt_tock", v => { modal(v, {f: 1350, ratios: [1, 2.7], d: 0.04, g: 0.22}); noise(v, {a: 0.001, d: 0.008, g: 0.1, filt: [["highpass", 3000, 0.7]]}); }, 0.05);
  sfx("lt_gull", v => {
    for (const [at, f] of [[0, 1450], [0.22, 1300], [0.4, 1550]]) tone(v, {type: "triangle", f, f1: f * 0.72, glide: 0.16, at, a: 0.01, d: 0.18, g: 0.12, vib: [18, 30]});
  }, 0.4);
  sfx("lt_chime", v => {
    const base = 1100 + v.rand() * 900;
    modal(v, {f: base, ratios: [1, 2.76, 5.4], d: 1.4, g: 0.12}); modal(v, {f: base * 1.5, ratios: [1, 2.76], at: 0.09, d: 1.1, g: 0.07});
  }, 0.7);
  sfx("lt_surge", v => {
    noise(v, {color: "pink", a: 1.2, d: 2.8, g: 0.3, filt: [["lowpass", 900, 0.6], ["bandpass", 420, 0.5]]});
    tone(v, {f: 60, f1: 48, glide: 3, a: 1, d: 2.5, g: 0.08});
  }, 0.6);
  sfx("lt_groan", v => {
    tone(v, {type: "sawtooth", f: 72, f1: 51, glide: 1.4, a: 0.25, d: 1.5, g: 0.16, filt: ["lowpass", 260, 1.2], vib: [4, 5]});
    modal(v, {f: 180, ratios: [1, 2.3, 3.9], at: 0.4, d: 0.5, g: 0.1});
  }, 0.5);
  sfx("lt_drip", v => { tone(v, {type: "sine", f: 1650, f1: 2300, glide: 0.04, d: 0.09, g: 0.16}); modal(v, {f: 700, ratios: [1, 2.1], at: 0.02, d: 0.12, g: 0.05}); }, 0.4);
  sfx("lt_drink", v => { for (const at of [0, 0.18, 0.36]) noise(v, {color: "pink", at, a: 0.02, d: 0.12, g: 0.16, filt: [["bandpass", 500, 2]]}); }, 0.2);
  sfx("lt_mudlark", v => {
    for (const [at, f] of [[0, 900], [0.09, 1200], [0.17, 1000]]) tone(v, {type: "square", f, f1: f * 1.2, glide: 0.06, at, d: 0.07, g: 0.05, filt: ["lowpass", 2500, 1]});
  }, 0.2);
  sfx("lt_swap", v => { grains(v, {n: 6, span: 0.3, f: 2400, q: 3, gd: 0.02, g: 0.2, jit: 0.4}); tone(v, {type: "triangle", f: 660, f1: 990, glide: 0.12, at: 0.2, d: 0.2, g: 0.08}); }, 0.2);
  sfx("lt_chain", v => { grains(v, {n: 8, span: 0.45, f: 1700, q: 6, gd: 0.03, g: 0.28, jit: 0.25}); modal(v, {f: 520, ratios: [1, 2.6, 4.3], d: 0.3, g: 0.12}); }, 0.25);
  sfx("lt_moored", v => {
    tone(v, {type: "sawtooth", f: 98, f1: 74, glide: 1, a: 0.2, d: 1.2, g: 0.14, filt: ["lowpass", 500, 1.5], vib: [5, 6]});
    noise(v, {color: "pink", a: 0.3, d: 1, g: 0.08, filt: [["bandpass", 800, 2]]});
  }, 0.5);
  sfx("lt_stilt", v => { for (const at of [0, 0.12, 0.3]) modal(v, {f: 320 + at * 400, ratios: [1, 1.7, 3.1], at, d: 0.12, g: 0.16}); }, 0.4);
}
