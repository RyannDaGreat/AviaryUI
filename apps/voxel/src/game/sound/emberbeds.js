/**
 * Ambience beds of the three ember294 Underworld and Basalt Deep areas: the Ember Orchard (orchard_fire), the Ember Spires (spire_forge) and the Rib Halls (rib_heart). ugbeds.js spreads EMBER_BEDS
 * into UNDERGROUND_BEDS. A builder has the shape of the beds in ambience.js: (kit, out gain node, start time, stops list) returning extras ({tick(now)} for events).
 */
import {requirePositive} from "../finite.js";
import {addLfo, noiseBand, poisson, blip, tick as click} from "../audio.js";

/** Orchard: pitch (Hz) of the fire's body and how far it drifts; seconds between two crackles and their pitch (Hz, least and spread); seconds between two soft whumps of a crown catching and their pitch (Hz, from and to). */
const FIRE_HZ = 650, FIRE_DRIFT = 220, CRACKLE_EVERY = 0.6, CRACKLE_HZ = [1200, 2200], WHUMP_EVERY = 9, WHUMP_HZ = [330, 90];
/** Spires: pitch (Hz) of the wind between the spires and how far it drifts; seconds between two strokes on the anvil (a smith keeps a steady beat), the pitch of a stroke (Hz) and of its ring, and its loudness. */
const WIND_HZ = 520, WIND_DRIFT = 260, ANVIL_EVERY = 7, ANVIL_HZ = [1700, 2250], ANVIL_PEAK = 0.05, ANVIL_RING = 0.28, ANVIL_GAP = 0.34;
/** Rib Halls: seconds between two deep groans of the beast and the pitch (Hz, from and to) and loudness of one; the whistle of wind over the ribs (Hz) and its drift; seconds between two creaks of bone. The heartbeat itself is not here: it is a sound at the heart (deep/biomes/heartbeat.js), on the wall clock, so the warden and the thump agree. */
const GROAN_EVERY = 14, GROAN_HZ = [58, 36], GROAN_PEAK = 0.14, WHISTLE_HZ = 880, WHISTLE_DRIFT = 140, CREAK_EVERY = 11;
/** How far ahead (seconds) a steady event is scheduled: more than the ambience clock's step, so no beat is missed between two ticks. */
const REGULAR_LOOKAHEAD = 1;

/**
 * Command. Schedules events at a fixed period: every `period` seconds from the first tick on, each by calling emit(time).
 *
 * @param {{next?: number}} S - the event's own state @param {number} now - audio time @param {number} period - seconds @param {(at: number) => void} emit
 */
function regular(S, now, period, emit) {
  requirePositive("regular period", period); // a period of 0 never gets past now + REGULAR_LOOKAHEAD
  if (S.next === undefined || S.next < now - 0.5) S.next = now;
  while (S.next < now + REGULAR_LOOKAHEAD) { emit(S.next); S.next += period; }
}

export const EMBER_BEDS = {
  /** Ember Orchard: the body of a big, slow fire, a crackle of burning leaves, and now and then the soft whump of a crown catching. */
  orchard_fire(k, out, t, stops) {
    const fire = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: FIRE_HZ, q: 0.7, g: 0.16});
    addLfo(k, stops, fire.out.gain, 0.11, 0.08, t);
    addLfo(k, stops, fire.flt.frequency, 0.07, FIRE_DRIFT, t);
    const hum = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 140, g: 0.8});
    addLfo(k, stops, hum.out.gain, 0.05, 0.25, t);
    const S = {}, W = {};
    return {tick(now) {
      poisson(S, now, CRACKLE_EVERY, k.rand, at => click(k, out, at, CRACKLE_HZ[0] + k.rand() * CRACKLE_HZ[1], 0.05 + k.rand() * 0.05));
      poisson(W, now, WHUMP_EVERY, k.rand, at => blip(k, out, at, WHUMP_HZ[0], WHUMP_HZ[1], 0.07, 0.35));
    }};
  },
  /** Ember Spires: wind between the spires, a low furnace rumble, and the double stroke of a hammer on an anvil from the forge at a steady beat. */
  spire_forge(k, out, t, stops) {
    const wind = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: WIND_HZ, q: 0.8, g: 0.12});
    addLfo(k, stops, wind.flt.frequency, 0.05, WIND_DRIFT, t);
    addLfo(k, stops, wind.out.gain, 0.08, 0.06, t);
    const furnace = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 110, g: 0.9});
    addLfo(k, stops, furnace.out.gain, 0.04, 0.3, t);
    const S = {};
    return {tick(now) {
      regular(S, now, ANVIL_EVERY, at => {
        const pitch = ANVIL_HZ[0] + k.rand() * (ANVIL_HZ[1] - ANVIL_HZ[0]);
        blip(k, out, at, pitch, pitch * 0.8, ANVIL_PEAK, ANVIL_RING);
        blip(k, out, at + ANVIL_GAP, pitch * 1.05, pitch * 0.85, ANVIL_PEAK * 0.8, ANVIL_RING);
      });
    }};
  },
  /** Rib Halls: wind whistling over the ribs, a deep groan of the beast now and then, and a creak of bone. */
  rib_heart(k, out, t, stops) {
    const air = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 90, g: 0.7});
    addLfo(k, stops, air.out.gain, 0.035, 0.25, t);
    const whistle = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: WHISTLE_HZ, q: 14, g: 0.05});
    addLfo(k, stops, whistle.flt.frequency, 0.06, WHISTLE_DRIFT, t);
    addLfo(k, stops, whistle.out.gain, 0.09, 0.04, t);
    const B = {}, C = {};
    return {tick(now) {
      poisson(B, now, GROAN_EVERY, k.rand, at => blip(k, out, at, GROAN_HZ[0], GROAN_HZ[1], GROAN_PEAK, 1.4));
      poisson(C, now, CREAK_EVERY, k.rand, at => blip(k, out, at, 240 + k.rand() * 120, 90, 0.05, 0.6));
    }};
  },
};
