/**
 * Creature voices and footsteps. Ten voice families (critter, beast, giant, bug, bird, slime, undead, spirit, construct, serpent), each with
 * four calls: `cr_<family>_<call|hurt|die|attack>`; and footsteps `foot_<kind>` by size and by foot (tiny .. huge, hoof, paw, claw, slither,
 * skitter, hop, armor, wing). `size` (option of `game.sound`) lowers the pitch and lengthens the sound (size^-0.4 and size^0.5), so one
 * recipe serves a mouse and a mammoth; `FAMILY_OF` and `FOOT_OF` say which family and foot an existing creature kind uses.
 */
import {sizeScale, spread} from "./vary.js";

/** Which voice family each creature kind uses (new kinds: add a row here). Kinds not listed fall back to `critter`. */
export const FAMILY_OF = {
  gnome: "critter", waddler: "critter", fluffback: "beast", puddlehop: "slime", glowmoth: "bug", mite: "bug", sporeling: "slime", boulderback: "giant", nightkite: "bird",
  dog: "beast", cat: "critter", sheep: "beast", goat: "beast", horse: "beast", deer: "beast", finch: "bird",
};
/** Which footstep effect each creature kind makes, and its `size` option. Kinds not listed make no footstep sound. */
export const FOOT_OF = {
  gnome: ["foot_tiny", 0.9], waddler: ["foot_small", 0.7], fluffback: ["foot_paw", 0.9], puddlehop: ["foot_hop", 0.6], mite: ["foot_skitter", 0.5], sporeling: ["foot_small", 1],
  boulderback: ["foot_huge", 1.6], dog: ["foot_paw", 0.9], cat: ["foot_paw", 0.5], sheep: ["foot_hoof", 0.8], goat: ["foot_hoof", 0.7], horse: ["foot_hoof", 1.4], deer: ["foot_hoof", 1.1],
};

/**
 * Command. Adds the creature effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, grains, modal, vox, fm, blips
 */
export function registerCreatureSfx(sfx, {tone, noise, grains, modal, vox, fm, blips}) {
  /** Command. Applies the creature's `size` and a small random pitch spread to the voice; returns the time scale. */
  const body = v => { const s = sizeScale(v.o?.size ?? 1); v.pitch *= s.pitch * spread(v.rand, 0.07); return s.time; };

  const FAMILIES = {
    critter: { // high, short, formant "ee" and "eh"
      call: v => { const T = body(v); vox(v, {f0: [620, 880], from: "e", len: 0.13 * T, g: 0.4, q: 7, a: 0.01}); vox(v, {f0: [820, 640], from: "i", to: "e", len: 0.16 * T, g: 0.35, q: 7, at: 0.17 * T}); },
      hurt: v => { const T = body(v); vox(v, {f0: [1000, 560], from: "a", to: "i", len: 0.2 * T, g: 0.4, q: 7, vib: [14, 0.04]}); },
      die: v => { const T = body(v); vox(v, {f0: [800, 140], from: "a", to: "u", len: 0.7 * T, g: 0.4, q: 7, vib: [8, 0.05], r: 0.3}); },
      attack: v => { const T = body(v); vox(v, {f0: [500, 900], wave: "square", from: "e", len: 0.12 * T, g: 0.3, q: 6}); noise(v, {a: 0.002, d: 0.05, g: 0.12, filt: [["bandpass", 2200, 1.2]]}); },
    },
    beast: { // mid-range mammal: open vowels, breath
      call: v => { const T = body(v); vox(v, {f0: [240, 300], from: "a", to: "o", len: 0.4 * T, g: 0.4, q: 6, vib: [6, 0.03], breath: 0.06, a: 0.06}); },
      hurt: v => { const T = body(v); vox(v, {f0: [420, 230], from: "a", to: "ae", len: 0.22 * T, g: 0.45, q: 6, vib: [16, 0.05]}); },
      die: v => { const T = body(v); vox(v, {f0: [330, 80], from: "a", to: "o", len: 0.95 * T, g: 0.42, q: 6, vib: [10, 0.07], breath: 0.05, r: 0.45}); },
      attack: v => { const T = body(v); vox(v, {f0: [170, 230], wave: "sawtooth", from: "a", to: "o", len: 0.28 * T, g: 0.45, q: 5, breath: 0.12}); noise(v, {a: 0.002, d: 0.06, g: 0.14, filt: [["bandpass", 1400, 1]]}); },
    },
    giant: { // very low: slow vowel, rumbling noise, a stomp in the attack
      call: v => { const T = body(v); noise(v, {color: "brown", len: 0.9 * T, a: 0.15, r: 0.35, g: 0.45, filt: [["lowpass", 200, 0.7]]}); vox(v, {f0: [70, 55], from: "o", len: 0.8 * T, g: 0.38, q: 4, vib: [10, 0.05], a: 0.12}); },
      hurt: v => { const T = body(v); vox(v, {f0: [130, 70], from: "a", to: "o", len: 0.35 * T, g: 0.45, q: 4, vib: [14, 0.06]}); noise(v, {color: "brown", len: 0.3 * T, a: 0.02, g: 0.3, filt: [["lowpass", 250, 0.7]]}); },
      die: v => { const T = body(v); noise(v, {color: "brown", len: 1.5 * T, a: 0.08, r: 0.7, g: 0.45, filt: [["lowpass", 220, 0.7, 90]]}); vox(v, {f0: [90, 35], from: "o", len: 1.2 * T, g: 0.4, q: 4, r: 0.6}); tone(v, {f: 55, f1: 28, glide: 0.3, at: 1.1 * T, d: 0.5, g: 0.5}); },
      attack: v => { const T = body(v); vox(v, {f0: [90, 120], from: "a", to: "o", len: 0.4 * T, g: 0.45, q: 4, a: 0.05, breath: 0.15}); tone(v, {f: 65, f1: 30, glide: 0.2, at: 0.3 * T, d: 0.35, g: 0.5}); },
    },
    bug: { // chitter: clouds of narrow grains over a wing buzz
      call: v => { const T = body(v); const times = Array.from({length: 6}, (_, i) => i * 0.045 * T + v.r(0, 0.01)); grains(v, {times, f: 3500, q: 4, gd: 0.012, g: 0.28, jit: 0.3}); tone(v, {type: "square", f: v.r(1800, 2600), len: 0.25 * T, a: 0.02, g: 0.025, filt: ["bandpass", 2400, 3], vib: [38, 120]}); },
      hurt: v => { const T = body(v); grains(v, {n: 9, span: 0.18 * T, f: 4200, q: 3, gd: 0.01, g: 0.3, jit: 0.4}); tone(v, {type: "sawtooth", f: 1900, f1: 800, glide: 0.15, d: 0.16, g: 0.07, filt: ["bandpass", 1600, 2]}); },
      die: v => { const T = body(v); grains(v, {n: 14, span: 0.5 * T, f: 3000, q: 4, gd: 0.012, g: 0.25, decel: true}); tone(v, {type: "square", f: 1400, f1: 200, glide: 0.4, d: 0.4, g: 0.08, filt: ["bandpass", 1200, 2, 300]}); },
      attack: v => { const T = body(v); noise(v, {a: 0.001, d: 0.04, g: 0.35, filt: [["highpass", 2800, 0.7]]}); tone(v, {type: "sawtooth", f: 1000, f1: 340, glide: 0.1, d: 0.12, g: 0.1, filt: ["bandpass", 1500, 2]}); grains(v, {n: 5, span: 0.1 * T, f: 3600, q: 3, gd: 0.008, g: 0.2}); },
    },
    bird: { // whistles and chirps
      call: v => { const T = body(v); for (let i = 0; i < 3; i++) tone(v, {f: v.r(2200, 2800) * (1 + i * 0.06), f1: v.r(3200, 3900), glide: 0.04, at: i * 0.1 * T, a: 0.004, d: 0.07, g: 0.18}); },
      hurt: v => { const T = body(v); tone(v, {type: "sawtooth", f: 2600, f1: 1100, glide: 0.18 * T, len: 0.2 * T, a: 0.01, g: 0.09, vib: [30, 100], filt: ["bandpass", 2200, 2.5]}); },
      die: v => { const T = body(v); tone(v, {f: 2800, f1: 500, glide: 0.5 * T, len: 0.55 * T, a: 0.02, g: 0.14, vib: [12, 80]}); noise(v, {color: "pink", at: 0.3, a: 0.05, d: 0.25, g: 0.1, filt: [["bandpass", 1500, 1]]}); },
      attack: v => { const T = body(v); tone(v, {type: "sawtooth", f: 900, f1: 2900, glide: 0.5 * T, len: 0.6 * T, a: 0.12, g: 0.1, vib: [8, 40], filt: ["bandpass", 2400, 3]}); noise(v, {len: 0.5 * T, a: 0.1, g: 0.1, filt: [["bandpass", 2600, 2, 800]]}); },
    },
    slime: { // wet glides and bubbles
      call: v => { const T = body(v); tone(v, {type: "sawtooth", f: 160, f1: 280, glide: 0.2 * T, len: 0.28 * T, a: 0.04, g: 0.08, filt: ["lowpass", 500, 4]}); blips(v, {n: 3, f: 400, span: 0.25 * T, rise: 1.8, g: 0.14}); },
      hurt: v => { const T = body(v); tone(v, {f: 360, f1: 110, glide: 0.14 * T, d: 0.16 * T, g: 0.3}); noise(v, {a: 0.004, d: 0.1, g: 0.18, filt: [["lowpass", 800, 0.8]]}); blips(v, {n: 2, f: 500, span: 0.1, rise: 1.7, g: 0.1}); },
      die: v => { const T = body(v); tone(v, {type: "sawtooth", f: 300, f1: 50, glide: 0.6 * T, len: 0.7 * T, a: 0.02, g: 0.1, filt: ["lowpass", 450, 4, 120]}); blips(v, {n: 8, f: 450, span: 0.6 * T, rise: 1.8, g: 0.12, decel: true}); noise(v, {color: "pink", len: 0.6 * T, a: 0.05, r: 0.3, g: 0.12, filt: [["lowpass", 700, 0.8]]}); },
      attack: v => { const T = body(v); tone(v, {f: 120, f1: 400, glide: 0.1, d: 0.14 * T, g: 0.3}); noise(v, {a: 0.003, d: 0.12, g: 0.2, filt: [["bandpass", 900, 1, 300]]}); },
    },
    undead: { // hollow vowel, rasp, bone ticks
      call: v => { const T = body(v); vox(v, {f0: [110, 95], from: "o", to: "u", len: 0.9 * T, g: 0.35, q: 8, vib: [4, 0.04], breath: 0.25, a: 0.2}); grains(v, {n: 3, span: 0.4 * T, f: 2600, q: 5, gd: 0.01, g: 0.1}); },
      hurt: v => { const T = body(v); vox(v, {f0: [200, 110], from: "o", to: "a", len: 0.3 * T, g: 0.4, q: 8, breath: 0.3}); modal(v, {f: 1100, ratios: [1, 1.8, 3.1], d: 0.05, g: 0.2}); },
      die: v => { const T = body(v); vox(v, {f0: [160, 55], from: "o", to: "u", len: 1.2 * T, g: 0.35, q: 8, vib: [3, 0.05], breath: 0.3, r: 0.6}); grains(v, {n: 12, span: 0.9 * T, at: 0.3, f: 1300, q: 3, gd: 0.03, g: 0.2, decel: true}); },
      attack: v => { const T = body(v); vox(v, {f0: [140, 190], from: "a", to: "o", len: 0.35 * T, g: 0.4, q: 7, breath: 0.35}); noise(v, {a: 0.002, d: 0.06, g: 0.15, filt: [["bandpass", 1800, 1.5]]}); },
    },
    spirit: { // sines with a slow FM shimmer, much reverb
      call: v => { const T = body(v); fm(v, {f: v.r(380, 460), ratio: 2.003, index: 1.5, index1: 0.4, f1: v.r(520, 640), glide: 0.8 * T, len: 1.1 * T, a: 0.3, r: 0.5, g: 0.13}); tone(v, {f: 190, f1: 230, glide: 0.8 * T, len: 1.1 * T, a: 0.3, r: 0.5, g: 0.06}); },
      hurt: v => { const T = body(v); fm(v, {f: 700, ratio: 1.41, index: 4, f1: 300, glide: 0.25 * T, d: 0.3 * T, g: 0.16}); },
      die: v => { const T = body(v); fm(v, {f: 600, ratio: 2.003, index: 3, index1: 0.2, f1: 120, glide: 1.4 * T, len: 1.6 * T, a: 0.05, r: 0.9, g: 0.14}); grains(v, {n: 12, span: 1.2 * T, f: 6000, q: 4, gd: 0.02, g: 0.06, decel: true}); },
      attack: v => { const T = body(v); fm(v, {f: 220, ratio: 3.01, index: 6, index1: 1, f1: 700, glide: 0.3 * T, d: 0.35 * T, g: 0.18}); noise(v, {a: 0.05, d: 0.3 * T, g: 0.08, filt: [["bandpass", 1800, 1.5, 500]]}); },
    },
    construct: { // metal body, servo whine
      call: v => { const T = body(v); tone(v, {type: "sawtooth", f: 140, f1: 200, glide: 0.3 * T, len: 0.4 * T, a: 0.05, g: 0.06, filt: ["bandpass", 900, 4, 1300]}); modal(v, {f: v.r(600, 800), ratios: [1, 2.756, 5.404], d: 0.15 * T, g: 0.15, at: 0.3 * T}); },
      hurt: v => { const T = body(v); modal(v, {f: v.r(500, 700), ratios: [1, 2.756, 5.404, 8.933], d: 0.3 * T, g: 0.3}); noise(v, {a: 0.001, d: 0.03, g: 0.2, filt: [["highpass", 3000, 0.7]]}); },
      die: v => { const T = body(v); tone(v, {type: "sawtooth", f: 400, f1: 40, glide: 0.9 * T, len: 1 * T, a: 0.01, r: 0.4, g: 0.1, filt: ["lowpass", 1500, 1]}); modal(v, {f: 220, ratios: [1, 2.756, 5.404, 8.933], d: 0.9 * T, g: 0.35, at: 0.8 * T}); grains(v, {n: 10, span: 0.5 * T, at: 0.8 * T, f: 3000, q: 2, gd: 0.02, g: 0.2}); },
      attack: v => { const T = body(v); tone(v, {type: "sawtooth", f: 120, f1: 380, glide: 0.2 * T, len: 0.3 * T, a: 0.02, g: 0.09, filt: ["lowpass", 1400, 1]}); modal(v, {f: 160, ratios: [1, 2.756, 5.404], d: 0.2 * T, g: 0.35, at: 0.2 * T}); },
    },
    serpent: { // breath
      call: v => { const T = body(v); noise(v, {a: 0.08, d: 0.6 * T, g: 0.25, filt: [["bandpass", 4600, 1.2, 2800]]}); noise(v, {color: "pink", a: 0.1, d: 0.5 * T, g: 0.07, filt: [["bandpass", 1200, 1]]}); },
      hurt: v => { const T = body(v); noise(v, {a: 0.004, d: 0.2 * T, g: 0.3, filt: [["bandpass", 3800, 1.2, 6500]]}); },
      die: v => { const T = body(v); noise(v, {len: 1.1 * T, a: 0.05, r: 0.6, g: 0.25, filt: [["bandpass", 5200, 1, 1500]]}); grains(v, {n: 10, span: 0.9 * T, f: 2500, q: 3, gd: 0.01, g: 0.12, decel: true}); },
      attack: v => { const T = body(v); noise(v, {a: 0.003, d: 0.25 * T, g: 0.35, filt: [["highpass", 2500, 0.7], ["bandpass", 5000, 1, 3000]]}); tone(v, {f: 160, f1: 80, glide: 0.05, d: 0.08, g: 0.2}); },
    },
  };
  for (const [family, calls] of Object.entries(FAMILIES)) for (const [kind, run] of Object.entries(calls)) sfx(`cr_${family}_${kind}`, run, family === "spirit" ? 0.5 : 0.1);

  // ----- footsteps -----
  /** Command. A stomp by size: a body thud whose pitch falls with size, a click on contact, a rumble and ground rattle for the big ones. */
  const stomp = (v, def) => {
    const s = v.o?.size ?? def, T = sizeScale(s).time, f = 190 * s ** -0.6;
    v.pitch *= spread(v.rand, 0.06);
    tone(v, {f, f1: f * 0.45, glide: 0.1 * T, d: 0.14 * T, g: 0.45});
    noise(v, {color: "brown", a: 0.003, d: 0.12 * T, g: 0.3, filt: [["lowpass", 300 + 400 / s, 0.7]]});
    noise(v, {a: 0.001, d: 0.02, g: 0.15 / s ** 0.5, filt: [["bandpass", 1800, 1]]});
    if (s > 1.4) { noise(v, {color: "brown", at: 0.05, a: 0.04, d: 0.5 * T, g: 0.2, filt: [["lowpass", 140, 0.7]]}); grains(v, {n: Math.round(4 * s), span: 0.3 * T, at: 0.06, f: 1200, q: 1.2, gd: 0.04, g: 0.12}); }
  };
  sfx("foot_tiny", v => { v.pitch *= 1.4 * spread(v.rand, 0.08); grains(v, {n: 2, span: 0.03, f: 3000, q: 2, gd: 0.01, g: 0.2}); tone(v, {f: 300, f1: 180, glide: 0.02, d: 0.03, g: 0.1}); });
  sfx("foot_small", v => stomp(v, 0.6));
  sfx("foot_medium", v => stomp(v, 1));
  sfx("foot_large", v => stomp(v, 1.8), 0.15);
  sfx("foot_huge", v => stomp(v, 3), 0.25);
  sfx("foot_hoof", v => { // clip-clop: hollow wood body, a tick on top
    const s = v.o?.size ?? 1;
    v.pitch *= spread(v.rand, 0.06) * s ** -0.3;
    modal(v, {f: 330, ratios: [1, 2.35, 3.9], d: 0.07, g: 0.3});
    tone(v, {f: 140, f1: 80, glide: 0.04, d: 0.07, g: 0.3});
    noise(v, {a: 0.001, d: 0.012, g: 0.25, filt: [["bandpass", 2400, 1.5]]});
  });
  sfx("foot_paw", v => { v.pitch *= spread(v.rand, 0.08); noise(v, {color: "brown", a: 0.006, d: 0.08, g: 0.3, filt: [["lowpass", 600, 0.7]]}); tone(v, {f: 120, f1: 65, glide: 0.05, d: 0.07, g: 0.2}); });
  sfx("foot_claw", v => { v.pitch *= spread(v.rand, 0.08); for (const at of [0, 0.03]) { noise(v, {at, a: 0.001, d: 0.015, g: 0.25, filt: [["bandpass", 3200, 2]]}); tone(v, {at, f: 220, f1: 130, glide: 0.02, d: 0.03, g: 0.1}); } });
  sfx("foot_slither", v => { v.pitch *= spread(v.rand, 0.08); noise(v, {color: "pink", len: 0.3, a: 0.1, r: 0.15, g: 0.12, filt: [["bandpass", 2200, 0.8, 4200]]}); grains(v, {n: 6, span: 0.25, f: 4500, q: 0.8, type: "highpass", gd: 0.01, g: 0.08}); });
  sfx("foot_skitter", v => { v.pitch *= spread(v.rand, 0.1); grains(v, {n: 7, span: 0.18, f: 3400, q: 3, gd: 0.01, g: 0.2, jit: 0.3}); });
  sfx("foot_hop", v => { v.pitch *= spread(v.rand, 0.08); tone(v, {f: 160, f1: 70, glide: 0.06, d: 0.1, g: 0.3}); noise(v, {a: 0.003, d: 0.06, g: 0.15, filt: [["lowpass", 700, 0.8]]}); blips(v, {n: 1, f: 420, span: 0.01, rise: 1.6, g: 0.08}); });
  sfx("foot_armor", v => { stomp(v, 1.2); modal(v, {f: v.r(1800, 2600), ratios: [1, 2.756, 5.404], d: 0.1, g: 0.18, at: 0.01}); noise(v, {at: 0.02, a: 0.002, d: 0.05, g: 0.1, filt: [["highpass", 4000, 0.7]]}); }, 0.1);
  sfx("foot_wing", v => { v.pitch *= spread(v.rand, 0.08); noise(v, {color: "pink", a: 0.02, d: 0.12, g: 0.22, filt: [["bandpass", 700, 0.8, 300]]}); grains(v, {n: 5, span: 0.1, f: 900, q: 1, type: "lowpass", gd: 0.03, g: 0.12, color: "pink"}); });
}
