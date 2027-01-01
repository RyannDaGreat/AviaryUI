// Frontier layout: turns a generic SNAPSHOT (adapter.js, with the optional view fields) into a block-space plan the demo world paints:
// town squares, lots by kind, the outer wall, and road polylines with built / unbuilt stretches. Pure and iteration-independent; the
// voxel painter (frontier/paint.js) only reads this plan, never sim rules. Every number here is invented and not approved by owner.

import {hideTreasury} from "./age.js";
import {gatesOf} from "./walls.js";
import {ADULT_AGE, BABY_AGE} from "./homes.js";
import {streetsOf, layoutParcels, buildingIn, laneCells, BANDS} from "./streets.js";
import {assignLots, lotIds, finishedKind} from "./lotledger.js";
import {foreignBlocked, claim, claimKept, releaseBand, ringRects, rectKeys, foreignStamp} from "./claims.js";
import {GRAVE_GAP, GRAVEYARD, graveStarts, graveWhyNot, streetGapOf, chooseGrave} from "./graveground.js";

/** Block units per sim unit: sim towns are 400-1400 apart, which is too far to see one town from the next; 0.4 brings them to 160-560. */
export const MAP_SCALE = 0.4;
/**
 * Building sizes in blocks, {w: along the street, d: inward from it}: what the household or the trade needs decides the lot (every size is invented, not approved by owner). A poor household
 * builds small (7 by 7: one hall, one bedroom), an average one 9 by 9, a rich one a long house 11 wide and a large rich household 13 wide (never deeper than 9: a roof more than 9 cells across cannot be held up while it is half built, sanity.js); a smithy and a sawyer are wide and shallow (the forge
 * and the saw bench are open to the street), a bakery is square (oven at the back), a tavern is the biggest timber building, the hall the biggest of all, the library tall and 11 wide. Fields,
 * pits, ruins, buildings under way and free plots keep the 7 by 7 they always had.
 */
export const HOUSE_SIZES = {poor: {w: 7, d: 7}, poorFamily: {w: 9, d: 9}, average: {w: 9, d: 9}, rich: {w: 11, d: 9}, richLarge: {w: 13, d: 9}};
export const VENUE_SIZES = {tavern: {w: 13, d: 11}, hall: {w: 15, d: 13}};
export const LIBRARY_SIZE = {w: 9, d: 13}; // narrow on the street, deep behind: with its tall walls (buildings.js LIBRARY_H) it is the one tall narrow building of a street (invented, not approved by owner)
export const WORKSHOP_SIZES = {smith: {w: 10, d: 7}, sawyer: {w: 10, d: 7}, baker: {w: 9, d: 9}, pieman: {w: 9, d: 9}};
export const OTHER_SHOP_SIZE = {w: 9, d: 7}, SMALL_LOT = {w: 7, d: 7};
/**
 * Pure function. The ground of a parcel behind its building, on the side away from the street (the spoil heap's ground, PIT_HEAP): the parcel's full width, from the building's back wall to the parcel's far edge.
 *
 * @param {number[]} parcel - [x0, z0, x1, z1] @param {number[]} building - [x0, z0, x1, z1] inside it @param {string} face - side of the building the street lies on ("n", "s", "e", "w")
 * @returns {number[]} [x0, z0, x1, z1]
 * @example behindOf([0, 0, 16, 23], [5, 0, 11, 6], "n") // [0, 7, 16, 23]
 * @example behindOf([0, 0, 16, 23], [5, 17, 11, 23], "s") // [0, 0, 16, 16]
 * @example behindOf([0, 0, 23, 16], [0, 5, 6, 11], "w") // [7, 0, 23, 16]
 */
export const behindOf = ([px0, pz0, px1, pz1], [bx0, bz0, bx1, bz1], face) => ({n: [px0, bz1 + 1, px1, pz1], s: [px0, pz0, px1, bz0 - 1], w: [bx1 + 1, pz0, px1, pz1], e: [px0, pz0, bx0 - 1, pz1]}[face]);

/**
 * Pure function. Whether a block cell is free ground for a heap to spill onto: on no lot (the lot's one-block margin counts) and on no street lane. Water and trees are the caller's to judge.
 *
 * @param {{lots: object[], lanes: object[]}} town - plan town @param {number} x @param {number} z
 * @returns {boolean}
 * @example groundFree({lots: [{x0: 0, z0: 0, x1: 6, z1: 6}], lanes: []}, 7, 3) // false (the margin)
 * @example groundFree({lots: [{x0: 0, z0: 0, x1: 6, z1: 6}], lanes: []}, 9, 3) // true
 */
export const groundFree = (town, x, z) => !town.lots.some(l => x >= l.x0 - 1 && x <= l.x1 + 1 && z >= l.z0 - 1 && z <= l.z1 + 1) && !town.lanes.some(ln => laneCells(ln, ln.from, ln.to).some(([lx, lz]) => lx === x && lz === z));

/** Ground kept free behind a miner's pit lot for the spoil heap (acts13: a stepped pyramid of rubble, one block per rubble the crate cannot hold, centred on the lot). 17 by 17 is ring R = 8: 1,785 blocks, 15 days of one miner (120 blocks a day).
 * acts13 asked for 33 by 33 (R = 16, 55 days); the heap spills over free columns beyond this ground (groundFree), so it only grows taller, never capped. Invented, not approved by owner. */
export const PIT_HEAP = {w: 17, d: 17};
/** Ground every house keeps behind it for its household's own yard (a bench, a kiln, a hand-dug pit: need2, homekiln.js): the parcel is at least `w` wide and `d` deeper than the house, and the lot carries it as `lot.yard` [x0, z0, x1, z1]
 * (the parcel's full width from the house's back wall to the parcel's far edge). Asked by main and need2: "about 9 cells along the wall by 3 deep". Invented, not approved by owner. `as` names the lot field. */
export const HOME_YARD = {d: 3, as: "yard"};
/** Pit jobs: their lot keeps the PIT_HEAP ground behind it (a miner's spoil heap, a quarrier's cobble heap: minecrew.js HEAP_MODELS has both; acts15 asked for the same ground for the quarrier). */
export const HEAP_JOBS = new Set(["miner", "quarrier"]);
/** A rich household of this many people or more gets the 13-wide lot. */
export const WING_HOUSEHOLD = 5;
/** A poor household of this many people or more gets a house as big as an average one: a hall with three rows and room across holds a table with a seat for each of them (a 7 by 9 cottage left 11 houses short of seats and shoved Ashglade's fields inside its houses) (meals/hall.js; invented, not approved by owner). */
export const POOR_FAMILY = 3;

/**
 * Pure function. The building size (blocks) a lot of this kind has (see HOUSE_SIZES).
 *
 * @param {string} kind - lot kind ("house", "venue:tavern", "library", "workplace:smith", "ruin:house", "plot", "underway:baker:40") @param {{people: object[], tier: number}} [home] - the household of a house
 * @returns {{w: number, d: number}}
 * @example lotSizeOf("workplace:smith") // {w: 11, d: 7}
 * @example lotSizeOf("house", {people: [{}, {}], tier: 0}) // {w: 7, d: 7, reserve: HOME_YARD}
 * @example lotSizeOf("house", {people: [{}, {}, {}, {}, {}], tier: 2}) // {w: 13, d: 9, reserve: HOME_YARD}
 */
export function lotSizeOf(kind, home) {
  const [what, job] = kind.split(":");
  if (what === "house") return {...(!home || home.tier === 1 ? HOUSE_SIZES.average : home.tier === 0 ? (home.people.length >= POOR_FAMILY ? HOUSE_SIZES.poorFamily : HOUSE_SIZES.poor) : home.people.length >= WING_HOUSEHOLD ? HOUSE_SIZES.richLarge : HOUSE_SIZES.rich), reserve: HOME_YARD};
  if (what === "venue") return VENUE_SIZES[job];
  if (what === "library") return LIBRARY_SIZE;
  if (what === "workplace" && HEAP_JOBS.has(job)) return {...SMALL_LOT, reserve: PIT_HEAP, slope: true}; // slope: a pit is dug into a hillside, its lot is not judged for steepness (paint.js levelLots cuts and fills the ground under it)
  if (what === "workplace") return WORKSHOP_SIZES[job] ?? (SPACE_JOBS.has(job) ? SMALL_LOT : OTHER_SHOP_SIZE);
  return SMALL_LOT;
}
/** The market square: its offsets from the town centre (west, north, east, south), fixed because the stalls, piles and benches of paint.js squareSpots stand at fixed offsets from the centre. */
const SQUARE_OFFSETS = [-9, -9, 6, 6];
/** Lots (grid cells) the market square takes in the middle of every town. */
const SQUARE_CELLS = 4;
/** Smallest reach (blocks): the market square and the start of the streets always lie inside the flat pad. */
const MIN_REACH = 16;
/** The wall band may be pushed out at most this far past its first place to find ground no other town claims (further out, a wall is no longer the town's wall: a push of 169 and 205 blocks was found for two crowded towns). Invented, not approved by owner. */
const WALL_PUSH = 12;

/**
 * Query. The wall half-size of a town: from `least` up (to least + WALL_PUSH), the size whose wall band (claims.js ringRects, padded one cell) lies on the fewest cells that lots or graveyards of other
 * towns claim (a wall across another town's lots paints stone over their doors and crates); the smallest size on a tie, so 0 cells means the first clear size. Two towns close together cannot both
 * be clear (a wall round one either crosses the other's lots or encloses them all), so the best size can still cross some cells.
 *
 * @param {number} cx @param {number} cz @param {number} least - the smallest half-size (outermost lot + WALL_GAP) @param {Map<number, number>} claims - cell key -> owner (town id; below zero: a wall band)
 * @returns {number}
 * @example wallHalfOf(0, 0, 30, new Map()) // 30
 */
function wallHalfOf(cx, cz, least, claims) {
  const crossed = W => ringRects(cx, cz, W).reduce((n, [x0, z0, x1, z1]) => n + rectKeys([x0 - 1, z0 - 1, x1 + 1, z1 + 1]).filter(k => claims.get(k) >= 0).length, 0);
  let best = least, fewest = crossed(least);
  for (let W = least + 1; W <= least + WALL_PUSH && fewest > 0; W++) { const n = crossed(W); if (n < fewest) { best = W; fewest = n; } }
  return best;
}

/** Blocks between the outermost lot and the town wall. */
const WALL_GAP = 6; // room between the outermost lot and the wall for the wall towers and stairs
/** Project kinds the sim builds without a plot (a wall ring goes round the town, a hall replaces the tavern in place): no lot of their own. */
const PLOTLESS = new Set(["ring", "hall", "clearing"]);

/**
 * Pure function. Grid cells (cx, cz) around a town's centre, nearest first (ties by angle), as many as asked.
 *
 * @param {number} count
 * @returns {Array<[number, number]>}
 * @example spiralCells(5) // [[-1,-1],[0,-1],[0,0],[-1,0],[-2,-1]] (the first 4 form the square around the centre)
 */
export function spiralCells(count) {
  const cells = [];
  const R = Math.ceil(Math.sqrt(count)) + 2;
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) cells.push([x, z]);
  // centre of cell (x, z) is (x + 0.5, z + 0.5): the four cells around the origin come first
  const key = ([x, z]) => Math.hypot(x + 0.5, z + 0.5);
  const ang = ([x, z]) => Math.atan2(z + 0.5, x + 0.5);
  cells.sort((a, b) => key(a) - key(b) || ang(a) - ang(b));
  return cells.slice(0, count);
}

/**
 * Pure function. How far along each building under way is (the sim's stage 0..3 of its project), in the order of `b.underway`, or null when the sim does not say (then every building
 * under way is drawn at the same early stage). Projects are matched to the entries by name, each used once; repairs and roads are projects but not buildings under way.
 *
 * @param {{underway: string[], progress?: Array<{kind: string, name: string, stage: number}>}} b - TOWN.buildings
 * @returns {number[]|null}
 * @example stagesOf({underway: ["baker", "granary"], progress: [{kind: "repair", name: "repair venue", stage: 2}, {kind: "works", name: "granary", stage: 3}, {kind: "workplace", name: "baker", stage: 1}]}) // [1, 3]
 * @example stagesOf({underway: ["baker"]}) // null
 */
export function stagesOf(b) {
  if (!b.progress) return null;
  const left = b.progress.filter(p => p.kind !== "repair" && p.kind !== "road");
  return b.underway.map(k => { const i = left.findIndex(p => p.name === k); return i < 0 ? 0 : left.splice(i, 1)[0].stage; });
}

/**
 * Pure function. Share of its labor done (whole percent, 0 to 99) of each building under way, in the order of `b.underway`; 0 when nobody has begun it or the sim does not say.
 * A project that has any work done shows at least 1. Matched to the entries by name like stagesOf.
 *
 * @param {{underway: string[], progress?: Array<{kind: string, name: string, daysDone: number, daysTotal: number}>}} b - TOWN.buildings
 * @returns {number[]}
 * @example percentsOf({underway: ["house", "baker"], progress: [{kind: "house", name: "house", daysDone: 3, daysTotal: 8}, {kind: "workplace", name: "baker", daysDone: 0, daysTotal: 8}]}) // [37, 0]
 * @example percentsOf({underway: ["house"]}) // [0]
 */
export function percentsOf(b) {
  return projectsOf(b).map(p => (p && p.daysDone > 0 ? Math.min(99, Math.max(1, Math.floor(100 * p.daysDone / p.daysTotal))) : 0));
}

/**
 * Pure function. The sim's project record (buildings.progress entry: daysDone, daysTotal, stalled ...) of each building under way, in the order of `b.underway`; null where the sim has no
 * record of it. Matched to the entries by name, each record used once, like stagesOf and percentsOf.
 *
 * @param {{underway: string[], progress?: Array<{kind: string, name: string}>}} b - TOWN.buildings
 * @returns {Array<object|null>}
 * @example projectsOf({underway: ["house", "baker"], progress: [{kind: "workplace", name: "baker", daysDone: 1, daysTotal: 8}]}) // [null, {kind: "workplace", name: "baker", daysDone: 1, daysTotal: 8}]
 */
export function projectsOf(b) {
  const left = (b.progress ?? []).filter(p => p.kind !== "repair" && p.kind !== "road");
  return b.underway.map(k => { const i = left.findIndex(p => p.name === k); return i < 0 ? null : left.splice(i, 1)[0]; });
}

/**
 * Pure function. The sim's project records of the lots under way of a town, in the order of the plan's underway lots (the ring, the hall and a clearing take no lot), and the ring's record.
 * @param {{underway: string[], progress?: Array<{kind: string, name: string}>}} b - TOWN.buildings
 * @returns {{lots: Array<object|null>, ring: object|null}}
 * @example underwayProjects({underway: ["ring", "house"], progress: [{kind: "ring", name: "ring", daysDone: 2, daysTotal: 9}]}).lots // [null]
 * @example underwayProjects({underway: ["ring", "house"], progress: [{kind: "ring", name: "ring", daysDone: 2, daysTotal: 9}]}).ring.daysDone // 2
 */
export function underwayProjects(b) {
  const all = projectsOf(b);
  return {lots: all.filter((_, i) => !PLOTLESS.has(b.underway[i])), ring: all[b.underway.indexOf("ring")] ?? null};
}

/** Trades that need land, water or room and make dirt or noise: they stand outside the houses, at the edge of the town (a field, a pond, a timber yard, a pit, a guard tower). */
export const SPACE_JOBS = new Set(["farmer", "fisher", "woodcutter", "sawyer", "quarrier", "miner", "guard"]);

/**
 * Pure function. The order in which lots take parcels from the market square outward (the parcel layout is filled in this order, so it decides who stands nearest the core):
 * venue and library first, then houses and ordinary workshops side by side (each in the sim's order, oldest first, mixed in proportion), then buildings under way, then
 * the trades that need room (fields, ponds, pits, yards), and last the free plots. A burned building stays in its own group, so a fire moves nobody.
 *
 * @param {string[]} kinds - lotKinds result @returns {number[]} for each lot, its rank in the filling order (0 = first parcel)
 * @example placementRank(["workplace:farmer", "house", "venue:tavern", "plot", "house"]) // [3, 1, 0, 4, 2]
 */
export function placementRank(kinds) {
  const spaced = k => SPACE_JOBS.has(k.split(":")[1]) && (k.startsWith("workplace") || k.startsWith("ruin"));
  const group = k => (k.startsWith("venue") || k === "library" || (k.startsWith("ruin") && k.endsWith("hall")) ? 0 : k === "plot" ? 4 : k.startsWith("underway") ? 2 : spaced(k) ? 3 : 1);
  const lists = [[], [], [], [], []], mixed = {house: [], work: []};
  kinds.forEach((k, i) => { const g = group(k); if (g === 1) mixed[k === "house" || k === "ruin:house" ? "house" : "work"].push(i); else lists[g].push(i); });
  const total = mixed.house.length + mixed.work.length, keyed = [...mixed.house.map((i, n) => [(n + 0.5) / mixed.house.length, 0, i]), ...mixed.work.map((i, n) => [(n + 0.5) / mixed.work.length, 1, i])];
  lists[1] = keyed.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(e => e[2]);
  const order = lists.flat(), rank = Array(kinds.length);
  order.forEach((i, r) => { rank[i] = r; });
  return rank;
}

/** Jobs added to WORK_LOT_JOBS by the town6 audit: v9 year 100 holds workers of each of these in towns whose sim keeps no workplace for them (schedule.js hasWork: a worker with no lot of his job has no work place at all).
 * Not in the list, by design: trader (bounty board), builder (the building site, buildround.js), musician (the venue): their place is not a lot. Each lot holds 4 places or more (fields: furrows; stations: 5; fishers: shore spots; a guard: the tower post). Not approved by owner. */
const WORKSHOP_LOT_JOBS = ["farmer", "fisher", "sawyer", "quarrier", "smith", "papermaker", "pyrotechnist", "scribe", "guard", "fletcher", "bowyer", "pieman"]; // fletcher, bowyer, pieman: the v9 hunt switch (huntjob1); not hunter and gatherer: they work in the woods and the fields, no building
/** Jobs that work in a yard or pit head of the town (owner rule R505, everything has a place) whether or not the sim keeps a workplace building for them: a town lays out lots for the workers of these. */
export const WORK_LOT_JOBS = ["woodcutter", "miner", "baker", ...WORKSHOP_LOT_JOBS]; // baker: the player makes bread at the baker lot's kiln (market11)
/** Workers that share one work lot of WORK_LOT_JOBS: a lot holds a work place for each (a log pile or a rock face along its back wall, paint.js stationsOf), and the sim also counts 4 workers to a workplace (v9 WORKPLACE_SLOTS). Invented, not approved by owner. */
export const WORKERS_PER_LOT = 4;

/**
 * Pure function. The workplace counts of a town with a lot added for the workers of WORK_LOT_JOBS that the sim keeps no workplace for: a job has as many lots as the larger of its workplaces and
 * its workers over WORKERS_PER_LOT (rounded up). Other jobs and towns without these workers keep what the sim says.
 *
 * @param {Object<string, number>} workplaces - TOWN.buildings.workplaces @param {Object<string, number>} jobs - TOWN.jobs (workers by job)
 * @returns {Object<string, number>}
 * @example withWorkLots({trader: 1, woodcutter: 1}, {woodcutter: 9, miner: 2, trader: 5, smith: 5}) // {trader: 1, woodcutter: 3, miner: 1, smith: 2}
 * @example withWorkLots({woodcutter: 4}, {woodcutter: 3}) // {woodcutter: 4}
 * @example withWorkLots({smith: 1}, {}) // {smith: 1}
 */
export function withWorkLots(workplaces, jobs) {
  const out = {...workplaces};
  for (const job of WORK_LOT_JOBS) { const need = Math.ceil((jobs[job] ?? 0) / WORKERS_PER_LOT); if (need > (out[job] ?? 0)) out[job] = need; }
  return out;
}

/**
 * Pure function. Lot kinds of a town in order from the square outward: venue and library first, then each trade's workshops, then houses,
 * buildings under way, and staked empty plots up to the town's plot capacity. A ruin stays in the group of the building it was (a burned
 * smithy is the last smith lot, a burned house the last house lot), so a fire changes the kind of exactly one lot and nobody else's building
 * moves to another plot.
 *
 * @param {object} b - TOWN.buildings @param {Object<string, number>} [jobs] - TOWN.jobs (workers by job): lots for the workers of WORK_LOT_JOBS (withWorkLots)
 * @returns {string[]} kinds such as "venue:hall", "library", "workplace:smith", "ruin:smith", "house", "ruin:house", "underway:house:37" (a house with 37 percent of its labor done; "underway:<name>:0" is a staked site), "plot"
 * @example lotKinds({houses: 2, ruinedHouses: 0, workplaces: {smith: 1}, ruinedWorkplaces: {}, venue: "tavern", venueRuined: false, library: false, rings: 0, plotCap: 6, underway: []})
 *   // ["venue:tavern", "workplace:smith", "house", "house", "plot", "plot"]
 * @example lotKinds({houses: 1, ruinedHouses: 1, workplaces: {smith: 1}, ruinedWorkplaces: {smith: 1}, venue: null, venueRuined: false, library: false, rings: 0, plotCap: 0, underway: []})
 *   // ["workplace:smith", "ruin:smith", "house", "ruin:house"]
 */
export function lotKinds(b, jobs = {}) {
  const out = [], repeat = (n, kind) => { for (let i = 0; i < n; i++) out.push(kind); };
  if (b.venue) out.push((b.venueRuined ? "ruin:" : "venue:") + b.venue);
  if (b.library) out.push("library", "library"); // a library takes two plots in the sim
  const workplaces = withWorkLots(b.workplaces, jobs);
  for (const job of [...new Set([...Object.keys(workplaces), ...Object.keys(b.ruinedWorkplaces)])].sort()) { repeat(workplaces[job] ?? 0, "workplace:" + job); repeat(b.ruinedWorkplaces[job] ?? 0, "ruin:" + job); }
  repeat(b.houses, "house"); repeat(b.ruinedHouses, "ruin:house");
  const percents = percentsOf(b);
  b.underway.forEach((k, i) => { if (!PLOTLESS.has(k)) out.push("underway:" + k + ":" + percents[i]); });
  while (out.length < b.plotCap) out.push("plot");
  return out;
}

/** Knuth's multiplicative hash constant (2^32 / golden ratio): spreads neighbouring building ids over the tiers. */
const ID_HASH = 2654435761;
/** Of every TIER_SPREAD buildings by id hash, the first is poor (tier 0) and the last rich (tier 2): 1/4 poor, 1/2 average, 1/4 rich. Not approved by the owner. */
const TIER_SPREAD = 4;

/**
 * Pure function. The tier of a house building (0 poor, 1 average, 2 rich): a fact of the BUILDING, never of the household's coin, so it cannot swap between two houses
 * (a coin rank did, and builders redrew both houses every few sim hours). Reads the building record's booked `tier` when the sim gives one; STAND-IN until it does
 * (asked of kernel14): a hash of the building's id, which never moves.
 *
 * @param {{id: number, tier?: number}} building - a snapshot buildings.list house
 * @returns {number} 0, 1 or 2
 * @example houseTierOf({id: 5, tier: 2}) // 2 (the sim's booked tier)
 * @example houseTierOf({id: 5}) === houseTierOf({id: 5}) // true: same building, same tier, whatever its household earns
 */
export const houseTierOf = building => {
  if (building.tier !== undefined) return building.tier;
  const slot = Math.imul(building.id + 1, ID_HASH) >>> 30; // top 2 bits: 0..3
  return slot === 0 ? 0 : slot === TIER_SPREAD - 1 ? 2 : 1;
};
/** A house without household data (v3 and v6 give none): a household of this many people for each size 1..5, as [age, partnerIndex|null] rows (a couple with children of growing age). PLACEHOLDER until the sim gives households. */
const SYNTHETIC_HOUSEHOLDS = [[[30, null]], [[30, 1], [28, 0]], [[30, 1], [28, 0], [8, null]], [[30, 1], [28, 0], [8, null], [5, null]], [[30, 1], [28, 0], [10, null], [7, null], [2, null]]];

/**
 * Pure function. The household of each live house of a town, in house order (the order of `lotKinds`' "house" lots, which is the sim's house order: `buildings.list` houses oldest first):
 * who lives there (id, age, the sim's bed slot, partner) and the tier of the house (0 poor, 1 average, 2 rich; houseTierOf: a fact of the building, not of coin). With the sim's
 * `households` (v7 and later) this is what the sim says; without it the town's people are spread over its houses by rank (the same spread as schedule.js rankSlot) in a made-up
 * family of that size.
 *
 * @param {object} t - snapshot TOWN with buildings (and `residents` when the sim has them: v7 and later)
 * @returns {Array<{people: Array<{id: number, age: number, slot: number, partner: number|null}>, tier: number}>}
 * @example homesOf({pop: 3, buildings: {houses: 2, list: []}})[0].people.map(p => p.age) // [30, 28] (rank 0 and 2 of 3 people share house 0)
 * @example homesOf({pop: 0, buildings: {houses: 1, list: []}})[0].people.length // 0
 */
export function homesOf(t) {
  const houses = t.buildings.houses;
  if (!t.residents) {
    return Array.from({length: houses}, (_, i) => {
      const size = Math.min(SYNTHETIC_HOUSEHOLDS.length, Math.ceil(Math.max(0, t.pop - i) / Math.max(1, houses)));
      return {people: size ? SYNTHETIC_HOUSEHOLDS[size - 1].map(([age, partner], slot) => ({id: -1 - i * 8 - slot, age, slot, partner: partner === null ? null : -1 - i * 8 - partner})) : [], tier: 1};
    });
  }
  const buildings = (t.buildings.list ?? []).filter(b => b.kind === "house"), ids = buildings.map(b => b.id), out = ids.map(() => ({people: []}));
  for (const r of t.residents) {
    const at = ids.indexOf(r.house);
    if (at < 0 || r.bed === null) continue;
    out[at].people.push({id: r.id, age: r.age, slot: r.bed, partner: r.partner});
  }
  return Array.from({length: houses}, (_, i) => (out[i] ? {people: out[i].people, tier: houseTierOf(buildings[i])} : {people: [], tier: 1}));
}

/**
 * Pure function. What of a household changes how its house is drawn: for each person their bed slot, whether an adult (a), a baby (b) or a child (c), and whether they have a partner in the house; and the tier.
 * @param {{people: Array<{slot: number, age: number, partner: number|null}>, tier: number}} home
 * @returns {string}
 * @example homeSig({people: [{slot: 0, age: 30, partner: 2}, {slot: 2, age: 1, partner: null}], tier: 1}) // "0ap,2b|1"
 */
export const homeSig = home => home.people.map(p => `${p.slot}${p.age >= ADULT_AGE ? "a" : p.age < BABY_AGE ? "b" : "c"}${p.partner === null ? "" : "p"}`).join(",") + "|" + home.tier;

/**
 * Pure function. The snapshot's towns as an array indexed by town id, with a gravestone (pop 0, alive false) for every baseline town the sim no longer lists (v6 drops the towns
 * that died), so that `snap.towns[id]` is the town with that id for everyone who reads it.
 *
 * @param {Array<{id: number}>} towns - snapshot towns @param {Array<{id: number, name: string, cx: number, cz: number}>} baseline - plan.js towns
 * @returns {object[]}
 * @example withGravestones([{id: 1, name: "B"}], [{id: 0, name: "A", cx: 40, cz: 20}, {id: 1, name: "B", cx: 0, cz: 0}])[0] // {id: 0, name: "A", x: 100, z: 50, stage: "abandoned", pop: 0, alive: false, jobs: {}, stock: {}, price: {}, treasury: 0, bounties: [], plots: {cap: 0, used: 0}}
 */
export function withGravestones(towns, baseline) {
  const out = [];
  for (const t of towns) out[t.id] = t;
  for (const b of baseline) out[b.id] ??= {id: b.id, name: b.name, x: b.cx / MAP_SCALE, z: b.cz / MAP_SCALE, stage: "abandoned", pop: 0, alive: false, jobs: {}, stock: {}, price: {}, treasury: 0, bounties: [], plots: {cap: 0, used: 0}};
  if (out.some(t => !t)) throw new Error("frontier: the snapshot's town ids leave a gap");
  return out;
}

/**
 * Command (keeps the result on `ledger.layout`). The parcels and lanes of a town from `make()`, kept while nothing they depend on changed: the layout is the same for the same centre, roads, parcel sizes, claims of the other towns
 * and ground (a parcel never moves), but laying it costs about 150 ms a town on the page and worldPlan runs for every state the sim sends (170 a minute with ?real=1: 43 percent of the main thread).
 *
 * @param {{layout?: object}} ledger - the town's ledger (changed) @param {Map} claims - the claims map (claims.js) @param {object} site - the ground's say, kept by identity @param {number} townId
 * @param {string} key - what this town's layout is made from, as a string @param {() => {result: object, box: number[]}} make - lays the layout: its result and the box [x0, z0, x1, z1] of the cells it asked the other towns' claims about
 * @returns {{parcels: object[], lanes: object[]}} the kept result when the key, the site and the claims of the other towns inside the box are as when it was made, else make()'s
 * @example const l = {}, c = new Map(), s = {}; let n = 0; const make = () => ({result: {n: ++n}, box: [0, 0, 9, 9]}); [layoutOnce(l, c, s, 0, "a", make).n, layoutOnce(l, c, s, 0, "a", make).n, layoutOnce(l, c, s, 0, "b", make).n] // [1, 1, 2]
 */
export function layoutOnce(ledger, claims, site, townId, key, make) {
  const kept = ledger.layout;
  if (kept && kept.key === key && kept.claims === claims && kept.site === site && kept.foreign === foreignStamp(claims, townId, kept.box)) return kept.result;
  const {result, box} = make();
  ledger.layout = {key, claims, site, result, box, foreign: foreignStamp(claims, townId, box)};
  return result;
}

/**
 * Near-pure function (it updates `ledger`, which defaults to a new empty one: then it is pure). Block-space plan of one town: centre, square rectangle, lots with kind and rectangle, `reach` (blocks from the centre
 * past the outermost lot), wall half-size (0 = no wall; the wall is a square ring) and whether a wall ring is under way; plus the
 * town's stock, prices, bounties and treasury for its signs. The ledger (lotledger.js) remembers which parcel each building stands on: a plan made with the ledger of the plan before it puts every
 * lot where it stood, whatever the sim built, burned or rebuilt since; lots nobody claims are staked plots at the end of `lots`.
 *
 * @param {object} t - snapshot TOWN with buildings @param {object[]} [towards] - the roads that leave the town @param {object} [site] - the ground's say (worldPlan)
 * @param {{entries: object[], towards?: object[], slots?: number[], claimed?: number[]}} [ledger] - the town's ledger from the plan before (changed); `slots[i]` of the result is the parcel of lot i; `claimed` the cells it claimed
 * @param {Map<number, number>} [claims] - cell key -> town id of every town laid so far (claims.js; changed: this town's parcels are claimed in it, and parcels keep clear of the cells of the other towns)
 * @returns {{id: number, name: string, biome: string, stage: string, pop: number, cx: number, cz: number, square: number[], lots: object[], reach: number, wall: number, wallUnderway: boolean}}
 * @example townPlan(town).lots[0] // {kind: "venue:hall", x0: 551, z0: 1072, x1: 557, z1: 1078, face: "s"}
 */
export function townPlan(t, towards = [], site = {}, ledger = {entries: []}, claims = new Map()) {
  const cx = Math.round(t.x * MAP_SCALE), cz = Math.round(t.z * MAP_SCALE);
  const kinds = lotKinds(t.buildings, t.jobs);
  const ringAt = t.buildings.underway.indexOf("ring"), wallBegun = ringAt >= 0 && (stagesOf(t.buildings)?.[ringAt] ?? 0) > 0; // a wall nobody has begun is not drawn
  const rank = placementRank(kinds), homes = homesOf(t), homeOf = new Map(kinds.flatMap((k, i) => (k === "house" ? [i] : [])).map((i, n) => [i, homes[n]])); // the household of each house lot, in lot order
  const laid = ledger.entries.length > 0, ids = lotIds(kinds, t.buildings.list); // a site first staked after the town was laid is sized for the building it will be (the other sites the first plan staked keep the small lot they always had; a house site is sized as a house at once: it gets its yard)
  const demands = kinds.map((kind, i) => ({kind, id: ids[i], rank: rank[i], size: lotSizeOf((laid || kind.startsWith("underway:house")) && kind.startsWith("underway:") ? finishedKind(kind.split(":")[1]) : kind, homeOf.get(i))}));
  const {slots, extra} = assignLots(ledger.entries, demands); // which parcel each lot stands on: a building keeps its parcel for good (lotledger.js)
  ledger.towards ??= towards; ledger.slots = [...slots, ...extra]; // the streets are the roads the town had when it was laid
  const foreign = foreignBlocked(claims, t.id), asked = [Infinity, Infinity, -Infinity, -Infinity], grave = ledger.grave, inGrave = (x, z) => !!grave && x >= grave[0] && x <= grave[2] && z >= grave[1] && z <= grave[3]; // asked: the box of the cells the layout asked the claims of the other towns about (layoutOnce)
  const blocked = (x, z) => { // the parcels of another town are blocked ground (claims.js)
    const X = cx + x, Z = cz + z;
    if (X < asked[0]) asked[0] = X; if (Z < asked[1]) asked[1] = Z; if (X > asked[2]) asked[2] = X; if (Z > asked[3]) asked[3] = Z;
    return foreign(X, Z) || inGrave(X, Z) || !!site.blocked?.(X, Z);
  };
  const {parcels, lanes} = layoutOnce(ledger, claims, site, t.id, JSON.stringify([cx, cz, ledger.towards, ledger.entries.map(e => e.size)]), () => ({box: asked, result: layoutParcels(ledger.entries.length, streetsOf(ledger.towards), SQUARE_OFFSETS, blocked, ledger.entries.map(e => e.size), site.wet && ((x, z) => site.wet(cx + x, cz + z)), site.steep && (r => site.steep([r[0] + cx, r[1] + cz, r[2] + cx, r[3] + cz])), ledger.entries.map(e => e.spot))})); // a parcel laid already is put back where it stood (its `spot`): laid again beside the claims of the towns laid after it, it moved
  parcels.forEach((p, i) => { ledger.entries[i].spot = p.spot; });
  // the graveyard is not in the layout key: it is chosen after the first layout and stands clear of every parcel, and a parcel laid keeps its `spot`; a new parcel changes the entry sizes (the key)
  const parcelRects = parcels.map(p => [p.rect[0] + cx, p.rect[1] + cz, p.rect[2] + cx, p.rect[3] + cz]); // the band and graveyard of the town (claims.js claimKept) are let go and claimed again round its parcels
  releaseBand(claims, ledger.kept?.band ?? []);
  ledger.claimed = claim(claims, t.id, ledger.claimed ?? [], parcelRects);
  let far = MIN_REACH;
  const lotAt = (kind, slot) => {
    const parcel = parcels[slot], size = ledger.entries[slot].size, [bx0, bz0, bx1, bz1] = buildingIn(parcel, size.w, size.d);
    for (const [x, z] of [[parcel.rect[0], parcel.rect[1]], [parcel.rect[2] + 1, parcel.rect[1]], [parcel.rect[0], parcel.rect[3] + 1], [parcel.rect[2] + 1, parcel.rect[3] + 1]]) far = Math.max(far, Math.hypot(x, z));
    const lot = {kind, x0: cx + bx0, z0: cz + bz0, x1: cx + bx1, z1: cz + bz1, face: parcel.face, street: parcel.street, core: parcel.band === BANDS[0]};
    if (size.reserve) { const [hx0, hz0, hx1, hz1] = behindOf(parcel.rect, [bx0, bz0, bx1, bz1], parcel.face); lot[size.reserve.as ?? "heap"] = [cx + hx0, cz + hz0, cx + hx1, cz + hz1]; } // [x0, z0, x1, z1] of the ground kept free behind the lot: a pit's spoil heap (lot.heap), a house's yard (lot.yard)
    return lot;
  };
  const lots = [...kinds.map((kind, i) => { const lot = lotAt(kind, slots[i]); if (kind === "house") lot.home = homeOf.get(i); return lot; }), ...extra.map(slot => lotAt("plot", slot))];
  const absLanes = lanes.map(l => ({...l, origin: [cx + l.origin[0], cz + l.origin[1]]})), reach = Math.ceil(far);
  const wallHalf = wallHalfOf(cx, cz, Math.ceil(far + WALL_GAP), claims);
  const hadGrave = !!ledger.grave;
  if (!hadGrave) { // the graveyard is chosen once, with the first plan the town has, and never moves (a grave must stay where it was dug)
    const h = wallHalf + GRAVE_GAP - 1, lanePoints = absLanes.flatMap(l => laneCells(l, l.from, l.to)); // the graveyard keeps out of the square the town's wall will have (wall half-size + GRAVE_GAP)
    ledger.grave = chooseGrave(graveStarts(cx, cz, wallHalf + GRAVE_GAP), GRAVEYARD, graveWhyNot({claims, lanePoints, site, wallSquare: [cx - h, cz - h, cx + h, cz + h]}), streetGapOf(lanePoints));
  }
  ledger.kept = claimKept(claims, t.id, parcelRects, ledger.grave, ringRects(cx, cz, wallHalf), ledger.kept ?? {grave: [], band: []}); // the graveyard and the wall band are the town's ground: the towns laid after it keep their lots off them (the wall is drawn when the sim builds it)
  return {id: t.id, name: t.name, biome: t.biome, stage: t.stage, pop: t.pop, treasury: t.treasury, stock: t.stock, price: t.price, bounties: t.bounties, cx, cz,
    square: [cx + SQUARE_OFFSETS[0], cz + SQUARE_OFFSETS[1], cx + SQUARE_OFFSETS[2], cz + SQUARE_OFFSETS[3]], lots, lanes: absLanes, reach, grave: ledger.grave,
    wall: t.buildings.rings > 0 || wallBegun ? wallHalf : 0, wallUnderway: t.buildings.rings === 0 && wallBegun, wallStage: wallBegun ? stagesOf(t.buildings)[ringAt] : 0, wallPct: wallBegun ? percentsOf(t.buildings)[ringAt] : undefined, guards: t.jobs?.guard ?? 0, gates: []};
}

/**
 * Pure function. Road polylines in block space: one straight line per edge from town centre to town centre, cut into the sim's
 * segments, each marked built (1) or not (0), plus whether the sim calls it a water route.
 *
 * @param {object} snap - snapshot with edge.segments
 * @param {Object<string, number[][]>} [paths] - routed paths by "a-b" (the varied Frontier, land/gen.js routeRoads): segments + 1 points [x, z] in blocks; an edge without one stays a straight line
 * @returns {Array<{a: number, b: number, water: boolean, segs: Array<{x0: number, z0: number, x1: number, z1: number, built: number}>}>}
 * @example roadPlan(snap)[0].segs.length // 50 (one per sim segment)
 */
export function roadPlan(snap, paths = null) {
  const byId = Object.fromEntries(snap.towns.map(t => [t.id, t]));
  return snap.edges.map(e => {
    const A = byId[e.a], B = byId[e.b], n = e.segments.length;
    const ax = A.x * MAP_SCALE, az = A.z * MAP_SCALE, bx = B.x * MAP_SCALE, bz = B.z * MAP_SCALE, path = paths?.[e.a + "-" + e.b];
    if (path && path.length !== n + 1) throw new Error(`frontier layout: the path of road ${e.a}-${e.b} has ${path.length} points for ${n} segments`);
    if (path) return {a: e.a, b: e.b, water: !!e.water, segs: e.segments.map((built, i) => ({x0: path[i][0], z0: path[i][1], x1: path[i + 1][0], z1: path[i + 1][1], built}))};
    const segs = e.segments.map((built, i) => ({x0: ax + (bx - ax) * i / n, z0: az + (bz - az) * i / n,
      x1: ax + (bx - ax) * (i + 1) / n, z1: az + (bz - az) * (i + 1) / n, built}));
    return {a: e.a, b: e.b, water: !!e.water, segs};
  });
}

/** Command. The ledger of a town in the map (a new empty one is put there when it has none). @example ledgerOf(new Map(), 3).entries // [] */
const ledgerOf = (ledgers, id) => { if (!ledgers.has(id)) ledgers.set(id, {entries: []}); return ledgers.get(id); };

const CLAIMS = new WeakMap(); // the ledgers map -> the claims of its towns: they live and die with the ledgers (a plan made with new ledgers is laid afresh), and are not in the map the caller reads
/** Command. The claims (claims.js) that go with a ledgers map: made empty the first time. @example claimsOf(new Map()).size // 0 */
const claimsOf = ledgers => { if (!CLAIMS.has(ledgers)) CLAIMS.set(ledgers, new Map()); return CLAIMS.get(ledgers); };

/**
 * Near-pure function (updates the ledgers given). The whole demo plan from a snapshot: living towns and their roads (roads to dead towns are left out).
 *
 * @param {object} snap @param {Object<string, number[][]>} [paths] - routed road paths (see roadPlan)
 * @param {{blocked?: (x: number, z: number) => boolean, wet?: (x: number, z: number) => boolean, steep?: (rect: number[]) => boolean}} [site] - what the ground forbids a building: blocked(x, z) in block space (water, a cliff); streets bend round it (see townPlan); wet(x, z): under water, a street ends before it; steep([x0, z0, x1, z1]): hillside a parcel is passed over
 * @param {Map<number, object>} [ledgers] - the lot ledger of each town by id (lotledger.js), from the plan before: filled in and kept by the caller, so a building never moves between plans (changed); without it every plan is laid afresh
 * @returns {{year: number, towns: object[], roads: object[]}}
 * @example worldPlan(sim.snapshot()).towns.length // 8
 */
export function worldPlan(snapshot, paths = null, site = {}, ledgers = new Map()) {
  const snap = hideTreasury(snapshot); // a sim with no treasury gives its towns none (age.js)
  const alive = new Set(snap.towns.filter(t => t.alive !== false && t.pop > 0).map(t => t.id));
  const roads = roadPlan(snap, paths).filter(r => alive.has(r.a) && alive.has(r.b)), living = snap.towns.filter(t => alive.has(t.id)), claims = claimsOf(ledgers);
  const biggestFirst = [...living].sort((a, b) => lotKinds(b.buildings, b.jobs).length - lotKinds(a.buildings, a.jobs).length), laid = new Map(biggestFirst.map(t => [t.id, townPlan(t, towardsOf(t, roads, snap, !!paths), site, ledgerOf(ledgers, t.id), claims)])); // the biggest town is laid first and keeps its shape (it is the one that sprawls); the smaller ones bend round it (claims.js)
  const towns = living.map(t => laid.get(t.id));
  const byId = Object.fromEntries(towns.map(t => [t.id, t]));
  for (const t of towns) t.gates = gatesOf(t, roads.filter(r => r.a === t.id || r.b === t.id).map(r => { const o = byId[r.a === t.id ? r.b : r.a]; return {x: o.cx, z: o.cz}; }));
  return {year: Math.floor(snap.day / snap.daysPerYear), towns, roads};
}

/**
 * Pure function. Directions (block space, relative to the town's centre) of the roads that leave a town.
 * A routed road (paths given) leaves along its own first stretch, not along the straight line to the other town.
 * @param {object} t - snapshot town @param {Array<{a: number, b: number}>} roads - roadPlan edges @param {object} snap @param {boolean} routed
 * @returns {Array<{x: number, z: number}>}
 * @example towardsOf({id: 1, x: 0, z: 0}, [{a: 1, b: 2}], {towns: [{id: 1, x: 0, z: 0}, {id: 2, x: 500, z: 0}]}) // [{x: 200, z: 0}]
 */
function towardsOf(t, roads, snap, routed = false) {
  const byId = Object.fromEntries(snap.towns.map(o => [o.id, o]));
  const cx = t.x * MAP_SCALE, cz = t.z * MAP_SCALE;
  return roads.filter(r => r.a === t.id || r.b === t.id).map(r => {
    if (routed) { const s = r.a === t.id ? r.segs[0] : r.segs[r.segs.length - 1], [px, pz] = r.a === t.id ? [s.x1, s.z1] : [s.x0, s.z0]; return {x: px - cx, z: pz - cz}; }
    const o = byId[r.a === t.id ? r.b : r.a]; return {x: (o.x - t.x) * MAP_SCALE, z: (o.z - t.z) * MAP_SCALE}; });
}
