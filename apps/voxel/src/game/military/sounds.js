/**
 * Sounds of the guns and vehicles, built from the same voices as audio.js (`tone`, `noise`, `grains`, `modal`). One sound per gun, plus the
 * moving parts (magazine out and in, pump, bolt, hammer), bullets landing (ricochet, metal hit), the tank gun and engine ticks.
 */

/**
 * Command. Adds the military sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerMilitarySfx(sfx, {tone, noise, grains, modal}) {
  // ---- shots: a sharp crack on top, a body under it, a tail that tells the room size (the wet number) ----
  sfx("mil_pistol", v => {
    noise(v, {a: 0.001, d: 0.05, g: 0.6, filt: [["highpass", 1800, 0.7]]});
    tone(v, {f: 420, f1: 110, glide: 0.06, d: 0.12, g: 0.5});
    noise(v, {a: 0.002, d: 0.16, g: 0.2, filt: [["bandpass", 1200, 0.9, 400]]});
  }, 0.12);
  sfx("mil_revolver", v => {
    noise(v, {a: 0.001, d: 0.09, g: 0.7, filt: [["highpass", 1200, 0.7]]});
    tone(v, {f: 260, f1: 62, glide: 0.1, d: 0.3, g: 0.65});
    noise(v, {color: "brown", a: 0.004, d: 0.3, g: 0.4, filt: [["lowpass", 900, 0.7, 200]]});
    modal(v, {f: 700, ratios: [1, 2.4], d: 0.5, g: 0.06, at: 0.02});
  }, 0.22);
  sfx("mil_shotgun", v => {
    // a wide, hard crack, a deep boom that hangs, and the rattle of nine pellets leaving the barrel
    noise(v, {a: 0.001, d: 0.28, g: 0.9, filt: [["highpass", 400, 0.7]]});
    tone(v, {f: 130, f1: 34, glide: 0.26, d: 0.6, g: 0.9});
    noise(v, {color: "brown", a: 0.003, d: 0.75, g: 0.65, filt: [["lowpass", 650, 0.7, 110]]});
    grains(v, {n: 14, span: 0.22, at: 0.02, f: 3200, q: 0.8, gd: 0.025, g: 0.24});
  }, 0.3);
  sfx("ars_flashbang", v => {
    // the bang (crack, boom) and then the ringing that stays in the ears
    noise(v, {a: 0.001, d: 0.14, g: 0.8, filt: [["highpass", 3000, 0.7]]});
    noise(v, {a: 0.001, d: 0.3, g: 0.9, filt: [["highpass", 600, 0.7]]});
    tone(v, {f: 150, f1: 38, glide: 0.2, d: 0.5, g: 0.85});
    tone(v, {f: 3900, d: 3.8, g: 0.13, at: 0.08});
    tone(v, {f: 4130, d: 3.2, g: 0.08, at: 0.1});
  }, 0.35);
  sfx("mil_rifle", v => {
    noise(v, {a: 0.001, d: 0.07, g: 0.7, filt: [["highpass", 1500, 0.7]]});
    tone(v, {f: 320, f1: 70, glide: 0.09, d: 0.22, g: 0.55});
    noise(v, {a: 0.003, d: 0.3, g: 0.3, filt: [["bandpass", 900, 0.8, 250]]});
  }, 0.3);
  sfx("mil_smg", v => {
    noise(v, {a: 0.001, d: 0.035, g: 0.55, filt: [["highpass", 2000, 0.7]]});
    tone(v, {f: 520, f1: 150, glide: 0.04, d: 0.07, g: 0.4});
  }, 0.1);
  sfx("mil_sniper", v => {
    noise(v, {a: 0.001, d: 0.1, g: 0.8, filt: [["highpass", 1000, 0.7]]});
    tone(v, {f: 220, f1: 40, glide: 0.2, d: 0.6, g: 0.7});
    noise(v, {color: "brown", a: 0.004, d: 0.7, g: 0.5, filt: [["lowpass", 800, 0.7, 100]]});
    modal(v, {f: 1800, ratios: [1, 1.7, 2.9], d: 0.9, g: 0.07, at: 0.04});
  }, 0.5);
  sfx("mil_flare", v => {
    tone(v, {f: 300, f1: 90, glide: 0.1, d: 0.2, g: 0.4});
    noise(v, {a: 0.01, d: 0.4, g: 0.35, filt: [["bandpass", 2400, 1, 900]]});
    tone(v, {type: "sawtooth", f: 800, f1: 2400, glide: 0.3, at: 0.05, d: 0.3, g: 0.07, filt: ["lowpass", 3000, 1]});
  }, 0.3);
  sfx("mil_thump", v => {
    tone(v, {f: 120, f1: 36, glide: 0.2, d: 0.4, g: 0.7});
    noise(v, {color: "brown", a: 0.004, d: 0.35, g: 0.4, filt: [["lowpass", 500, 0.7, 120]]});
    modal(v, {f: 900, ratios: [1, 2.3], at: 0.05, d: 0.2, g: 0.1});
  }, 0.2);
  sfx("mil_rocket", v => {
    noise(v, {a: 0.01, d: 0.9, g: 0.5, filt: [["bandpass", 1500, 0.6, 400]]});
    tone(v, {f: 160, f1: 50, glide: 0.5, d: 0.7, g: 0.55});
    noise(v, {a: 0.002, d: 0.1, g: 0.4, filt: [["highpass", 1200, 0.7]]});
  }, 0.35);
  sfx("mil_hornet", v => {
    noise(v, {a: 0.001, d: 0.03, g: 0.5, filt: [["highpass", 2200, 0.7]]});
    tone(v, {f: 400, f1: 130, glide: 0.03, d: 0.05, g: 0.4});
  }, 0.1);
  sfx("mil_spin", v => {
    tone(v, {type: "sawtooth", f: 90, f1: 380, glide: 0.55, d: 0.6, g: 0.12, filt: ["lowpass", 900, 1]});
    noise(v, {a: 0.2, d: 0.4, g: 0.08, filt: [["bandpass", 1800, 1.2, 3200]]});
  });
  sfx("tank_fire", v => {
    tone(v, {f: 95, f1: 24, glide: 0.6, d: 1.3, g: 0.7});
    tone(v, {f: 50, d: 1, g: 0.3});
    noise(v, {color: "brown", a: 0.004, d: 1.1, g: 0.6, filt: [["lowpass", 700, 0.7, 90]]});
    noise(v, {a: 0.002, d: 0.1, g: 0.5, filt: [["highpass", 900, 0.7]]});
    grains(v, {n: 12, span: 0.5, at: 0.08, f: 1800, q: 1, gd: 0.04, g: 0.15});
  }, 0.4);

  // ---- moving parts ----
  sfx("mil_mag_out", v => {
    noise(v, {a: 0.001, d: 0.02, g: 0.3, filt: [["bandpass", 2200, 1.2]]});
    modal(v, {f: 520, ratios: [1, 2.6, 4.4], d: 0.07, g: 0.25, at: 0.01});
    noise(v, {at: 0.05, a: 0.004, d: 0.1, g: 0.15, filt: [["highpass", 1600, 0.7]]});
  }, 0.08);
  sfx("mil_mag_in", v => {
    modal(v, {f: 360, ratios: [1, 2.3, 4.1], d: 0.08, g: 0.4});
    noise(v, {a: 0.001, d: 0.02, g: 0.35, filt: [["bandpass", 1500, 1, 600]]});
    modal(v, {f: 900, ratios: [1, 2.5], d: 0.04, g: 0.2, at: 0.06});
  }, 0.08);
  sfx("mil_pump", v => {
    modal(v, {f: 240, ratios: [1, 1.9, 3.6], d: 0.1, g: 0.4});
    noise(v, {a: 0.002, d: 0.06, g: 0.3, filt: [["bandpass", 1400, 1, 500]]});
    modal(v, {f: 330, ratios: [1, 2.2, 3.9], d: 0.09, g: 0.4, at: 0.13});
    noise(v, {at: 0.13, a: 0.002, d: 0.05, g: 0.3, filt: [["bandpass", 2000, 1, 700]]});
  }, 0.1);
  sfx("mil_shell_in", v => {
    modal(v, {f: 1500, ratios: [1, 2.4], d: 0.05, g: 0.25});
    noise(v, {a: 0.001, d: 0.02, g: 0.2, filt: [["bandpass", 2600, 1.2]]});
  }, 0.06);
  sfx("mil_bolt", v => {
    modal(v, {f: 700, ratios: [1, 2.5, 4.2], d: 0.06, g: 0.35});
    noise(v, {a: 0.002, d: 0.03, g: 0.3, filt: [["bandpass", 2400, 1.4, 800]]});
    modal(v, {f: 560, ratios: [1, 2.5, 4.2], d: 0.07, g: 0.35, at: 0.14});
  }, 0.1);
  sfx("mil_cock", v => {
    modal(v, {f: 1100, ratios: [1, 2.2], d: 0.04, g: 0.3});
    modal(v, {f: 1400, ratios: [1, 2.2], d: 0.03, g: 0.25, at: 0.07});
  }, 0.05);

  // ---- bullets landing ----
  sfx("mil_ricochet", v => {
    tone(v, {f: 3200, f1: 900, glide: 0.3, d: 0.3, g: 0.18, vib: [30, 60], vibEnd: 0});
    noise(v, {a: 0.001, d: 0.04, g: 0.3, filt: [["highpass", 3000, 0.7]]});
  }, 0.15);
  sfx("mil_metal_hit", v => {
    modal(v, {f: v.r(900, 1300), ratios: [1, 2.76, 5.4], d: 0.25, g: 0.4});
    noise(v, {a: 0.001, d: 0.02, g: 0.3, filt: [["highpass", 2500, 0.7]]});
  }, 0.15);
  sfx("mil_crate_open", v => {
    modal(v, {f: 180, ratios: [1, 2.3, 3.8], d: 0.2, g: 0.4});
    noise(v, {a: 0.002, d: 0.08, g: 0.25, filt: [["bandpass", 1400, 1, 500]]});
    modal(v, {f: 1200, ratios: [1, 2.5], d: 0.08, g: 0.15, at: 0.06});
  }, 0.12);

  // ---- vehicles ----
  sfx("engine_tick", v => {
    tone(v, {type: "sawtooth", f: 70, f1: 54, glide: 0.1, d: 0.12, g: 0.2, filt: ["lowpass", 400, 1]});
    noise(v, {color: "brown", a: 0.004, d: 0.1, g: 0.2, filt: [["lowpass", 300, 0.7]]});
  });
  sfx("tank_tick", v => {
    tone(v, {type: "sawtooth", f: 42, f1: 34, glide: 0.2, d: 0.22, g: 0.3, filt: ["lowpass", 260, 1]});
    noise(v, {color: "brown", a: 0.01, d: 0.2, g: 0.28, filt: [["lowpass", 220, 0.7]]});
    modal(v, {f: 110, ratios: [1, 2.3], at: 0.08, d: 0.1, g: 0.12});
  });
  sfx("engine_start", v => {
    tone(v, {type: "sawtooth", f: 40, f1: 90, glide: 0.5, d: 0.7, g: 0.2, filt: ["lowpass", 500, 1], vib: [18, 8], vibEnd: 0});
    noise(v, {color: "brown", a: 0.05, d: 0.6, g: 0.3, filt: [["lowpass", 350, 0.7]]});
  }, 0.1);
  sfx("car_door", v => {
    modal(v, {f: 150, ratios: [1, 2.2, 3.7], d: 0.18, g: 0.5});
    noise(v, {a: 0.001, d: 0.05, g: 0.35, filt: [["bandpass", 900, 1, 400]]});
  }, 0.1);
  sfx("siren_wail", v => {
    tone(v, {type: "square", f: 650, f1: 1000, glide: 0.4, d: 0.45, g: 0.1, filt: ["lowpass", 2400, 1]});
    tone(v, {type: "square", f: 1000, f1: 650, glide: 0.4, at: 0.4, d: 0.45, g: 0.1, filt: ["lowpass", 2400, 1]});
  }, 0.1);
  sfx("fuel_pour", v => {
    noise(v, {color: "pink", a: 0.05, d: 0.5, g: 0.2, filt: [["bandpass", 800, 1, 1600]]});
    grains(v, {n: 12, span: 0.5, f: 1200, q: 1.5, gd: 0.04, g: 0.12});
  }, 0.1);
  sfx("roadkill", v => {
    tone(v, {f: 120, f1: 50, glide: 0.1, d: 0.15, g: 0.5});
    noise(v, {color: "brown", a: 0.002, d: 0.1, g: 0.4, filt: [["lowpass", 700, 0.7]]});
  }, 0.1);
}
