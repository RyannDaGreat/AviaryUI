/**
 * Ambience beds of the two ash regions (ash294): the Ash Dunes and the Ash Plains. ugbeds.js spreads ASH_BEDS into UNDERGROUND_BEDS, which ambience.js spreads into BEDS. A builder has the
 * shape of the beds in ambience.js: (kit, out gain node, start time, stops list) returning extras ({tick(now)} for random events).
 */
import {addLfo, noiseBand, poisson, blip} from "../audio.js";

/** Ash Dunes: the wind's pitch (Hz) and how far a gust moves it; the singing sand's pitch (Hz), its sharpness and how fast it swells (Hz of the swell). */
const DUNE_WIND_HZ = 420, DUNE_WIND_GUST = 180, SONG_HZ = 94, SONG_Q = 26, SONG_SWELL_HZ = 0.045;
/** Ash Plains: the hollow wind in the dead trunks (Hz, sharpness), seconds between two groans of rusted iron, their pitch (Hz, least and spread), and their loudness; seconds between two far horns, their pitch (Hz), loudness and length (s). */
const TRUNK_HZ = 250, TRUNK_Q = 5, GROAN_EVERY = 9, GROAN_HZ = [110, 90], GROAN_PEAK = 0.05, GROAN_LENGTH = 1.1, HORN_EVERY = 55, HORN_HZ = 98, HORN_PEAK = 0.045, HORN_LENGTH = 4.2;

export const ASH_BEDS = {
  /** Ash Dunes: a long dry wind that swells in gusts, grains hissing along the crests, and now and then the low note a dune sings when the sand slides on its lee side. */
  dune_song(k, out, t, stops) {
    const wind = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: DUNE_WIND_HZ, q: 0.5, g: 1.0});
    addLfo(k, stops, wind.out.gain, 0.06, 0.55, t);
    addLfo(k, stops, wind.flt.frequency, 0.06, DUNE_WIND_GUST, t);
    const grains = noiseBand(k, stops, out, t, {color: "white", type: "highpass", f: 3300, q: 0.4, g: 0.08});
    addLfo(k, stops, grains.out.gain, 0.09, 0.08, t);
    const song = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: SONG_HZ, q: SONG_Q, g: 0.9});
    addLfo(k, stops, song.out.gain, SONG_SWELL_HZ, 0.9, t); // swells from nothing to a hum and back about every 22 s
    addLfo(k, stops, song.flt.frequency, 0.02, 6, t);
    noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 120, g: 0.5});
    return {};
  },
  /** Ash Plains: a hollow wind in dead trunks, the groan of rusted iron far off now and then, and very seldom a long low horn, as if from the other side of a battlefield. */
  plains_hush(k, out, t, stops) {
    const trunks = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: TRUNK_HZ, q: TRUNK_Q, g: 0.55});
    addLfo(k, stops, trunks.out.gain, 0.05, 0.5, t);
    addLfo(k, stops, trunks.flt.frequency, 0.07, 70, t);
    noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 160, g: 0.5});
    const dust = noiseBand(k, stops, out, t, {color: "white", type: "highpass", f: 4200, q: 0.5, g: 0.04});
    addLfo(k, stops, dust.out.gain, 0.11, 0.04, t);
    const G = {}, H = {};
    return {tick(now) {
      poisson(G, now, GROAN_EVERY, k.rand, at => { const f = GROAN_HZ[0] + k.rand() * GROAN_HZ[1]; blip(k, out, at, f * 1.25, f, GROAN_PEAK, GROAN_LENGTH); blip(k, out, at + 0.04, f * 2.02, f * 1.6, GROAN_PEAK * 0.4, GROAN_LENGTH * 0.7); });
      poisson(H, now, HORN_EVERY, k.rand, at => { blip(k, out, at, HORN_HZ, HORN_HZ * 0.97, HORN_PEAK, HORN_LENGTH); blip(k, out, at, HORN_HZ * 1.5, HORN_HZ * 1.46, HORN_PEAK * 0.4, HORN_LENGTH); });
    }};
  },
};
