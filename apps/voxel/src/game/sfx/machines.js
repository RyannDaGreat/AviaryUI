/**
 * Machine sounds: gears and cogs, belts and conveyors, steam (puffs, vents, valves), presses and pistons, saws, mills, ovens and hoppers.
 * One-shot effects; a working machine plays them on its own rhythm (a stroke each time it turns or finishes an item). Options: `size`
 * (1 = a small machine; bigger is lower and longer) and `intensity` (0..1, how hard it works).
 */
import {sizeScale} from "./vary.js";

/**
 * Command. Adds the machine effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, grains, modal, ratchet, cachedRun
 */
export function registerMachineSfx(sfx, {tone, noise, grains, modal, ratchet, cachedRun}) {
  /** Command. Applies `size` to the voice and returns the time scale. */
  const sized = v => { const s = sizeScale(v.o?.size ?? 1); v.pitch *= s.pitch * v.r(0.95, 1.05); return s.time; };

  sfx("gear_mesh", v => { // tick-tock of teeth: a pair of metal ticks, one softer, with a low whirr under them
    const T = sized(v);
    for (let i = 0; i < 4; i++) {
      const at = i * 0.11 * T * v.r(0.95, 1.05);
      modal(v, {at, f: v.r(700, 900) * (i % 2 ? 0.9 : 1), ratios: [1, 2.756, 5.404], d: 0.06 * T, g: i % 2 ? 0.16 : 0.24});
      noise(v, {at, a: 0.001, d: 0.012, g: 0.12, filt: [["bandpass", 2800, 1.5]]});
    }
    tone(v, {type: "sawtooth", f: 80, f1: 95, glide: 0.5 * T, len: 0.5 * T, a: 0.1, g: 0.05, filt: ["lowpass", 300, 1]});
  }, 0.2);
  sfx("cog_click", v => { sized(v); modal(v, {f: v.r(900, 1300), ratios: [1, 2.756], d: 0.05, g: 0.22}); noise(v, {a: 0.001, d: 0.01, g: 0.12, filt: [["highpass", 3500, 0.7]]}); }, 0.15);
  sfx("belt_slide", v => { const T = sized(v); noise(v, {color: "pink", len: 0.5 * T, a: 0.12, r: 0.2, g: 0.1, filt: [["bandpass", 700, 1, 600]]}); grains(v, {n: 10, span: 0.45 * T, f: 2200, q: 0.8, type: "lowpass", gd: 0.03, g: 0.12, color: "pink"}); }, 0.1);
  sfx("conveyor_clack", v => { sized(v); for (let i = 0; i < 3; i++) { modal(v, {at: i * 0.09, f: v.r(380, 460), ratios: [1, 2.5, 4.1], d: 0.05, g: 0.2}); noise(v, {at: i * 0.09, a: 0.001, d: 0.015, g: 0.14, filt: [["bandpass", 2200, 1.2]]}); } }, 0.15);
  sfx("steam_puff", v => { // white noise high-passed with a falling glide, a soft thump at the start; size changes length and pitch
    const T = sized(v);
    noise(v, {a: 0.02, d: 0.45 * T, g: 0.3, filt: [["highpass", 1800, 0.6], ["bandpass", 4500 * v.r(0.9, 1.1), 0.6, 2200]]});
    tone(v, {f: 110, f1: 70, glide: 0.2, d: 0.18 * T, g: 0.2, filt: ["lowpass", 300, 1]});
    noise(v, {color: "pink", a: 0.05, d: 0.3 * T, g: 0.1, filt: [["bandpass", 900, 0.8, 400]]});
  }, 0.3);
  sfx("steam_vent", cachedRun("steam_vent", {seconds: 2.4, variants: 3, build: v => {
    noise(v, {len: 2, a: 0.15, r: 1.2, g: 0.28, filt: [["highpass", 2000, 0.5], ["bandpass", 5200, 0.5, 2800]]});
    noise(v, {color: "pink", len: 2, a: 0.2, r: 1.2, g: 0.1, filt: [["bandpass", 1200, 0.8, 500]]});
    tone(v, {f: 96, f1: 70, glide: 1.6, len: 2, a: 0.2, r: 1, g: 0.08});
  }}), 0.3);
  sfx("valve_turn", v => { sized(v); modal(v, {f: v.r(240, 320), ratios: [1, 2.756, 5.404], d: 0.2, g: 0.25}); grains(v, {n: 6, span: 0.25, f: 1500, q: 4, gd: 0.01, g: 0.15}); noise(v, {at: 0.22, a: 0.005, d: 0.15, g: 0.12, filt: [["highpass", 3000, 0.6]]}); }, 0.25);
  sfx("press_stomp", v => { // a slow low whoosh, then a thud with a metal ring and a sigh of steam
    const T = sized(v);
    noise(v, {color: "pink", len: 0.3 * T, a: 0.2 * T, g: 0.12, filt: [["bandpass", 300, 1, 120]]});
    tone(v, {f: 62, f1: 28, glide: 0.2, at: 0.3 * T, d: 0.5 * T, g: 0.7});
    noise(v, {color: "brown", at: 0.3 * T, a: 0.004, d: 0.3 * T, g: 0.4, filt: [["lowpass", 450, 0.7]]});
    modal(v, {f: 170, ratios: [1, 2.756, 5.404, 8.933], d: 0.6 * T, g: 0.3, at: 0.3 * T});
    noise(v, {at: 0.34 * T, a: 0.02, d: 0.4 * T, g: 0.12, filt: [["highpass", 2500, 0.6]]});
  }, 0.3);
  sfx("piston_thud", v => { const T = sized(v); tone(v, {f: 90, f1: 45, glide: 0.1, d: 0.2 * T, g: 0.5}); modal(v, {f: 260, ratios: [1, 2.756, 5.404], d: 0.15 * T, g: 0.2}); noise(v, {a: 0.002, d: 0.04, g: 0.2, filt: [["bandpass", 1800, 1]]}); }, 0.2);
  sfx("saw_cut", v => { // a buzzing blade: saw tone with a wobble, bright grain bed, sawdust hiss
    const T = sized(v);
    tone(v, {type: "sawtooth", f: v.r(210, 250), f1: v.r(170, 210), glide: 0.7 * T, len: 0.7 * T, a: 0.05, g: 0.1, vib: [9, 10], filt: ["bandpass", 1600, 1.5]});
    grains(v, {n: 24, span: 0.65 * T, f: 3200, q: 1.5, gd: 0.01, g: 0.2, jit: 0.3});
    noise(v, {len: 0.65 * T, a: 0.05, r: 0.2, g: 0.08, filt: [["highpass", 3500, 0.7]]});
  }, 0.1);
  sfx("millstone_grind", v => {
    const T = sized(v);
    noise(v, {color: "brown", len: 1 * T, a: 0.15, r: 0.3, g: 0.4, filt: [["lowpass", 320, 0.7]]});
    grains(v, {n: 24, span: 0.95 * T, f: 1300, q: 1.2, gd: 0.04, g: 0.2, color: "pink", jit: 0.3});
    tone(v, {type: "sawtooth", f: 55, f1: 62, glide: 1, len: 1 * T, a: 0.15, g: 0.06, filt: ["lowpass", 200, 1]});
  }, 0.2);
  sfx("mixer_whir", v => { const T = sized(v); tone(v, {type: "triangle", f: 160, f1: 230, glide: 0.5 * T, len: 0.7 * T, a: 0.1, g: 0.12, vib: [6, 9]}); noise(v, {color: "pink", len: 0.7 * T, a: 0.1, r: 0.2, g: 0.1, filt: [["bandpass", 800, 1, 1200]]}); grains(v, {n: 6, span: 0.6 * T, f: 900, q: 3, gd: 0.03, g: 0.1}); }, 0.15);
  sfx("oven_roar", v => { sized(v); noise(v, {color: "brown", len: 0.7, a: 0.06, r: 0.3, g: 0.45, filt: [["lowpass", 350, 0.7]]}); noise(v, {color: "pink", len: 0.7, a: 0.08, r: 0.3, g: 0.12, filt: [["bandpass", 600, 0.8, 1200]]}); grains(v, {n: 12, span: 0.6, f: 3800, q: 1.5, gd: 0.01, g: 0.14, jit: 0.4}); }, 0.15);
  sfx("hopper_clunk", v => { sized(v); modal(v, {f: v.r(200, 260), ratios: [1, 2.3, 3.8], d: 0.12, g: 0.35}); tone(v, {f: 120, f1: 60, glide: 0.06, d: 0.1, g: 0.35}); grains(v, {n: 5, span: 0.12, at: 0.03, f: 2200, q: 1.2, gd: 0.02, g: 0.15}); }, 0.15);
  sfx("rotor_spin_up", v => { tone(v, {type: "sawtooth", f: 50, f1: 160, glide: 1.1, len: 1.2, a: 0.3, r: 0.3, g: 0.07, filt: ["lowpass", 700, 1]}); tone(v, {f: 100, f1: 320, glide: 1.1, len: 1.2, a: 0.3, r: 0.3, g: 0.05}); noise(v, {color: "pink", len: 1.2, a: 0.4, r: 0.3, g: 0.1, filt: [["bandpass", 400, 1, 2000]]}); }, 0.25);
  sfx("machine_jam", v => { ratchet(v, {n: 6, first: 0.04, ratio: 1.35, f: 1400, q: 3, g: 0.3}); modal(v, {f: 180, ratios: [1, 2.756, 5.404], d: 0.3, g: 0.35, at: 0.3}); tone(v, {type: "sawtooth", f: 140, f1: 40, glide: 0.35, len: 0.4, a: 0.02, g: 0.1, filt: ["lowpass", 400, 1]}); }, 0.25);
}
