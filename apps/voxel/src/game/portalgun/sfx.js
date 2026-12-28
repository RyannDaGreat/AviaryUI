/**
 * Sounds of the Portal Gun, all synthesized (no recordings): the two shots (the red one drops, the blue one rises), the portal opening
 * (a deep thump and a ringing, shimmering swell), the fizzle on a surface that takes no portal, the hum of an open portal, passing
 * through (walking in, coming out), and closing. Registered by sfx/index.js; played with `game.sound("pgun_...")`.
 */

/**
 * Command. Adds the Portal Gun effects.
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, grains, modal, fm, cachedRun
 */
export function registerPortalGunSfx(sfx, {tone, noise, grains, modal, fm, cachedRun}) {
  /** One shot: a hard transient, an FM zap gliding from f to f1, a short body thump and a shimmer tail. */
  const shot = (v, f, f1, shimmer) => {
    noise(v, {a: 0.001, d: 0.05, g: 0.45, filt: [["highpass", 1800, 0.7]]});
    fm(v, {f, ratio: 1.5, index: 7, index1: 1, f1, glide: 0.16, d: 0.22, g: 0.3});
    tone(v, {f: 150, f1: 55, glide: 0.09, d: 0.16, g: 0.5});
    noise(v, {color: "pink", a: 0.005, d: 0.18, g: 0.22, filt: [["bandpass", 900, 1.2, 3000]]});
    grains(v, {n: 12, span: 0.25, at: 0.03, f: shimmer, q: 4, gd: 0.008, g: 0.08, jit: 0.4});
  };
  sfx("pgun_fire_a", v => shot(v, 1500, 320, 5200), 0.25);
  sfx("pgun_fire_b", v => shot(v, 560, 1900, 6400), 0.25);

  sfx("pgun_open", v => {
    tone(v, {f: 85, f1: 38, glide: 0.35, d: 0.6, g: 0.7});                              // the thump
    noise(v, {color: "pink", a: 0.01, d: 0.5, g: 0.3, filt: [["bandpass", 250, 0.9, 2200]]}); // air rushing into the opening
    for (const cents of [-10, 0, 12]) tone(v, {type: "sawtooth", f: 110, len: 0.7, a: 0.02, r: 0.5, g: 0.06, cents, filt: ["lowpass", 900, 1.2, 400]});
    modal(v, {f: 880, ratios: [1, 2.32, 4.1], at: 0.02, d: 0.9, g: 0.16});              // a ringing frame
    grains(v, {n: 26, span: 0.8, at: 0.05, f: 6200, q: 3, gd: 0.01, g: 0.07, jit: 0.4});
  }, 0.5);

  sfx("pgun_fizzle", v => {
    fm(v, {f: 900, ratio: 1.41, index: 9, f1: 160, glide: 0.3, d: 0.32, g: 0.18, crackle: 0.015});
    grains(v, {n: 22, span: 0.35, f: 4200, q: 2, gd: 0.006, g: 0.2, jit: 0.6});
    noise(v, {a: 0.002, d: 0.25, g: 0.15, filt: [["highpass", 3000, 0.7]]});
  }, 0.3);

  sfx("pgun_hum", cachedRun("pgun_hum", {seconds: 3.2, variants: 3, build: v => {
    for (const cents of [-8, 0, 9]) tone(v, {type: "sawtooth", f: 73, len: 3, a: 0.5, r: 0.5, g: 0.035, cents, filt: ["lowpass", 500, 1.2, 800]});
    tone(v, {f: 36.5, len: 3, a: 0.5, r: 0.5, g: 0.12});
    grains(v, {n: 14, span: 3, f: 5000, q: 4, gd: 0.012, g: 0.03, jit: 0.5});
  }}), 0.5);

  sfx("pgun_pass", v => {
    noise(v, {color: "pink", len: 0.6, a: 0.06, r: 0.45, g: 0.3, filt: [["bandpass", 400, 0.8, 3600]]});
    fm(v, {f: 220, ratio: 2, index: 4, index1: 0.5, f1: 900, glide: 0.35, d: 0.5, g: 0.12});
    tone(v, {f: 70, f1: 45, glide: 0.3, d: 0.35, g: 0.35});
  }, 0.5);

  // the portal closing: the opening collapses inward (a falling sweep over a hissing implosion), a dull thump and a last ring
  sfx("pgun_close", v => {
    v.pitch *= v.r(0.96, 1.04);
    tone(v, {f: 300, f1: 70, glide: 0.25, d: 0.3, g: 0.2});
    noise(v, {color: "pink", len: 0.3, a: 0.01, r: 0.2, g: 0.14, filt: [["bandpass", 2500, 0.9, 300]]});
    fm(v, {f: 1400, ratio: 1.5, index: 5, index1: 0.5, f1: 200, glide: 0.25, d: 0.3, g: 0.1});
    tone(v, {at: 0.2, f: 110, f1: 40, glide: 0.15, d: 0.3, g: 0.45});
    modal(v, {f: 440, ratios: [1, 2.32], at: 0.22, d: 0.2, g: 0.12});
    grains(v, {n: 14, span: 0.3, f: 5200, q: 3, gd: 0.008, g: 0.06, jit: 0.4});
  }, 0.4);

  // walking in: the air is pulled into the opening (a rising hiss and a falling swoop), then a soft low swallow
  sfx("pgun_enter", v => {
    v.pitch *= v.r(0.97, 1.03);
    noise(v, {color: "pink", a: 0.22, d: 0.2, g: 0.34, filt: [["bandpass", 300, 0.9, 3400]]});
    fm(v, {f: 1100, ratio: 1.5, index: 5, index1: 0.6, f1: 150, glide: 0.32, d: 0.4, g: 0.14});
    tone(v, {f: 360, f1: 60, glide: 0.3, d: 0.4, g: 0.2});
    tone(v, {at: 0.26, f: 90, f1: 36, glide: 0.2, d: 0.4, g: 0.6});
    grains(v, {n: 22, span: 0.3, f: 3200, q: 2, gd: 0.01, g: 0.08, jit: 0.5});
  }, 0.4);

  // coming out: a pop of air, a rush outward, a ringing frame and a puff of sparkle
  sfx("pgun_exit", v => {
    v.pitch *= v.r(0.97, 1.03);
    tone(v, {f: 120, f1: 50, glide: 0.12, d: 0.35, g: 0.6});
    noise(v, {a: 0.002, d: 0.3, g: 0.3, filt: [["bandpass", 250, 0.9, 2800]]});
    fm(v, {f: 180, ratio: 2, index: 4, index1: 0.4, f1: 1500, glide: 0.25, d: 0.4, g: 0.13});
    modal(v, {f: 880, ratios: [1, 2.32, 4.1], at: 0.04, d: 0.6, g: 0.14});
    grains(v, {n: 24, span: 0.45, at: 0.03, f: 6000, q: 3, gd: 0.01, g: 0.07, jit: 0.4});
  }, 0.45);
}
