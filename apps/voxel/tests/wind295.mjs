// Wind loudness budget (owner R287: "Again wind sounds are too fuckin loud in this game"). Renders every wind sound of the game offline in headless Chrome (the game's own
// audio code on an OfflineAudioContext, default volumes, the game's loudness meter) next to the sounds the wind has to sit under, and fails when a wind sound is louder than its budget.
// Run: NODE_PATH=<a node_modules with puppeteer> node tests/wind295.mjs [--json out.json]     Exit code 1 when a check fails. Takes about two minutes.
// Needs the system Chrome that puppeteer downloads; no human has listened to any of this: the numbers are a meter, not an ear.
import {writeFileSync} from "node:fs";
import {withAudioPage} from "./helpers/audio_page.mjs";
import {windExposure, windLevel, windShelter, smoothToward, WIND_TAU, GUST_VOLUME} from "../src/game/sound/windlevel.js";
import {gliderWindGains} from "../src/game/sfx/wire.js";
import {JUMP_SHARE} from "../src/game/sfx/body.js";
import {jumpSound} from "../src/game/sound/footsteps.js";
import {BIOME_BED_LEVEL} from "../src/game/sound/ambience.js";

/**
 * The budgets, in dB under the footsteps (the quietest thing a player listens for; measured in this run, median of five surfaces).
 * CALM: the wind of an ordinary day (calm or breezy weather, any height up to a summit). 10 dB is the usual figure for "half as loud".
 * GALE: the loudest any wind sound may get (a gale on a summit, the glider at full speed, a gust whoosh, a ride's wind in a drop, a wind bed): under
 * the footsteps by a clear margin and, because music sits about 7 dB over the footsteps, well under the music.
 */
const CALM_BELOW_STEPS_DB = 10, GALE_BELOW_STEPS_DB = 4;
/** The jump push may be at most this far over a footstep. */
const JUMP_ABOVE_STEPS_DB = 0.5;
/** One step of the wind level (every director decision, 1.2 s) may change the level by at most this many dB (a doubling is 6): gusts swell, they do not jump. */
const MAX_STEP_DB = 4, DIRECTOR_PERIOD = 1.2;
/** Weather situations: wind strength 0..1 (0.12 is calm weather, 0.9 a storm), height in blocks, sky openness 0..1, leaf cover 0..1. */
const SCENES = {
  "calm valley": {wind: 0.12, y: 45, open: 1, leaf: 0, budget: "calm"},
  "calm hill": {wind: 0.12, y: 90, open: 1, leaf: 0, budget: "calm"},
  "breezy plain": {wind: 0.3, y: 62, open: 1, leaf: 0, budget: "calm"},
  "calm summit": {wind: 0.12, y: 130, open: 1, leaf: 0, budget: "calm"},
  "storm on the plain": {wind: 0.9, y: 62, open: 1, leaf: 0, budget: "gale"},
  "storm on a summit": {wind: 1, y: 130, open: 1, leaf: 0, budget: "gale"},
  "storm under a roof": {wind: 0.9, y: 62, open: 0, leaf: 0, budget: "gale"},
  "storm in the woods": {wind: 0.9, y: 62, open: 1, leaf: 1, budget: "gale"},
};
let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const db = x => 20 * Math.log10(x);

// --- pure functions: examples and the smoothness of the level ---
check("windLevel doctests", windLevel(0) === 0.095 && windLevel(1) === 0.27 && Math.abs(windLevel(0.5) - 0.1601) < 1e-3);
check("windExposure doctests", windExposure(0.12, 40) === 0.12 && Math.abs(windExposure(0.12, 120) - 0.37) < 1e-9 && windExposure(0.9, 120) === 1);
check("windShelter doctests", windShelter(1, 0) === 1 && windShelter(0, 0) === 0.3 && Math.abs(windShelter(1, 1) - 0.6) < 1e-9);
check("smoothToward doctests", Math.abs(smoothToward(0, 1, 3, 3) - (1 - Math.exp(-1))) < 1e-9 && smoothToward(0.5, 0.5, 1, 3) === 0.5);
check("gliderWindGains doctests", gliderWindGains(0).gain === 0 && gliderWindGains(1).gain === 0.07 && gliderWindGains(1).whistle === 0.0075);
{
  let e = windExposure(0.12, 62), worst = 0;
  for (let i = 0; i < 60; i++) { const next = smoothToward(e, windExposure(0.9, 62), DIRECTOR_PERIOD, WIND_TAU); worst = Math.max(worst, db(windLevel(next) / windLevel(e))); e = next; }
  check(`calm to storm: no director step changes the wind by more than ${MAX_STEP_DB} dB`, worst <= MAX_STEP_DB, `worst step ${worst.toFixed(2)} dB`);
}
check("a roof takes at least 9 dB off the wind", db(windShelter(0, 0)) <= -9, `${db(windShelter(0, 0)).toFixed(1)} dB`);
check("jumps have no voice", JUMP_SHARE === 0);

// --- measured in the browser ---
const measured = await withAudioPage(page => page.evaluate(async ({scenes, gustMax, bedLevel, glider, jump}) => {
  const W = await import("/tests/helpers/wind_sources.mjs");
  const out = {ref: await W.referenceLevels(), scenes: {}, shots: {}, beds: {}, ride: {}, glider: {}};
  out.ambUnit = await W.ambienceWindUnit();
  for (const [name, level] of Object.entries(scenes)) out.scenes[name] = {level, ...(await W.ambienceWindAt(level))};
  out.glider.full = await W.gliderWindAt(glider.full.gain, glider.full.whistle);
  out.glider.half = await W.gliderWindAt(glider.half.gain, glider.half.whistle);
  out.shots.wind_gust = await W.oneShot("wind_gust", gustMax);
  for (const n of ["bst_gust_whoosh", "ug_ash_gust", "ug_updraft_rush", "lab_lift_wind"]) out.shots[n] = await W.oneShot(n, 1);
  out.shots.jump = await W.oneShot(jump.name, jump.volume); // the game plays a jump as the hard push of the surface step (game.js, sound/footsteps.js jumpSound)
  for (const n of W.windBeds()) out.beds[n] = await W.bedAt(n, bedLevel);
  const flat = {speed: 52, vertical: 1, lateral: 0, slopeDown: 0, curvature: 0, upY: 1, onChain: false, liftSpeed: 3.2, brake: 0};
  out.ride.flat = await W.rideAt(flat, true); out.ride.drop = await W.rideAt({...flat, slopeDown: 1}, true);
  return out;
}, {
  scenes: Object.fromEntries(Object.entries(SCENES).map(([n, s]) => [n, windLevel(windExposure(s.wind, s.y)) * windShelter(s.open, s.leaf)])),
  gustMax: GUST_VOLUME[1], bedLevel: BIOME_BED_LEVEL, glider: {full: gliderWindGains(1), half: gliderWindGains(0.5)}, jump: jumpSound("stone", {foot: 0, u: 0.5}),
}));

const S = measured.ref.steps, CALM = S - CALM_BELOW_STEPS_DB, GALE = S - GALE_BELOW_STEPS_DB;
console.log(`reference (dB, default volumes): footsteps ${S.toFixed(1)}, music ${measured.ref.music.toFixed(1)}, player voice (hurt) ${measured.ref.voice.toFixed(1)}; budgets: calm ${CALM.toFixed(1)}, gale ${GALE.toFixed(1)}`);
check("reference order: footsteps under music under the voice", S < measured.ref.music && measured.ref.music < measured.ref.voice);
const budgetOf = kind => (kind === "calm" ? CALM : GALE);
const row = (name, m, kind) => check(`${name}: ${m.loud.toFixed(1)} dB <= ${budgetOf(kind).toFixed(1)} (${kind})`, m.loud <= budgetOf(kind));
for (const [name, m] of Object.entries(measured.scenes)) row(`ambience wind, ${name} (level ${m.level.toFixed(3)})`, m, SCENES[name].budget);
row("glider wind, full speed", measured.glider.full, "gale");
row("glider wind, half speed", measured.glider.half, "gale");
for (const [name, m] of Object.entries(measured.shots).filter(([n]) => n !== "jump")) row(`event ${name}`, m, "gale");
for (const [name, m] of Object.entries(measured.beds)) row(`bed ${name} (level ${BIOME_BED_LEVEL})`, m, "gale");
row("ride wind, top speed on the flat", measured.ride.flat, "gale");
row("ride wind, top speed in a drop", measured.ride.drop, "gale");
check(`jump push (at the game's volume) <= footsteps + ${JUMP_ABOVE_STEPS_DB} dB: ${measured.shots.jump.loud.toFixed(1)}`, measured.shots.jump.loud <= S + JUMP_ABOVE_STEPS_DB);
console.log("RESULT " + JSON.stringify(measured));
const at = process.argv.indexOf("--json");
if (at > 0) writeFileSync(process.argv[at + 1], JSON.stringify(measured, null, 1));
if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("all checks passed");
