/**
 * Sounds of the soundscape, defined in the same style as audio.js effects: birds, frogs, drips, rumbles, waves, thunder, rain on
 * different roofs, machine clanks, wading. They are one-shot effects, so a position given to `audio.play` gives them panning, distance,
 * occlusion and the reverb of the place for free. audio.js calls `registerSoundSfx(sfx, primitives)` once at load.
 *
 * Every one is synthesized; nothing is recorded or copied.
 */

/**
 * Command. Adds the soundscape effects to the effect table.
 *
 * @param {(name: string, run: (v: object) => void, wet?: number, trim?: number) => void} sfx - the table's registration function
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} P - audio.js synthesis primitives; each takes a voice `v` and an options object
 */
export function registerSoundSfx(sfx, {tone, noise, grains, modal}) {
  // ----- birds: a trill of quick notes, a whistle, a two-note call, an owl, a gull -----
  sfx("bird_tweet", v => {
    const f = v.r(3000, 4600), n = v.pick([2, 3, 3, 4]);
    for (let i = 0; i < n; i++) tone(v, {f: f * (1 + i * 0.05), f1: f * v.r(1.25, 1.5), glide: 0.05, at: i * v.r(0.08, 0.12), a: 0.005, d: 0.07, g: 0.13});
  }, 0.35);
  sfx("bird_trill", v => {
    const f = v.r(2800, 3600), n = v.pick([7, 9, 11]), step = v.r(0.05, 0.065);
    for (let i = 0; i < n; i++) tone(v, {f: f * (i % 2 ? 1.28 : 1), f1: f * (i % 2 ? 1.1 : 1.45), glide: 0.03, at: i * step, a: 0.004, d: 0.035, g: 0.1});
  }, 0.35);
  sfx("bird_whistle", v => {
    const f = v.r(1700, 2300);
    tone(v, {f, f1: f * 0.8, glide: 0.2, len: 0.26, a: 0.03, g: 0.14, vib: [6, 30]});
    tone(v, {f: f * 0.9, f1: f * 0.62, glide: 0.3, at: 0.3, len: 0.36, a: 0.03, g: 0.12, vib: [6, 25]});
  }, 0.4);
  sfx("bird_cuckoo", v => {
    const f = v.r(620, 720);
    tone(v, {f: f * 1.25, f1: f * 1.2, glide: 0.16, len: 0.18, a: 0.02, g: 0.2});
    tone(v, {f, f1: f * 0.97, glide: 0.3, at: 0.24, len: 0.3, a: 0.02, g: 0.2});
  }, 0.5);
  sfx("bird_owl", v => {
    const f = v.r(300, 360);
    for (const at of [0, 0.55, 1.1]) tone(v, {f: f * 1.06, f1: f * 0.94, glide: 0.4, at, len: 0.4, a: 0.1, r: 0.2, g: at === 1.1 ? 0.1 : 0.18, vib: [5, 4]});
  }, 0.6);
  sfx("bird_gull", v => {
    tone(v, {type: "sawtooth", f: 1500, f1: 2400, glide: 0.12, len: 0.2, a: 0.02, g: 0.1, vib: [18, 70], filt: ["bandpass", 2400, 2.5]});
    tone(v, {type: "sawtooth", f: 2300, f1: 1000, glide: 0.34, at: 0.16, len: 0.4, a: 0.02, g: 0.1, vib: [16, 60], filt: ["bandpass", 2000, 2.5]});
    if (v.rand() < 0.6) tone(v, {type: "sawtooth", f: 2100, f1: 1200, glide: 0.25, at: 0.7, len: 0.3, a: 0.02, g: 0.08, vib: [16, 60], filt: ["bandpass", 1900, 2.5]});
  }, 0.3);
  sfx("frog_croak", v => {
    const f = v.r(140, 200), n = v.pick([2, 3, 3]);
    for (let i = 0; i < n; i++) tone(v, {type: "square", f, f1: f * 1.3, glide: 0.05, at: i * 0.11, len: 0.09, a: 0.01, g: 0.12, vib: [36, 30], filt: ["lowpass", 650, 2]});
  }, 0.3);

  // ----- caves: drips, falling pebbles, far rumbles -----
  sfx("drip_cave", v => {
    const f = v.r(1900, 2900);
    tone(v, {f, f1: f * 1.9, glide: 0.04, a: 0.002, d: 0.12, g: 0.2});
    tone(v, {f: f * 2, f1: f * 3.4, glide: 0.04, at: 0.002, a: 0.002, d: 0.05, g: 0.05});
  }, 1, 1.2);
  sfx("drip_pool", v => {
    const f = v.r(800, 1300);
    tone(v, {f, f1: f * 2, glide: 0.06, a: 0.003, d: 0.2, g: 0.24});
    noise(v, {a: 0.002, d: 0.05, g: 0.05, filt: [["bandpass", 2500, 1]]});
  }, 1, 1.2);
  sfx("pebbles", v => {
    grains(v, {n: v.pick([5, 8, 11]), span: v.r(0.3, 0.7), f: 2600, q: 1.6, gd: 0.03, g: 0.25, decel: true});
    tone(v, {f: 140, f1: 70, glide: 0.08, d: 0.1, g: 0.08});
  }, 0.9);
  sfx("rumble_far", v => {
    noise(v, {color: "brown", len: 4, a: 1.4, r: 1.8, g: 0.7, filt: [["lowpass", 130, 0.7, 70]]});
    tone(v, {f: 46, f1: 38, glide: 3, len: 4, a: 1.4, r: 1.8, g: 0.16});
  }, 0.6, 1.4);

  // ----- weather and water -----
  sfx("wave_crash", v => {
    noise(v, {color: "pink", len: 4, a: 1.4, r: 2, g: 0.3, filt: [["bandpass", 700, 0.4, 500]]});
    noise(v, {len: 3.2, at: 0.4, a: 1.2, r: 1.6, g: 0.1, filt: [["highpass", 2600, 0.6]]});
    noise(v, {color: "brown", len: 4, a: 1.2, r: 2, g: 0.35, filt: [["lowpass", 220, 0.7]]});
  }, 0.2);
  sfx("thunder", v => {
    noise(v, {a: 0.003, d: 0.15, g: 0.25, filt: [["highpass", 1800, 0.7]]});
    noise(v, {color: "brown", at: 0.05, a: 0.02, d: 5, g: 0.9, filt: [["lowpass", 420, 0.7, 70]]});
    for (const at of [0.8, 1.7, 2.9]) noise(v, {color: "brown", at, a: 0.2, d: 1.6, g: 0.3, filt: [["lowpass", 160, 0.7]]});
  }, 0.7, 1.3);
  sfx("rain_tick_wood", v => { modal(v, {f: v.r(260, 340), ratios: [1, 2.35, 3.9], d: 0.06, g: 0.14}); noise(v, {a: 0.001, d: 0.012, g: 0.06, filt: [["bandpass", 1500, 1.5]]}); }, 0.15);
  sfx("rain_tick_stone", v => { noise(v, {a: 0.001, d: 0.018, g: 0.12, filt: [["bandpass", v.r(2400, 3600), 1.5]]}); tone(v, {f: v.r(150, 220), d: 0.04, g: 0.06}); }, 0.15);
  sfx("rain_tick_glass", v => { noise(v, {a: 0.001, d: 0.01, g: 0.1, filt: [["highpass", 5000, 0.7]]}); modal(v, {f: v.r(2800, 3600), ratios: [1, 2.3], d: 0.05, g: 0.08}); }, 0.2);
  sfx("rain_tick_leaf", v => { noise(v, {a: 0.001, d: 0.025, g: 0.09, filt: [["bandpass", v.r(4200, 6200), 1.1]]}); }, 0.1);
  sfx("step_liquid", v => {
    v.lowpass = 4000;
    noise(v, {color: "pink", a: 0.01, d: 0.2, g: 0.28, filt: [["bandpass", 800, 0.8, 500]]});
    grains(v, {n: 5, span: 0.14, f: 1500, q: 2, gd: 0.04, g: 0.14});
  }, 0.1);

  // ----- machines and mills -----
  sfx("creak", v => { noise(v, {len: v.r(0.5, 0.9), a: 0.2, r: 0.25, g: 0.1, filt: [["bandpass", v.r(300, 420), 9, v.r(600, 800)]]}); tone(v, {type: "sawtooth", f: 90, f1: 130, glide: 0.5, len: 0.6, a: 0.2, g: 0.02, filt: ["bandpass", 300, 4]}); }, 0.3);
  sfx("clank", v => { modal(v, {f: v.r(420, 620), ratios: [1, 2.76, 5.4, 8.9], d: 0.3, g: 0.2}); noise(v, {a: 0.001, d: 0.012, g: 0.12, filt: [["highpass", 3500, 0.7]]}); }, 0.4);
  sfx("whoosh", v => { noise(v, {color: "pink", len: 1.4, a: 0.5, r: 0.6, g: 0.1, filt: [["bandpass", 500, 0.8, 900]]}); }, 0.3);
}
