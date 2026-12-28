/**
 * Door, gate, lid and lock sounds, one family per construction: wood (a creak made of stick-slip friction, then a thud), iron (squeal,
 * clang, latch), sliding glass (air hiss over a servo whirr), stone (grinding), portcullis (a ratchet that slows over chain rattle),
 * trapdoors, chests, shutters, paper screens, locks and knocking. `doors/sounds.js` maps each door profile to these.
 */

/**
 * Command. Adds the door effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, grains, modal, ratchet
 */
export function registerDoorSfx(sfx, {tone, noise, grains, modal, ratchet}) {
  /** Command. Friction creak: a saw whose pitch drifts and jitters (stick-slip) through a narrow band, `len` seconds long. */
  const creak = (v, {at = 0, len, f = 110, f1 = 170, band = 520, g = 0.07}) => {
    tone(v, {at, type: "sawtooth", f, f1, glide: len, len, a: len * 0.25, r: len * 0.3, g, vib: [v.r(18, 30), f * 0.12], filt: ["bandpass", band, 6, band * 1.5]});
    noise(v, {at, color: "pink", len, a: len * 0.3, r: len * 0.3, g: g * 1.2, filt: [["bandpass", band * 0.9, 8, band * 1.4]]});
    grains(v, {at, n: Math.round(len * 14), span: len, f: band * 3, q: 6, gd: 0.01, g: g * 1.4, jit: 0.3});
  };
  /** Command. A latch: a small wooden or metal click. */
  const latch = (v, at, metal = false) => {
    if (metal) modal(v, {at, f: v.r(1800, 2400), ratios: [1, 2.756, 5.404], d: 0.07, g: 0.25});
    else modal(v, {at, f: v.r(700, 950), ratios: [1, 2.35, 3.9], d: 0.04, g: 0.25});
    noise(v, {at, a: 0.001, d: 0.012, g: 0.18, filt: [["bandpass", 2400, 1.5]]});
  };
  /** Command. A wooden thud of a door meeting its frame. */
  const thud = (v, at, f, g) => {
    modal(v, {at, f, ratios: [1, 2.35, 3.9, 5.8], d: 0.16, g: g * 0.7, tilt: 0.5});
    tone(v, {at, f: f * 0.6, f1: f * 0.3, glide: 0.08, d: 0.1, g});
    noise(v, {at, color: "brown", a: 0.003, d: 0.08, g: g * 0.5, filt: [["lowpass", 500, 0.7]]});
  };

  const woodOpen = v => { v.pitch *= v.r(0.93, 1.07); latch(v, 0); creak(v, {at: 0.05, len: v.r(0.3, 0.6), f: v.r(100, 130), f1: v.r(150, 200)}); };
  sfx("door_wood_open", woodOpen, 0.15);
  sfx("door_open", woodOpen, 0.15); // the generic names other code already calls
  const woodClose = v => { v.pitch *= v.r(0.93, 1.07); thud(v, 0.01, v.r(150, 190), 0.5); latch(v, 0.04); };
  sfx("door_wood_close", woodClose, 0.15);
  sfx("door_close", woodClose, 0.15);
  sfx("door_wood_heavy_open", v => { v.pitch *= 0.7; latch(v, 0, true); creak(v, {at: 0.08, len: v.r(0.6, 0.9), f: 70, f1: 100, band: 330, g: 0.09}); }, 0.25);
  sfx("door_wood_heavy_close", v => { v.pitch *= 0.7; thud(v, 0.05, 130, 0.7); noise(v, {color: "brown", at: 0.05, a: 0.01, d: 0.4, g: 0.3, filt: [["lowpass", 250, 0.7]]}); }, 0.25);
  sfx("door_iron_open", v => {
    latch(v, 0, true);
    tone(v, {at: 0.04, type: "sawtooth", f: v.r(900, 1100), f1: v.r(1300, 1600), glide: 0.4, len: 0.45, a: 0.1, g: 0.035, vib: [v.r(22, 36), 40], filt: ["bandpass", 1500, 8, 2200]}); // hinge squeal
    modal(v, {f: v.r(240, 300), ratios: [1, 2.756, 5.404, 8.933], d: 0.4, g: 0.2, at: 0.02});
  }, 0.3);
  sfx("door_iron_close", v => {
    noise(v, {a: 0.001, d: 0.02, g: 0.3, filt: [["bandpass", 2500, 1]]});
    modal(v, {f: v.r(170, 230), ratios: [1, 2.756, 5.404, 8.933], d: 0.7, g: 0.45});
    tone(v, {f: 100, f1: 50, glide: 0.1, d: 0.15, g: 0.45});
    latch(v, 0.1, true);
  }, 0.35);
  sfx("door_glass_slide", v => { // a quiet motor, air, a soft stop
    const len = v.r(0.55, 0.75);
    noise(v, {len, a: len * 0.4, r: len * 0.4, g: 0.12, filt: [["highpass", 2200, 0.6], ["bandpass", 5000, 0.6, 3000]]});
    tone(v, {type: "sawtooth", f: 90, f1: 150, glide: len * 0.5, len, a: len * 0.3, r: len * 0.3, g: 0.04, filt: ["lowpass", 500, 1]});
    modal(v, {f: 2600, ratios: [1, 2.32], d: 0.05, g: 0.12, at: len});
  }, 0.15);
  sfx("door_stone_slide", v => {
    const len = v.r(0.9, 1.3);
    noise(v, {color: "brown", len, a: 0.2, r: 0.3, g: 0.6, filt: [["lowpass", 260, 0.7]]});
    noise(v, {color: "pink", len, a: 0.2, r: 0.3, g: 0.14, filt: [["bandpass", 700, 2, 450]]});
    grains(v, {n: Math.round(len * 20), span: len, f: 1400, q: 1.5, gd: 0.04, g: 0.18, color: "pink"});
    thud(v, len, 90, 0.6);
  }, 0.4);
  sfx("portcullis_chain", v => { // a ratchet that slows as the weight comes up, over chain links
    const len = v.r(1.1, 1.5);
    ratchet(v, {n: 16, first: 0.05, ratio: 1.07, f: 1800, q: 2.5, g: 0.28});
    grains(v, {n: Math.round(len * 40), span: len, f: 4200, q: 5, gd: 0.01, g: 0.14, jit: 0.4});
    noise(v, {color: "brown", len, a: 0.2, r: 0.4, g: 0.35, filt: [["lowpass", 200, 0.7]]});
    modal(v, {f: v.r(500, 700), ratios: [1, 2.9, 5.2], d: 0.12, g: 0.1, at: 0.02});
  }, 0.3);
  sfx("portcullis_drop", v => {
    grains(v, {n: 26, span: 0.45, f: 4200, q: 5, gd: 0.01, g: 0.25, jit: 0.4, decel: false});
    noise(v, {color: "brown", len: 0.5, a: 0.05, g: 0.3, filt: [["lowpass", 250, 0.7]]});
    modal(v, {f: 150, ratios: [1, 2.756, 5.404, 8.933], d: 0.9, g: 0.5, at: 0.45});
    tone(v, {f: 80, f1: 35, glide: 0.2, at: 0.45, d: 0.4, g: 0.6});
    grains(v, {n: 10, span: 0.5, at: 0.5, f: 2400, q: 1.2, gd: 0.03, g: 0.18});
  }, 0.45);
  sfx("trapdoor_open", v => { latch(v, 0); thud(v, 0.1, v.r(180, 230), 0.4); creak(v, {at: 0.02, len: 0.18, f: 150, f1: 220, band: 650, g: 0.05}); }, 0.15);
  sfx("trapdoor_close", v => { thud(v, 0, v.r(190, 240), 0.6); latch(v, 0.03); }, 0.15);
  sfx("chest_open", v => { latch(v, 0); creak(v, {at: 0.05, len: v.r(0.3, 0.45), f: 130, f1: 190, band: 560, g: 0.06}); thud(v, 0.4, 200, 0.2); }, 0.2);
  sfx("chest_close", v => { thud(v, 0, v.r(160, 210), 0.55); latch(v, 0.03, true); }, 0.2);
  sfx("shutter_open", v => { latch(v, 0); noise(v, {color: "pink", len: 0.25, a: 0.06, g: 0.15, filt: [["bandpass", 500, 1, 1100]]}); thud(v, 0.22, 240, 0.3); }, 0.15);
  sfx("shutter_close", v => { noise(v, {color: "pink", len: 0.18, a: 0.04, g: 0.15, filt: [["bandpass", 1100, 1, 500]]}); thud(v, 0.17, 260, 0.45); latch(v, 0.2); }, 0.15);
  sfx("door_paper_slide", v => { // a shoji screen: paper rustle and a light wooden rail
    noise(v, {color: "pink", len: 0.45, a: 0.1, r: 0.2, g: 0.12, filt: [["bandpass", 3200, 0.6, 2200]]});
    grains(v, {n: 12, span: 0.4, f: 5000, q: 0.6, type: "highpass", gd: 0.012, g: 0.1});
    modal(v, {f: 1100, ratios: [1, 2.35], d: 0.04, g: 0.15, at: 0.45});
  }, 0.1);
  sfx("gate_latch", v => { latch(v, 0, true); latch(v, 0.09, true); tone(v, {f: 130, f1: 90, glide: 0.05, at: 0.09, d: 0.05, g: 0.2}); }, 0.2);
  sfx("lock_turn", v => { // a key: two clicks and a clunk
    latch(v, 0, true); latch(v, 0.12, true);
    modal(v, {f: v.r(330, 420), ratios: [1, 2.756, 5.404], d: 0.14, g: 0.3, at: 0.24});
    tone(v, {f: 120, f1: 70, glide: 0.05, at: 0.24, d: 0.08, g: 0.3});
  }, 0.2);
  sfx("lock_rattle", v => { for (let i = 0; i < 3; i++) latch(v, i * v.r(0.05, 0.09), true); }, 0.2);
  sfx("door_knock", v => { // three knocks on wood; the middle one is the softest
    const g = [0.5, 0.35, 0.5];
    for (let i = 0; i < 3; i++) { const at = i * v.r(0.17, 0.23); modal(v, {at, f: v.r(220, 280), ratios: [1, 2.35, 3.9], d: 0.09, g: g[i]}); tone(v, {at, f: 150, f1: 90, glide: 0.03, d: 0.05, g: 0.3 * g[i] / 0.5}); noise(v, {at, a: 0.001, d: 0.015, g: 0.2, filt: [["bandpass", 900, 2]]}); }
  }, 0.15);
}
