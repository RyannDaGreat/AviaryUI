/**
 * Sounds of the liminal places, with the voices of audio.js (`tone`, `noise`, `modal`). Registered once from sfx/index.js.
 * The slip into the Yellow Rooms (a tearing, pitch-falling glitch), the stutter of the tubes, the far sounds with nothing to see (a heavy
 * thump, a door, a chair dragged), the phone (an old two-tone bell ring and the receiver lifted), drips, and the clunk of the mall's light
 * banks waking.
 */

/**
 * Command. Adds the liminal effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {{tone: Function, noise: Function, modal: Function}} P - voices
 */
export function registerLiminalSfx(sfx, {tone, noise, modal, vox}) {
  sfx("lim_noclip", v => {
    noise(v, {color: "white", a: 0.01, d: 0.5, g: 0.3, filt: [["bandpass", 3000, 0.8, 300]]});
    tone(v, {type: "square", f: 880, f1: 55, glide: 0.45, a: 0.005, d: 0.5, g: 0.08, filt: ["lowpass", 2400, 1]});
    tone(v, {type: "sawtooth", f: 61, f1: 40, glide: 0.6, at: 0.15, a: 0.05, d: 0.8, g: 0.12, filt: ["lowpass", 300, 1]});
  }, 0.5);
  sfx("lim_flicker", v => {
    for (const at of [0, 0.07, 0.16, 0.21]) { noise(v, {color: "white", at, a: 0.001, d: 0.03, g: 0.12, filt: [["bandpass", 2600, 2]]}); tone(v, {type: "sawtooth", f: 120, at, a: 0.002, d: 0.05, g: 0.05, filt: ["lowpass", 900, 1]}); }
    modal(v, {f: 1800, ratios: [1, 2.4], at: 0.3, d: 0.05, g: 0.06});
  }, 0.2);
  sfx("lim_thump", v => {
    tone(v, {f: 62, f1: 38, glide: 0.25, a: 0.005, d: 0.6, g: 0.5});
    noise(v, {color: "brown", a: 0.005, d: 0.4, g: 0.35, filt: [["lowpass", 260, 0.7]]});
  }, 0.7);
  sfx("lim_slam", v => {
    modal(v, {f: 110, ratios: [1, 2.3, 3.7], d: 0.35, g: 0.5});
    noise(v, {a: 0.001, d: 0.12, g: 0.4, filt: [["lowpass", 1400, 0.8]]});
    modal(v, {f: 1300, ratios: [1, 2.1], at: 0.06, d: 0.08, g: 0.1}); // the latch
  }, 0.8);
  sfx("lim_scrape", v => {
    noise(v, {color: "pink", a: 0.15, d: 0.9, g: 0.25, filt: [["bandpass", 700, 3, 1100]]});
    tone(v, {type: "sawtooth", f: 210, f1: 170, glide: 0.9, a: 0.1, d: 0.9, g: 0.05, filt: ["bandpass", 900, 6], vib: [14, 6]});
  }, 0.6);
  sfx("lim_ring", v => {
    for (const at of [0, 0.42]) for (let k = 0; k < 10; k++) {
      modal(v, {f: k % 2 ? 1120 : 1400, ratios: [1, 2.76], at: at + k * 0.035, d: 0.05, g: 0.12});
    }
  }, 0.3);
  sfx("lim_pickup", v => {
    modal(v, {f: 300, ratios: [1, 2.2], d: 0.1, g: 0.3});
    noise(v, {a: 0.001, d: 0.05, g: 0.2, filt: [["bandpass", 1800, 1]]});
    tone(v, {f: 350, at: 0.25, a: 0.02, d: 1.2, g: 0.06}); tone(v, {f: 440, at: 0.25, a: 0.02, d: 1.2, g: 0.06}); // a dial tone, faint
  }, 0.2);
  sfx("lim_drip", v => {
    tone(v, {f: 1400, f1: 2600, glide: 0.03, a: 0.001, d: 0.06, g: 0.18});
    tone(v, {f: 900, f1: 1300, glide: 0.04, at: 0.09, a: 0.001, d: 0.05, g: 0.06});
  }, 0.5);
  sfx("lim_standee", v => { // a bright recorded greeting, syllables too even, through a small speaker
    for (const [i, [a, b]] of [["e", "o"], ["a", "e"], ["o", "i"], ["e", "a"], ["i", "o"]].entries()) vox(v, {f0: [220 + (i % 2) * 30, 240], wave: "pulse", from: a, to: b, len: 0.12, at: i * 0.15, g: 0.22, q: 7, a: 0.01});
    noise(v, {color: "white", a: 0.01, d: 0.8, g: 0.02, filt: [["bandpass", 3000, 1]]});
  }, 0.3);
  sfx("lim_cue", v => { // the cue at a way between levels: a low soft tone that swells and fades, two notes a little out of tune so it beats
    for (const f of [110, 111.3]) tone(v, {type: "sine", f, a: 1.2, d: 2.6, g: 0.07, filt: ["lowpass", 500, 1]});
    tone(v, {type: "sine", f: 165, at: 0.4, a: 1.2, d: 2.2, g: 0.03, filt: ["lowpass", 500, 1]});
  }, 0.8);
  sfx("lim_wake", v => {
    modal(v, {f: 90, ratios: [1, 2.1, 3.3], d: 0.4, g: 0.45});
    noise(v, {a: 0.001, d: 0.08, g: 0.3, filt: [["bandpass", 1200, 1]]});
    tone(v, {type: "sawtooth", f: 120, at: 0.05, a: 0.1, d: 1.4, g: 0.05, filt: ["lowpass", 700, 1]});
  }, 0.6);
}
