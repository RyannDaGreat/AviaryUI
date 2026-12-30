// Frontier iteration adapter: the small interface every Frontier sim iteration (v1, v2, ...) exposes, so the balance harness, the story
// detectors and the time-machine panel work with any iteration unchanged. This file outlives iterations; keep it small.
//
// iteration = {id, describe, create(seed, options) -> sim, load?(json) -> sim}
// sim.step(days)          advance whole days, deterministic
// sim.snapshot()          generic view (SNAPSHOT below), plain JSON
// sim.events(fromIndex)   generic events with index >= fromIndex (EVENT below); index = position in the full event history
// sim.eventCount()        number of events logged so far
// sim.hash()              32-bit unsigned hash of the full state
// sim.save?()             plain JSON that iteration.load turns back into an identical sim
// sim.command?(cmd)       player or debug action, e.g. {kind: "hazard", hazard: "tornado", town: 2}
//   v3 and later also take player_trade, player_pay, player_fill_bounty, player_clear_camp (see v3/player.js for arguments and returns)
//
// SNAPSHOT = {iteration, day, daysPerYear, towns: [TOWN], edges: [{id, a, b, length, progress (0..1), traffic?}],
//   people: {alive, births, deaths, starved, coins?}, money: integer total coin (constant if the iteration's money is closed),
//   jobKinds?: {job: "food" | "goods" | "service"} (goods = makers of non-food goods; the P3 kill criteria need it)}
// Optional view fields for the in-game demo (layout.js): TOWN.buildings = {houses, ruinedHouses, workplaces: {job: n}, ruinedWorkplaces,
//   venue, venueRuined, library, rings, plotCap, underway: [kind]}, edge.segments = [0|1 per road segment, from a to b], edge.water.
// sim.people?(townId) = [{id, name, job, age, away}] residents for avatars.
// TOWN = {id, name, x, z, biome, stage, pop, jobs: {job: count}, stock: {good: units}, price: {good: coin per unit},
//   treasury, plots: {cap, used}, bounties: [{kind, text, reward}], wealth?, produced?, blightUntil? (v4+: the sim day a blight on its fields ends; absent = none, never negative)}
// Counters are CUMULATIVE since day 0 (births, deaths, starved, edge traffic in goods units carried, town produced {good: units}),
// so a metric takes differences between two snapshots. Optional fields (?) may be absent; metrics then report null.
// people.coins = coin held by each living person (for the wealth Gini); town.wealth = treasury + residents' coin.
// EVENT = {day, kind, town (-1 = world), actors: [ids], cause (index of an earlier event, -1 = none), text, data?}
// Event kinds are the shared vocabulary in EVENT_KINDS; an iteration may add its own kinds but detectors only read these.

/** Shared event vocabulary (detectors in harness/stories.js read only these kinds). */
export const EVENT_KINDS = [
  "born", "died", "married", "moved", "job_change", "skill_milestone",
  "bounty_posted", "bounty_filled", "caravan_arrived", "raid", "camp_formed", "camp_cleared",
  "hazard", "building_destroyed", "building_done", "road_segment", "road_done",
  "performance", "hired", "book_written", "book_read_gain", "festival", "trip_start", "trip_end",
  "town_founded", "town_abandoned", "stage_change", "upgrade", "wall_done", "shortage",
  "paid", "subscribed", "iou", "iou_repaid", "iou_default", // v9: coin between two named people; a household's first pledge to a common thing; credit
];

const SIM_METHODS = ["step", "snapshot", "events", "eventCount", "hash"];
const TOWN_FIELDS = ["id", "name", "x", "z", "biome", "stage", "pop", "jobs", "stock", "price", "treasury", "plots", "bounties"];

/**
 * Query. Checks that an iteration and one sim made from it follow the adapter; throws an Error naming the first missing piece.
 *
 * @param {object} iteration - {id, describe, create}
 * @param {string} [seed] - seed for the probe sim
 * @returns {object} the probe sim (so a caller can keep using it)
 *
 * @example validateIteration(iterations.v1)  // -> sim, or throws "frontier adapter: sim.hash missing"
 */
export function validateIteration(iteration, seed = "adapter-probe") {
  const fail = what => { throw new Error("frontier adapter: " + what); };
  if (!iteration || typeof iteration.id !== "string") fail("iteration.id missing");
  if (typeof iteration.create !== "function") fail("iteration.create missing");
  const sim = iteration.create(seed, {});
  for (const m of SIM_METHODS) if (typeof sim[m] !== "function") fail("sim." + m + " missing");
  const snap = sim.snapshot();
  for (const f of ["iteration", "day", "daysPerYear", "towns", "edges", "people", "money"]) if (!(f in snap)) fail("snapshot." + f + " missing");
  if (!snap.towns.length) fail("snapshot has no towns");
  for (const f of TOWN_FIELDS) if (!(f in snap.towns[0])) fail("snapshot.towns[0]." + f + " missing");
  sim.step(1);
  for (const e of sim.events(0)) {
    for (const f of ["day", "kind", "town", "actors", "cause", "text"]) if (!(f in e)) fail("event." + f + " missing (kind " + e.kind + ")");
  }
  return sim;
}

/**
 * Pure function. The demo's view of one person record (an entry of sim.people(town) or the return of sim.person(id)), the same call for every iteration:
 * iterations with identities (v8: the record has mind.identity) get the fields the click card and the stories read lifted out of `mind`; every other iteration's record comes back
 * unchanged (the same object), so v3 to v7 are not affected. Lifted fields (present only when the sim is v8, so a UI hides what is absent):
 *   identity {sex, gender, orientation, values, calling, likes, line, town, homeTown, loved: [{id, name, ...}], defining: [{kind, event, day, text}]}
 *   traits {bold, greed, social, ...6 in v8} | projects [{kind, subject, step, since, text, event}] | beliefs {known: [{job, pay, confidence, src}], unknown: [job]}
 *   goal = projects[0] or null | reason {text, event, kind, day} or null (why they did what they last did) | activity (below)
 *   mind.payHere = the pay they believe their own job gives (null when they hold no belief about it)
 * activity = the sim's `n.activity` {kind, with: [person ids], place, reason, numbers} for the current block of the day, or null (never invented: null until the sim records one).
 *
 * @param {object} person - a sim person record  @param {object|null} [npc] - the sim's own record of that person (sim.world.npcs[id]); only its `activity` is read
 * @returns {object}
 *
 * @example personView({name: "Mara", job: "baker"})  // same object back (no mind)
 * @example personView({name: "Mara", job: "baker", mind: {identity: {calling: "baker"}, traits: {bold: 0.5}, projects: [{kind: "build"}], lastReason: null, beliefs: {known: [{job: "baker", pay: 7.2}]}}}, {activity: {kind: "work", place: "bakery"}}).goal
 *   // {kind: "build"}
 */
export function personView(person, npc = null) {
  const m = person.mind;
  if (!m?.identity) return person;
  const own = m.beliefs?.known.find(b => b.job === person.job);
  return {...person, mind: {...m, payHere: own ? own.pay : null}, identity: m.identity, traits: m.traits, projects: m.projects, beliefs: m.beliefs, goal: m.projects[0] ?? null, reason: m.lastReason, activity: npc?.activity ?? null};
}
