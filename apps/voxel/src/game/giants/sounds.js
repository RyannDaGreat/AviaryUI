/**
 * Sounds of the Land of Giants, built from the voices of audio.js (`tone`, `noise`, `grains`, `modal`). Giant ids start with `giant_`, the goose's
 * with `goose_`. Low voices sit under 150 Hz with a noise body over them, so small speakers still carry the thud.
 */

/** The harp's phrases (original; each runs over a pentatonic scale in D): the note frequencies in Hz, and the seconds between notes, a note's length and its loudness. */
export const HARP_PHRASES = {
  harp_a: [440, 587.33, 739.99, 880, 739.99, 587.33],
  harp_b: [493.88, 659.25, 880, 987.77, 880, 739.99, 659.25],
  harp_c: [587.33, 739.99, 987.77, 1174.66, 987.77, 880, 739.99, 587.33],
};
export const HARP_SOUNDS = Object.keys(HARP_PHRASES);
const HARP_NOTE = {gap: 0.2, length: 1.6, gain: 0.28, octave: 0.07, glint: 0.04};

/** The names this file registers (the creature test checks that every sound a creature names is in this list). */
export const GIANT_SOUNDS = ["giant_step", "giant_snore", "giant_hum", "giant_yawn", "giant_grunt", "giant_cheer", "goose_honk", "goose_egg", ...HARP_SOUNDS];

/**
 * Command. Adds the giants' and the golden goose's sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerGiantSfx(sfx, {tone, noise, grains, modal}) {
  // a footfall: a huge soft thud, a sine and a saw gliding down together, and brown noise under a low pass
  sfx("giant_step", v => {
    tone(v, {f: 60, f1: 30, glide: 0.35, a: 0.005, d: 0.55, g: 0.6, type: "sine"});
    tone(v, {f: 60, f1: 30, glide: 0.35, a: 0.005, d: 0.4, g: 0.2, type: "sawtooth", filt: ["lowpass", 120, 1]});
    noise(v, {color: "brown", a: 0.005, d: 0.45, g: 0.5, filt: [["lowpass", 220, 0.7]]});
  }, 0.3);
  // a snore: breath in with a rattle, a longer breath out, lower
  sfx("giant_snore", v => {
    tone(v, {f: 62, f1: 80, glide: 0.9, a: 0.5, d: 1.1, g: 0.3, type: "sawtooth", vib: [26, 8], filt: ["lowpass", 260, 1]});
    noise(v, {color: "pink", a: 0.5, d: 1.1, g: 0.14, filt: [["bandpass", 300, 1.2]]});
    tone(v, {f: 74, f1: 50, glide: 1.3, at: 1.5, a: 0.2, d: 1.6, g: 0.3, type: "sawtooth", vib: [22, 7], filt: ["lowpass", 220, 1]});
    noise(v, {color: "brown", at: 1.5, a: 0.2, d: 1.5, g: 0.18, filt: [["lowpass", 260, 0.8]]});
  }, 0.25);
  // a slow low hum, mostly air
  sfx("giant_hum", v => {
    tone(v, {f: 70, f1: 76, glide: 1.5, a: 0.6, d: 2.6, g: 0.3, type: "sine", vib: [3.5, 1.5]});
    tone(v, {f: 105, f1: 112, glide: 1.5, a: 0.7, d: 2.4, g: 0.1, type: "triangle", vib: [3.5, 2]});
    noise(v, {color: "pink", a: 0.6, d: 2.2, g: 0.05, filt: [["bandpass", 280, 1]]});
  }, 0.3);
  // a yawn: a rising breath that opens up, then sighs down
  sfx("giant_yawn", v => {
    tone(v, {f: 90, f1: 140, glide: 0.8, a: 0.5, d: 1, g: 0.25, type: "sawtooth", filt: ["lowpass", 700, 1]});
    tone(v, {f: 140, f1: 70, glide: 1.1, at: 1, a: 0.1, d: 1.2, g: 0.28, type: "sawtooth", filt: ["lowpass", 600, 1]});
    noise(v, {color: "pink", a: 0.6, d: 1.8, g: 0.1, filt: [["bandpass", 500, 0.8]]});
  }, 0.25);
  // hurt and death: a low grunt
  sfx("giant_grunt", v => {
    tone(v, {f: 95, f1: 55, glide: 0.35, a: 0.02, d: 0.5, g: 0.5, type: "sawtooth", filt: ["lowpass", 500, 1]});
    noise(v, {color: "brown", a: 0.02, d: 0.35, g: 0.25, filt: [["lowpass", 350, 0.8]]});
  }, 0.2);
  // a cheer: "hoo, hoo, hah", three rising calls
  sfx("giant_cheer", v => [[0, 110], [0.35, 130], [0.7, 165]].forEach(([at, f], i) => {
    tone(v, {f, f1: f * 0.9, glide: 0.3, at, a: 0.03, d: i === 2 ? 0.7 : 0.3, g: 0.4, type: "sawtooth", vib: [8, 4], filt: ["lowpass", 650, 1.1]});
    noise(v, {color: "pink", at, a: 0.03, d: 0.25, g: 0.08, filt: [["bandpass", 500, 1]]});
  }), 0.3);
  // the harp: each note is a pluck (sine and a quiet octave) with a small glint on top
  for (const [name, notes] of Object.entries(HARP_PHRASES)) sfx(name, v => notes.forEach((f, i) => {
    const at = i * HARP_NOTE.gap;
    tone(v, {f, at, a: 0.004, d: HARP_NOTE.length, g: HARP_NOTE.gain, type: "sine"});
    tone(v, {f: f * 2, at, a: 0.004, d: HARP_NOTE.length * 0.5, g: HARP_NOTE.octave, type: "triangle"});
    modal(v, {f: f * 4, ratios: [1, 2.76], d: 0.5, g: HARP_NOTE.glint, at});
  }), 0.4);
  // goose: a bright two-note honk, the second a little higher
  sfx("goose_honk", v => {
    [[0, 700, 520], [0.17, 830, 600]].forEach(([at, f, f1]) => {
      tone(v, {f, f1, glide: 0.12, at, a: 0.01, d: 0.26, g: 0.3, type: "sawtooth", filt: ["bandpass", 1400, 2]});
      tone(v, {f: f * 1.5, f1: f1 * 1.5, glide: 0.12, at, a: 0.01, d: 0.2, g: 0.08, type: "square", filt: ["bandpass", 2200, 2]});
    });
  }, 0.15);
  // an egg: a soft plop, then a small bell glint
  sfx("goose_egg", v => {
    tone(v, {f: 260, f1: 110, glide: 0.12, d: 0.14, g: 0.35, type: "sine"});
    noise(v, {color: "pink", a: 0.004, d: 0.1, g: 0.12, filt: [["lowpass", 900, 0.7]]});
    modal(v, {f: 2093, ratios: [1, 2.76, 5.4], d: 0.9, g: 0.12, at: 0.1});
    modal(v, {f: 2637, ratios: [1, 2.76], d: 0.7, g: 0.08, at: 0.2});
  }, 0.35);
}
