/**
 * Ambience beds of the underground biomes built after the Lava Delta (agents/plans/underground_biomes.md, each biome's "Sound" line). sound/ambience.js
 * spreads UNDERGROUND_BEDS into BEDS, so a biome adds its bed here and never edits that file again. A builder has the shape of the beds in ambience.js:
 * (kit, out gain node, start time, stops list) returning extras ({tick(now)} for random events).
 */
import {addLfo, noiseBand, poisson, blip, tick as click} from "../audio.js";
import {LAVA_BEDS} from "./lavabeds.js";
import {ASH_BEDS} from "./ashbeds.js";
import {FIELD_BEDS} from "./fieldbeds.js";
import {EMBER_BEDS} from "./emberbeds.js";
import {SPRING_BEDS} from "./springbeds.js";

/** Giant Mushroom Forest: the babble band (Hz) and how far it drifts, the seconds between bell notes, the notes (a pentatonic run, Hz), a bell note's loudness and its ring (s). */
const FOREST_BABBLE_HZ = 1300, FOREST_BABBLE_DRIFT = 350, FOREST_BELL_EVERY = 14, FOREST_BELL_NOTES = [392, 440, 523, 587, 659, 784], FOREST_BELL_PEAK = 0.035, FOREST_BELL_RING = 2.6;

/** The Spore Maze's bed: the draught's pitch (Hz) and how far it drifts; seconds between the far notes, the note (Hz), its loudness and its ring (s). */
const MAZE_DRAUGHT_HZ = 340, MAZE_DRAUGHT_DRIFT = 110, MAZE_NOTE_EVERY = 22, MAZE_NOTE_HZ = 146.8, MAZE_NOTE_PEAK = 0.05, MAZE_NOTE_RING = 4;
/** The Hanging Caps' bed: the wind's pitch (Hz); seconds between chimes, the notes (a pentatonic run, Hz), a chime's loudness and its ring (s). */
const CAPS_WIND_HZ = 900, CAPS_CHIME_EVERY = 8, CAPS_CHIME_NOTES = [784, 880, 1046.5, 1175, 1318.5, 1568], CAPS_CHIME_PEAK = 0.03, CAPS_CHIME_RING = 3.2;

/** Pitch (Hz) range of a drip's click and its loudness, in the beds below. */
const DRIP_PITCH = [2600, 3000], DRIP_PEAK = 0.08;
/** The Ossuary's bone clatter: how many clicks (least, most) and the gap between two (s, least and spread). */
const CLATTER_CLICKS = [3, 4], CLATTER_GAP = [0.05, 0.09];
/** The Fossil Gallery's bed: the pitch of the breath through the ribs (Hz) and how far it drifts; the far pick taps: seconds between rounds, taps per round, the gap between taps (s, least and spread), pitch (Hz, least and spread), loudness. */
const RIB_BREATH_HZ = 140, RIB_BREATH_DRIFT = 18, PICK_EVERY = 14, PICK_TAPS = 3, PICK_GAP = [0.35, 0.5], PICK_HZ = [2400, 700], PICK_PEAK = 0.07;

/** The Silk Warren's skitter (feet on silk, far off): how many clicks (least, most), the gap between two (s, least and spread) and their pitch (Hz, least and spread). */
const SKITTER_CLICKS = [5, 9], SKITTER_GAP = [0.03, 0.025], SKITTER_PITCH = [1900, 900];
/** The Silk Warren's cable creak: a slow low note of a taut thread, its pitch (Hz) and how long it rings (s). */
const CABLE_CREAK = {pitch: [95, 40], ring: 1.6};

/** The Root Caverns' bed: pitch of the low hum (Hz); seconds between two drips of sap, and the drip's pitch (Hz, least and spread); seconds between two heartbeats, the thump's pitch (Hz) and the gap between its two beats (s). */
const ROOT_HUM_HZ = 90, SAP_DRIP_EVERY = 3.5, SAP_DRIP_HZ = [900, 300], PULSE_EVERY = 7, PULSE_HZ = 52, PULSE_GAP = 0.42;

/** The Clay Beds' bed: the pitch of the kiln's roar (Hz), the seconds between two crackles, a crackle's pitch (Hz, least and spread) and its loudness. */
const KILN_ROAR_HZ = 160, KILN_CRACKLE_EVERY = 3, KILN_CRACKLE_HZ = [500, 900], KILN_CRACKLE_PEAK = 0.06;

/** The Glass Hollows' bed: the wind's pitch and the rumble's (Hz); mean seconds between two chimes, the lowest chime (Hz), its length (s), loudness, the scale it plays and the glass overtone (a bowl's second partial); seconds between two rolls of thunder, its pitch falling from-to (Hz), loudness and length (s). */
const GLASS_WIND_HZ = 1100, GLASS_RUMBLE_HZ = 110, GLASS_CHIME_EVERY = 9, GLASS_CHIME_HZ = 523, GLASS_CHIME_RING = 3.6, GLASS_CHIME_PEAK = 0.035, GLASS_SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2], GLASS_OVERTONE = 2.76;
const GLASS_THUNDER_EVERY = 38, GLASS_THUNDER_HZ = [46, 34], GLASS_THUNDER_PEAK = 0.12, GLASS_THUNDER_LONG = 2.6;
/** The Column Hall's bed: seconds between two drips, the delays (s) and loudness shares of a drip's echoes off the far columns, the drip's pitch (Hz, least and spread); seconds between two far stones settling, their pitch (Hz, least and spread) and loudness. */
const ECHO = {every: 5, delays: [0, 0.31, 0.74, 1.4], gains: [1, 0.5, 0.25, 0.1], pitch: [1900, 500]}, SETTLE = {every: 22, pitch: [90, 50], peak: 0.15};

/**
 * Command. A skitter: a quick run of dry clicks, like many small feet on silk, at the time `at`.
 *
 * @param {object} k - the audio kit @param {GainNode} out @param {number} at - start time (s)
 */
function skitter(k, out, at) {
  const n = SKITTER_CLICKS[0] + Math.floor(k.rand() * (SKITTER_CLICKS[1] - SKITTER_CLICKS[0] + 1)), f = SKITTER_PITCH[0] + k.rand() * SKITTER_PITCH[1];
  let when = at;
  for (let i = 0; i < n; i++) { click(k, out, when, f * (0.9 + k.rand() * 0.2), 0.035 + k.rand() * 0.02); when += SKITTER_GAP[0] + k.rand() * SKITTER_GAP[1]; }
}

/**
 * Command. One drip: a short high click at the time `at`.
 *
 * @param {object} k - the audio kit @param {GainNode} out @param {number} at - start time (s)
 */
const drip = (k, out, at) => click(k, out, at, DRIP_PITCH[0] + k.rand() * DRIP_PITCH[1] * 0.3, DRIP_PEAK);

/** The Still Cenote's drop falling a long way into the pool: mean seconds between two, the plop's pitch (Hz, start and end) and loudness, the echoes off the walls (delay in s and share of the loudness). */
const CENOTE_DRIP_EVERY = 3.5, PLOP_HZ = [620, 380], PLOP_PEAK = 0.12, PLOP_DECAY = 0.2, ECHOES = [[0.42, 0.4], [0.9, 0.16]];

/**
 * Command. A big drop into the cenote's pool: a low plop at the time `at`, then two quieter echoes off the walls of the pit.
 *
 * @param {object} k - the audio kit @param {GainNode} out @param {number} at - start time (s)
 */
function echoDrip(k, out, at) {
  const f = PLOP_HZ[0] * (0.9 + k.rand() * 0.2);
  blip(k, out, at, f, f * PLOP_HZ[1] / PLOP_HZ[0], PLOP_PEAK, PLOP_DECAY);
  for (const [delay, share] of ECHOES) blip(k, out, at + delay, f * 0.9, f * 0.55, PLOP_PEAK * share, PLOP_DECAY);
}

/** The Buried Halls bed (hall_toll): room tone and furnace low-pass pitches (Hz); mean seconds between hammer sets and between bell tolls; strikes in a set, their gap (s) and pitch (Hz); the bell's pitch (Hz). */
const HALL_ROOM_HZ = 320, HALL_FURNACE_HZ = 110, HALL_HAMMER_EVERY = 11, HALL_BELL_EVERY = 55, HALL_STRIKES = 3, HALL_STRIKE_GAP = 0.45, HALL_ANVIL_HZ = 1750, HALL_BELL_HZ = 150;

/** The Crystal Geode Hall's bed (geode_hum): the pitch of the dome's hum (Hz), mean seconds between two bell notes, the lowest bell note (Hz), its length (s) and loudness, and the scale it plays (a major pentatonic: deep/biomes/geode_geom.js PITCH). */
const GEODE_HUM_HZ = 70, GEODE_BELL_EVERY = 7, GEODE_BELL_HZ = 262, GEODE_BELL_RING = 3.2, GEODE_BELL_PEAK = 0.05, GEODE_SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];

/**
 * Command. One clear bell note (a sine with a quiet fifth above it) that rings for GEODE_BELL_RING seconds from the time `at`.
 *
 * @param {object} k - the audio kit @param {GainNode} out @param {number} at - start time (s) @param {number} f - pitch (Hz)
 */
function bell(k, out, at, f) {
  blip(k, out, at, f, f * 0.998, GEODE_BELL_PEAK, GEODE_BELL_RING);
  blip(k, out, at, f * 3, f * 2.994, GEODE_BELL_PEAK * 0.3, GEODE_BELL_RING * 0.5);
}

/** The show cave's drips (cavern_echo): pitch (Hz, least and spread) of a drop, how far the pitch bends up, its loudness and decay (s); the echo of a hall: gaps (s) after the drop, and each echo's pitch and loudness as a share of the one before. */
const ECHO_PITCH = [900, 1500], ECHO_BEND = 1.35, ECHO_PEAK = 0.09, ECHO_DECAY = 0.14, ECHO_GAPS = [0.34, 0.71, 1.18, 1.8], ECHO_PITCH_SHARE = 0.96, ECHO_PEAK_SHARE = 0.5;
/** Long Drips (lava_drips): the same drops, a deep pitch (Hz, least and spread), and how often a near and a far one fall (s). */
const DEEP_PITCH = [230, 330], DEEP_EVERY = {near: 3.2, far: 1.7};
/** Mean seconds between a near drop, a far drop (quieter, lower) and a heavy drop into the lake (low, with a long tail), in the same bed. */
const ECHO_EVERY = {near: 2.2, far: 1.1, lake: 9}, FAR_SHARE = 0.45, LAKE_PITCH = 420, LAKE_PEAK = 0.12, LAKE_DECAY = 0.3;

/**
 * Command. One drop in a big hall: a short rising plink at `at`, then four echoes, each later, a little lower and half as loud (the walls are far).
 *
 * @param {object} k - the audio kit @param {GainNode} out @param {number} at - start time (s) @param {number} share - loudness and pitch share of this drop (1 near, FAR_SHARE far)
 * @param {number[]} [pitch] - least pitch and spread (Hz) of the drop: ECHO_PITCH for water, DEEP_PITCH for the black drips over lava
 */
function dripEcho(k, out, at, share, pitchRange = ECHO_PITCH) {
  const f = (pitchRange[0] + k.rand() * pitchRange[1]) * (share === 1 ? 1 : 0.7);
  let pitch = 1, peak = ECHO_PEAK * share;
  for (const gap of [0, ...ECHO_GAPS]) { blip(k, out, at + gap, f * pitch, f * pitch * ECHO_BEND, peak, ECHO_DECAY); pitch *= ECHO_PITCH_SHARE; peak *= ECHO_PEAK_SHARE; }
}

export const UNDERGROUND_BEDS = {
  ...LAVA_BEDS,
  ...ASH_BEDS,
  ...FIELD_BEDS,
  ...EMBER_BEDS,
  ...SPRING_BEDS,
  /** Still Cenote: a soft water hum under a big dome, a slow shimmer in the high air, and a drip now and then. */
  cenote_hum(k, out, t, stops) {
    const hum = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 260, g: 1.0});
    addLfo(k, stops, hum.out.gain, 0.09, 0.3, t);
    const air = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 900, q: 1.5, g: 0.12});
    addLfo(k, stops, air.flt.frequency, 0.05, 250, t);
    const S = {};
    return {tick(now) { poisson(S, now, CENOTE_DRIP_EVERY, k.rand, at => echoDrip(k, out, at)); }};
  },
  /** Glowworm Cave: a soft hush of still air, a faint glassy shimmer that drifts in pitch, and drops falling into the pools now and then. */
  glow_hush(k, out, t, stops) {
    const hush = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 200, g: 0.7});
    addLfo(k, stops, hush.out.gain, 0.05, 0.25, t);
    const shimmer = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 3100, q: 18, g: 0.05});
    addLfo(k, stops, shimmer.flt.frequency, 0.07, 400, t);
    addLfo(k, stops, shimmer.out.gain, 0.11, 0.04, t);
    const S = {};
    return {tick(now) { poisson(S, now, 3.2, k.rand, at => drip(k, out, at)); }};
  },
  /** Root Mat: low wood creaks as the roots settle, a dull breath of air through the weave, and slow drips. */
  root_creak(k, out, t, stops) {
    const breath = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 200, q: 1.2, g: 0.7});
    addLfo(k, stops, breath.out.gain, 0.07, 0.3, t);
    const creak = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 330, q: 7, g: 0.08});
    addLfo(k, stops, creak.flt.frequency, 0.13, 90, t);
    addLfo(k, stops, creak.out.gain, 0.21, 0.06, t);
    const S = {};
    return {tick(now) { poisson(S, now, 4, k.rand, at => drip(k, out, at)); }};
  },
  /** Vein Terraces: a warm low hum, a faint ring in the high air, and the odd tick of a beetle. */
  vein_hum(k, out, t, stops) {
    const hum = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 180, g: 1.0});
    addLfo(k, stops, hum.out.gain, 0.06, 0.25, t);
    const ring = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 1500, q: 14, g: 0.05});
    addLfo(k, stops, ring.flt.frequency, 0.04, 120, t);
    const S = {};
    return {tick(now) { poisson(S, now, 3, k.rand, at => click(k, out, at, 1100 + k.rand() * 500, 0.06)); }};
  },
  /** Lodestone Mass: a steady low hum like a wire in the wind, that swells slowly, and the odd small tick of a filing settling. */
  lode_hum(k, out, t, stops) {
    const hum = noiseBand(k, stops, out, t, {color: "brown", type: "bandpass", f: 110, q: 9, g: 1.1});
    addLfo(k, stops, hum.out.gain, 0.05, 0.4, t);
    addLfo(k, stops, hum.flt.frequency, 0.03, 6, t);
    const wire = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 880, q: 30, g: 0.04});
    addLfo(k, stops, wire.out.gain, 0.09, 0.03, t);
    const S = {};
    return {tick(now) { poisson(S, now, 4, k.rand, at => click(k, out, at, 2400 + k.rand() * 900, 0.05)); }};
  },
  /** Clay Beds: the kiln's low roar, with now and then a crackle of fire and a tick of cooling brick. */
  kiln_crackle(k, out, t, stops) {
    const roar = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: KILN_ROAR_HZ, g: 0.5});
    addLfo(k, stops, roar.out.gain, 0.05, 0.12, t);
    const S = {};
    return {tick(now) { poisson(S, now, KILN_CRACKLE_EVERY, k.rand, at => click(k, out, at, KILN_CRACKLE_HZ[0] + k.rand() * KILN_CRACKLE_HZ[1], KILN_CRACKLE_PEAK)); }};
  },
  /** Moon Meadow: an airy hush, and now and then a soft chime of spores. */
  meadow_chimes(k, out, t, stops) {
    const hush = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 700, q: 0.8, g: 0.35});
    addLfo(k, stops, hush.out.gain, 0.04, 0.15, t);
    const S = {};
    return {tick(now) { poisson(S, now, 5, k.rand, at => click(k, out, at, 1800 + k.rand() * 1400, 0.05)); }};
  },
  /** Hanging Caps: a soft rustle, a slow low note, resin drips. */
  hanging_rustle(k, out, t, stops) {
    const rustle = noiseBand(k, stops, out, t, {color: "pink", type: "highpass", f: 1800, g: 0.07});
    addLfo(k, stops, rustle.out.gain, 0.08, 0.04, t);
    const low = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 140, g: 0.7});
    addLfo(k, stops, low.out.gain, 0.03, 0.3, t);
    const S = {};
    return {tick(now) { poisson(S, now, 3, k.rand, at => drip(k, out, at)); }};
  },
  /** Ember Orchard: a warm crackle and a low hum. */
  orchard_crackle(k, out, t, stops) {
    const hum = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 150, g: 0.8});
    addLfo(k, stops, hum.out.gain, 0.05, 0.25, t);
    const S = {};
    return {tick(now) { poisson(S, now, 6, k.rand, at => click(k, out, at, 900 + k.rand() * 900, 0.07)); }};
  },
  /** Column Hall: a low dry rumble and the odd tick of cooling plates. */
  hall_rumble(k, out, t, stops) {
    const rumble = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 90, g: 1.0});
    addLfo(k, stops, rumble.out.gain, 0.035, 0.3, t);
    const S = {};
    return {tick(now) { poisson(S, now, 3.5, k.rand, at => click(k, out, at, 1500 + k.rand() * 800, 0.06)); }};
  },
  /** Column Hall: the low hum of a huge room, a drip that rings back from far columns (four fading echoes), and now and then a far stone settling. */
  hypostyle_echo(k, out, t, stops) {
    const hum = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 70, g: 0.9});
    addLfo(k, stops, hum.out.gain, 0.03, 0.25, t);
    const S = {}, T = {};
    return {tick(now) {
      poisson(S, now, ECHO.every, k.rand, at => { const f = ECHO.pitch[0] + k.rand() * ECHO.pitch[1]; ECHO.delays.forEach((d, i) => click(k, out, at + d, f * (1 - 0.08 * i), DRIP_PEAK * ECHO.gains[i])); });
      poisson(T, now, SETTLE.every, k.rand, at => click(k, out, at, SETTLE.pitch[0] + k.rand() * SETTLE.pitch[1], SETTLE.peak));
    }};
  },
  /** Salt Bed: still dry air, and now and then the crackle of crust. */
  salt_dry(k, out, t, stops) {
    const air = noiseBand(k, stops, out, t, {color: "pink", type: "highpass", f: 2600, g: 0.1});
    addLfo(k, stops, air.out.gain, 0.05, 0.04, t);
    const low = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 120, g: 0.5});
    const S = {};
    return {tick(now) { poisson(S, now, 2, k.rand, at => click(k, out, at, 3400 + k.rand() * 1200, 0.05)); }};
  },
  /** Crystal Garden and Geode Field: a thin high ring that drifts in pitch, and the tick of crystal settling. */
  crystal_ring(k, out, t, stops) {
    const ring = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 2400, q: 16, g: 0.05});
    addLfo(k, stops, ring.flt.frequency, 0.03, 300, t);
    const low = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 110, g: 0.5});
    addLfo(k, stops, low.out.gain, 0.04, 0.2, t);
    const S = {};
    return {tick(now) { poisson(S, now, 2.6, k.rand, at => click(k, out, at, 2600 + k.rand() * 1800, 0.06)); }};
  },
  /** Glowcap Forest and Spore Maze: a soft breathing hush, and the pop of a spore pod now and then. */
  spore_drift(k, out, t, stops) {
    const breath = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 520, q: 0.7, g: 0.4});
    addLfo(k, stops, breath.out.gain, 0.06, 0.2, t);
    const S = {};
    return {tick(now) { poisson(S, now, 4.5, k.rand, at => click(k, out, at, 700 + k.rand() * 500, 0.05)); }};
  },
  /** Spore Maze: a hollow draught between the hedges, muffled drips, and every so often one low far note from the middle of the maze (it is the Old Cap, and it never gets nearer or farther by itself). */
  maze_hush(k, out, t, stops) {
    const draught = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: MAZE_DRAUGHT_HZ, q: 1.4, g: 0.3});
    addLfo(k, stops, draught.flt.frequency, 0.05, MAZE_DRAUGHT_DRIFT, t);
    addLfo(k, stops, draught.out.gain, 0.04, 0.12, t);
    const S = {}, B = {};
    return {tick(now) {
      poisson(S, now, 6, k.rand, at => click(k, out, at, 600 + k.rand() * 400, 0.04));
      poisson(B, now, MAZE_NOTE_EVERY, k.rand, at => blip(k, out, at, MAZE_NOTE_HZ, MAZE_NOTE_HZ * 0.97, MAZE_NOTE_PEAK, MAZE_NOTE_RING));
    }};
  },
  /** Hanging Caps: wind in the long stalks, which chime now and then (high glassy notes of a pentatonic run), and resin drips from the gills. */
  cap_chimes(k, out, t, stops) {
    const wind = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: CAPS_WIND_HZ, q: 0.8, g: 0.16});
    addLfo(k, stops, wind.out.gain, 0.05, 0.08, t);
    const low = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 120, g: 0.6});
    addLfo(k, stops, low.out.gain, 0.03, 0.25, t);
    const D = {}, C = {};
    return {tick(now) {
      poisson(D, now, 4, k.rand, at => click(k, out, at, 2400 + k.rand() * 500, 0.06));
      poisson(C, now, CAPS_CHIME_EVERY, k.rand, at => { const hz = CAPS_CHIME_NOTES[Math.floor(k.rand() * CAPS_CHIME_NOTES.length)]; blip(k, out, at, hz, hz * 0.995, CAPS_CHIME_PEAK, CAPS_CHIME_RING); });
    }};
  },
  /** Giant Mushroom Forest: a river's soft babble, a low hush under the caps, and now and then one soft bell note from the village (a pentatonic note, never a tune). */
  forest_bells(k, out, t, stops) {
    const river = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: FOREST_BABBLE_HZ, q: 1.1, g: 0.14});
    addLfo(k, stops, river.flt.frequency, 0.21, FOREST_BABBLE_DRIFT, t);
    addLfo(k, stops, river.out.gain, 0.07, 0.06, t);
    const hush = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 180, g: 0.5});
    addLfo(k, stops, hush.out.gain, 0.04, 0.2, t);
    const S = {}, B = {};
    return {tick(now) {
      poisson(S, now, 5, k.rand, at => click(k, out, at, 1500 + k.rand() * 900, 0.04));
      poisson(B, now, FOREST_BELL_EVERY, k.rand, at => { const hz = FOREST_BELL_NOTES[Math.floor(k.rand() * FOREST_BELL_NOTES.length)]; blip(k, out, at, hz, hz * 0.99, FOREST_BELL_PEAK, FOREST_BELL_RING); });
    }};
  },
  /** Magma Field: a dry low rumble and the tick and crackle of cooling cracks. */
  magma_tick(k, out, t, stops) {
    const rumble = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 100, g: 0.9});
    addLfo(k, stops, rumble.out.gain, 0.05, 0.3, t);
    const S = {};
    return {tick(now) { poisson(S, now, 3, k.rand, at => click(k, out, at, 1200 + k.rand() * 1400, 0.07)); }};
  },
  /** Lava Lakes: a slow lap of thick liquid and the hiss of gas over it. */
  lava_lap(k, out, t, stops) {
    const lap = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 160, g: 1.0});
    addLfo(k, stops, lap.out.gain, 0.12, 0.4, t);
    noiseBand(k, stops, out, t, {color: "white", type: "highpass", f: 4600, q: 0.5, g: 0.035});
    return {};
  },
  /** Dripstone Grove: drips from many roofs at once, none of them in step. */
  drip_hall(k, out, t, stops) {
    const air = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 800, q: 1.2, g: 0.1});
    addLfo(k, stops, air.flt.frequency, 0.04, 200, t);
    const S = {}, T = {};
    return {tick(now) { poisson(S, now, 0.9, k.rand, at => drip(k, out, at)); poisson(T, now, 1.3, k.rand, at => drip(k, out, at)); }};
  },
  /** Dripstone Grove show cave: the hush of a big hall, drops falling from far and near with a long echo after each one, and now and then a heavy drop into the lake. */
  cavern_echo(k, out, t, stops) {
    const hush = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 190, g: 0.8});
    addLfo(k, stops, hush.out.gain, 0.04, 0.25, t);
    const air = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 700, q: 1.1, g: 0.06});
    addLfo(k, stops, air.flt.frequency, 0.03, 180, t);
    const near = {}, far = {}, lake = {};
    return {tick(now) {
      poisson(near, now, ECHO_EVERY.near, k.rand, at => dripEcho(k, out, at, 1));
      poisson(far, now, ECHO_EVERY.far, k.rand, at => dripEcho(k, out, at, FAR_SHARE));
      poisson(lake, now, ECHO_EVERY.lake, k.rand, at => { blip(k, out, at, LAKE_PITCH, LAKE_PITCH * ECHO_BEND, LAKE_PEAK, LAKE_DECAY); blip(k, out, at + ECHO_GAPS[1], LAKE_PITCH * 0.9, LAKE_PITCH * 0.9 * ECHO_BEND, LAKE_PEAK * ECHO_PEAK_SHARE, LAKE_DECAY); });
    }};
  },
  /** Long Drips: the low rumble of a lava cavern and deep drops from the black cones, each with a long echo under the roof. */
  lava_drips(k, out, t, stops) {
    const rumble = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 100, g: 1.0});
    addLfo(k, stops, rumble.out.gain, 0.035, 0.3, t);
    const near = {}, far = {};
    return {tick(now) {
      poisson(near, now, DEEP_EVERY.near, k.rand, at => dripEcho(k, out, at, 1, DEEP_PITCH));
      poisson(far, now, DEEP_EVERY.far, k.rand, at => dripEcho(k, out, at, FAR_SHARE, DEEP_PITCH));
    }};
  },
  /**
   * Fossil Gallery (the dig site): a dry hush of dust, a hollow breath through the ribs of the skeleton (a narrow low band that drifts in pitch, like a bottle blown across),
   * the tick of a pebble down a spoil heap, and now and then the far taps of a pick on stone: three metal ticks in a loose rhythm.
   */
  fossil_hum(k, out, t, stops) {
    const dust = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 380, q: 0.9, g: 0.25});
    addLfo(k, stops, dust.out.gain, 0.05, 0.2, t);
    const ribs = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: RIB_BREATH_HZ, q: 16, g: 0.5});
    addLfo(k, stops, ribs.flt.frequency, 0.037, RIB_BREATH_DRIFT, t);
    addLfo(k, stops, ribs.out.gain, 0.07, 0.25, t);
    const S = {}, T = {};
    return {tick(now) {
      poisson(S, now, 5, k.rand, at => click(k, out, at, 1900 + k.rand() * 900, 0.05));
      poisson(T, now, PICK_EVERY, k.rand, at => { for (let i = 0, when = at; i < PICK_TAPS; i++, when += PICK_GAP[0] + k.rand() * PICK_GAP[1]) click(k, out, when, PICK_HZ[0] + k.rand() * PICK_HZ[1], PICK_PEAK); });
    }};
  },
  /** Rime Hollows: a thin cold wind in the ice, a high creak, and the odd crack of ice settling. */
  rime_wind(k, out, t, stops) {
    const wind = noiseBand(k, stops, out, t, {color: "white", type: "bandpass", f: 1400, q: 1.6, g: 0.1});
    addLfo(k, stops, wind.out.gain, 0.08, 0.07, t);
    addLfo(k, stops, wind.flt.frequency, 0.05, 500, t);
    const S = {};
    return {tick(now) { poisson(S, now, 4, k.rand, at => click(k, out, at, 3800 + k.rand() * 1500, 0.07)); }};
  },
  /** Rime Hollows Ice Cave: a thin cold wind across a big dome, the slow groan of the glacier, the hush of a frozen fall, sharp cracks of ice, and a drip of meltwater now and then. */
  glacier_hum(k, out, t, stops) {
    const wind = noiseBand(k, stops, out, t, {color: "white", type: "bandpass", f: 1100, q: 1.4, g: 0.07});
    addLfo(k, stops, wind.out.gain, 0.07, 0.05, t);
    addLfo(k, stops, wind.flt.frequency, 0.04, 400, t);
    const groan = noiseBand(k, stops, out, t, {color: "brown", type: "bandpass", f: 85, q: 7, g: 0.9});
    addLfo(k, stops, groan.out.gain, 0.03, 0.6, t);
    addLfo(k, stops, groan.flt.frequency, 0.05, 30, t);
    const fall = noiseBand(k, stops, out, t, {color: "pink", type: "lowpass", f: 420, g: 0.3});
    addLfo(k, stops, fall.out.gain, 0.025, 0.15, t);
    const S = {}, T = {};
    return {tick(now) { poisson(S, now, 7, k.rand, at => click(k, out, at, 4200 + k.rand() * 2200, 0.1)); poisson(T, now, 5, k.rand, at => drip(k, out, at)); }};
  },
  /** Falls Reach: the roar of a very long fall in a very big hall: a deep low body that swells slowly, a wide hush above it that never stops, and a far drip. Nothing sparkles. */
  falls_roar(k, out, t, stops) {
    const body = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 160, g: 1.5});
    addLfo(k, stops, body.out.gain, 0.05, 0.35, t);
    const hush = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 700, q: 0.4, g: 0.45});
    addLfo(k, stops, hush.out.gain, 0.09, 0.12, t);
    addLfo(k, stops, hush.flt.frequency, 0.03, 220, t);
    const S = {};
    return {tick(now) { poisson(S, now, 9, k.rand, at => drip(k, out, at)); }};
  },
  /** Ossuary: a low hollow breath through bone, a thin chanting drone that drifts in pitch (the hall is a big bone flute), and a dry clatter of three or four clicks now and then. */
  ossuary_hum(k, out, t, stops) {
    const breath = noiseBand(k, stops, out, t, {color: "brown", type: "bandpass", f: 160, q: 3, g: 0.9});
    addLfo(k, stops, breath.out.gain, 0.045, 0.35, t);
    addLfo(k, stops, breath.flt.frequency, 0.02, 40, t);
    const drone = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 233, q: 22, g: 0.16});
    addLfo(k, stops, drone.flt.frequency, 0.031, 14, t);
    addLfo(k, stops, drone.out.gain, 0.06, 0.1, t);
    const S = {}, T = {};
    return {tick(now) {
      poisson(S, now, 2.8, k.rand, at => click(k, out, at, 700 + k.rand() * 500, 0.08));
      poisson(T, now, 11, k.rand, at => { const clicks = CLATTER_CLICKS[0] + Math.floor(k.rand() * (CLATTER_CLICKS[1] - CLATTER_CLICKS[0] + 1)); for (let i = 0, when = at; i < clicks; i++, when += CLATTER_GAP[0] + k.rand() * CLATTER_GAP[1]) click(k, out, when, 900 + k.rand() * 900, 0.1); });
    }};
  },
  /** Buried Halls: a long echoing room tone and the tick of stone settling far off. */
  ruin_hall(k, out, t, stops) {
    const room = noiseBand(k, stops, out, t, {color: "pink", type: "lowpass", f: 320, g: 0.6});
    addLfo(k, stops, room.out.gain, 0.03, 0.25, t);
    const S = {}, T = {};
    return {tick(now) { poisson(S, now, 3.5, k.rand, at => click(k, out, at, 480 + k.rand() * 300, 0.07)); poisson(T, now, 6, k.rand, at => drip(k, out, at)); }};
  },
  /**
   * Buried Halls (the lost city): a big room tone, a far furnace roar, stone settling, now and then three slow strikes of a hammer on an anvil from the forge
   * hall, and, rarely, one low bell that nobody rings.
   */
  hall_toll(k, out, t, stops) {
    const room = noiseBand(k, stops, out, t, {color: "pink", type: "lowpass", f: HALL_ROOM_HZ, g: 0.55});
    addLfo(k, stops, room.out.gain, 0.03, 0.2, t);
    const furnace = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: HALL_FURNACE_HZ, g: 0.3});
    addLfo(k, stops, furnace.out.gain, 0.06, 0.12, t);
    const S = {}, H = {}, B = {};
    return {tick(now) {
      poisson(S, now, 4, k.rand, at => click(k, out, at, 480 + k.rand() * 300, 0.07));
      poisson(H, now, HALL_HAMMER_EVERY, k.rand, at => { for (let i = 0; i < HALL_STRIKES; i++) blip(k, out, at + i * HALL_STRIKE_GAP, HALL_ANVIL_HZ + k.rand() * 200, HALL_ANVIL_HZ, 0.05, 0.6); });
      poisson(B, now, HALL_BELL_EVERY, k.rand, at => { blip(k, out, at, HALL_BELL_HZ, HALL_BELL_HZ * 0.97, 0.12, 4); blip(k, out, at, HALL_BELL_HZ * 2.01, HALL_BELL_HZ * 1.95, 0.05, 3); });
    }};
  },
  /** Silk Warren: a faint dry rustle of silk, a deep hum of taut cable that rises and falls, the far skitter of many feet, and a soft tap now and then. */
  web_hush(k, out, t, stops) {
    const silk = noiseBand(k, stops, out, t, {color: "pink", type: "highpass", f: 2200, g: 0.05});
    addLfo(k, stops, silk.out.gain, 0.07, 0.03, t);
    noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 90, g: 0.4});
    const cable = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: CABLE_CREAK.pitch[0] + CABLE_CREAK.pitch[1], q: 9, g: 0.09});
    addLfo(k, stops, cable.flt.frequency, 1 / CABLE_CREAK.ring / 2, CABLE_CREAK.pitch[1], t);
    addLfo(k, stops, cable.out.gain, 0.05, 0.06, t);
    const S = {}, F = {};
    return {tick(now) { poisson(S, now, 7, k.rand, at => click(k, out, at, 1100 + k.rand() * 400, 0.04)); poisson(F, now, 12, k.rand, at => skitter(k, out, at)); }};
  },
  /** Flooded Cathedral: a long wet room tone, slow drips falling into water, and a far stone knock. */
  cathedral_drip(k, out, t, stops) {
    const room = noiseBand(k, stops, out, t, {color: "pink", type: "lowpass", f: 260, g: 0.55});
    addLfo(k, stops, room.out.gain, 0.025, 0.2, t);
    const S = {}, T = {};
    return {tick(now) { poisson(S, now, 1.8, k.rand, at => drip(k, out, at)); poisson(T, now, 7, k.rand, at => click(k, out, at, 300 + k.rand() * 120, 0.06)); }};
  },
  /** Crystal Geode Hall: a deep hum of the whole dome that swells and fades, a thin high shimmer, and now and then a clear bell note of the hall's pentatonic scale (the notes the crystals play when struck). */
  geode_hum(k, out, t, stops) {
    const hum = noiseBand(k, stops, out, t, {color: "brown", type: "bandpass", f: GEODE_HUM_HZ, q: 5, g: 0.9});
    addLfo(k, stops, hum.out.gain, 0.05, 0.35, t);
    addLfo(k, stops, hum.flt.frequency, 0.03, GEODE_HUM_HZ * 0.05, t);
    const shimmer = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 4200, q: 8, g: 0.04});
    addLfo(k, stops, shimmer.out.gain, 0.07, 0.03, t);
    const S = {};
    return {tick(now) { poisson(S, now, GEODE_BELL_EVERY, k.rand, at => bell(k, out, at, GEODE_BELL_HZ * GEODE_SCALE[Math.floor(k.rand() * GEODE_SCALE.length)] * (k.rand() < 0.4 ? 2 : 1))); }};
  },
  /** Root Caverns: wood groaning under load, a soft soil hush, and now and then a creak. */
  root_creak(k, out, t, stops) {
    noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 120, g: 0.5});
    const wood = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 520, q: 4, g: 0.12});
    addLfo(k, stops, wood.out.gain, 0.05, 0.1, t);
    addLfo(k, stops, wood.flt.frequency, 0.03, 160, t);
    const S = {};
    return {tick(now) { poisson(S, now, 4.5, k.rand, at => click(k, out, at, 230 + k.rand() * 170, 0.08)); }};
  },
  /** Root Caverns (the underside of a world tree): wood groaning under a great weight, sap dripping into a pool, and, every few seconds, the slow double thump of the tree's own heartbeat. */
  heartwood_pulse(k, out, t, stops) {
    noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: ROOT_HUM_HZ, g: 0.55});
    const wood = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 480, q: 5, g: 0.1});
    addLfo(k, stops, wood.out.gain, 0.04, 0.09, t);
    addLfo(k, stops, wood.flt.frequency, 0.03, 140, t);
    const C = {}, D = {}, P = {};
    return {tick(now) {
      poisson(C, now, 6, k.rand, at => click(k, out, at, 190 + k.rand() * 120, 0.08));
      poisson(D, now, SAP_DRIP_EVERY, k.rand, at => blip(k, out, at, SAP_DRIP_HZ[0] + k.rand() * SAP_DRIP_HZ[1], SAP_DRIP_HZ[0] * 0.55, 0.06, 0.14));
      poisson(P, now, PULSE_EVERY, k.rand, at => { blip(k, out, at, PULSE_HZ, PULSE_HZ * 0.7, 0.3, 0.4); blip(k, out, at + PULSE_GAP, PULSE_HZ * 0.9, PULSE_HZ * 0.65, 0.22, 0.35); });
    }};
  },
  /** Clockwork Ruins: a low machine hum and an uneven tick, as of something that still keeps time. */
  clockwork_tick(k, out, t, stops) {
    const motor = noiseBand(k, stops, out, t, {color: "brown", type: "bandpass", f: 110, q: 4, g: 0.7});
    addLfo(k, stops, motor.out.gain, 0.4, 0.15, t);
    const S = {}, T = {};
    return {tick(now) { poisson(S, now, 0.9, k.rand, at => click(k, out, at, 2300 + k.rand() * 300, 0.07)); poisson(T, now, 8, k.rand, at => click(k, out, at, 900 + k.rand() * 200, 0.1)); }};
  },
  /** Sunken Library: a soft room hush, a rustle of loose pages, and slow drips. */
  library_hush(k, out, t, stops) {
    noiseBand(k, stops, out, t, {color: "pink", type: "lowpass", f: 200, g: 0.3});
    const pages = noiseBand(k, stops, out, t, {color: "pink", type: "highpass", f: 3000, g: 0.05});
    addLfo(k, stops, pages.out.gain, 0.09, 0.04, t);
    const S = {};
    return {tick(now) { poisson(S, now, 6, k.rand, at => drip(k, out, at)); }};
  },
  /** Magma Chamber: a deep roar that swells and falls over half a minute, the slow lap of a whole lake, a high hiss of gas, and a fat low bubble bursting now and then. */
  caldera_roar(k, out, t, stops) {
    const roar = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 70, g: 1.2});
    addLfo(k, stops, roar.out.gain, 0.03, 0.5, t);
    const lap = noiseBand(k, stops, out, t, {color: "brown", type: "bandpass", f: 190, q: 0.8, g: 0.5});
    addLfo(k, stops, lap.out.gain, 0.11, 0.3, t);
    noiseBand(k, stops, out, t, {color: "white", type: "highpass", f: 5200, q: 0.5, g: 0.03});
    const S = {};
    return {tick(now) { poisson(S, now, 5, k.rand, at => click(k, out, at, 140 + k.rand() * 160, 0.12)); }};
  },
  /** Clay Beds and Lodestone Mass: almost nothing, a dead low hush. */
  hush(k, out, t, stops) {
    noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 70, g: 0.5});
    return {};
  },
  /** Glass Hollows: dry wind in the spires, a high glass note now and then (a spire ringing in the draught), and a far roll of thunder, as if the storm that made the place were still going. */
  glass_chimes(k, out, t, stops) {
    const wind = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: GLASS_WIND_HZ, q: 1.4, g: 0.2});
    addLfo(k, stops, wind.out.gain, 0.05, 0.1, t);
    noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: GLASS_RUMBLE_HZ, g: 0.45});
    const C = {}, T = {};
    return {tick(now) {
      poisson(C, now, GLASS_CHIME_EVERY, k.rand, at => {
        const f = GLASS_CHIME_HZ * GLASS_SCALE[Math.floor(k.rand() * GLASS_SCALE.length)];
        blip(k, out, at, f, f * 0.998, GLASS_CHIME_PEAK, GLASS_CHIME_RING);
        blip(k, out, at, f * GLASS_OVERTONE, f * GLASS_OVERTONE * 0.998, GLASS_CHIME_PEAK * 0.25, GLASS_CHIME_RING * 0.5);
      });
      poisson(T, now, GLASS_THUNDER_EVERY, k.rand, at => blip(k, out, at, GLASS_THUNDER_HZ[0], GLASS_THUNDER_HZ[1], GLASS_THUNDER_PEAK, GLASS_THUNDER_LONG));
    }};
  },
};
