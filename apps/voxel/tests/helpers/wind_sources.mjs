/**
 * Every wind sound of the game, measured in-page (tests/helpers/offline_audio.mjs) on the game's meter, at default volumes (master .8, sfx 1,
 * music .6, ambience .7): the loudest 100 ms above 150 Hz, in dB of full scale at the output. Also the sounds the wind has to sit under
 * (footsteps, the player's voice, music), measured the same way.
 */
import {render, measure, SETTLE} from "./offline_audio.mjs";
import {BEDS, createBed} from "../../src/game/sound/ambience.js";
import {makeWind} from "../../src/game/sfx/wire.js";
import {createRideVoice} from "../../src/game/rails/ridesound.js";

/** Loudness of a layer or sound after a render, as {loud, peak}. */
const run = async (o, from = SETTLE) => measure(await render(o), from);

/** Seconds a wind loop is rendered before it is read (its fade-in is over, its slow gusts have swung a few times). */
const LOOP_SECONDS = 16;
/** Seconds between plays of a one-shot in a measurement, and how many plays: the loudest of them counts. */
const SHOT_GAP = 1.5, SHOT_PLAYS = 8;
/** Footstep surfaces measured as the reference (all recorded; they sit within about 3 dB of each other). */
const STEP_SURFACES = ["grass", "stone", "sand", "wood", "snow"];
/** Music moods measured as the reference. */
const MUSIC_MOODS = ["meadow", "forest", "desert", "night", "sky"];
/** Ride state of the rider's car: top speed on the flat, and the same on a steep drop (rails/ridesound_map.js `rideLayers`). */
const RIDE_FLAT = {speed: 52, vertical: 1, lateral: 0, slopeDown: 0, curvature: 0, upY: 1, onChain: false, liftSpeed: 3.2, brake: 0};
const RIDE_DROP = {...RIDE_FLAT, slopeDown: 1};

/** Command, async. The sounds the wind must sit under: {steps: median dB of the footstep surfaces, voiceJump, music: median of the moods, ...}. */
export async function referenceLevels() {
  const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];
  const steps = [], music = [];
  for (const s of STEP_SURFACES) steps.push((await run({seconds: 4, groups: ["body"], script: (a, t) => { if (t === 0) for (let i = 0; i < SHOT_PLAYS; i++) a.play(`step_${s}`, {delay: 0.4 * i}); }}, 0)).loud);
  for (const mood of MUSIC_MOODS) music.push((await run({seconds: 30, script: (a, t) => { if (t === 0) a.setMusic({mood, intensity: 0.5}); }}, 10)).loud);
  const voice = (await run({seconds: 2, groups: ["body"], script: (a, t) => { if (t === 0) a.play("hurt"); }}, 0)).loud;
  return {steps: median(steps), music: median(music), voice};
}

/** Command, async. The ambience wind layer alone at unit level (the game scales it by `level`): amplitude is linear, so dB = unit + 20 log10(level). */
export const ambienceWindUnit = () => run({seconds: LOOP_SECONDS, script: (a, t) => { if (t === 0) a.setAmbience({wind: 1}); }});

/** Command, async. The ambience wind layer at a given level (0..1), through the whole ambience chain. */
export const ambienceWindAt = level => run({seconds: LOOP_SECONDS, script: (a, t) => { if (t === 0) a.setAmbience({wind: level}); }});

/** Command, async. The glider wind loop at a share of full speed (`gain` is what `glideWind` sets: its level at that speed). */
export const gliderWindAt = (gain, whistle) => run({seconds: LOOP_SECONDS, script: (a, t) => {
  if (t > 0) return;
  const w = makeWind(a.internals), now = a.internals.now();
  w.gain.gain.setValueAtTime(gain, now); w.whistle.gain.setValueAtTime(whistle, now);
}});

/** Command, async. A one-shot effect played SHOT_PLAYS times: the loudest play counts (an event, not a bed). */
export const oneShot = (name, volume = 1, seconds = 4) => run({seconds: SHOT_PLAYS * SHOT_GAP + seconds, groups: ["body"], script: (a, t) => {
  if (t === 0) for (let i = 0; i < SHOT_PLAYS; i++) a.play(name, {delay: i * SHOT_GAP, volume});
}}, 0);

/** Command, async. A bed (sound/ambience.js, ugbeds) at a level on the ambience bus, as the soundscape runs it. */
export const bedAt = (name, level) => run({seconds: LOOP_SECONDS, script: (a, t) => {
  if (t > 0) return;
  const I = a.internals, bed = createBed(I.ctx, I.kit, I.bus.amb, name, I.now());
  bed.set(level, I.now());
}});

/**
 * Command, async. The coaster voice as the rider hears it, in a ride state: the whole voice, or only its wind layer (`windOnly`: the other
 * layers are held at zero and the rail clack and chain impulses are cut off the output).
 */
export const rideAt = (state, windOnly = false) => run({seconds: 8, script: (a, t) => {
  if (t === 0) {
    a.ride = createRideVoice(a.internals, "steel");
    if (windOnly) for (const k of ["clack", "clackClick", "chain", "chainThunk"]) a.ride.graph[k].env.disconnect();
  }
  a.ride.update(1 / 30, state, {inside: true});
  if (!windOnly) return;
  const at = a.internals.now() + 1e-4; // after the update's own targets at "now", so zero wins
  for (const [k, layer] of Object.entries(a.ride.graph)) if (k !== "wind" && layer.level) layer.level.gain.setValueAtTime(0, at);
}}, 3);

/** Query. Names of the beds (BEDS table, underground ones included) whose builder makes wind: their source says so. */
export const windBeds = () => Object.keys(BEDS).filter(n => /wind|gust|howl|draught|updraft/i.test(BEDS[n].toString()) && !/^(campfire|waterfall|windmill|wheel|machine)$/.test(n));
