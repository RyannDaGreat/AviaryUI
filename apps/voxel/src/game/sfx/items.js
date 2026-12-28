/**
 * Item sounds: blades (draw, swing, hit, block), bows, zap and lightning lenses, the glider, eating and drinking, equipping, dropping,
 * picking up, tools, fire and fluids in the hand. All synthesized. Names are listed in `agents/.scratchpad/voxel2/changes2.md` under "sfx".
 *
 * Options (read from `game.sound(name, x, y, z, opts)`): `size` / `intensity` where a sound says so.
 */
import {pentatonic, semis} from "./vary.js";

/**
 * Command. Adds the item effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, grains, modal, fm, pluck, blips, ratchet, cachedRun
 */
export function registerItemSfx(sfx, {tone, noise, grains, modal, fm, pluck, blips, ratchet, cachedRun}) {
  // ----- blades: the swing is air pushed by a moving edge (a band-pass sweeping up and back), the hit is contact (click + body) -----
  const swing = (v, {lo, hi, len, g, low}) => {
    v.pitch *= v.r(0.94, 1.06);
    noise(v, {color: "pink", len, a: len * 0.35, r: len * 0.45, g, filt: [["bandpass", lo, 1.1, hi]]});
    noise(v, {len: len * 0.7, a: len * 0.3, r: len * 0.4, g: g * 0.35, filt: [["highpass", hi * 1.5, 0.7]]});
    if (low) tone(v, {f: low, f1: low * 0.7, glide: len, len, a: len * 0.4, g: g * 0.35, filt: ["lowpass", 400, 0.8]});
  };
  sfx("sword_swing", v => swing(v, {lo: 700, hi: 3600, len: 0.2, g: 0.3}));
  sfx("sword_swing_heavy", v => swing(v, {lo: 280, hi: 1700, len: 0.32, g: 0.4, low: 120}));
  sfx("tool_swing", v => swing(v, {lo: 500, hi: 2200, len: 0.16, g: 0.2}));
  sfx("sword_draw", v => { // the "shing": a metal scrape that rises, then rings
    noise(v, {a: 0.01, d: 0.18, g: 0.2, filt: [["bandpass", 2500, 3, 7000]]});
    modal(v, {f: v.r(2800, 3400), ratios: [1, 2.756, 5.404], d: 0.45, g: 0.22, at: 0.12});
  }, 0.2);
  sfx("sword_hit_flesh", v => {
    v.pitch *= v.r(0.92, 1.08);
    tone(v, {f: 190, f1: 70, glide: 0.09, d: 0.13, g: 0.55});
    noise(v, {color: "brown", a: 0.003, d: 0.1, g: 0.35, filt: [["lowpass", 900, 0.7]]});
    noise(v, {a: 0.001, d: 0.03, g: 0.25, filt: [["bandpass", 3000, 1.2]]});
    if (v.rand() < 0.5) tone(v, {type: "sawtooth", f: 300, f1: 110, glide: 0.08, at: 0.01, d: 0.09, g: 0.12, filt: ["lowpass", 700, 1]});
  });
  sfx("blade_clang", v => {
    const f = v.r(900, 1500);
    modal(v, {f, ratios: [1, 2.756, 5.404, 8.933], d: 0.5, g: 0.38, cents: 6});
    noise(v, {a: 0.001, d: 0.02, g: 0.3, filt: [["highpass", 3500, 0.7]]});
    tone(v, {f: 160, f1: 90, glide: 0.05, d: 0.06, g: 0.2});
  }, 0.2);
  sfx("shield_block", v => {
    modal(v, {f: v.r(380, 520), ratios: [1, 2.3, 4.1], d: 0.22, g: 0.4});
    tone(v, {f: 110, f1: 55, glide: 0.08, d: 0.14, g: 0.5});
    noise(v, {a: 0.001, d: 0.03, g: 0.3, filt: [["bandpass", 2200, 1]]});
  });
  sfx("armor_clink", v => { // a step in armour, or a piece being put on
    modal(v, {f: v.r(1400, 2200), ratios: [1, 2.756, 5.404], d: 0.12, g: 0.22});
    modal(v, {f: v.r(900, 1300), ratios: [1, 2.756], d: 0.09, g: 0.16, at: v.r(0.02, 0.06)});
    noise(v, {a: 0.001, d: 0.02, g: 0.12, filt: [["highpass", 4000, 0.7]]});
  });

  // ----- bows: draw = slow stick-slip creak (a saw whose pitch jitters upward), release = Karplus-Strong twang + air + knock -----
  sfx("bow_draw", v => {
    const len = v.r(0.45, 0.65);
    tone(v, {type: "sawtooth", f: 70, f1: v.r(130, 170), glide: len, len, a: 0.08, g: 0.07, vib: [v.r(20, 34), 18], filt: ["bandpass", 420, 5, 900]});
    noise(v, {color: "pink", len, a: 0.15, r: 0.15, g: 0.1, filt: [["bandpass", 600, 6, 1300]]});
    grains(v, {n: 5, span: len * 0.8, f: 1800, q: 5, gd: 0.01, g: 0.08});
  });
  sfx("bow_release", v => {
    pluck(v, {f: v.r(150, 200), ring: 0.55, rho: 0.992, pos: 0.15, bright: 0.35, g: 0.5});
    noise(v, {a: 0.003, d: 0.09, g: 0.3, filt: [["bandpass", 1600, 1.2, 600]]});
    modal(v, {f: v.r(260, 340), ratios: [1, 2.35, 3.9], d: 0.07, g: 0.22, at: 0.004});
  });
  sfx("arrow_whiz", v => {
    noise(v, {a: 0.03, d: 0.28, g: 0.2, filt: [["bandpass", 4200, 7, 1800]]});
    tone(v, {f: 3600, f1: 1700, glide: 0.28, d: 0.28, g: 0.03});
  });

  // ----- lenses: FM zaps with a crackle, lightning = a crack, a crackling body and a thunder tail -----
  sfx("zap_cast", v => {
    fm(v, {f: v.r(180, 240), ratio: 1.41, index: 9, f1: 1300, glide: 0.18, d: 0.22, g: 0.22, crackle: 0.012});
    grains(v, {n: 16, span: 0.22, f: 4600, q: 2, gd: 0.006, g: 0.3, jit: 0.4});
    noise(v, {a: 0.002, d: 0.12, g: 0.12, filt: [["highpass", 2500, 0.7]]});
  }, 0.3);
  sfx("zap_chain", v => { // the jump from one target to the next
    for (let i = 0; i < 3; i++) {
      fm(v, {f: v.r(500, 900), ratio: 2.3, index: 6, f1: 200, d: 0.06, g: 0.14, at: i * 0.05, crackle: 0.01});
      grains(v, {n: 5, span: 0.04, f: v.r(3500, 6000), q: 2, gd: 0.006, g: 0.25, at: i * 0.05});
    }
  }, 0.25);
  sfx("lens_charge", v => {
    fm(v, {f: 140, ratio: 3.01, index: 3, index1: 1.2, f1: 620, glide: 0.65, len: 0.7, a: 0.5, g: 0.13});
    tone(v, {f: 60, f1: 130, glide: 0.65, len: 0.7, a: 0.5, g: 0.1});
    grains(v, {n: 20, span: 0.65, f: 5200, q: 3, gd: 0.006, g: 0.1, decel: false});
  }, 0.25);
  sfx("lightning_strike", cachedRun("lightning_strike", {seconds: 4, variants: 3, build: v => {
    noise(v, {a: 0.001, d: 0.12, g: 0.7, filt: [["highpass", 700, 0.7]]});
    fm(v, {f: 90, ratio: 1.73, index: 12, d: 0.5, g: 0.28, crackle: 0.01});
    grains(v, {n: 40, span: 0.6, f: 3800, q: 1.5, gd: 0.01, g: 0.35, jit: 0.5, decel: true});
    tone(v, {f: 70, f1: 30, glide: 0.6, at: 0.02, d: 0.9, g: 0.5});
    noise(v, {color: "brown", at: 0.08, a: 0.03, d: 3, g: 0.7, filt: [["lowpass", 380, 0.7, 70]]});
    for (const at of [0.6, 1.4, 2.4]) noise(v, {color: "brown", at, a: 0.2, d: 1.3, g: 0.25, filt: [["lowpass", 150, 0.7]]});
  }}), 0.6, 0.8);
  sfx("spark_tick", v => { grains(v, {n: v.pick([2, 3, 4]), span: 0.06, f: v.r(3000, 6000), q: 3, gd: 0.006, g: 0.3}); });

  // ----- glider: leather snap and canvas flutter on opening, a soft fold on closing (the wind itself is a loop, sfx/loops.js) -----
  sfx("glider_flap", v => {
    noise(v, {color: "pink", a: 0.015, d: 0.16, g: 0.3, filt: [["bandpass", 900, 0.8, 350]]});
    grains(v, {n: 6, span: 0.14, f: 700, q: 1.2, type: "lowpass", gd: 0.03, g: 0.3, color: "pink"});
  });
  sfx("glider_close", v => {
    noise(v, {color: "pink", a: 0.04, d: 0.22, g: 0.22, filt: [["bandpass", 600, 0.9, 1500]]});
    tone(v, {f: 150, f1: 90, glide: 0.1, at: 0.15, d: 0.1, g: 0.2});
  });

  // ----- eating and drinking: crisp = bright grains, soft = wet squash, chew = repeats at 5 to 8 Hz -----
  const bite = (v, at, bright) => {
    grains(v, {at, n: 5, span: 0.05, f: bright ? 2800 : 1500, q: bright ? 1.4 : 0.9, gd: 0.04, g: bright ? 0.5 : 0.35, jit: 0.4});
    tone(v, {at, f: bright ? 150 : 110, f1: 70, glide: 0.06, d: 0.08, g: 0.25});
    if (!bright) tone(v, {at, f: 220, f1: 90, glide: 0.07, d: 0.09, g: 0.1, filt: ["lowpass", 500, 1]});
  };
  sfx("eat_crunch", v => { const n = v.pick([2, 3, 3, 4]); let at = 0; for (let i = 0; i < n; i++) { bite(v, at, true); at += v.r(0.1, 0.17); } });
  sfx("eat_soft", v => { const n = v.pick([3, 3, 4]); let at = 0; for (let i = 0; i < n; i++) { bite(v, at, false); at += v.r(0.12, 0.2); } blips(v, {n: 2, f: 300, span: 0.2, rise: 1.4, g: 0.08, at: 0.05}); });
  sfx("eat_swallow", v => { tone(v, {f: 260, f1: 90, glide: 0.12, d: 0.14, g: 0.3, filt: ["lowpass", 600, 1]}); noise(v, {a: 0.01, d: 0.1, g: 0.08, filt: [["bandpass", 500, 1]]}); });
  sfx("eat", v => { // random flavour: crisp, soft or a gulp-heavy mouthful
    const kind = v.pick(["crunch", "soft", "crunch", "soft", "mixed"]);
    let at = 0;
    const n = v.pick([3, 3, 4]);
    for (let i = 0; i < n; i++) { bite(v, at, kind === "crunch" || (kind === "mixed" && i % 2 === 0)); at += v.r(0.1, 0.17); }
    tone(v, {f: 240, f1: 85, glide: 0.12, at: at + 0.04, d: 0.14, g: 0.22, filt: ["lowpass", 600, 1]});
  });
  sfx("drink", v => {
    const n = v.pick([2, 3, 3]);
    for (let i = 0; i < n; i++) {
      const at = i * v.r(0.15, 0.2);
      tone(v, {f: v.r(380, 460), f1: v.r(200, 250), glide: 0.09, at, d: 0.11, g: 0.28, filt: ["lowpass", 700, 1]});
      noise(v, {at, a: 0.005, d: 0.09, g: 0.1, filt: [["bandpass", 420, 1]]});
      blips(v, {n: 2, f: 800, span: 0.07, rise: 1.6, g: 0.06, at});
    }
  });
  sfx("pour", v => { // liquid leaving a bottle: bubbles at a falling rate over a hush
    noise(v, {color: "pink", len: 0.7, a: 0.1, r: 0.3, g: 0.12, filt: [["bandpass", 1100, 1.2, 700]]});
    blips(v, {n: 9, f: 650, span: 0.6, rise: 1.7, g: 0.12, decel: true});
  }, 0.1);

  // ----- hands: equipping, dropping, picking up -----
  sfx("equip", v => { // cloth rustle plus a clip; the clip is one of three
    const kind = v.pick(["leather", "metal", "cloth"]);
    noise(v, {color: "pink", a: 0.03, d: 0.12, g: 0.22, filt: [["bandpass", 1200, 1, 2000]]});
    if (kind === "metal") modal(v, {f: v.r(2400, 3200), ratios: [1, 2.7], d: 0.08, g: 0.25, at: 0.09});
    else if (kind === "leather") { tone(v, {f: v.r(180, 240), f1: 120, glide: 0.04, d: 0.05, g: 0.25, at: 0.09}); noise(v, {at: 0.09, a: 0.001, d: 0.02, g: 0.12, filt: [["bandpass", 1500, 1.5]]}); }
    else noise(v, {color: "pink", at: 0.08, a: 0.02, d: 0.08, g: 0.15, filt: [["lowpass", 900, 0.8]]});
  });
  sfx("drop_item", v => { // a short toss: air, then a tick when it leaves the hand
    noise(v, {color: "pink", a: 0.02, d: 0.09, g: 0.14, filt: [["bandpass", 900, 1, 2200]]});
    tone(v, {f: v.r(500, 700), f1: 300, glide: 0.04, at: 0.05, d: 0.04, g: 0.12});
  });
  sfx("pickup", v => { // a pop that climbs the pentatonic scale a little each time, so a burst of pickups sounds like a run
    const f = 523.25 * semis(pentatonic(v.pick([0, 1, 2, 3, 4, 5])));
    tone(v, {f, f1: f * 1.9, glide: 0.06, d: 0.15, g: 0.3});
    tone(v, {type: "triangle", f: f * 2, f1: f * 3, glide: 0.05, at: 0.045, d: 0.12, g: 0.15});
    noise(v, {a: 0.001, d: 0.008, g: 0.08, filt: [["highpass", 5000, 0.7]]});
  }, 0.2);
  sfx("pickup_coin", v => {
    const f = v.r(3600, 4300);
    modal(v, {f, ratios: [1, 2.756, 5.404], d: 0.28, g: 0.3});
    modal(v, {f: f * 1.34, ratios: [1, 2.756], d: 0.4, g: 0.25, at: 0.07});
  }, 0.25);
  sfx("pickup_stack", v => { for (let i = 0; i < 3; i++) tone(v, {f: 700 * semis(pentatonic(i * 2)), f1: 1400 * semis(pentatonic(i * 2)), glide: 0.05, at: i * 0.045, d: 0.1, g: 0.2}); }, 0.2);

  // ----- tools, fire and fluids in the hand -----
  sfx("shear_snip", v => { for (const at of [0, 0.09]) { modal(v, {f: v.r(2600, 3400), ratios: [1, 2.756], d: 0.05, g: 0.25, at}); noise(v, {at, a: 0.001, d: 0.012, g: 0.2, filt: [["highpass", 4500, 0.7]]}); } });
  sfx("flint_strike", v => {
    noise(v, {a: 0.001, d: 0.03, g: 0.35, filt: [["bandpass", 3200, 1.4]]});
    modal(v, {f: v.r(1800, 2400), ratios: [1, 2.756], d: 0.04, g: 0.2});
    grains(v, {n: 6, span: 0.12, at: 0.02, f: 5500, q: 4, gd: 0.008, g: 0.15});
  });
  sfx("fire_ignite", v => {
    noise(v, {color: "pink", a: 0.04, d: 0.5, g: 0.3, filt: [["bandpass", 450, 0.8, 1600]]});
    noise(v, {color: "brown", a: 0.03, d: 0.45, g: 0.25, filt: [["lowpass", 300, 0.7]]});
    grains(v, {n: 14, span: 0.5, f: 3800, q: 1.5, gd: 0.008, g: 0.18, jit: 0.4});
  }, 0.15);
  sfx("fire_extinguish", v => {
    noise(v, {a: 0.01, d: 0.7, g: 0.3, filt: [["highpass", 2500, 0.6], ["bandpass", 5000, 0.5, 2800]]});
    tone(v, {f: 120, f1: 70, glide: 0.4, d: 0.5, g: 0.1});
  }, 0.2);
  sfx("fire_crackle", v => { grains(v, {n: v.pick([3, 5, 7]), span: v.r(0.3, 0.8), f: v.r(2800, 4200), q: 1.2, gd: 0.012, g: 0.3, jit: 0.5}); noise(v, {color: "brown", len: 0.5, a: 0.1, r: 0.2, g: 0.06, filt: [["lowpass", 280, 0.7]]}); }, 0.1);
  sfx("bucket_fill", v => { noise(v, {color: "pink", len: 0.6, a: 0.08, r: 0.25, g: 0.14, filt: [["bandpass", 900, 1, 500]]}); blips(v, {n: 6, f: 500, span: 0.5, rise: 1.8, g: 0.1}); modal(v, {f: 700, ratios: [1, 2.756], d: 0.1, g: 0.12, at: 0.02}); }, 0.1);
  sfx("bucket_pour", v => { noise(v, {color: "pink", len: 0.9, a: 0.12, r: 0.3, g: 0.2, filt: [["bandpass", 1000, 0.8, 600]]}); blips(v, {n: 8, f: 550, span: 0.8, rise: 1.7, g: 0.1, decel: true}); }, 0.1);
  sfx("hammer_tap", v => { modal(v, {f: v.r(1100, 1500), ratios: [1, 2.756, 5.404], d: 0.18, g: 0.3}); tone(v, {f: 190, f1: 110, glide: 0.04, d: 0.06, g: 0.25}); noise(v, {a: 0.001, d: 0.015, g: 0.2, filt: [["highpass", 3000, 0.7]]}); }, 0.15);
}
