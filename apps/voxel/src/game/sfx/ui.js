/**
 * Interface sounds: clicks that never clash (every click is a note of one pentatonic scale), hover, toggles, errors, the pack opening,
 * crafting success (one voice per station), trade chimes and coins, a map unfolding, book pages, the linking book's whoosh, discovery and
 * achievement jingles. Short, tonal, quiet. Options: `intensity` (0..1) on `craft_success` sets how big the flourish is.
 */
import {pentatonic, semis} from "./vary.js";

/** Root of the interface scale in Hz (C5) and the number of scale degrees a click can wander over. */
const UI_ROOT = 523.25, UI_DEGREES = 5;

/**
 * Command. Adds the interface effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, grains, modal, pluck, blips
 */
export function registerUiSfx(sfx, {tone, noise, grains, modal, pluck, blips}) {
  /** Pure function. Frequency of scale degree `d` over the UI root. */
  const note = d => UI_ROOT * semis(pentatonic(d));

  sfx("ui_click", v => { // a soft tick and a short note from the scale (any two notes of a pentatonic scale agree)
    const f = note(v.pick([0, 1, 2, 3, 4]) - 2);
    tone(v, {f: f * 2.6, f1: f * 1.7, glide: 0.02, d: 0.035, g: 0.2});
    noise(v, {a: 0.001, d: 0.012, g: 0.09, filt: [["highpass", 4000, 0.7]]});
    tone(v, {type: "triangle", f, d: 0.05, g: 0.06});
  });
  sfx("ui_hover", v => { tone(v, {f: v.r(1900, 2300), d: 0.018, g: 0.07}); });
  sfx("ui_toggle_on", v => { tone(v, {f: note(2), d: 0.05, g: 0.18}); tone(v, {f: note(4), at: 0.05, d: 0.08, g: 0.18}); noise(v, {a: 0.001, d: 0.01, g: 0.07, filt: [["highpass", 4000, 0.7]]}); });
  sfx("ui_toggle_off", v => { tone(v, {f: note(4), d: 0.05, g: 0.16}); tone(v, {f: note(2), at: 0.05, d: 0.08, g: 0.16}); });
  sfx("ui_error", v => { tone(v, {type: "triangle", f: 196, d: 0.1, g: 0.25}); tone(v, {type: "triangle", f: 164.8, at: 0.1, d: 0.16, g: 0.25}); noise(v, {a: 0.002, d: 0.03, g: 0.08, filt: [["lowpass", 900, 0.7]]}); });
  sfx("ui_open", v => {
    tone(v, {type: "triangle", f: note(0), f1: note(5), len: 0.14, g: 0.2});
    tone(v, {type: "triangle", f: note(2), f1: note(7), at: 0.05, len: 0.14, g: 0.15});
    noise(v, {a: 0.03, d: 0.12, g: 0.05, filt: [["bandpass", 1500, 1, 4000]]});
  });
  sfx("ui_close", v => {
    tone(v, {type: "triangle", f: note(5), f1: note(0), len: 0.14, g: 0.2});
    tone(v, {type: "triangle", f: note(7), f1: note(2), at: 0.05, len: 0.12, g: 0.13});
    noise(v, {a: 0.03, d: 0.12, g: 0.05, filt: [["bandpass", 4000, 1, 1500]]});
  });
  sfx("slot_move", v => { noise(v, {color: "pink", a: 0.005, d: 0.05, g: 0.12, filt: [["bandpass", 1800, 1.2]]}); tone(v, {f: v.r(260, 340), f1: 200, glide: 0.02, d: 0.03, g: 0.1}); });
  sfx("trash_crumple", v => { // paper crumpled in a fist: a soft rustle falling in pitch, a few crackles, a dull drop at the end
    noise(v, {color: "pink", a: 0.01, d: 0.16, g: 0.14, filt: [["bandpass", 2600, 0.9, 1100]]});
    grains(v, {n: 9, span: 0.18, f: 3000, q: 1.2, gd: 0.012, g: 0.1, color: "pink", jit: 0.5});
    tone(v, {f: 150, f1: 85, glide: 0.04, at: 0.12, d: 0.05, g: 0.1});
  });
  sfx("pack_open", v => { // leather rustle, a buckle, a pocket of air
    noise(v, {color: "pink", a: 0.04, d: 0.2, g: 0.2, filt: [["bandpass", 900, 0.8, 1800]]});
    grains(v, {n: 6, span: 0.16, f: 2200, q: 1.5, gd: 0.02, g: 0.14, color: "pink"});
    modal(v, {f: v.r(2600, 3200), ratios: [1, 2.756], d: 0.08, g: 0.2, at: 0.12});
    tone(v, {f: 180, f1: 110, glide: 0.05, at: 0.18, d: 0.06, g: 0.15});
  }, 0.1);
  sfx("pack_close", v => { noise(v, {color: "pink", a: 0.03, d: 0.15, g: 0.18, filt: [["bandpass", 1600, 0.8, 800]]}); tone(v, {f: 170, f1: 100, glide: 0.05, at: 0.1, d: 0.06, g: 0.2}); modal(v, {f: v.r(2400, 2900), ratios: [1, 2.756], d: 0.06, g: 0.16, at: 0.11}); }, 0.1);

  // crafting success: a different voice per station. `kind` is picked by name; `craft` keeps the old name for callers that do not say.
  const hammerRing = (v, at, f, g) => { modal(v, {at, f, ratios: [1, 2.756, 5.404], d: 0.22, g}); noise(v, {at, a: 0.001, d: 0.02, g: g * 0.8, filt: [["highpass", 3000, 0.7]]}); };
  const flourish = (v, base, n, step = 0.08) => { for (let i = 0; i < n; i++) tone(v, {type: "triangle", f: base * semis(pentatonic(i)), at: 0.35 + i * step, d: 0.4, g: 0.12}); };
  sfx("craft_bench", v => { for (const at of [0, 0.13, 0.26]) { modal(v, {at, f: v.r(300, 380), ratios: [1, 2.35, 3.9], d: 0.07, g: 0.28}); tone(v, {at, f: 150, f1: 90, glide: 0.03, d: 0.05, g: 0.2}); } flourish(v, 784, 3 + Math.round((v.o?.intensity ?? 0.5) * 2)); }, 0.1);
  sfx("craft_forge", v => { for (const at of [0, 0.16, 0.32]) hammerRing(v, at, v.r(1300, 1700) * (1 + at * 0.4), 0.28); noise(v, {at: 0.45, a: 0.02, d: 0.3, g: 0.1, filt: [["highpass", 2500, 0.6]]}); flourish(v, 1046, 4); }, 0.15);
  sfx("craft_loom", v => { for (let i = 0; i < 5; i++) { noise(v, {at: i * 0.09, color: "pink", a: 0.01, d: 0.07, g: 0.14, filt: [["bandpass", 1500, 1, 900]]}); tone(v, {at: i * 0.09, f: 240, f1: 170, glide: 0.03, d: 0.04, g: 0.08}); } flourish(v, 659, 3); });
  sfx("craft_kiln", v => { noise(v, {color: "brown", len: 0.4, a: 0.08, r: 0.15, g: 0.25, filt: [["lowpass", 300, 0.7]]}); grains(v, {n: 10, span: 0.4, f: 3600, q: 1.5, gd: 0.01, g: 0.14, jit: 0.4}); modal(v, {at: 0.4, f: 1400, ratios: [1, 2.18, 3.6], d: 0.3, g: 0.25}); flourish(v, 880, 3); }, 0.15);
  sfx("craft", v => { for (const at of [0, 0.14, 0.28]) { modal(v, {f: 1500 * v.r(0.95, 1.08), ratios: [1, 2.756, 5.404], d: 0.25, g: 0.3, at}); noise(v, {at, a: 0.001, d: 0.02, g: 0.25, filt: [["highpass", 3000, 0.7]]}); } flourish(v, 1046, 3 + Math.round((v.o?.intensity ?? 0.5) * 2)); }, 0.2);

  // trade: coins, then a chime. `coin_clink` is one coin; `trade_chime` the deal.
  sfx("coin_clink", v => { const f = v.r(3800, 4800); modal(v, {f, ratios: [1, 2.756, 5.404], d: 0.22, g: 0.25}); modal(v, {f: f * 1.26, ratios: [1, 2.756], d: 0.3, g: 0.2, at: v.r(0.04, 0.08)}); }, 0.25);
  sfx("trade_chime", v => {
    for (let i = 0; i < 3; i++) { const f = v.r(3600, 4600); modal(v, {f, ratios: [1, 2.756, 5.404], d: 0.2, g: 0.2, at: i * v.r(0.06, 0.1)}); }
    [note(2), note(4), note(7)].forEach((f, i) => tone(v, {f, at: 0.3 + i * 0.1, d: 0.6, g: 0.13}));
  }, 0.3);
  sfx("gnome_trade", v => { for (let i = 0; i < 3; i++) modal(v, {f: v.r(3200, 4200), ratios: [1, 2.756, 5.404], d: 0.3, g: 0.22, at: i * 0.09}); noise(v, {color: "pink", a: 0.02, d: 0.2, g: 0.06, filt: [["lowpass", 1500, 0.7]]}); }, 0.2);

  // paper and books
  sfx("map_unfold", v => { // paper crackle over a long swish: unfolding in three stages
    for (let i = 0; i < 3; i++) { const at = i * v.r(0.14, 0.2); noise(v, {at, color: "pink", a: 0.04, d: 0.2, g: 0.16, filt: [["highpass", 1200, 0.6], ["bandpass", 3000, 0.5]]}); grains(v, {at, n: 8, span: 0.16, f: 5200, q: 0.8, type: "highpass", gd: 0.012, g: 0.1}); }
    tone(v, {f: 160, f1: 120, glide: 0.2, at: 0.5, d: 0.1, g: 0.06});
  }, 0.1);
  sfx("map_fold", v => { for (let i = 0; i < 2; i++) noise(v, {at: i * 0.12, color: "pink", a: 0.02, d: 0.14, g: 0.16, filt: [["bandpass", 2800, 0.6, 1600]]}); grains(v, {n: 6, span: 0.2, f: 4800, q: 0.8, type: "highpass", gd: 0.012, g: 0.1}); }, 0.1);
  sfx("page_flip", v => { noise(v, {color: "pink", a: 0.015, d: v.r(0.1, 0.16), g: 0.2, filt: [["highpass", 1200, 0.6], ["bandpass", v.r(2600, 3400), 0.5]]}); noise(v, {at: 0.07, a: 0.01, d: 0.05, g: 0.07, filt: [["highpass", 5000, 0.7]]}); tone(v, {f: 140, f1: 100, glide: 0.04, at: 0.1, d: 0.04, g: 0.05}); }, 0.1);
  sfx("book_open", v => { tone(v, {f: 120, f1: 80, glide: 0.06, d: 0.1, g: 0.3}); noise(v, {color: "pink", a: 0.02, d: 0.2, g: 0.18, filt: [["bandpass", 1500, 0.7, 2500]]}); grains(v, {n: 5, span: 0.15, f: 3000, q: 1, gd: 0.02, g: 0.1}); }, 0.15);
  sfx("book_close", v => { noise(v, {color: "pink", a: 0.015, d: 0.1, g: 0.15, filt: [["bandpass", 2400, 0.7]]}); tone(v, {f: 130, f1: 70, glide: 0.06, at: 0.08, d: 0.12, g: 0.35}); noise(v, {color: "brown", at: 0.08, a: 0.004, d: 0.08, g: 0.2, filt: [["lowpass", 500, 0.7]]}); }, 0.15);
  sfx("link_book_whoosh", v => { // the linking book: air drawn in, a bell chord, a pop of air at the end
    noise(v, {color: "pink", a: 0.5, d: 0.7, g: 0.3, filt: [["bandpass", 300, 0.7, 3600]]});
    for (const [i, f] of [392, 523.25, 659.25, 784, 987.77].entries()) tone(v, {f, at: 0.12 + i * 0.07, a: 0.08, d: 1.1, g: 0.08});
    modal(v, {f: 1568, ratios: [1, 2.756, 5.404], at: 0.65, d: 0.8, g: 0.12});
    grains(v, {n: 24, span: 0.8, at: 0.2, f: 6500, q: 3, gd: 0.01, g: 0.07, jit: 0.4});
    noise(v, {at: 0.8, a: 0.003, d: 0.08, g: 0.2, filt: [["lowpass", 1500, 0.7]]});
  }, 0.6);

  // jingles
  sfx("discover", v => { [0, 2, 4, 7].forEach((d, i) => { const f = note(d); tone(v, {type: "triangle", f, at: i * 0.1, d: 0.5, g: 0.18}); tone(v, {f: f * 2, at: i * 0.1, d: 0.35, g: 0.06}); }); modal(v, {f: 2093, ratios: [1, 2.756, 5.404], at: 0.45, d: 0.9, g: 0.12}); }, 0.5);
  sfx("achievement", v => { [0, 2, 4, 5, 7].forEach((d, i) => pluck(v, {f: note(d) * 0.5, at: i * 0.09, ring: 0.9, rho: 0.994, pos: 0.2, bright: 0.5, g: 0.3})); modal(v, {f: 3136, ratios: [1, 2.756], at: 0.5, d: 1, g: 0.1}); }, 0.5);
  sfx("notify_ping", v => { modal(v, {f: v.r(1300, 1500), ratios: [1, 2.4, 4.1], d: 0.35, g: 0.2}); }, 0.3);
  sfx("sparkle", v => { for (let i = 0; i < 6; i++) tone(v, {f: v.r(3500, 7000), at: i * v.r(0.03, 0.07), d: 0.18, g: 0.07}); blips(v, {n: 2, f: 3000, span: 0.2, rise: 1.3, g: 0.04}); }, 0.5);
}
