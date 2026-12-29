/**
 * The Frontier demo world: an Age whose towns, roads and people come from a Frontier economy sim (frontier/v3) pre-simulated to year
 * 100. Plain data shared by the generator (world workers), the Ages catalog, the runtime and the demos, so it holds no DOM or three.js code.
 *
 * Glossary: sim = the Frontier economy simulation (frontier/<iteration>/); plan = the block-space layout of the sim's towns and roads
 * (layout.js worldPlan); lot = one building plot of a town (7 x 7 blocks); pre-sim = running the sim from year 0 to DEMO.years before
 * the player can watch it (simworker.js). Every name and number here is invented and not approved by owner.
 */
/** The sim the demo shows: iteration id (frontier/index.js), seed, and how many years are simulated before the world opens. */
export const DEMO = {iteration: "v3", seed: "frontier-6", years: 100};

/** Where the player arrives: in the lane east of Coldfield's middle (the biggest town of the demo seed), looking north up it to the square and its signs. */
export const START = {spawn: [548.5, 41, 472.5], yaw: 0};

/**
 * The Age row (the shape ages/catalog.js uses). `frontier` routes the terrain to frontier/world/terrain.js. The look's clock is not
 * used: the runtime hands the sky the sim's own time of day (runtime.js timeOfDay).
 */
export const FRONTIER_AGE = {
  id: "frontier", name: "The Frontier", frontier: true, cover: "#6a7a4a", trim: "#e0c890", music: "age", fauna: [],
  look: {time: 0.3, rate: 1, zenith: [0.36, 0.56, 0.86], horizon: [0.78, 0.84, 0.9], mix: 0.85, fog: 1, mist: 0.2, sunTilt: 0.4, light: [1, 0.97, 0.92]},
  blurb: "A hundred years of a living frontier: towns that grew from camps, roads still being laid, and the people who work them.",
  pages: [
    "Every town here was simulated from its first camp: who was born, who moved, what was built and what burned.",
    "Open the Frontier panel to speed time up, jump years ahead, or look inside a town's stores and bounty board.",
  ],
  spawn: START.spawn, yaw: START.yaw, view: {pos: [520, 60, 500], at: [541, 42, 450], sway: 2}, notes: [], onward: "home",
};
