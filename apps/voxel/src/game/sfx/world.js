/**
 * Small sounds of places and objects: wind chimes (Karplus-Strong tubes on a pentatonic scale), bells, a music box, water (drops, trickles,
 * bubbles), foliage (rustle, branch creak), furniture (a bed, a chair, a cup, a crate), lava bubbles and signs. Meant for props and
 * scenery: call them with a position and the room does the rest.
 */
import {pentatonic, semis} from "./vary.js";

/** Root of the chime scale in Hz (A4) and the degrees a chime can fall on. */
const CHIME_ROOT = 440, CHIME_DEGREES = 10;

/**
 * Command. Adds the scenery effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, grains, modal, pluck, blips
 */
export function registerWorldSfx(sfx, {tone, noise, grains, modal, pluck, blips}) {
  sfx("wind_chime", v => { // three to five tubes struck in a loose random order, each a metal tube (free-bar ratios)
    const n = v.pick([3, 4, 5]);
    let at = 0;
    for (let i = 0; i < n; i++) {
      const f = CHIME_ROOT * 2 * semis(pentatonic(v.pick([...Array(CHIME_DEGREES).keys()])));
      modal(v, {at, f, ratios: [1, 2.756, 5.404], d: v.r(0.9, 1.6), g: 0.16, tilt: 0.55, cents: 5});
      at += v.r(0.12, 0.45);
    }
  }, 0.6);
  sfx("bell_toll", v => { const f = v.r(180, 240); modal(v, {f, ratios: [0.5, 1, 1.2, 1.5, 2, 2.5, 3.1], amps: [0.5, 1, 0.6, 0.4, 0.3, 0.2, 0.15], d: 3.2, tilt: 0.8, g: 0.45, cents: 3}); noise(v, {a: 0.001, d: 0.02, g: 0.12, filt: [["bandpass", 2000, 1]]}); }, 0.6);
  sfx("bell_small", v => { const f = v.r(900, 1300); modal(v, {f, ratios: [1, 2.4, 4.1, 6.3], d: 1.1, g: 0.3, cents: 4}); }, 0.45);
  sfx("music_box_note", v => { // a comb tooth: a plucked tine, bright and short
    const f = 784 * semis(pentatonic(v.pick([0, 1, 2, 3, 4, 5, 6])));
    pluck(v, {f, ring: 0.7, rho: 0.985, pos: 0.12, bright: 0.9, g: 0.35});
    modal(v, {f: f * 2, ratios: [1, 2.756], d: 0.1, g: 0.05});
  }, 0.35);
  sfx("water_drop", v => { const f = v.r(700, 1500); tone(v, {f, f1: f * 2, glide: 0.05, d: 0.12, g: 0.25}); noise(v, {a: 0.002, d: 0.03, g: 0.05, filt: [["bandpass", 2500, 1]]}); }, 0.5);
  sfx("water_trickle", v => { noise(v, {color: "pink", len: 1.2, a: 0.3, r: 0.4, g: 0.08, filt: [["bandpass", 1800, 1.5, 2400]]}); blips(v, {n: 12, f: 1100, span: 1.1, rise: 1.5, g: 0.06, spreadF: 0.6}); }, 0.4);
  sfx("bubble_pop", v => { const f = v.r(500, 1000); tone(v, {f, f1: f * 2.2, glide: 0.03, d: 0.06, g: 0.25}); noise(v, {a: 0.001, d: 0.01, g: 0.08, filt: [["highpass", 3000, 0.7]]}); }, 0.2);
  sfx("lava_bubble", v => { tone(v, {f: v.r(90, 150), f1: v.r(220, 320), glide: 0.1, d: 0.2, g: 0.4}); noise(v, {color: "brown", a: 0.01, d: 0.2, g: 0.2, filt: [["lowpass", 400, 0.7]]}); grains(v, {n: 6, span: 0.2, at: 0.08, f: 3800, q: 2, gd: 0.01, g: 0.12}); }, 0.15);
  sfx("leaf_rustle", v => { noise(v, {color: "pink", len: v.r(0.4, 0.8), a: 0.2, r: 0.3, g: 0.12, filt: [["bandpass", 4800, 0.7, 3200]]}); grains(v, {n: 14, span: 0.6, f: 6200, q: 0.5, type: "highpass", gd: 0.012, g: 0.12}); }, 0.15);
  sfx("branch_creak", v => { tone(v, {type: "sawtooth", f: 80, f1: v.r(110, 150), glide: 0.5, len: 0.55, a: 0.15, g: 0.05, vib: [v.r(16, 26), 10], filt: ["bandpass", 360, 6, 520]}); grains(v, {n: 6, span: 0.5, f: 1100, q: 5, gd: 0.01, g: 0.08}); }, 0.3);
  sfx("bed_creak", v => { tone(v, {type: "sawtooth", f: 120, f1: 90, glide: 0.25, len: 0.3, a: 0.05, g: 0.05, vib: [14, 12], filt: ["bandpass", 520, 5]}); noise(v, {color: "pink", a: 0.05, d: 0.25, g: 0.14, filt: [["lowpass", 700, 0.7]]}); tone(v, {f: 80, f1: 50, glide: 0.1, at: 0.25, d: 0.12, g: 0.2}); }, 0.15);
  sfx("chair_scrape", v => { noise(v, {len: 0.3, a: 0.05, r: 0.1, g: 0.14, filt: [["bandpass", 900, 3, 1500]]}); grains(v, {n: 10, span: 0.28, f: 1600, q: 3, gd: 0.02, g: 0.12}); modal(v, {at: 0.3, f: 210, ratios: [1, 2.35, 3.9], d: 0.08, g: 0.2}); }, 0.15);
  sfx("cup_set_down", v => { modal(v, {f: v.r(1500, 2100), ratios: [1, 2.32, 3.89], d: 0.12, g: 0.22}); noise(v, {a: 0.001, d: 0.015, g: 0.12, filt: [["bandpass", 2500, 1]]}); tone(v, {f: 180, f1: 110, glide: 0.03, d: 0.04, g: 0.15}); }, 0.2);
  sfx("crate_thump", v => { modal(v, {f: v.r(170, 230), ratios: [1, 2.35, 3.9, 5.8], d: 0.2, g: 0.4}); tone(v, {f: 110, f1: 60, glide: 0.06, d: 0.12, g: 0.4}); grains(v, {n: 4, span: 0.08, at: 0.02, f: 1100, q: 1.2, gd: 0.02, g: 0.12}); }, 0.2);
  sfx("sign_creak", v => { tone(v, {type: "sawtooth", f: 220, f1: 170, glide: 0.35, len: 0.4, a: 0.05, g: 0.04, vib: [22, 25], filt: ["bandpass", 800, 7, 1100]}); grains(v, {n: 5, span: 0.4, f: 2200, q: 6, gd: 0.008, g: 0.07}); }, 0.3);
  sfx("campfire_pop", v => { grains(v, {n: v.pick([1, 2, 3]), span: 0.12, f: v.r(2500, 4000), q: 1.5, gd: 0.02, g: 0.4, jit: 0.4}); tone(v, {f: 200, f1: 90, glide: 0.03, d: 0.04, g: 0.1}); }, 0.1);
}
