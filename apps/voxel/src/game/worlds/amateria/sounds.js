/**
 * Sounds of Amateria, made with the voices of audio.js (`tone`, `noise`, `grains`, `modal`) and registered from audio.js with one call. They
 * are all new names (`am_`), so no older sound changes. The runtime (runtime.js) plays them from machines, rides, rails and the ambience of the island.
 *
 *   am_gong        the landing gong: a big bronze gong with a long beating tail
 *   am_knock       a knuckle on wood (the rail, a post)
 *   am_seal_knock  a knuckle on a sealed stone door: dull, with a low hum behind it
 *   am_glass_tap   a fingertip on glass (the glass weight, the cradle)
 *   am_chimes      a wind chime stand: a handful of tubes, random pentatonic notes
 *   am_creak       a plank or a beam taking weight: a slow saw glide with a rub of noise
 *   am_beam_creak  the Weighbridge's beam swinging on its post (low, long)
 *   am_lap         the sea against a pile: a soft swell of pink noise
 *   am_buoy        a far bell buoy: three low strikes with a long ring
 *   am_gear        clockwork inside a machine: a thunk and a ratchet of ticks
 *   am_ratchet     the Tumble Board's pawl: a run of ticks that slows down
 *   am_lever       a lever pulled: ratchet, a low clunk and a spring
 *   am_roll        the orb rolling on its track: a low rumble with a click of seams
 *   am_rush        wind rushing round the orb: a swell of high noise
 *   am_hum         the tower's iron humming before a strike: two close low tones
 *   am_drip        a drop from the eaves into the sea
 *   am_boom        a hollow wooden drum hit (the Chime drum when touched)
 */

/** Gong partials (ratios to the fundamental): a bronze gong's inharmonic set, and its fundamental and ring (s). */
const GONG_RATIOS = [1, 1.47, 2.09, 2.56, 3.37, 4.1, 5.3], GONG_F = 98, GONG_RING = 6;
/** Pentatonic notes (Hz) a chime stand picks from. */
const CHIME_NOTES = [1046.5, 1174.7, 1318.5, 1568, 1760, 2093];

/**
 * Command. Adds the Amateria sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerAmateriaSfx(sfx, {tone, noise, grains, modal}) {
  sfx("am_gong", v => {
    modal(v, {f: GONG_F, ratios: GONG_RATIOS, d: GONG_RING, g: 0.4, tilt: 0.8, cents: 6});
    noise(v, {color: "pink", a: 0.003, d: 0.25, g: 0.22, filt: [["bandpass", 900, 0.6]]});
    tone(v, {f: GONG_F * 0.5, a: 0.3, d: GONG_RING * 0.7, g: 0.12, vib: [2.4, 0.6]});
  }, 0.8);
  sfx("am_knock", v => {
    const f = 320 + v.rand() * 80;
    modal(v, {f, ratios: [1, 2.4, 4.1], d: 0.09, g: 0.3});
    noise(v, {a: 0.001, d: 0.02, g: 0.2, filt: [["bandpass", 1400, 1]]});
  }, 0.12);
  sfx("am_seal_knock", v => {
    modal(v, {f: 150, ratios: [1, 1.9, 3.2], d: 0.22, g: 0.32});
    tone(v, {f: 62, f1: 48, glide: 0.4, a: 0.004, d: 0.45, g: 0.2});
    noise(v, {color: "brown", a: 0.002, d: 0.08, g: 0.2, filt: [["lowpass", 420, 0.7]]});
  }, 0.3);
  sfx("am_glass_tap", v => {
    modal(v, {f: 2300 + v.rand() * 300, ratios: [1, 2.32, 4.25], d: 0.5, g: 0.2});
    noise(v, {a: 0.001, d: 0.01, g: 0.1, filt: [["highpass", 5000, 0.7]]});
  }, 0.45);
  sfx("am_chimes", v => {
    const n = 4 + Math.floor(v.rand() * 3);
    for (let i = 0; i < n; i++) {
      const f = CHIME_NOTES[Math.floor(v.rand() * CHIME_NOTES.length)];
      modal(v, {f, ratios: [1, 2.76, 5.4], at: i * (0.07 + v.rand() * 0.12), d: 1.6 + v.rand(), g: 0.1});
    }
  }, 0.75);
  sfx("am_creak", v => {
    const f = 96 + v.rand() * 40;
    tone(v, {type: "sawtooth", f, f1: f * 0.7, glide: 0.9, a: 0.12, d: 1, g: 0.09, filt: ["lowpass", 340, 1.6], vib: [6, 4]});
    noise(v, {color: "brown", a: 0.2, d: 0.8, g: 0.06, filt: [["bandpass", 260, 2]]});
  }, 0.25);
  sfx("am_beam_creak", v => {
    tone(v, {type: "sawtooth", f: 64, f1: 46, glide: 1.6, a: 0.3, d: 1.6, g: 0.14, filt: ["lowpass", 220, 1.4], vib: [3.5, 3]});
    noise(v, {color: "brown", a: 0.4, d: 1.3, g: 0.08, filt: [["bandpass", 180, 2]]});
    modal(v, {f: 210, ratios: [1, 2.2], at: 1.2, d: 0.2, g: 0.08});
  }, 0.3);
  sfx("am_lap", v => {
    noise(v, {color: "pink", a: 0.9, d: 1.4, g: 0.2, filt: [["lowpass", 700, 0.6], ["bandpass", 380 + v.rand() * 200, 0.5]]});
    grains(v, {n: 5, span: 1.6, f: 900, q: 3, gd: 0.04, g: 0.06, jit: 0.5});
  }, 0.4);
  sfx("am_buoy", v => {
    for (const at of [0, 1.9, 4.1]) modal(v, {f: 330, ratios: [0.5, 1, 1.183, 1.506, 2.01], at, d: 3.4, g: 0.2});
  }, 0.9);
  sfx("am_gear", v => {
    modal(v, {f: 180, ratios: [1, 2.7], d: 0.1, g: 0.24});
    grains(v, {n: 6, span: 0.5, f: 2600, q: 5, gd: 0.02, g: 0.16, jit: 0.2, decel: true});
  }, 0.18);
  sfx("am_ratchet", v => {
    grains(v, {n: 9, span: 0.9, f: 2100, q: 6, gd: 0.02, g: 0.2, jit: 0.15, decel: true});
    modal(v, {f: 420, ratios: [1, 2.4], at: 0.92, d: 0.08, g: 0.16});
  }, 0.15);
  sfx("am_lever", v => {
    grains(v, {n: 5, span: 0.22, f: 1900, q: 6, gd: 0.02, g: 0.2, jit: 0.15});
    modal(v, {f: 130, ratios: [1, 2.3, 3.7], at: 0.22, d: 0.22, g: 0.34});
    tone(v, {f: 780, f1: 520, glide: 0.12, at: 0.26, d: 0.14, g: 0.06, type: "triangle"});
  }, 0.2);
  sfx("am_roll", v => {
    noise(v, {color: "brown", a: 0.05, d: 0.45, g: 0.22, filt: [["lowpass", 260, 0.7]]});
    tone(v, {f: 58, f1: 52, glide: 0.4, a: 0.05, d: 0.4, g: 0.1});
    grains(v, {n: 2, span: 0.3, f: 1500, q: 4, gd: 0.015, g: 0.1, jit: 0.2});
  }, 0.1);
  sfx("am_rush", v => {
    noise(v, {color: "white", a: 0.5, d: 0.7, g: 0.12, filt: [["bandpass", 1800 + v.rand() * 600, 0.5, 2600]]});
  }, 0.2);
  sfx("am_hum", v => {
    for (const f of [60, 63.5]) tone(v, {f, a: 0.6, hold: 1.2, d: 1.2, g: 0.1, filt: ["lowpass", 200, 0.8]});
    noise(v, {color: "pink", a: 0.8, d: 1.6, g: 0.04, filt: [["bandpass", 240, 3]]});
  }, 0.5);
  sfx("am_drip", v => {
    const f = 1500 + v.rand() * 900;
    tone(v, {f, f1: f * 1.5, glide: 0.04, d: 0.1, g: 0.14});
    modal(v, {f: 600, ratios: [1, 2.1], at: 0.02, d: 0.12, g: 0.05});
  }, 0.5);
  sfx("am_boom", v => {
    tone(v, {f: 140, f1: 70, glide: 0.18, d: 0.3, g: 0.4});
    noise(v, {color: "brown", a: 0.002, d: 0.12, g: 0.25, filt: [["lowpass", 500, 0.7]]});
    modal(v, {f: 260, ratios: [1, 1.6, 2.3], d: 0.18, g: 0.12});
  }, 0.3);
}
