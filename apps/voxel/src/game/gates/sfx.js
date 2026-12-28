/**
 * Sounds of the ring gates, all synthesized: a chevron locking (three, each a little higher than the last), the horizon opening (a deep boom and a rushing
 * swell with a rising shimmer), the hum of an open gate, and the horizon closing. Registered by sfx/index.js; played with `game.sound("gate_...")`.
 */

/** Pitch (Hz) of the three chevron locks: rising, so the third one sounds like the last. */
const CHEVRON_PITCHES = [520, 620, 740];

/**
 * Command. Adds the gate effects.
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, grains, modal, fm, cachedRun
 */
export function registerGateSfx(sfx, {tone, noise, grains, modal, fm, cachedRun}) {
  CHEVRON_PITCHES.forEach((f, k) => sfx(`gate_chevron_${k + 1}`, v => {
    noise(v, {a: 0.001, d: 0.03, g: 0.4, filt: [["highpass", 2200, 0.7]]});            // the latch
    tone(v, {f: 70, f1: 48, glide: 0.1, d: 0.2, g: 0.45});                              // the ring's body
    modal(v, {f, ratios: [1, 2.76, 5.4], at: 0.005, d: 0.5, g: 0.2});                   // a struck plate
  }, 0.4));

  sfx("gate_open", v => {
    tone(v, {f: 62, f1: 28, glide: 0.5, d: 1.1, g: 0.8});                               // the boom
    noise(v, {color: "pink", a: 0.25, d: 1.4, g: 0.32, filt: [["bandpass", 500, 0.7, 2600]]}); // water rushing out of the horizon
    fm(v, {f: 260, ratio: 2, index: 3, index1: 0.4, f1: 1500, glide: 0.9, d: 1.2, g: 0.14}); // the shimmer climbing
    modal(v, {f: 660, ratios: [1, 1.5, 2.32, 4.1], at: 0.12, d: 1.4, g: 0.14});         // the ring answering
    grains(v, {n: 40, span: 1.2, at: 0.1, f: 5800, q: 3, gd: 0.01, g: 0.07, jit: 0.5});
  }, 0.6);

  sfx("gate_hum", cachedRun("gate_hum", {seconds: 3.6, variants: 3, build: v => {
    for (const cents of [-9, 0, 11]) tone(v, {type: "sawtooth", f: 55, len: 3.4, a: 0.6, r: 0.6, g: 0.03, cents, filt: ["lowpass", 420, 1.1, 600]});
    tone(v, {f: 27.5, len: 3.4, a: 0.6, r: 0.6, g: 0.12});
    noise(v, {color: "pink", len: 3.4, a: 0.8, r: 0.8, g: 0.05, filt: [["bandpass", 700, 1.4, 900]]});
    grains(v, {n: 18, span: 3.4, f: 4200, q: 4, gd: 0.014, g: 0.03, jit: 0.5});
  }}), 0.6);

  sfx("gate_close", v => {
    tone(v, {f: 180, f1: 34, glide: 0.6, d: 0.7, g: 0.5});
    noise(v, {color: "pink", len: 0.7, a: 0.02, r: 0.5, g: 0.22, filt: [["bandpass", 1800, 0.9, 400]]});
    modal(v, {f: 330, ratios: [1, 2.32], at: 0.3, d: 0.35, g: 0.1});
  }, 0.5);

  sfx("gate_refuse", v => {
    tone(v, {f: 150, f1: 110, glide: 0.2, d: 0.25, g: 0.3});
    noise(v, {a: 0.002, d: 0.08, g: 0.2, filt: [["highpass", 1500, 0.7]]});
  }, 0.3);
}
