/**
 * Sounds of the Ages, defined with the same voices as audio.js (`tone`, `noise`, `modal`, `grains`). Registered from audio.js with one
 * call. Each Age has a sound of its own signature: steam hiss and iron clunks (Kettle), wood and sap (Greatbough), bell strikes (Noonwatch).
 */

/**
 * Command. Adds the Age sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerAgeSfx(sfx, {tone, noise, grains, modal}) {
  // linking. STAND-IN, synthesized here: it is NOT the recorded linking sound of the Myst games. The real sound could not be fetched (the open
  // source repository of Uru Live holds no audio, and its separate asset repository stores the sound files on a server that refuses scripted
  // downloads); see agents/reports/books293.md. Shape: air drawn in over four rising bands, a pitch that climbs and shimmers, a soft chord,
  // and a short pop when you arrive.
  sfx("link_whoosh", v => {
    for (const [i, f] of [320, 900, 2400, 5200].entries()) noise(v, {color: "pink", at: i * 0.22, a: 0.5, d: 0.9, g: 0.22 - i * 0.03, filt: [["bandpass", f, 0.9, f * 1.4]]});
    tone(v, {f: 110, f1: 880, glide: 1.5, a: 0.4, d: 1.3, g: 0.1, vib: [6, 8]});
    tone(v, {f: 113, f1: 893, glide: 1.5, a: 0.4, d: 1.3, g: 0.07});
    grains(v, {n: 36, span: 1.5, at: 0.2, f: 4200, q: 3, gd: 0.014, g: 0.06, jit: 0.5});
    for (const [i, f] of [392, 523.25, 659.25, 784].entries()) tone(v, {f, at: 1.3 + i * 0.06, a: 0.06, d: 1.1, g: 0.07});
    modal(v, {f: 1568, ratios: [1, 2.76, 5.4], at: 1.45, d: 0.8, g: 0.1});
    noise(v, {at: 1.5, a: 0.003, d: 0.1, g: 0.2, filt: [["lowpass", 1400, 0.7]]});
  }, 0.6);
  sfx("page_turn", v => {
    noise(v, {color: "pink", a: 0.02, d: 0.14, g: 0.22, filt: [["highpass", 1400, 0.6], ["bandpass", 3000, 0.5]]});
    noise(v, {color: "white", at: 0.07, a: 0.01, d: 0.06, g: 0.08, filt: [["highpass", 5000, 0.7]]});
  }, 0.1);
  sfx("lever_clunk", v => {
    modal(v, {f: 140, ratios: [1, 2.1, 3.4], d: 0.22, g: 0.5});
    noise(v, {a: 0.001, d: 0.03, g: 0.35, filt: [["bandpass", 1800, 1, 900]]});
    modal(v, {f: 320, ratios: [1, 2.6], at: 0.12, d: 0.12, g: 0.25});
  }, 0.15);
  sfx("steam_hiss", v => {
    noise(v, {color: "white", a: 0.08, d: 1.1, g: 0.3, filt: [["highpass", 2200, 0.5], ["bandpass", 5200, 0.6, 2600]]});
    tone(v, {f: 96, f1: 80, glide: 0.8, a: 0.1, d: 0.9, g: 0.12});
  }, 0.4);
  sfx("gear_turn", v => {
    grains(v, {n: 14, span: 1.1, f: 900, q: 2.5, gd: 0.03, g: 0.25, jit: 0.3});
    tone(v, {type: "sawtooth", f: 70, f1: 90, glide: 1.0, a: 0.1, d: 1.1, g: 0.14, filt: ["lowpass", 260, 0.7]});
  }, 0.25);
  sfx("bridge_groan", v => {
    tone(v, {type: "sawtooth", f: 55, f1: 38, glide: 0.6, a: 0.05, d: 0.7, g: 0.2, filt: ["lowpass", 200, 1], vib: [7, 3]});
    modal(v, {f: 120, ratios: [1, 2.3, 3.9], at: 0.05, d: 0.3, g: 0.2});
  }, 0.3);
  sfx("rail_clack", v => {
    for (const at of [0, 0.1]) { modal(v, {f: 420, ratios: [1, 2.5, 4.1], at, d: 0.05, g: 0.3}); noise(v, {at, a: 0.001, d: 0.02, g: 0.2, filt: [["bandpass", 2500, 1.2]]}); }
  }, 0.1);
  sfx("crank_tick", v => {
    modal(v, {f: 900, ratios: [1, 2.9], d: 0.06, g: 0.3});
    noise(v, {a: 0.001, d: 0.01, g: 0.2, filt: [["highpass", 3500, 0.7]]});
  }, 0.1);
  sfx("sap_flow", v => {
    noise(v, {color: "pink", a: 0.2, d: 0.7, g: 0.16, filt: [["bandpass", 600, 1.5, 1300]]});
    tone(v, {type: "triangle", f: 262, f1: 392, glide: 0.5, a: 0.1, d: 0.6, g: 0.1});
  }, 0.4);
  sfx("notch_chime", v => {
    modal(v, {f: 988, ratios: [1, 2.76, 5.4], d: 1.1, g: 0.3});
    modal(v, {f: 1480, ratios: [1, 2.76], at: 0.12, d: 0.9, g: 0.16});
  }, 0.5);
  sfx("dial_open", v => {
    noise(v, {color: "brown", a: 0.1, d: 1.6, g: 0.3, filt: [["lowpass", 500, 0.8]]});
    for (const [i, f] of [196, 247, 294, 392].entries()) tone(v, {f, at: 0.6 + i * 0.08, a: 0.1, d: 1.6, g: 0.1});
  }, 0.6);
  sfx("vent_whoosh", v => {
    noise(v, {color: "white", a: 0.02, d: 0.5, g: 0.32, filt: [["highpass", 1500, 0.6], ["bandpass", 3200, 0.7, 6000]]});
  }, 0.3);
  sfx("lamp_light", v => {
    tone(v, {type: "triangle", f: 523.25, f1: 784, glide: 0.1, d: 0.3, g: 0.2});
    noise(v, {color: "pink", a: 0.05, d: 0.25, g: 0.06, filt: [["bandpass", 1800, 1]]});
  }, 0.3);
  registerPlaceSfx(sfx, {tone, noise, grains, modal});
}

/**
 * Command. The sounds of the seven later Ages: ripening chimes and a scorch hiss (Gloam), a guttering lamp (Tallow), the kiln's roar and
 * melting glass (Kilnglass), a tuned bell and cracking ice (Hushbell), a winch and rushing water (Ropeway), a stone scrape and a drain
 * (Mirrormere), growing crystal (Saltcellar). `bell_note` takes the game's `pitch` option for its four notes.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
function registerPlaceSfx(sfx, {tone, noise, grains, modal}) {
  sfx("ripen_chime", v => {
    for (const [i, f] of [330, 415.3, 494, 659.3, 830.6].entries()) modal(v, {f, ratios: [1, 2.4, 4.1], at: i * 0.12, d: 1.2, g: 0.12});
    noise(v, {color: "pink", a: 0.4, d: 1.0, g: 0.08, filt: [["bandpass", 900, 0.8]]});
  }, 0.6);
  sfx("scorch_hiss", v => {
    noise(v, {color: "white", a: 0.01, d: 0.5, g: 0.25, filt: [["highpass", 3000, 0.6]]});
    tone(v, {type: "sawtooth", f: 180, f1: 90, glide: 0.4, d: 0.4, g: 0.08, filt: ["lowpass", 600, 0.8]});
  }, 0.2);
  sfx("lamp_gutter", v => {
    noise(v, {color: "pink", a: 0.005, d: 0.18, g: 0.3, filt: [["lowpass", 900, 0.7]]});
    tone(v, {type: "triangle", f: 392, f1: 196, glide: 0.25, d: 0.3, g: 0.1});
  }, 0.2);
  sfx("kiln_roar", v => {
    noise(v, {color: "brown", a: 0.15, d: 1.4, g: 0.4, filt: [["lowpass", 420, 0.9]]});
    noise(v, {color: "pink", a: 0.3, d: 1.0, g: 0.12, filt: [["bandpass", 1400, 0.8]]});
  }, 0.4);
  sfx("glass_melt", v => {
    grains(v, {n: 18, span: 1.0, f: 3200, q: 4, gd: 0.02, g: 0.16, jit: 0.4});
    tone(v, {type: "sine", f: 220, f1: 330, glide: 0.8, a: 0.2, d: 0.9, g: 0.1});
  }, 0.4);
  sfx("bell_note", v => {
    modal(v, {f: 523.25, ratios: [1, 2.0, 2.76, 5.4], d: 2.4, g: 0.32});
    modal(v, {f: 261.6, ratios: [1, 2.0], at: 0.01, d: 2.0, g: 0.12});
  }, 0.7);
  sfx("ice_crack", v => {
    for (const at of [0, 0.12, 0.3]) noise(v, {at, color: "white", a: 0.001, d: 0.08, g: 0.3, filt: [["bandpass", 2600, 1.4]]});
    noise(v, {color: "brown", at: 0.2, a: 0.2, d: 1.4, g: 0.3, filt: [["lowpass", 300, 0.8]]});
  }, 0.5);
  sfx("winch_creak", v => {
    tone(v, {type: "sawtooth", f: 120, f1: 150, glide: 0.5, a: 0.05, d: 0.6, g: 0.12, filt: ["bandpass", 700, 4], vib: [11, 6]});
    grains(v, {n: 8, span: 0.6, f: 600, q: 3, gd: 0.03, g: 0.18, jit: 0.3});
  }, 0.2);
  sfx("water_rush", v => {
    noise(v, {color: "pink", a: 0.4, d: 1.8, g: 0.32, filt: [["bandpass", 700, 0.6, 1200]]});
    noise(v, {color: "white", a: 0.3, d: 1.4, g: 0.08, filt: [["highpass", 4000, 0.7]]});
  }, 0.5);
  sfx("stone_scrape", v => {
    noise(v, {color: "brown", a: 0.05, d: 0.5, g: 0.35, filt: [["bandpass", 500, 1.2, 300]]});
    modal(v, {f: 160, ratios: [1, 2.3], at: 0.45, d: 0.2, g: 0.2});
  }, 0.2);
  sfx("crystal_grow", v => {
    for (const [i, f] of [1318.5, 1568, 1975.5].entries()) modal(v, {f, ratios: [1, 2.76], at: i * 0.07, d: 0.5, g: 0.1});
  }, 0.4);
}
