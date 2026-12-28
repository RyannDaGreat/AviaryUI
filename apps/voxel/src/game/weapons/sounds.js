/**
 * Shot sounds of the front-line guns, built from the same voices as military/sounds.js. Each gun has its own crack and body so they feel
 * different: a light carbine snap, a heavy battle-rifle bark, the machine gun's chatter, the shotgun thumps, a quiet hush, a rail's whine.
 */
import {RELOAD_SCRIPTS, FAMILY} from "../sfx/gunwire.js";

/** Reload scripts and sound families of the new shot sounds: they reload like the sound they copy. */
const RELOAD_LIKE = {
  mil_assault: "mil_rifle", mil_battle: "mil_rifle", mil_marksman: "mil_rifle", mil_lmg: "mil_hornet", mil_hush: "mil_smg", mil_magnum: "mil_revolver", mil_antimat: "mil_sniper",
  mil_autoshot: "mil_rifle", mil_double: "mil_thump", mil_flame: "mil_hornet", mil_rail: "mil_rifle",
  mil_pulse: "mil_smg", mil_arc: "mil_rifle", mil_storm: "mil_rifle", mil_plasma: "mil_rifle", mil_ion: "mil_thump",
  mil_minigun: "mil_hornet", mil_carbine: "mil_rifle", mil_sawed: "mil_thump", mil_hushlong: "mil_sniper", mil_mortar: "mil_thump", mil_bow: "mil_thump", mil_hushsmg: "mil_smg", mil_crossbow: "mil_thump", mil_trench: "mil_thump", mil_snapper: "mil_smg", mil_grenadier: "mil_thump", mil_volley: "mil_thump", mil_buster: "mil_thump",
};

/**
 * Command. Adds the front-line shot sounds to the sound table, and the reload scripts of the guns that use them.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerWeaponSfx(sfx, {tone, noise, grains, modal}) {
  sfx("mil_assault", v => {
    noise(v, {a: 0.001, d: 0.045, g: 0.65, filt: [["highpass", 1700, 0.7]]});
    tone(v, {f: 400, f1: 95, glide: 0.06, d: 0.12, g: 0.5});
    noise(v, {a: 0.002, d: 0.14, g: 0.2, filt: [["bandpass", 1000, 0.8, 300]]});
  }, 0.2);
  sfx("mil_battle", v => {
    noise(v, {a: 0.001, d: 0.08, g: 0.75, filt: [["highpass", 1300, 0.7]]});
    tone(v, {f: 280, f1: 56, glide: 0.1, d: 0.26, g: 0.62});
    noise(v, {color: "brown", a: 0.003, d: 0.28, g: 0.35, filt: [["lowpass", 900, 0.7, 150]]});
  }, 0.3);
  sfx("mil_marksman", v => {
    noise(v, {a: 0.001, d: 0.09, g: 0.75, filt: [["highpass", 1100, 0.7]]});
    tone(v, {f: 240, f1: 48, glide: 0.14, d: 0.4, g: 0.62});
    modal(v, {f: 1500, ratios: [1, 1.8, 2.7], d: 0.6, g: 0.05, at: 0.03});
  }, 0.42);
  sfx("mil_lmg", v => {
    noise(v, {a: 0.001, d: 0.05, g: 0.6, filt: [["highpass", 1500, 0.7]]});
    tone(v, {f: 300, f1: 70, glide: 0.07, d: 0.14, g: 0.58});
    noise(v, {color: "brown", a: 0.002, d: 0.16, g: 0.3, filt: [["lowpass", 800, 0.7, 150]]});
  }, 0.25);
  sfx("mil_autoshot", v => {
    noise(v, {a: 0.001, d: 0.14, g: 0.7, filt: [["highpass", 600, 0.7]]});
    tone(v, {f: 170, f1: 44, glide: 0.12, d: 0.3, g: 0.62});
    grains(v, {n: 6, span: 0.1, at: 0.02, f: 2800, q: 0.8, gd: 0.015, g: 0.18});
  }, 0.22);
  sfx("mil_double", v => {
    noise(v, {a: 0.001, d: 0.26, g: 0.85, filt: [["highpass", 400, 0.7]]});
    tone(v, {f: 130, f1: 30, glide: 0.22, d: 0.5, g: 0.8});
    noise(v, {color: "brown", a: 0.003, d: 0.55, g: 0.55, filt: [["lowpass", 600, 0.7, 100]]});
    grains(v, {n: 10, span: 0.18, at: 0.03, f: 2400, q: 0.8, gd: 0.02, g: 0.22});
  }, 0.3);
  sfx("mil_hush", v => {
    noise(v, {a: 0.002, d: 0.04, g: 0.16, filt: [["bandpass", 2600, 1, 900]]});
    tone(v, {f: 260, f1: 120, glide: 0.04, d: 0.05, g: 0.1});
  }, 0.05);
  sfx("mil_magnum", v => {
    noise(v, {a: 0.001, d: 0.1, g: 0.8, filt: [["highpass", 1000, 0.7]]});
    tone(v, {f: 200, f1: 44, glide: 0.12, d: 0.38, g: 0.7});
    noise(v, {color: "brown", a: 0.004, d: 0.4, g: 0.45, filt: [["lowpass", 800, 0.7, 120]]});
    modal(v, {f: 900, ratios: [1, 2.2], d: 0.5, g: 0.07, at: 0.02});
  }, 0.28);
  sfx("mil_antimat", v => {
    noise(v, {a: 0.001, d: 0.14, g: 0.9, filt: [["highpass", 700, 0.7]]});
    tone(v, {f: 150, f1: 28, glide: 0.3, d: 0.9, g: 0.85});
    noise(v, {color: "brown", a: 0.005, d: 1, g: 0.6, filt: [["lowpass", 600, 0.7, 80]]});
    modal(v, {f: 1200, ratios: [1, 1.7, 2.9], d: 1.2, g: 0.08, at: 0.05});
  }, 0.6);
  sfx("mil_flame", v => {
    noise(v, {a: 0.01, d: 0.12, g: 0.5, filt: [["bandpass", 700, 0.5, 400]]});
    noise(v, {color: "brown", a: 0.01, d: 0.14, g: 0.4, filt: [["lowpass", 500, 0.7, 100]]});
  }, 0.1);
  sfx("mil_rail", v => {
    tone(v, {type: "sawtooth", f: 200, f1: 3200, glide: 0.18, d: 0.22, g: 0.16, filt: ["lowpass", 4000, 1]});
    noise(v, {a: 0.001, d: 0.06, g: 0.8, at: 0.16, filt: [["highpass", 1500, 0.7]]});
    tone(v, {f: 260, f1: 40, glide: 0.4, at: 0.16, d: 0.7, g: 0.7});
    modal(v, {f: 2200, ratios: [1, 1.5, 2.4], d: 0.8, g: 0.06, at: 0.18});
  }, 0.45);
  sfx("mil_minigun", v => {
    noise(v, {a: 0.001, d: 0.035, g: 0.55, filt: [["highpass", 1800, 0.7]]});
    tone(v, {f: 330, f1: 110, glide: 0.04, d: 0.08, g: 0.5});
    tone(v, {type: "sawtooth", f: 90, f1: 140, glide: 0.1, d: 0.12, g: 0.07, filt: ["lowpass", 700, 1]});
  }, 0.12);
  sfx("mil_carbine", v => {
    noise(v, {a: 0.001, d: 0.035, g: 0.6, filt: [["highpass", 2200, 0.7]]});
    tone(v, {f: 520, f1: 140, glide: 0.04, d: 0.09, g: 0.42});
    noise(v, {a: 0.002, d: 0.1, g: 0.15, filt: [["bandpass", 1500, 0.8, 400]]});
  }, 0.16);
  sfx("mil_sawed", v => {
    noise(v, {a: 0.001, d: 0.2, g: 0.9, filt: [["highpass", 500, 0.7]]});
    tone(v, {f: 150, f1: 38, glide: 0.14, d: 0.32, g: 0.85});
    noise(v, {color: "brown", a: 0.002, d: 0.3, g: 0.5, filt: [["lowpass", 700, 0.7, 110]]});
  }, 0.2);
  sfx("mil_hushlong", v => {
    noise(v, {a: 0.002, d: 0.05, g: 0.22, filt: [["bandpass", 2000, 1, 800]]});
    tone(v, {f: 190, f1: 70, glide: 0.07, d: 0.1, g: 0.2});
    modal(v, {f: 1800, ratios: [1, 2.1], d: 0.25, g: 0.025, at: 0.04});
  }, 0.1);
  sfx("mil_mortar", v => {
    tone(v, {f: 110, f1: 32, glide: 0.25, d: 0.7, g: 0.9});
    noise(v, {color: "brown", a: 0.004, d: 0.6, g: 0.6, filt: [["lowpass", 500, 0.7, 90]]});
    tone(v, {f: 1400, f1: 500, glide: 0.5, at: 0.12, d: 0.55, g: 0.04});
  }, 0.5);
  sfx("mil_pulse", v => {
    tone(v, {type: "square", f: 1500, f1: 420, glide: 0.07, d: 0.1, g: 0.22, filt: ["lowpass", 5000, 1]});
    noise(v, {a: 0.001, d: 0.03, g: 0.3, filt: [["highpass", 3000, 0.7]]});
    tone(v, {f: 200, f1: 90, glide: 0.06, d: 0.1, g: 0.3});
  }, 0.2);
  sfx("mil_arc", v => {
    tone(v, {type: "sawtooth", f: 2400, f1: 500, glide: 0.06, d: 0.09, g: 0.16, filt: ["lowpass", 6000, 1]});
    noise(v, {a: 0.001, d: 0.025, g: 0.5, filt: [["highpass", 2800, 0.7]]});
    tone(v, {f: 260, f1: 80, glide: 0.05, d: 0.09, g: 0.35});
  }, 0.18);
  sfx("mil_storm", v => {
    noise(v, {a: 0.001, d: 0.14, g: 0.6, filt: [["highpass", 1200, 0.7]]});
    grains(v, {n: 12, span: 0.16, at: 0.01, f: 3200, q: 1.5, gd: 0.012, g: 0.2});
    tone(v, {f: 180, f1: 50, glide: 0.12, d: 0.26, g: 0.6});
  }, 0.3);
  sfx("mil_plasma", v => {
    tone(v, {type: "sine", f: 300, f1: 1100, glide: 0.1, d: 0.2, g: 0.3});
    noise(v, {a: 0.003, d: 0.12, g: 0.3, filt: [["bandpass", 1800, 1, 700]]});
    tone(v, {f: 140, f1: 50, glide: 0.15, d: 0.28, g: 0.4});
  }, 0.3);
  sfx("mil_ion", v => {
    tone(v, {type: "sawtooth", f: 120, f1: 900, glide: 0.25, d: 0.3, g: 0.14, filt: ["lowpass", 3000, 1]});
    tone(v, {f: 100, f1: 26, glide: 0.35, at: 0.2, d: 0.8, g: 0.8});
    noise(v, {color: "brown", a: 0.01, at: 0.2, d: 0.7, g: 0.5, filt: [["lowpass", 700, 0.7, 100]]});
  }, 0.5);
  sfx("mil_hushsmg", v => {
    noise(v, {a: 0.001, d: 0.025, g: 0.14, filt: [["bandpass", 3200, 1, 1100]]});
    tone(v, {f: 330, f1: 150, glide: 0.025, d: 0.04, g: 0.1});
    noise(v, {a: 0.001, at: 0.015, d: 0.02, g: 0.06, filt: [["highpass", 4000, 0.7]]});
  }, 0.04);
  sfx("mil_trench", v => {
    noise(v, {a: 0.001, d: 0.12, g: 0.8, filt: [["highpass", 700, 0.7]]});
    tone(v, {f: 190, f1: 45, glide: 0.12, d: 0.3, g: 0.7});
    noise(v, {color: "brown", a: 0.002, d: 0.3, g: 0.55, filt: [["lowpass", 900, 0.7, 150]]});
    grains(v, {n: 6, span: 0.1, at: 0.02, f: 3000, q: 1, gd: 0.015, g: 0.18});
  }, 0.3);
  sfx("mil_snapper", v => {
    noise(v, {a: 0.001, d: 0.02, g: 0.5, filt: [["highpass", 3200, 0.7]]});
    tone(v, {type: "square", f: 780, f1: 240, glide: 0.025, d: 0.04, g: 0.2, filt: ["lowpass", 4000, 1]});
    tone(v, {f: 300, f1: 110, glide: 0.03, d: 0.05, g: 0.25});
  }, 0.08);
  sfx("mil_grenadier", v => {
    tone(v, {f: 150, f1: 48, glide: 0.1, d: 0.22, g: 0.65});
    noise(v, {a: 0.002, d: 0.12, g: 0.4, filt: [["bandpass", 1100, 0.9, 400]]});
    modal(v, {f: 1200, ratios: [1, 2.6], at: 0.02, d: 0.12, g: 0.12});
  }, 0.15);
  sfx("mil_volley", v => {
    noise(v, {a: 0.004, d: 0.5, g: 0.5, filt: [["bandpass", 2400, 0.6, 900]]});
    tone(v, {f: 220, f1: 90, glide: 0.2, d: 0.3, g: 0.4});
    grains(v, {n: 10, span: 0.25, at: 0.0, f: 3500, q: 1.2, gd: 0.02, g: 0.12});
  }, 0.3);
  sfx("mil_buster", v => {
    tone(v, {f: 90, f1: 24, glide: 0.4, d: 1.1, g: 0.9});
    noise(v, {color: "brown", a: 0.01, d: 1, g: 0.65, filt: [["lowpass", 450, 0.7, 70]]});
    noise(v, {a: 0.003, d: 0.2, g: 0.45, filt: [["highpass", 900, 0.7]]});
  }, 0.55);
  sfx("mil_crossbow", v => {
    noise(v, {a: 0.001, d: 0.025, g: 0.55, filt: [["bandpass", 3000, 1.5, 1200]]});
    tone(v, {type: "triangle", f: 180, f1: 70, glide: 0.04, d: 0.14, g: 0.6});
    modal(v, {f: 1100, ratios: [1, 1.5, 2.2], at: 0.01, d: 0.3, g: 0.08});
  }, 0.1);
  sfx("mil_bow", v => {
    noise(v, {a: 0.001, d: 0.05, g: 0.35, filt: [["bandpass", 2200, 1.2, 800]]});
    tone(v, {type: "triangle", f: 220, f1: 90, glide: 0.05, d: 0.16, g: 0.45});
    tone(v, {f: 1500, f1: 700, glide: 0.2, at: 0.02, d: 0.22, g: 0.08});
  }, 0.15);
  for (const [name, like] of Object.entries(RELOAD_LIKE)) { RELOAD_SCRIPTS[name] = RELOAD_SCRIPTS[like]; FAMILY[name] = FAMILY[like]; }
}
