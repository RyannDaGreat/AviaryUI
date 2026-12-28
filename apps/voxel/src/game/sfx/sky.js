/**
 * Sounds of the sky and of magic gateways: fireworks (launch whistle, burst, crackle, fizz, a boom that arrives late), portals (opening,
 * hum, passing through, closing, a rift zap), thunder by distance, lightning, rain on different surfaces, wind gusts, hail.
 *
 * Distance delay: sound travels slowly, so a far firework or flash is heard late. `delayFor(distance)` gives the delay to pass as the
 * `delay` option of `game.sound` (the audio engine starts the effect that many seconds later); `lowpassFor(distance)` the dulling.
 */

/** Speed of sound in blocks per second used for delays: real sound is 343 m/s; a block is a metre, but the game's distances are short, so it is slowed. */
const SOUND_SPEED = 120;
/** Longest delay in seconds (a flash far away is still heard in a plausible time). */
const MAX_DELAY = 4;

/**
 * Pure function. Seconds a sound from `distance` blocks away arrives late.
 *
 * @param {number} distance - blocks
 * @returns {number}
 * @example delayFor(0) // 0
 * @example delayFor(60) // 0.5
 * @example delayFor(10000) // 4
 */
export const delayFor = distance => Math.min(MAX_DELAY, distance / SOUND_SPEED);

/**
 * Pure function. Low-pass cutoff in Hz of a sky sound from `distance` blocks away (far thunder is only a low rumble).
 *
 * @example lowpassFor(0) // 12000
 * @example lowpassFor(300) // about 600
 */
export const lowpassFor = distance => Math.max(300, 12000 / (1 + distance / 30));

/**
 * Command. Adds the sky and gateway effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, grains, modal, fm, blips, cachedRun
 */
export function registerSkySfx(sfx, {tone, noise, grains, modal, fm, blips, cachedRun}) {
  // ----- fireworks -----
  sfx("firework_launch", v => { // rising whistle over a hiss and the fizz of the fuse
    const len = v.r(0.8, 1.1);
    tone(v, {f: 500, f1: v.r(2200, 2800), glide: len, len, a: 0.1, r: 0.1, g: 0.1, vib: [9, 30]});
    noise(v, {len, a: 0.1, r: 0.1, g: 0.12, filt: [["bandpass", 3500, 1, 6500]]});
    grains(v, {n: Math.round(len * 40), span: len, f: 4500, q: 2, gd: 0.008, g: 0.14, jit: 0.4});
    tone(v, {f: 90, f1: 60, glide: 0.2, d: 0.2, g: 0.25}); // the lift-off thump
  }, 0.2);
  sfx("firework_burst", v => { // crack, thump, then a cloud of sparkles whose size follows the option
    const s = v.o?.size ?? 1;
    v.pitch *= v.r(0.95, 1.05) * s ** -0.2;
    noise(v, {a: 0.001, d: 0.12, g: 0.55, filt: [["highpass", 1500, 0.7]]});
    tone(v, {f: 110, f1: 40, glide: 0.2, d: 0.5, g: 0.5});
    noise(v, {color: "brown", a: 0.004, d: 0.5 * s, g: 0.4, filt: [["lowpass", 500, 0.7]]});
    grains(v, {n: Math.round(30 * s), span: 0.8 * s, at: 0.08, f: 5200, q: 2, gd: 0.008, g: 0.2, jit: 0.5, decel: true});
    for (let i = 0; i < Math.round(6 * s); i++) tone(v, {f: v.r(3500, 8000), at: 0.1 + i * v.r(0.05, 0.14), d: 0.25, g: 0.05});
  }, 0.5);
  sfx("firework_crackle", v => { grains(v, {n: v.pick([12, 18, 24]), span: v.r(0.6, 1.1), f: v.r(4200, 6200), q: 3, gd: 0.006, g: 0.18, jit: 0.5, decel: true}); for (let i = 0; i < 3; i++) tone(v, {f: v.r(4000, 8000), at: v.r(0, 0.6), d: 0.12, g: 0.04}); }, 0.45);
  sfx("firework_boom_far", v => { // use with `delay: delayFor(distance)`; a dull boom and a long tail
    v.lowpass = 900;
    noise(v, {a: 0.01, d: 0.2, g: 0.35, filt: [["lowpass", 700, 0.7]]});
    tone(v, {f: 70, f1: 32, glide: 0.4, d: 0.8, g: 0.5});
    noise(v, {color: "brown", at: 0.05, a: 0.05, d: 1.8, g: 0.4, filt: [["lowpass", 300, 0.7]]});
  }, 0.7);
  sfx("firework_fizz", v => { noise(v, {len: 0.9, a: 0.05, r: 0.3, g: 0.1, filt: [["highpass", 4500, 0.7]]}); grains(v, {n: 34, span: 0.85, f: 5800, q: 3, gd: 0.006, g: 0.2, jit: 0.5}); }, 0.2);
  sfx("firework_spinner", v => { tone(v, {f: 700, f1: 1500, glide: 0.8, len: 0.9, a: 0.05, g: 0.06, vib: [20, 90]}); noise(v, {len: 0.9, a: 0.05, r: 0.2, g: 0.1, filt: [["bandpass", 3000, 1.5, 5000]]}); grains(v, {n: 30, span: 0.85, f: 4800, q: 2, gd: 0.006, g: 0.15}); }, 0.2);

  // ----- portals: detuned saws that beat, shimmer grains, FM glide for passing through -----
  const hum = (v, len, f, a, r, g) => { for (const cents of [-9, 0, 11]) tone(v, {type: "sawtooth", f, len, a, r, g: g / 3, cents, filt: ["lowpass", 700, 1.2, 1600]}); tone(v, {f: f / 2, len, a, r, g: g * 0.8}); };
  sfx("portal_open", v => {
    hum(v, 1.5, 110, 0.9, 0.4, 0.2);
    noise(v, {color: "pink", len: 1.5, a: 0.8, r: 0.4, g: 0.14, filt: [["bandpass", 300, 0.8, 2600]]});
    grains(v, {n: 30, span: 1.3, at: 0.3, f: 6000, q: 3, gd: 0.01, g: 0.07, jit: 0.4});
    modal(v, {f: 1175, ratios: [1, 2.756, 5.404], at: 1, d: 0.9, g: 0.15});
  }, 0.6);
  sfx("portal_hum", cachedRun("portal_hum", {seconds: 3.2, variants: 3, build: v => {
    hum(v, 3, 98, 0.5, 0.5, 0.14);
    grains(v, {n: 18, span: 3, f: 5400, q: 4, gd: 0.01, g: 0.04, jit: 0.5});
    tone(v, {f: 5, len: 3, a: 0.5, r: 0.5, g: 0.01}); // sub beating
  }}), 0.5);
  sfx("portal_pass", v => {
    noise(v, {color: "pink", len: 0.8, a: 0.12, r: 0.5, g: 0.28, filt: [["bandpass", 500, 0.8, 3200]]});
    fm(v, {f: 700, ratio: 1.5, index: 5, index1: 0.3, f1: 140, glide: 0.7, d: 0.8, g: 0.16});
    grains(v, {n: 22, span: 0.7, at: 0.1, f: 5500, q: 3, gd: 0.01, g: 0.08, jit: 0.4});
  }, 0.55);
  sfx("portal_close", v => { hum(v, 0.9, 110, 0.05, 0.7, 0.16); tone(v, {f: 400, f1: 60, glide: 0.8, d: 0.9, g: 0.12}); noise(v, {color: "pink", len: 0.8, a: 0.05, r: 0.6, g: 0.12, filt: [["bandpass", 3000, 0.8, 300]]}); modal(v, {f: 160, ratios: [1, 2.756], at: 0.85, d: 0.3, g: 0.2}); }, 0.5);
  sfx("rift_zap", v => { fm(v, {f: 300, ratio: 1.41, index: 8, f1: 900, glide: 0.3, d: 0.3, g: 0.2, crackle: 0.012}); grains(v, {n: 14, span: 0.25, f: 4800, q: 2, gd: 0.006, g: 0.25, jit: 0.5}); }, 0.4);

  // ----- thunder by distance. Play with `delay: delayFor(d)` and `volume`; the three differ in attack, body and tail -----
  sfx("thunder_near", cachedRun("thunder_near", {seconds: 6, variants: 3, build: v => {
    noise(v, {a: 0.001, d: 0.1, g: 0.6, filt: [["highpass", 800, 0.7]]});
    noise(v, {color: "brown", a: 0.01, d: 4.2, g: 0.9, filt: [["lowpass", 480, 0.7, 70]]});
    tone(v, {f: 62, f1: 28, glide: 1.2, d: 2, g: 0.5});
    for (const at of [0.5, 1.2, 2.2, 3.3]) noise(v, {color: "brown", at, a: 0.15, d: 1.4, g: 0.3, filt: [["lowpass", 180, 0.7]]});
    grains(v, {n: 20, span: 1.1, at: 0.05, f: 2400, q: 1.2, gd: 0.03, g: 0.12, decel: true});
  }}), 0.5, 0.8);
  sfx("thunder_mid", cachedRun("thunder_mid", {seconds: 6, variants: 3, build: v => {
    noise(v, {a: 0.02, d: 0.3, g: 0.2, filt: [["bandpass", 1200, 0.7]]});
    noise(v, {color: "brown", a: 0.15, d: 4.5, g: 0.8, filt: [["lowpass", 280, 0.7, 60]]});
    for (const at of [0.9, 1.9, 3.1]) noise(v, {color: "brown", at, a: 0.3, d: 1.6, g: 0.3, filt: [["lowpass", 150, 0.7]]});
  }}), 0.6, 0.9);
  sfx("thunder_far", cachedRun("thunder_far", {seconds: 7, variants: 3, build: v => {
    noise(v, {color: "brown", a: 1, d: 5, g: 0.9, filt: [["lowpass", 160, 0.7, 50]]});
    tone(v, {f: 45, f1: 32, glide: 4, a: 0.8, d: 4.5, g: 0.2});
  }}), 0.7, 1.1);
  sfx("lightning_crack", v => { noise(v, {a: 0.001, d: 0.09, g: 0.7, filt: [["highpass", 1200, 0.7]]}); grains(v, {n: 18, span: 0.3, f: 4200, q: 2, gd: 0.006, g: 0.3, jit: 0.5}); tone(v, {f: 80, f1: 35, glide: 0.15, d: 0.4, g: 0.5}); }, 0.4);

  // ----- rain on a surface: a patter of grains in that surface's band; wood and metal ring, glass ticks, leaves hiss, ground is soft -----
  const PATTER = {
    wood: {f: 1400, q: 1.5, ring: [260, [1, 2.35, 3.9]], g: 0.16}, stone: {f: 2800, q: 1.5, g: 0.16}, glass: {f: 5200, q: 3, ring: [3200, [1, 2.32]], g: 0.14},
    metal: {f: 3600, q: 2, ring: [900, [1, 2.756, 5.404]], g: 0.14}, leaves: {f: 5500, q: 0.6, type: "highpass", g: 0.12}, water: {f: 1800, q: 1.5, blips: true, g: 0.12},
    ground: {f: 1000, q: 0.8, type: "lowpass", g: 0.16},
  };
  for (const [surface, P] of Object.entries(PATTER)) {
    sfx(`rain_burst_${surface}`, cachedRun(`rain_burst_${surface}`, {seconds: 1.6, variants: 3, build: v => {
      grains(v, {n: 60, span: 1.4, f: P.f, q: P.q, type: P.type, gd: 0.012, g: P.g, jit: 0.4});
      if (P.ring) for (let i = 0; i < 6; i++) modal(v, {f: P.ring[0] * v.r(0.8, 1.3), ratios: P.ring[1], at: v.r(0, 1.3), d: 0.05, g: 0.07});
      if (P.blips) blips(v, {n: 10, f: 900, span: 1.4, rise: 1.6, g: 0.05});
    }}), 0.2);
  }
  sfx("wind_gust", cachedRun("wind_gust", {seconds: 3, variants: 3, build: v => {
    noise(v, {color: "pink", len: 2.4, a: 1, r: 1, g: 0.3, filt: [["bandpass", 350, 0.8, 900]]});
    noise(v, {len: 2.4, a: 1, r: 1, g: 0.05, filt: [["bandpass", 2200, 2, 1200]]});
  }}), 0.3);
  // the Storm Siren (name not approved by the owner): a motor spinning up, then a long wail that rises and falls three times. Original, generated; its level is checked against the wind budget (tests/storm295_audio.mjs)
  sfx("storm_siren", v => {
    const rise = 2.2, fall = 2.6, cycle = rise + fall, cycles = 3;
    tone(v, {f: 60, f1: 380, glide: 1.4, d: 1.8, g: 0.08, filt: ["lowpass", 700, 1]}); // the motor
    for (let i = 0; i < cycles; i++) for (const type of ["sine", "sawtooth"]) {
      const at = 1.2 + i * cycle, g = type === "sine" ? 0.2 : 0.03;
      tone(v, {type, f: 380, f1: 640, glide: rise, at, d: rise, g, filt: ["lowpass", 1800, 1]});
      tone(v, {type, f: 640, f1: 380, glide: fall, at: at + rise, d: fall, g, filt: ["lowpass", 1800, 1]});
    }
  }, 0.5, 0.2);
  sfx("hail_tick", v => { modal(v, {f: v.r(1800, 3200), ratios: [1, 2.4], d: 0.03, g: 0.2}); noise(v, {a: 0.001, d: 0.01, g: 0.12, filt: [["highpass", 4000, 0.7]]}); }, 0.15);
}
