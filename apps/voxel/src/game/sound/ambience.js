/**
 * Continuous parts of the soundscape. Two kinds, both built from the helpers of audio.js:
 *  - beds: non-positional loops on the ambience bus (surf, rain, city hum). They fade with a level and can be panned (surf comes from the sea's side).
 *  - emitters: loops fixed at a place in the world (campfire, waterfall, windmill, water wheel, machine). Each has its own low-pass, gain and pan, set
 *    from distance and from occlusion every few tenths of a second, and plays on the `emit` bus.
 * A builder gets the kit, an output gain node, the start time and a `stops` list (sources to stop when the part is torn down) and returns
 * extras: `{tick(now)}` for random events, `{parts}` for named sub-gains.
 */
import {addLfo, distanceCutoff, distanceGain, noiseBand, panFor, poisson, tick as crackle} from "../audio.js";
import {UNDERGROUND_BEDS} from "./ugbeds.js";

/** Time constant in seconds of level and filter changes of beds and emitters (no zipper noise, no jumps). */
const LEVEL_TAU = 0.4;
/** Seconds a bed or emitter lives after its level reached zero before its nodes are torn down. */
export const LINGER = 4;
/** Emitters are silent (and not built) past this distance in blocks (the same cap as positional effects). */
export const EMITTER_RANGE = 48;

/**
 * Level correction per bed (multiplies its level): the beds with wind in them were louder than the footsteps' own level (a bed at its usual
 * level of 0.8 rendered 4 dB over the footsteps in the ash lands). Each value brings the bed under a gale on the ground (sound/windlevel.js);
 * tests/wind295.mjs measures every bed that has wind and fails above it.
 */
export const BED_TRIM = {ash_wind: 0.5, dune_song: 0.5, spire_forge: 0.7, vent_hiss: 0.75, cap_chimes: 0.85, glacier_hum: 0.85};

/** Level of a deep biome's ambience bed at the middle of the biome (the same as the surf at its loudest). */
export const BIOME_BED_LEVEL = 0.8;

/** Sound parts: name -> builder(kit, out, t, stops, hooks). `hooks.play(name, options)` plays a positional effect at the emitter's place. */
export const BEDS = {
  surf(k, out, t, stops) {
    const wash = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 600, g: 1.4});
    addLfo(k, stops, wash.out.gain, 0.11, 0.9, t); // swell, period about 9 s
    const foam = noiseBand(k, stops, out, t, {color: "white", type: "highpass", f: 2800, q: 0.5, g: 0.16});
    addLfo(k, stops, foam.out.gain, 0.11, 0.15, t);
    const surge = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 900, q: 0.4, g: 0.5});
    addLfo(k, stops, surge.out.gain, 0.07, 0.35, t);
    return {};
  },
  rain(k, out, t, stops) {
    const open = k.ctx.createGain(), leaf = k.ctx.createGain(), muffled = k.ctx.createGain();
    open.gain.value = 0; leaf.gain.value = 0; muffled.gain.value = 0;
    open.connect(out); leaf.connect(out); muffled.connect(out);
    const hiss = noiseBand(k, stops, open, t, {color: "white", type: "highpass", f: 700, g: 0.5});
    const top = k.ctx.createBiquadFilter();
    top.type = "lowpass"; top.frequency.value = 9000;
    hiss.out.disconnect(); hiss.out.connect(top); top.connect(open);
    noiseBand(k, stops, open, t, {color: "pink", type: "bandpass", f: 350, q: 0.5, g: 0.7}); // drumming on the ground
    const pat = noiseBand(k, stops, leaf, t, {color: "white", type: "bandpass", f: 5200, q: 0.7, g: 0.5}); // pattering on leaves
    addLfo(k, stops, pat.out.gain, 9, 0.2, t);
    noiseBand(k, stops, muffled, t, {color: "pink", type: "lowpass", f: 700, g: 0.9}); // rain on the roof over you: a dull hush ...
    const roofPat = noiseBand(k, stops, muffled, t, {color: "white", type: "bandpass", f: 1500, q: 0.9, g: 0.35}); // ... with a soft patter in it
    addLfo(k, stops, roofPat.out.gain, 11, 0.25, t);
    return {parts: {open, leaf, muffled}};
  },
  cityHum(k, out, t, stops) {
    for (const [f, g] of [[50, 0.5], [100.3, 0.3], [150.6, 0.15], [201.1, 0.08]]) {
      const osc = k.ctx.createOscillator(), gain = k.ctx.createGain();
      osc.frequency.value = f; gain.gain.value = g;
      osc.connect(gain); gain.connect(out); osc.start(t);
      addLfo(k, stops, gain.gain, 0.04 + 0.01 * f / 50, g * 0.25, t);
      stops.push(osc);
    }
    const traffic = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 300, g: 0.8});
    addLfo(k, stops, traffic.out.gain, 0.05, 0.3, t);
    noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 2100, q: 6, g: 0.025}); // the thin whine of lamps and vents
    return {};
  },
  /** The Lava Delta: lava on the move: a low slow churn, and a quick bubbling that swells and fades. */
  lava_gurgle(k, out, t, stops) {
    const churn = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 220, g: 1.1});
    addLfo(k, stops, churn.out.gain, 0.17, 0.4, t);
    const bubbles = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 640, q: 3, g: 0.25});
    addLfo(k, stops, bubbles.out.gain, 5.3, 0.2, t);
    addLfo(k, stops, bubbles.flt.frequency, 0.9, 260, t);
    noiseBand(k, stops, out, t, {color: "white", type: "highpass", f: 4200, q: 0.5, g: 0.04}); // the hiss of gas
    return {};
  },
  /** The Ash Dunes: a dry wind that swells and fades, and a fine hiss of ash grains blown along the ground. */
  ash_wind(k, out, t, stops) {
    const wind = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 380, q: 0.6, g: 0.9});
    addLfo(k, stops, wind.out.gain, 0.08, 0.6, t); // a gust every 12 s or so
    addLfo(k, stops, wind.flt.frequency, 0.08, 160, t); // the pitch rises with the gust
    const grains = noiseBand(k, stops, out, t, {color: "white", type: "highpass", f: 3600, q: 0.4, g: 0.1});
    addLfo(k, stops, grains.out.gain, 0.13, 0.1, t);
    noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 140, g: 0.5}); // the low body under it
    return {};
  },
  ...UNDERGROUND_BEDS, // the beds of the later underground biomes (sound/ugbeds.js)
};

export const EMITTERS = {
  campfire(k, out, t, stops) {
    const roar = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 420, g: 1.3});
    addLfo(k, stops, roar.out.gain, 0.45, 0.3, t);
    const fine = {}, pops = {};
    return {tick(now) {
      poisson(fine, now, 0.09, k.rand, at => crackle(k, out, at, 2500 + k.rand() * 3000, 0.05 + 0.07 * k.rand()));
      poisson(pops, now, 0.9, k.rand, at => crackle(k, out, at, 900, 0.14));
    }};
  },
  waterfall(k, out, t, stops) {
    const body = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 1000, q: 0.5, g: 1.3});
    addLfo(k, stops, body.out.gain, 0.3, 0.2, t);
    noiseBand(k, stops, out, t, {color: "white", type: "highpass", f: 3500, q: 0.5, g: 0.3});
    noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 180, g: 1.6});
    return {};
  },
  windmill(k, out, t, stops, hooks) {
    const sails = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 420, q: 0.9, g: 0.25});
    addLfo(k, stops, sails.out.gain, 0.85, 0.25, t); // four sails passing the tower
    addLfo(k, stops, sails.flt.frequency, 0.21, 120, t);
    const S = {};
    return {tick(now) { poisson(S, now, 7, k.rand, () => hooks.play("creak", {volume: 0.6})); }};
  },
  wheel(k, out, t, stops, hooks) {
    const splash = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 1100, q: 0.6, g: 0.5});
    addLfo(k, stops, splash.out.gain, 1.1, 0.35, t);
    noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 300, g: 0.6});
    const S = {};
    return {tick(now) { poisson(S, now, 6, k.rand, () => hooks.play("creak", {volume: 0.5})); }};
  },
  machine(k, out, t, stops, hooks) {
    const saw = k.ctx.createOscillator(), lp = k.ctx.createBiquadFilter(), body = k.ctx.createGain(), sine = k.ctx.createOscillator(), sineGain = k.ctx.createGain();
    saw.type = "sawtooth"; saw.frequency.value = 55; lp.type = "lowpass"; lp.frequency.value = 260; body.gain.value = 0.09;
    sine.frequency.value = 110; sineGain.gain.value = 0.05;
    saw.connect(lp); lp.connect(body); body.connect(out); sine.connect(sineGain); sineGain.connect(out);
    saw.start(t); sine.start(t); stops.push(saw, sine);
    addLfo(k, stops, body.gain, 6.5, 0.03, t); // the motor's beat
    noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 900, q: 2, g: 0.03});
    const S = {};
    return {tick(now) { poisson(S, now, 2.6, k.rand, () => hooks.play("clank", {volume: 0.5})); }};
  },
};

/**
 * Command (creates nodes). A bed: builder -> out -> panner -> destination, starting silent.
 *
 * @returns {{out: GainNode, panner: StereoPannerNode, parts: object, tick: Function|undefined, set: (level: number, t: number) => void, dispose: () => void, silentSince: number|null}}
 */
export function createBed(ctx, kit, dest, name, t) {
  const out = ctx.createGain(), panner = ctx.createStereoPanner(), stops = [];
  out.gain.setValueAtTime(0, t);
  out.connect(panner); panner.connect(dest);
  const extras = BEDS[name](kit, out, t, stops, {});
  return {
    out, panner, parts: extras.parts ?? {}, tick: extras.tick, silentSince: null,
    set(level, now) { out.gain.setTargetAtTime(level * (BED_TRIM[name] ?? 1), now, LEVEL_TAU); },
    dispose() { for (const s of stops) s.stop(); out.disconnect(); panner.disconnect(); },
  };
}

/**
 * Command (creates nodes). An emitter at (x, y, z): builder -> out -> low-pass -> volume -> panner -> destination, starting silent.
 *
 * @param {{play: (name: string, options?: object) => void}} hooks - plays a positional effect (creaks, clanks) at the emitter's place
 */
export function createEmitter(ctx, kit, dest, kind, t, x, y, z, hooks) {
  const out = ctx.createGain(), lp = ctx.createBiquadFilter(), volume = ctx.createGain(), panner = ctx.createStereoPanner(), stops = [];
  lp.type = "lowpass"; lp.frequency.value = 20000; lp.Q.value = 0.5; volume.gain.setValueAtTime(0, t);
  out.connect(lp); lp.connect(volume); volume.connect(panner); panner.connect(dest);
  const extras = EMITTERS[kind](kit, out, t, stops, {play: (name, o = {}) => hooks.play(name, {x: e.x, y: e.y, z: e.z, ...o})});
  const e = {
    kind, x, y, z, tick: extras.tick, silentSince: null, volume,
    /** Command. Moves the emitter's gain, cutoff and pan toward what the listener should hear. `level` is the emitter's own loudness (0..1); `occ` is {gain, cutoff}. */
    hear(listener, level, occ, now) {
      const dx = e.x - listener.x, dy = e.y - listener.y, dz = e.z - listener.z, d = Math.hypot(dx, dy, dz);
      volume.gain.setTargetAtTime(d >= EMITTER_RANGE ? 0 : level * distanceGain(d) * occ.gain, now, LEVEL_TAU);
      lp.frequency.setTargetAtTime(Math.min(distanceCutoff(d), occ.cutoff), now, LEVEL_TAU);
      panner.pan.setTargetAtTime(panFor(dx, dz, listener.yaw), now, LEVEL_TAU);
    },
    dispose() { for (const s of stops) s.stop(); out.disconnect(); lp.disconnect(); volume.disconnect(); panner.disconnect(); },
  };
  return e;
}

