/**
 * Sounds of the Tardis, made with the voices of audio.js (`tone`, `noise`, `modal`). All of them are original: nothing is sampled and no tune is quoted.
 * In the spirit of the 1963 sound (a radiophonic wheeze: a rising and falling groan with a rough, breathing edge) they are built from saw voices that glide up and down with a slow vibrato,
 * a bed of filtered noise that swells like a breath, and a low thud at the end. Registered once from sfx/index.js.
 */

/** Seconds of one rising and falling breath of the take-off wheeze, and how many there are. */
const BREATH = 1.5, BREATHS = 5;

/**
 * Command. Adds the Tardis effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {{tone: Function, noise: Function, modal: Function}} P - voices
 */
export function registerTardisSfx(sfx, {tone, noise, modal}) {
  /** The wheeze: each breath a saw voice that climbs and falls, and a swell of noise; the breaths get slower and the voice drops until it fades. */
  sfx("tardis_takeoff", v => {
    for (let i = 0; i < BREATHS; i++) {
      const at = i * BREATH * 0.9, base = 70 + 14 * (BREATHS - i), top = base * 3.2;
      tone(v, {type: "sawtooth", f: base, f1: top, glide: BREATH * 0.55, at, a: 0.25, d: BREATH, g: 0.16, vib: [5 + i, 9], filt: ["lowpass", 900, 3]});
      tone(v, {type: "sawtooth", f: base * 1.51, f1: top * 1.49, glide: BREATH * 0.55, at, a: 0.3, d: BREATH, g: 0.07, vib: [7, 14], filt: ["bandpass", 700, 4]});
      noise(v, {color: "pink", at, a: BREATH * 0.5, d: BREATH * 0.6, g: 0.22, filt: [["bandpass", 500 + i * 60, 2, 1800]]});
    }
    tone(v, {type: "sine", f: 48, f1: 30, glide: 6, a: 0.2, d: 7, g: 0.3});
  }, 0.6);
  /** The landing: the same breaths, climbing and settling, with a heavy thud and a low ring at the end. */
  sfx("tardis_land", v => {
    for (let i = 0; i < BREATHS - 1; i++) {
      const at = i * BREATH * 0.8, base = 60 + 16 * i, top = base * 3;
      tone(v, {type: "sawtooth", f: top, f1: base, glide: BREATH * 0.7, at, a: 0.2, d: BREATH, g: 0.15, vib: [6, 10], filt: ["lowpass", 1000, 3]});
      noise(v, {color: "pink", at, a: BREATH * 0.4, d: BREATH * 0.6, g: 0.2, filt: [["bandpass", 700, 2, 300]]});
    }
    const end = (BREATHS - 1) * BREATH * 0.8;
    tone(v, {f: 70, f1: 36, glide: 0.4, at: end, a: 0.004, d: 1.2, g: 0.5});
    noise(v, {color: "brown", at: end, a: 0.004, d: 0.5, g: 0.4, filt: [["lowpass", 260, 0.7]]});
    modal(v, {f: 140, ratios: [1, 2.3, 3.9], at: end, d: 1.4, g: 0.2});
  }, 0.7);
  /** The hum of the ship: two low voices a little apart, so they beat slowly, and a soft rush. */
  sfx("tardis_hum", v => {
    tone(v, {type: "sine", f: 55, a: 1, d: 5, g: 0.14});
    tone(v, {type: "sine", f: 57.3, a: 1, d: 5, g: 0.14});
    tone(v, {type: "triangle", f: 110, a: 1.5, d: 4.5, g: 0.04, vib: [0.3, 1.5], filt: ["lowpass", 400, 1]});
    noise(v, {color: "brown", a: 1.5, d: 4, g: 0.05, filt: [["lowpass", 300, 0.7]]});
  }, 0.4);
  /** The time rotor rising: a slow whoosh with a rising whine. */
  sfx("tardis_rotor", v => {
    tone(v, {type: "triangle", f: 150, f1: 360, glide: 1.6, a: 0.2, d: 2, g: 0.07, vib: [4, 6]});
    noise(v, {color: "pink", a: 0.6, d: 1.6, g: 0.1, filt: [["bandpass", 900, 2, 2200]]});
  }, 0.5);
  /** A heavy lever thrown: a clunk, a ring of metal and a rising hum. */
  sfx("tardis_lever", v => {
    modal(v, {f: 160, ratios: [1, 2.4, 4.1], d: 0.4, g: 0.4});
    noise(v, {a: 0.001, d: 0.06, g: 0.4, filt: [["bandpass", 1500, 1]]});
    tone(v, {type: "sawtooth", f: 90, f1: 200, glide: 0.5, at: 0.1, a: 0.05, d: 0.6, g: 0.07, filt: ["lowpass", 700, 1]});
  }, 0.4);
  /** A toggle or a button: a short click and a small tick. */
  sfx("tardis_switch", v => {
    noise(v, {a: 0.001, d: 0.03, g: 0.3, filt: [["bandpass", 2400, 2]]});
    modal(v, {f: 900, ratios: [1, 2.7], at: 0.02, d: 0.06, g: 0.12});
  }, 0.15);
  /** The doors: a latch, a soft swing, and a bump. */
  sfx("tardis_door", v => {
    modal(v, {f: 700, ratios: [1, 2.3], d: 0.1, g: 0.2});
    noise(v, {color: "pink", at: 0.08, a: 0.1, d: 0.5, g: 0.12, filt: [["bandpass", 500, 1.5, 300]]});
    tone(v, {f: 90, f1: 60, glide: 0.2, at: 0.5, a: 0.005, d: 0.3, g: 0.3});
  }, 0.4);
  /** A door opening on dry hinges: the latch lifts, a slow groan climbs and a squeak rides on it. */
  sfx("tardis_creak", v => {
    modal(v, {f: 700, ratios: [1, 2.3], d: 0.08, g: 0.15});
    tone(v, {type: "sawtooth", f: 140, f1: 270, glide: 0.55, at: 0.08, a: 0.05, d: 0.7, g: 0.07, vib: [9, 10], filt: ["bandpass", 600, 6]});
    tone(v, {type: "triangle", f: 900, f1: 1500, glide: 0.35, at: 0.2, a: 0.03, d: 0.4, g: 0.03, vib: [11, 30]});
    noise(v, {color: "pink", at: 0.1, a: 0.2, d: 0.5, g: 0.04, filt: [["bandpass", 400, 2, 200]]});
  }, 0.4);
  /** The scanner: a small rising chirp pair, like a cheap oscilloscope. */
  sfx("tardis_scanner", v => {
    tone(v, {f: 600, f1: 1400, glide: 0.18, a: 0.01, d: 0.25, g: 0.1});
    tone(v, {f: 900, f1: 500, glide: 0.2, at: 0.22, a: 0.01, d: 0.25, g: 0.08});
    noise(v, {color: "white", a: 0.05, d: 0.4, g: 0.04, filt: [["bandpass", 3000, 2]]});
  }, 0.3);
  /** A refusal: a low two-tone buzz. */
  sfx("tardis_refuse", v => {
    tone(v, {type: "square", f: 130, a: 0.005, d: 0.18, g: 0.12, filt: ["lowpass", 700, 1]});
    tone(v, {type: "square", f: 98, at: 0.2, a: 0.005, d: 0.25, g: 0.12, filt: ["lowpass", 700, 1]});
  }, 0.2);
}
