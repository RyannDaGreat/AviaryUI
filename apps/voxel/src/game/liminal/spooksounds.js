/**
 * Sounds of the Backrooms creatures (entities.js), with the voices of audio.js. No music: breath, static, creaks, knocks and low growls.
 * Each creature has a cue (what you hear before you see it), a warning (what you hear before it can hurt you) and a contact sound.
 * Registered once from sfx/index.js next to the other liminal sounds.
 */

/**
 * Command. Adds the creature effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {{tone: Function, noise: Function, modal: Function, grains: Function, vox: Function}} P - voices
 */
export function registerSpookSfx(sfx, {tone, noise, modal, grains, vox}) {
  // faceless: a thin burst of radio static (the cue), a wooden creak with a rustle of cloth (the warning), a dull touch
  sfx("spk_static", v => {
    noise(v, {color: "white", a: 0.05, d: 0.9, g: 0.05, filt: [["highpass", 3500, 0.7]]});
    grains(v, {n: 12, span: 0.9, f: v.r(2500, 5000), q: 4, gd: 0.01, g: 0.05});
  }, 0.3);
  sfx("spk_faceless_creak", v => {
    tone(v, {type: "sawtooth", f: v.r(150, 190), f1: 90, glide: 1.1, a: 0.05, d: 1.3, g: 0.07, filt: ["bandpass", 420, 7], vib: [9, 10]});
    noise(v, {color: "pink", a: 0.2, d: 1.0, g: 0.05, filt: [["bandpass", 1600, 2]]});
  }, 0.5);
  sfx("spk_faceless_touch", v => {
    tone(v, {f: 70, f1: 45, glide: 0.4, a: 0.005, d: 0.7, g: 0.4});
    noise(v, {color: "brown", a: 0.005, d: 0.3, g: 0.3, filt: [["lowpass", 400, 0.7]]});
  }, 0.4);
  // grin: a thin high hum with a slow beat (the cue), a whine that climbs while the teeth chatter (the warning), a snap, a hiss as the light pushes it back
  sfx("spk_grin_hum", v => {
    tone(v, {f: 3100, a: 0.4, d: 1.3, g: 0.025}); tone(v, {f: 3118, a: 0.4, d: 1.3, g: 0.025});
    tone(v, {f: 61, a: 0.3, d: 1.2, g: 0.06, filt: ["lowpass", 200, 1]});
  }, 0.5);
  sfx("spk_grin_warn", v => {
    tone(v, {type: "sawtooth", f: 500, f1: 2600, glide: 1.3, a: 0.1, d: 1.5, g: 0.06, filt: ["bandpass", 1800, 3], vib: [22, 30]});
    grains(v, {n: 22, span: 1.3, f: 3800, q: 6, gd: 0.008, g: 0.1});
  }, 0.4);
  sfx("spk_grin_bite", v => {
    noise(v, {a: 0.001, d: 0.14, g: 0.45, filt: [["bandpass", 1600, 1.5]]});
    modal(v, {f: 1900, ratios: [1, 1.7, 2.9], d: 0.1, g: 0.2});
    tone(v, {f: 140, f1: 50, glide: 0.2, d: 0.3, g: 0.3});
  }, 0.3);
  sfx("spk_grin_hiss", v => { noise(v, {color: "white", a: 0.03, d: 0.7, g: 0.2, filt: [["bandpass", 5200, 1.2, 1700]]}); }, 0.3);
  // hound: wet breath (the cue), a thin whine, a low growl (the warning when it holds), a sharp bark (the warning before a charge), a bite
  sfx("spk_hound_pant", v => {
    for (const at of [0, 0.4, 0.8]) noise(v, {color: "pink", at, a: 0.06, d: 0.25, g: 0.13, filt: [["bandpass", 1300, 1.6, 500]]});
    tone(v, {f: 90, a: 0.2, d: 1.1, g: 0.04, filt: ["lowpass", 260, 1]});
  }, 0.4);
  sfx("spk_hound_whine", v => { tone(v, {f: 780, f1: 560, glide: 0.9, a: 0.1, d: 1.0, g: 0.07, vib: [6, 25]}); tone(v, {f: 1560, f1: 1100, glide: 0.9, a: 0.1, d: 0.9, g: 0.02}); }, 0.5);
  sfx("spk_hound_growl", v => {
    tone(v, {type: "sawtooth", f: 78, f1: 62, glide: 1.0, a: 0.1, d: 1.1, g: 0.2, vib: [28, 14], filt: ["lowpass", 420, 1.2]});
    noise(v, {color: "brown", a: 0.1, d: 1.0, g: 0.25, filt: [["lowpass", 300, 0.8]]});
  }, 0.4);
  sfx("spk_hound_bark", v => {
    tone(v, {type: "sawtooth", f: 340, f1: 170, glide: 0.18, a: 0.004, d: 0.3, g: 0.22, filt: ["bandpass", 700, 2]});
    noise(v, {a: 0.002, d: 0.12, g: 0.2, filt: [["bandpass", 1200, 1.3]]});
    tone(v, {type: "sawtooth", f: 330, f1: 160, glide: 0.18, at: 0.38, a: 0.004, d: 0.28, g: 0.18, filt: ["bandpass", 700, 2]});
  }, 0.5);
  sfx("spk_hound_bite", v => { noise(v, {a: 0.001, d: 0.1, g: 0.4, filt: [["bandpass", 1500, 1.4]]}); tone(v, {type: "sawtooth", f: 220, f1: 90, glide: 0.2, d: 0.3, g: 0.25, filt: ["lowpass", 900, 1]}); }, 0.3);
  // greeter: a bright wobbly giggle through a bad speaker (the cue and the warning), a confetti pop
  sfx("spk_greeter_giggle", v => {
    for (const [i, vowel] of ["i", "e", "i", "a", "i"].entries()) vox(v, {f0: [330 + i * 25, 380 + i * 20], wave: "pulse", from: vowel, to: vowel, len: 0.09, at: i * 0.13, g: 0.2, q: 6, a: 0.01});
    noise(v, {color: "white", a: 0.01, d: 0.8, g: 0.015, filt: [["bandpass", 3200, 1]]});
  }, 0.3);
  sfx("spk_greeter_pop", v => {
    noise(v, {a: 0.001, d: 0.1, g: 0.45, filt: [["highpass", 800, 0.7]]});
    grains(v, {n: 18, span: 0.6, f: 3200, q: 3, gd: 0.01, g: 0.15, decel: true});
    tone(v, {f: 500, f1: 120, glide: 0.1, d: 0.15, g: 0.2});
  }, 0.4);
  // pipe lurker: a knock on a hollow pipe, a long dragging scrape
  sfx("spk_pipe_knock", v => {
    modal(v, {f: v.r(190, 230), ratios: [1, 2.32, 4.1, 6.4], d: 0.5, g: 0.4});
    noise(v, {a: 0.001, d: 0.02, g: 0.2, filt: [["bandpass", 900, 1]]});
  }, 0.6);
  sfx("spk_pipe_scrape", v => {
    noise(v, {color: "pink", a: 0.3, d: 1.0, g: 0.18, filt: [["bandpass", 500, 4, 900]]});
    tone(v, {type: "sawtooth", f: 150, f1: 210, glide: 1.0, a: 0.2, d: 1.0, g: 0.04, filt: ["bandpass", 700, 6]});
  }, 0.5);
}
