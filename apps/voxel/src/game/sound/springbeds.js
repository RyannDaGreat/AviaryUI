/**
 * Ambience bed of the Sinter Terraces (deep/biomes/sinter_terraces.js): the soft boil of hot water, a low hiss of steam, and the plop of bubbles breaking. ugbeds.js spreads SPRING_BEDS into
 * UNDERGROUND_BEDS. A builder has the shape of the beds in ambience.js: (kit, out gain node, start time, stops list) returning extras ({tick(now)} for random events).
 */
import {addLfo, noiseBand, poisson, tick as click} from "../audio.js";

/** The boil: its low-pass pitch (Hz) and how fast its loudness breathes; the steam's high-pass pitch (Hz). */
const BOIL_HZ = 420, BOIL_BREATH = 0.11, STEAM_HZ = 3800;
/** Seconds between two bubbles, their pitch (Hz, least and spread) and loudness. */
const BUBBLE_EVERY = 0.9, BUBBLE_HZ = [220, 420], BUBBLE_PEAK = 0.07;

export const SPRING_BEDS = {
  /** Sinter Terraces: a soft boil of water, steam far off, and bubbles. */
  spring_bubble(k, out, t, stops) {
    const boil = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: BOIL_HZ, g: 0.9});
    addLfo(k, stops, boil.out.gain, BOIL_BREATH, 0.3, t);
    noiseBand(k, stops, out, t, {color: "white", type: "highpass", f: STEAM_HZ, q: 0.6, g: 0.035});
    const S = {};
    return {tick(now) { poisson(S, now, BUBBLE_EVERY, k.rand, at => click(k, out, at, BUBBLE_HZ[0] + k.rand() * BUBBLE_HZ[1], BUBBLE_PEAK)); }};
  },
};
