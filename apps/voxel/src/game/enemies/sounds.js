/**
 * Sounds of the new enemies (enemies/index.js). A handful of shared voices rather than one per creature: each creature picks
 * its own mix through the names in its `snd` table. audio.js calls `registerEnemySfx(sfx, primitives)` once at load.
 * Every one is synthesized; nothing is recorded or copied.
 */

/**
 * Command. Adds the enemy effects to the effect table.
 *
 * @param {(name: string, run: (v: object) => void, wet?: number, trim?: number) => void} sfx - the table's registration function
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} P - audio.js synthesis primitives
 */
export function registerEnemySfx(sfx, {tone, noise, grains, modal}) {
  sfx("foe_skitter", v => { grains(v, {n: 7, span: 0.22, f: v.r(2600, 3400), q: 3, gd: 0.01, g: 0.2}); });
  sfx("foe_hiss", v => { noise(v, {a: 0.04, d: 0.35, g: 0.2, filt: [["bandpass", 4200, 1.2, 800]]}); });
  sfx("foe_hurt", v => { tone(v, {type: "square", f: v.r(380, 520), f1: 160, glide: 0.14, d: 0.16, g: 0.14, filt: ["bandpass", 900, 1.5]}); noise(v, {a: 0.002, d: 0.06, g: 0.12, filt: [["bandpass", 1800, 1.5]]}); });
  sfx("foe_die", v => {
    tone(v, {type: "sawtooth", f: 420, f1: 60, glide: 0.5, d: 0.5, g: 0.14, filt: ["lowpass", 1400, 0.8]});
    grains(v, {n: 10, span: 0.5, f: 1800, q: 1.5, gd: 0.03, g: 0.18, decel: true});
  }, 0.2);
  sfx("foe_cast", v => { tone(v, {f: 360, f1: 1100, glide: 0.18, d: 0.22, g: 0.18}); tone(v, {type: "triangle", f: 720, f1: 2200, glide: 0.18, d: 0.2, g: 0.08}); }, 0.3);
  sfx("foe_clank", v => { modal(v, {f: v.r(260, 340), ratios: [1, 2.76, 5.4, 8.9], d: 0.35, g: 0.26}); noise(v, {a: 0.001, d: 0.015, g: 0.18, filt: [["highpass", 3000, 0.7]]}); }, 0.35);
  sfx("foe_chime", v => { modal(v, {f: v.r(900, 1300), ratios: [1, 2.4, 4.1, 6.3], d: 0.9, g: 0.22, cents: 6}); }, 0.7);
  sfx("foe_squelch", v => { tone(v, {f: 200, f1: 60, glide: 0.12, d: 0.14, g: 0.3}); noise(v, {a: 0.005, d: 0.1, g: 0.18, filt: [["lowpass", 700, 0.8]]}); });
  sfx("foe_screech", v => { tone(v, {type: "sawtooth", f: 1300, f1: 3200, glide: 0.3, len: 0.34, a: 0.02, g: 0.1, vib: [30, 60], filt: ["bandpass", 2400, 2]}); }, 0.25);
  sfx("foe_roar", v => {
    noise(v, {color: "brown", len: 1.1, a: 0.1, r: 0.4, g: 0.5, filt: [["lowpass", 260, 0.7]]});
    tone(v, {type: "sawtooth", f: 95, f1: 55, glide: 0.9, len: 1.1, a: 0.08, g: 0.2, vib: [14, 12], filt: ["lowpass", 600, 1]});
  }, 0.45);
  sfx("foe_chain", v => { grains(v, {n: 9, span: 0.35, f: 2600, q: 6, gd: 0.02, g: 0.16}); modal(v, {f: 700, ratios: [1, 2.9, 5.2], d: 0.12, g: 0.1}); }, 0.2);
  sfx("foe_lunge", v => { noise(v, {a: 0.03, d: 0.22, g: 0.16, filt: [["bandpass", 1400, 1.4, 1600]]}); tone(v, {type: "triangle", f: 500, f1: 140, glide: 0.2, d: 0.22, g: 0.1}); });
  sfx("foe_wail", v => { tone(v, {f: 330, f1: 520, glide: 0.6, len: 0.8, a: 0.15, r: 0.3, g: 0.12, vib: [5, 20]}); tone(v, {f: 335, f1: 262, glide: 0.8, len: 0.8, a: 0.2, r: 0.3, g: 0.08, vib: [4, 12]}); }, 0.8);
  sfx("foe_crack", v => { noise(v, {a: 0.001, d: 0.08, g: 0.3, filt: [["highpass", 1800, 0.7]]}); modal(v, {f: v.r(1500, 2100), ratios: [1, 1.6, 2.3], d: 0.18, g: 0.18}); }, 0.4);
  sfx("foe_seal", v => { tone(v, {f: 60, f1: 30, glide: 1.2, d: 1.4, g: 0.7}); modal(v, {f: 440, ratios: [1, 2.01, 3.02, 4.5], d: 2.2, g: 0.25, cents: 9}); noise(v, {color: "brown", len: 1.2, a: 0.05, r: 0.5, g: 0.35, filt: [["lowpass", 300, 0.7]]}); }, 0.8);
}
