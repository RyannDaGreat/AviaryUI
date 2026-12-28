/**
 * Ambience beds of the Geode Field and the Crystal Garden (deep/biomes/geode_field.js, crystal_garden.js). ugbeds.js spreads FIELD_BEDS into UNDERGROUND_BEDS, which ambience.js spreads into BEDS.
 * A builder has the shape of the beds in ambience.js: (kit, out gain node, start time, stops list) returning extras ({tick(now)} for random events). No high hiss: crystal rings, it does not sparkle.
 */
import {addLfo, noiseBand, poisson, blip, tick as click} from "../audio.js";

/** Geode Field: pitch (Hz) of the dry wind over the plain and how far it drifts; seconds between two ticks of settling stone and their pitch (Hz, least and spread) and loudness; seconds between two far knocks, their pitch (Hz, least and spread), loudness and length (s). */
const FIELD_WIND_HZ = 380, FIELD_WIND_DRIFT = 120, STONE_TICK_EVERY = 3.5, STONE_TICK_HZ = [1300, 900], STONE_TICK_PEAK = 0.05;
const KNOCK_EVERY = 11, KNOCK_HZ = [180, 140], KNOCK_PEAK = 0.1, KNOCK_RING = 0.12;
/** Crystal Garden: pitch (Hz) of the trickle of the beds' water and how far it drifts; seconds between two chime notes of the little crystal bells, the notes (a pentatonic run, Hz), their loudness and ring (s). */
const TRICKLE_HZ = 1500, TRICKLE_DRIFT = 400, CHIME_EVERY = 6, CHIME_NOTES = [523, 587, 659, 784, 880, 1047], CHIME_PEAK = 0.03, CHIME_RING = 2.2;

export const FIELD_BEDS = {
  /** Geode Field: low dry wind over an open plain, the tick of stone settling, and a far knock now and then, as if something were tapping a geode. */
  geode_wind(k, out, t, stops) {
    const wind = noiseBand(k, stops, out, t, {color: "brown", type: "bandpass", f: FIELD_WIND_HZ, q: 0.8, g: 0.5});
    addLfo(k, stops, wind.flt.frequency, 0.04, FIELD_WIND_DRIFT, t);
    addLfo(k, stops, wind.out.gain, 0.06, 0.25, t);
    const S = {}, K = {};
    return {tick(now) {
      poisson(S, now, STONE_TICK_EVERY, k.rand, at => click(k, out, at, STONE_TICK_HZ[0] + k.rand() * STONE_TICK_HZ[1], STONE_TICK_PEAK));
      poisson(K, now, KNOCK_EVERY, k.rand, at => { const f = KNOCK_HZ[0] + k.rand() * KNOCK_HZ[1]; blip(k, out, at, f, f * 0.6, KNOCK_PEAK, KNOCK_RING); });
    }};
  },
  /** Crystal Garden: a quiet trickle of water, soft air, and now and then one small bell note from a crystal chime. */
  garden_hush(k, out, t, stops) {
    const water = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: TRICKLE_HZ, q: 1.1, g: 0.08});
    addLfo(k, stops, water.flt.frequency, 0.17, TRICKLE_DRIFT, t);
    addLfo(k, stops, water.out.gain, 0.06, 0.04, t);
    noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 150, g: 0.4});
    const C = {};
    return {tick(now) { poisson(C, now, CHIME_EVERY, k.rand, at => { const hz = CHIME_NOTES[Math.floor(k.rand() * CHIME_NOTES.length)]; blip(k, out, at, hz, hz * 0.995, CHIME_PEAK, CHIME_RING); }); }};
  },
};
