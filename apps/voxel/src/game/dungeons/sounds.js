/**
 * Sounds of the dungeons, made with the voices of audio.js (`tone`, `noise`, `modal`). Registered once from sfx/index.js.
 * Every trap's tell has its own sound (agents/plans/dungeons.md section 2): the plate's click, the dart wall's click and the darts' hiss and
 * thunk, the floor's creak before it falls, the spike trap's rattle, the blade's whoosh, the boulder's grinding and rumble, the lever and the
 * sliding stone, the keyhole door, the plinth tipping, sand pouring and water rushing, the vine's creak, and short one-shot ambiences per kind
 * (drips, far birds, wind, a bell, ticking, chimes, creaking ice) that the runtime plays now and then.
 */

/**
 * Command. Adds the dungeon effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {{tone: Function, noise: Function, modal: Function}} P - voices
 */
export function registerDungeonSfx(sfx, {tone, noise, modal}) {
  // a stone plate sinking: a dull knock and a tick of a catch
  sfx("dg_plate", v => { modal(v, {f: 180, ratios: [1, 2.2], d: 0.09, g: 0.32}); modal(v, {f: 1500, ratios: [1, 2.6], at: 0.03, d: 0.03, g: 0.12}); noise(v, {a: 0.001, d: 0.04, g: 0.12, filt: [["lowpass", 900, 0.8]]}); }, 0.25);
  // the dart wall's warning: a dry double click in the wall
  sfx("dg_dart_click", v => { for (const at of [0, 0.09]) modal(v, {f: 2100, ratios: [1, 2.4], at, d: 0.025, g: 0.2}); noise(v, {at: 0.1, len: 0.15, a: 0.02, r: 0.08, g: 0.05, filt: [["bandpass", 1200, 2]]}); }, 0.3);
  sfx("dg_dart_fly", v => { noise(v, {color: "white", a: 0.005, d: 0.22, g: 0.18, filt: [["bandpass", 3600, 2, 1800]]}); tone(v, {type: "sine", f: 1800, f1: 900, glide: 0.2, a: 0.002, d: 0.2, g: 0.04}); }, 0.15);
  sfx("dg_dart_hit", v => { modal(v, {f: 420, ratios: [1, 2.9], d: 0.05, g: 0.25}); noise(v, {a: 0.001, d: 0.03, g: 0.15, filt: [["highpass", 1600, 0.7]]}); }, 0.1);
  // a floor about to fall: a slow grinding creak with grit
  sfx("dg_creak", v => { tone(v, {type: "sawtooth", f: 95, f1: 70, glide: 0.6, a: 0.05, d: 0.6, g: 0.1, filt: ["bandpass", 500, 5], vib: [18, 4]}); noise(v, {color: "pink", len: 0.6, a: 0.05, r: 0.2, g: 0.1, filt: [["bandpass", 2400, 3]]}); }, 0.4);
  sfx("dg_crumble", v => { noise(v, {color: "brown", a: 0.005, d: 0.7, g: 0.45, filt: [["lowpass", 700, 0.7]]}); for (const at of [0.05, 0.16, 0.3, 0.45]) modal(v, {f: 260 + at * 300, ratios: [1, 2.3], at, d: 0.06, g: 0.14}); }, 0.5);
  sfx("dg_regrow", v => { noise(v, {color: "pink", a: 0.08, d: 0.4, g: 0.08, filt: [["bandpass", 900, 2]]}); }, 0.2);
  // spike trap: a metal rattle, then the spikes shooting up
  sfx("dg_rattle", v => { for (let k = 0; k < 7; k++) modal(v, {f: 1300 + (k % 3) * 220, ratios: [1, 2.7], at: k * 0.065, d: 0.03, g: 0.1}); }, 0.2);
  sfx("dg_spikes", v => { noise(v, {color: "white", a: 0.001, d: 0.12, g: 0.3, filt: [["highpass", 2200, 0.8]]}); modal(v, {f: 640, ratios: [1, 2.1, 3.4], d: 0.18, g: 0.25}); }, 0.25);
  // a blade passing: a long airy whoosh with a low hum of the iron
  sfx("dg_whoosh", v => { noise(v, {color: "pink", a: 0.18, d: 0.35, g: 0.28, filt: [["bandpass", 700, 1.5, 1400]]}); tone(v, {type: "sine", f: 120, f1: 160, glide: 0.4, a: 0.15, d: 0.3, g: 0.05}); }, 0.2);
  sfx("dg_blade_hit", v => { modal(v, {f: 980, ratios: [1, 2.4, 3.9], d: 0.35, g: 0.25}); noise(v, {a: 0.001, d: 0.06, g: 0.2, filt: [["highpass", 2000, 0.8]]}); }, 0.3);
  // the boulder: grinding stone in the wall, then a rolling rumble (played again and again while it rolls), and the crash at the end
  sfx("dg_grind", v => { noise(v, {color: "brown", len: 1.1, a: 0.3, r: 0.2, g: 0.4, filt: [["lowpass", 380, 1]]}); tone(v, {type: "sawtooth", f: 48, f1: 40, glide: 1, len: 1.1, a: 0.3, r: 0.2, g: 0.12, filt: ["lowpass", 200, 1]}); noise(v, {color: "pink", len: 1, a: 0.4, r: 0.1, g: 0.08, filt: [["bandpass", 1800, 4]]}); }, 0.5);
  sfx("dg_roll", v => { noise(v, {color: "brown", a: 0.05, d: 0.5, g: 0.5, filt: [["lowpass", 260, 0.9]]}); tone(v, {f: 44, f1: 38, glide: 0.5, a: 0.05, d: 0.45, g: 0.3}); }, 0.4);
  sfx("dg_crash", v => { noise(v, {color: "brown", a: 0.002, d: 1.1, g: 0.6, filt: [["lowpass", 900, 0.7]]}); tone(v, {f: 55, f1: 30, glide: 0.5, a: 0.002, d: 0.6, g: 0.5}); for (const at of [0.08, 0.2, 0.35]) modal(v, {f: 300, ratios: [1, 2.2], at, d: 0.08, g: 0.15}); }, 0.8);
  // hidden lever and sliding stone
  sfx("dg_lever", v => { modal(v, {f: 140, ratios: [1, 2.4], d: 0.12, g: 0.4}); noise(v, {a: 0.002, d: 0.08, g: 0.15, filt: [["lowpass", 1100, 0.8]]}); modal(v, {f: 820, ratios: [1, 2.1], at: 0.12, d: 0.05, g: 0.1}); }, 0.35);
  sfx("dg_slide", v => { noise(v, {color: "brown", a: 0.04, d: 0.3, g: 0.3, filt: [["lowpass", 520, 1.2]]}); noise(v, {color: "pink", a: 0.04, d: 0.25, g: 0.06, filt: [["bandpass", 2000, 3]]}); }, 0.35);
  sfx("dg_unlock", v => { for (const [at, f] of [[0, 1200], [0.12, 900], [0.22, 1500]]) modal(v, {f, ratios: [1, 2.7], at, d: 0.05, g: 0.18}); modal(v, {f: 160, ratios: [1, 2.2], at: 0.3, d: 0.3, g: 0.35}); }, 0.4);
  sfx("dg_locked", v => { modal(v, {f: 210, ratios: [1, 2.3], d: 0.1, g: 0.3}); modal(v, {f: 240, ratios: [1, 2.3], at: 0.1, d: 0.1, g: 0.25}); }, 0.2);
  // the plinth: the stone under the relic rising with a thunk, then the far rumble of what it set off
  sfx("dg_tip", v => { modal(v, {f: 110, ratios: [1, 2.1], d: 0.3, g: 0.45}); noise(v, {color: "brown", at: 0.25, len: 1.4, a: 0.6, r: 0.4, g: 0.25, filt: [["lowpass", 240, 0.8]]}); }, 0.7);
  sfx("dg_relic", v => { for (const [at, f] of [[0, 523], [0.1, 659], [0.2, 784], [0.32, 1047]]) modal(v, {f, ratios: [1, 2.01, 3], at, d: 0.5, g: 0.13}); }, 0.5);
  sfx("dg_sand", v => { noise(v, {color: "pink", a: 0.1, d: 0.9, g: 0.22, filt: [["bandpass", 3200, 0.9]]}); noise(v, {color: "brown", a: 0.2, d: 0.8, g: 0.12, filt: [["lowpass", 500, 0.8]]}); }, 0.3);
  sfx("dg_water", v => { noise(v, {color: "pink", a: 0.1, d: 0.9, g: 0.25, filt: [["bandpass", 900, 0.8]]}); noise(v, {color: "white", a: 0.1, d: 0.6, g: 0.06, filt: [["bandpass", 4200, 1.5]]}); }, 0.4);
  sfx("dg_slam", v => { modal(v, {f: 70, ratios: [1, 2.3, 3.7], d: 0.5, g: 0.6}); noise(v, {color: "brown", a: 0.001, d: 0.5, g: 0.5, filt: [["lowpass", 700, 0.8]]}); }, 0.8);
  // an icicle: a thin crack and ice ticking while it trembles, then glass-bright shards when it lands
  sfx("dg_icicle_crack", v => { modal(v, {f: 3100, ratios: [1, 2.3], d: 0.04, g: 0.16}); for (const at of [0.15, 0.3, 0.42, 0.52]) modal(v, {f: 2600 + at * 900, ratios: [1, 2.6], at, d: 0.02, g: 0.08}); }, 0.3);
  sfx("dg_shatter", v => { noise(v, {color: "white", a: 0.001, d: 0.3, g: 0.3, filt: [["highpass", 2600, 0.8]]}); for (const [at, f] of [[0, 2900], [0.03, 3700], [0.07, 2300], [0.12, 4200]]) modal(v, {f, ratios: [1, 2.7, 4.1], at, d: 0.15, g: 0.12}); }, 0.4);
  // a grinding ram setting out: iron scraping on stone over a low motor of gears
  sfx("dg_grind_wall", v => { noise(v, {color: "brown", len: 0.8, a: 0.05, r: 0.2, g: 0.3, filt: [["bandpass", 600, 2]]}); tone(v, {type: "sawtooth", f: 70, f1: 58, glide: 0.8, len: 0.8, a: 0.05, r: 0.2, g: 0.1, filt: ["lowpass", 400, 2], vib: [26, 6]}); noise(v, {color: "white", len: 0.6, a: 0.05, r: 0.2, g: 0.04, filt: [["bandpass", 3400, 6]]}); }, 0.4);
  // an updraft vent: a hollow rising whistle over rushing air
  sfx("dg_vent", v => { noise(v, {color: "pink", a: 0.3, d: 1.2, g: 0.16, filt: [["bandpass", 900, 1.5, 1600]]}); tone(v, {type: "sine", f: 640, f1: 760, glide: 1.2, a: 0.4, d: 1, g: 0.035}); }, 0.5);
  sfx("dg_vine", v => { tone(v, {type: "sawtooth", f: 210, f1: 160, glide: 0.4, a: 0.05, d: 0.35, g: 0.05, filt: ["bandpass", 800, 6], vib: [20, 8]}); noise(v, {color: "pink", a: 0.01, d: 0.2, g: 0.1, filt: [["bandpass", 3000, 1]]}); }, 0.2);
  // ambiences, one-shots the runtime plays every few seconds at a random spot round the player
  sfx("dg_amb_vine", v => { modal(v, {f: 1900, ratios: [1, 1.5], d: 0.06, g: 0.06}); modal(v, {f: 2400, ratios: [1, 1.5], at: 0.12, d: 0.08, g: 0.05}); noise(v, {at: 0.4, a: 0.001, d: 0.05, g: 0.05, filt: [["bandpass", 3000, 4]]}); }, 0.6);
  sfx("dg_amb_sand", v => { noise(v, {color: "pink", a: 0.6, d: 1.2, g: 0.08, filt: [["bandpass", 1600, 1.2, 2600]]}); }, 0.5);
  sfx("dg_amb_crypt", v => { modal(v, {f: 392, ratios: [1, 2.76, 5.4], d: 2.2, g: 0.06}); modal(v, {f: 2200, ratios: [1], at: 0.8, d: 0.05, g: 0.05}); }, 0.9);
  sfx("dg_amb_anvil", v => { for (let k = 0; k < 4; k++) modal(v, {f: 1500, ratios: [1, 2.3], at: k * 0.5, d: 0.02, g: 0.06}); modal(v, {f: 330, ratios: [1, 2.4, 3.1], at: 1.1, d: 0.4, g: 0.05}); }, 0.7);
  sfx("dg_amb_wind", v => { tone(v, {type: "sine", f: 520, f1: 560, glide: 1.4, a: 0.5, d: 1.2, g: 0.05}); modal(v, {f: 1568, ratios: [1, 2.76], at: 0.6, d: 1.2, g: 0.04}); }, 0.8);
  sfx("dg_amb_frost", v => { tone(v, {type: "sawtooth", f: 160, f1: 120, glide: 0.8, a: 0.2, d: 0.8, g: 0.04, filt: ["bandpass", 700, 6], vib: [12, 6]}); modal(v, {f: 2600, ratios: [1, 2.2], at: 0.6, d: 0.04, g: 0.05}); }, 0.7);
  sfx("dg_amb_mine", v => { modal(v, {f: 1700, ratios: [1, 2.3], d: 0.03, g: 0.06}); noise(v, {at: 0.3, color: "brown", a: 0.2, d: 0.6, g: 0.1, filt: [["lowpass", 300, 0.8]]}); modal(v, {f: 2300, ratios: [1], at: 1.1, d: 0.04, g: 0.04}); }, 0.7);
  sfx("dg_amb_fort", v => { tone(v, {type: "sine", f: 300, f1: 330, glide: 1.2, a: 0.4, d: 1, g: 0.04}); noise(v, {at: 0.2, color: "pink", a: 0.5, d: 1, g: 0.06, filt: [["bandpass", 500, 1.2, 800]]}); }, 0.8);
  sfx("dg_amb_sewer", v => { for (const at of [0, 0.7, 1.3]) modal(v, {f: 1100 - at * 200, ratios: [1, 2.2], at, d: 0.07, g: 0.07}); noise(v, {at: 0.2, color: "pink", a: 0.4, d: 1.2, g: 0.05, filt: [["bandpass", 700, 1.5, 900]]}); }, 0.8);
}
