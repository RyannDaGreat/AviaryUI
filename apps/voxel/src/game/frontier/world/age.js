/**
 * The Frontier demo world: an Age whose towns, roads and people come from a Frontier economy sim (frontier/v7 by default, v3 and v6 by `?sim=`) pre-simulated to year
 * 100. Plain data shared by the generator (world workers), the Ages catalog, the runtime and the demos, so it holds no DOM or three.js code.
 *
 * Glossary: sim = the Frontier economy simulation (frontier/<iteration>/); plan = the block-space layout of the sim's towns and roads
 * (layout.js worldPlan); lot = one building plot of a town (7 x 7 blocks); pre-sim = running the sim from year 0 to DEMO.years before
 * the player can watch it (simworker.js). Every name and number here is invented and not approved by owner.
 */
/** The sim the demo shows: iteration id (frontier/index.js), seed, and how many years are simulated before the world opens. */
export const DEMO = {iteration: "v7", seed: "frontier-6", years: 100};

/** The iterations the demo can show: those whose snapshot has the demo's view fields (buildings, road segments, people). The default is DEMO.iteration (v7: the newest). */
export const SIM_CHOICES = ["v3", "v6", "v7", "v8", "v9"];

/**
 * Pure function. The base seed of the Frontier world for a sim: the sim id itself, so the one setting that picks the sim also picks the plan the terrain is drawn from
 * (the world workers read the seed, never the URL).
 * @param {string} baseSeed - the part of "age:frontier:<base>" after the id
 * @returns {string} a SIM_CHOICES id; any other base seed (the old fixed "penguin") is the default sim, as before when the base seed did not change the world
 * @example simOfSeed("v6") // "v6"
 * @example simOfSeed("penguin") // "v7"
 * @example simOfSeed("v9~real") // "v9" (a start mode's plan base: the sim is the part before the ~)
 */
export const simOfSeed = baseSeed => (SIM_CHOICES.includes(baseSeed.split("~")[0]) ? baseSeed.split("~")[0] : DEMO.iteration);

/**
 * Pure function. The start mode a seed base names ("v9~real" -> "real"; "" for the plain plan): which baked plan of the sim the world is drawn from (demosettings.js planModeOf makes the base from the URL).
 * @param {string} baseSeed - the part of "age:frontier:<base>" after the id, without a land suffix
 * @example modeOfSeed("v9~real") // "real"
 * @example modeOfSeed("v9") // ""
 */
export const modeOfSeed = baseSeed => baseSeed.split("~")[1] ?? "";

/**
 * Pure function. Whether towns the sim founds after the start are drawn (a flat pad and a growing camp, founded.js): on, unless the URL says `founded=0` (the kill switch).
 * @param {string} search - location.search
 * @example foundedOf("?demo=frontier&founded=0") // false
 * @example foundedOf("?demo=frontier") // true
 */
export const foundedOf = search => new URLSearchParams(search).get("founded") !== "0";

/**
 * Pure function. The sim iteration to run: the `sim` URL parameter when it names one of SIM_CHOICES, else the default (the one setting that picks the sim; the F8 panel sets it too).
 * Throws on a name that is not a choice (a typo must not silently run the default).
 * @param {string} search - location.search
 * @returns {string}
 * @example simIdOf("?demo=frontier&sim=v6") // "v6"
 * @example simIdOf("?demo=frontier") // "v7"
 * @example simIdOf("?demo=frontier&sim=v3") // "v3"
 */
export function simIdOf(search) {
  const id = new URLSearchParams(search).get("sim") ?? DEMO.iteration;
  if (!SIM_CHOICES.includes(id)) throw new Error(`frontier: sim "${id}" is not one of ${SIM_CHOICES.join(", ")}`);
  return id;
}

/** Where the player arrives: on the east street of Coldfield (the biggest town of the demo seed), looking west along it to the square and its signs. */
export const START = {spawn: [550.5, 41, 450.5], yaw: Math.PI / 2};

/**
 * The Age row (the shape ages/catalog.js uses). `frontier` routes the terrain to frontier/world/terrain.js. The look's clock is not
 * used: the runtime hands the sky the sim's own time of day (runtime.js timeOfDay).
 */
export const FRONTIER_AGE = {
  id: "frontier", name: "The Frontier", frontier: true, placeMusic: true /* the music follows the place (town, meadow, forest, rain...), not the one Age theme: music/rules.js */, cover: "#6a7a4a", trim: "#e0c890", music: "age", fauna: [],
  look: {time: 0.3, rate: 1, zenith: [0.36, 0.56, 0.86], horizon: [0.78, 0.84, 0.9], mix: 0.85, fog: 1, mist: 0.2, sunTilt: 0.4, light: [1, 0.97, 0.92], dayCycle: true},
  blurb: "A hundred years of a living frontier: towns that grew from camps, roads still being laid, and the people who work them.",
  pages: [
    "Every town here was simulated from its first camp: who was born, who moved, what was built and what burned.",
    "The clock at the top right speeds time up and jumps years ahead; Stories and Towns open a town's stores and jobs.",
  ],
  spawn: START.spawn, yaw: START.yaw, view: {pos: [520, 60, 500], at: [541, 42, 450], sway: 2}, notes: [], onward: "home",
};

/** The iterations whose people pay each other with no town treasury (the owner rejected the treasury economy, v9 on): the world shows no treasury for their towns. */
export const NO_TREASURY_SIMS = ["v9"];

/**
 * Pure function. A snapshot as the world shows it: for an iteration with no treasury (NO_TREASURY_SIMS) every town's `treasury` is null, so a sign, card or panel leaves the row out; any other snapshot comes back as the same object.
 * @param {{iteration: string, towns: object[]}} snap
 * @returns {object}
 * @example hideTreasury({iteration: "v9", towns: [{name: "A", treasury: 0}]}).towns[0].treasury // null
 * @example hideTreasury({iteration: "v7", towns: [{name: "A", treasury: 12}]}).towns[0].treasury // 12
 */
export const hideTreasury = snap => (NO_TREASURY_SIMS.includes(snap.iteration) ? {...snap, towns: snap.towns.map(t => ({...t, treasury: null}))} : snap);
