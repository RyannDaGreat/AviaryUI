/**
 * Ambience beds of the lava regions rebuilt by lava294 (Cinder Shoals, Lava Lakes, Lava Delta, Magma Field). ugbeds.js spreads LAVA_BEDS into UNDERGROUND_BEDS, which ambience.js spreads
 * into BEDS. A builder has the shape of the beds in ambience.js: (kit, out gain node, start time, stops list) returning extras ({tick(now)} for random events).
 */
import {addLfo, noiseBand, poisson, tick as click} from "../audio.js";

/** Cinder Shoals: pitch (Hz) of the dry wind over the dunes and how far it drifts; seconds between two ticks of cooling cinder and their pitch (Hz, least and spread) and loudness. */
const DUNE_WIND_HZ = 900, DUNE_WIND_DRIFT = 300, CINDER_TICK_EVERY = 1.6, CINDER_TICK_HZ = [1800, 1600], CINDER_TICK_PEAK = 0.06;

export const LAVA_BEDS = {
  /** Cinder Shoals: a low furnace rumble, dry wind over the dunes, the steady hiss of steam from the vents, and the tick of hot cinder cooling. */
  vent_hiss(k, out, t, stops) {
    const rumble = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 120, g: 0.9});
    addLfo(k, stops, rumble.out.gain, 0.06, 0.3, t);
    const wind = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: DUNE_WIND_HZ, q: 1.2, g: 0.07});
    addLfo(k, stops, wind.flt.frequency, 0.045, DUNE_WIND_DRIFT, t);
    addLfo(k, stops, wind.out.gain, 0.08, 0.3, t);
    noiseBand(k, stops, out, t, {color: "white", type: "highpass", f: 5200, q: 0.6, g: 0.05}); // the vents' steam, far off
    const S = {};
    return {tick(now) { poisson(S, now, CINDER_TICK_EVERY, k.rand, at => click(k, out, at, CINDER_TICK_HZ[0] + k.rand() * CINDER_TICK_HZ[1], CINDER_TICK_PEAK)); }};
  },
};
