// Frontier v3 (copied from v2, then changed; report section 20) world creation: sites on a finite square map, starting towns on different land, roads between neighbours (partly built),
// people drawn from a stationary age pyramid. Jobs are given by the town's job board (sim.js allocate) in index.js. Deterministic.
import {hashString, rand, mix} from "./rng.js";
import {townName, givenName, familyName} from "./names.js";
import {startPop} from "./econ.js";
import {startBeliefs} from "./mind.js";
import {inheritBeliefs} from "./beliefs.js";
import {startTaste} from "./taste.js";
import {startHold} from "./goods.js";
import {startMarket} from "./market.js";
import {KINDS} from "./activity.js";
import {traitsOf, orientationOf, likesOf, valuesOf, mutual} from "./identity.js";
import {BASE_SKILLS, GOODS, G, GOOD, JOBS, J, Q, DAYS_PER_YEAR, START_COIN, ADULT_AGE, CH, DEATH_BASE, DEATH_AGE, MARRY_GAP, FERTILE, HOUSE_BEDS,
  BASE_PLOTS, RING_PLOTS, SEG_BLOCKS, FOUNDING_COIN_PER_HEAD, MUSIC_TRAIT_P, USE_FLOOR, FOOD_WORKS, WORKS_START_YEARS, MIND, ID} from "./data.js";
import {HUNT, HUNT_GOOD_IDS} from "./hunt.js";

/** Side of the finite world in blocks (owner: the Frontier world is FINITE); sites keep TOWN_GAP apart. */
export const WORLD_SIZE = 2400;
export const TOWN_GAP = 380;
/** Free sites per starting town, for towns founded later (the finite world's room to grow). */
const FREE_SITES_PER_TOWN = 1;
const BIOMES = ["plains", "forest", "hills", "coast", "desert", "snow"];
/** Site richness by biome (0..1, before noise). Every biome has one food site of 0.65+ so a town can feed itself while small. */
const BIOME_SITE = {
  plains: {fertile: 0.95, fish: 0.2, forest: 0.3, stone: 0.3, ore: 0.1},
  forest: {fertile: 0.65, fish: 0.25, forest: 0.95, stone: 0.3, ore: 0.15},
  hills:  {fertile: 0.65, fish: 0.1, forest: 0.4, stone: 0.95, ore: 0.8},
  coast:  {fertile: 0.4, fish: 0.95, forest: 0.3, stone: 0.4, ore: 0.1},
  desert: {fertile: 0.65, fish: 0.05, forest: 0.1, stone: 0.7, ore: 0.6},
  snow:   {fertile: 0.2, fish: 0.7, forest: 0.6, stone: 0.6, ore: 0.6},
};
const SITE_NOISE = 0.2;
/** Starting residents per town; the old town has at least OLD_POP. */
const POP_MIN = 25, POP_MAX = 50, OLD_POP = 55;
/** Share of a road's segments built at the start, from the bigger town's end (owner: "partially complete"). */
const ROAD_START = [0.1, 0.4];
/** Oldest age drawn for the starting pyramid. */
const MAX_AGE = 95;
/** Starting stock in days of use (food, wood) and fixed amounts of materials per resident. */
/** Starting food in days of meals (as foodDays before the first plan). */
const FOOD_START_DAYS = 10;
/** Kinds of food the starting meals are split over. */
const FOOD_GOODS = 3;
const START_DAYS = 10, START_MATERIALS = {plank: 0.6, stone: 0.5, ore: 0.15, paper: 0.1, tools: 0.2};

/**
 * Pure function. Builds a new world from a seed text (people without jobs; index.js runs the job board once).
 *
 * @param {string} seedText
 * @param {{towns?: number}} [options] - starting towns (default 5)
 * @returns {object} world state
 *
 * @example createWorld("penguin").towns.length  // 5
 */
export function createWorld(seedText, options = {}) {
  const seed = hashString(String(seedText));
  const couple = options.start === "couple";
  if (options.start !== undefined && !couple) throw new Error("frontier v9: unknown start " + JSON.stringify(options.start) + " (only \"couple\")");
  const mapTowns = options.towns ?? 5, nTowns = couple ? 1 : mapTowns; // v7 B1: a couple start has the map (free sites) of mapTowns towns
  // outside: coin newcomers brought from beyond the frontier, as a negative balance, so all coin (moneyOf) stays constant
  const w = {version: 3, seedText: String(seedText), seed, day: 0, nextNpc: 0, towns: [], edges: [], npcs: [], caravans: [], camps: [], orders: [], nextOrder: 0,
    sites: [], events: [], books: [], ledger: {produced: zeros(GOODS.length), used: zeros(GOODS.length), spoiled: zeros(GOODS.length)},
    stats: {births: 0, deaths: 0, starved: 0}, acts: {kinds: zeros(KINDS.length), rain: [0, 0, 0, 0]}, forced: [], lastFound: -999, outside: 0, ext: {}, credit: {out: {}, made: 0, coin: 0, repaid: 0, defaulted: 0, defaultedCoin: 0, byPair: {}}, start: couple ? "couple" : "towns"};
  const given = options.sites; // [{x, z, biome, res}] in sim units: the sites of a map made elsewhere (the varied Frontier land, world/land/); the starting towns are the first ones
  const spots = given ? given.map(g => [g.x, g.z]) : placeSpots(seed, Math.round(mapTowns * (1 + FREE_SITES_PER_TOWN)));
  if (spots.length < nTowns) throw new Error("frontier v3: only " + spots.length + " town sites fit for " + nTowns + " towns");
  const biomes = given ? given.map(g => g.biome) : biomeOrder(seed, spots.length, nTowns);
  spots.forEach((p, i) => w.sites.push({id: i, x: p[0], z: p[1], biome: biomes[i], res: given ? {...given[i].res} : siteOf(seed, i, biomes[i]), town: -1}));
  if (couple) { startCouple(w); return w; }
  const oldTown = mix(seed, CH.world, 7, 0, 0) % nTowns;
  const taken = new Set();
  for (let i = 0; i < nTowns; i++) {
    const old = i === oldTown;
    const t = newTown(w, w.sites[i], townName(seed, i, w.sites[i].biome, taken));
    const pop = startPop(t, old ? OLD_POP : POP_MIN + (mix(seed, CH.town, i, 1, 0) % (POP_MAX - POP_MIN + 1)));
    taken.add(t.name);
    t.founded = -DAYS_PER_YEAR * (old ? 140 : 20 + (mix(seed, CH.town, i, 2, 0) % 60));
    populate(w, t, pop);
    fitTown(w, t, old);
  }
  for (const [a, b] of neighbourPairs(w.towns)) addEdge(w, a, b, true);
  return w;
}

/** Youngest age and age span of the couple of a couple start (v7 B1: 20-25). */
const COUPLE_AGE = 20, COUPLE_SPAN = 5;

/**
 * Command (mutates w). v7 B1 start: one town at the first site with one married couple aged COUPLE_AGE..+COUPLE_SPAN, one plot, no
 * buildings, no stock, no treasury; each brings START_COIN (newNpc), the savings of an ordinary settler.
 */
function startCouple(w) {
  const t = newTown(w, w.sites[0], townName(w.seed, 0, w.sites[0].biome, new Set()));
  t.plotCap = 1; t.bedRatio = 0;
  const fam = familyName(w.seed, 0);
  const f = newNpc(w, t.id, "f", COUPLE_AGE + rand(w.seed, CH.npc, 0, 0, 2) * COUPLE_SPAN, fam, -1, -1);
  const m = newNpc(w, t.id, "m", COUPLE_AGE + rand(w.seed, CH.npc, 0, 1, 2) * COUPLE_SPAN, fam, -1, -1);
  f.spouse = m.id; m.spouse = f.id;
  if (!mutual(f, m)) for (const p of [f, m]) { p.orient = "bi"; p.attract = ["f", "m", "x"]; p.queer = true; } // v8: the couple of a couple start love each other whatever was drawn
}

/** Pure function. An array of n zeros. @example zeros(3) // [0, 0, 0] */
export function zeros(n) { return new Array(n).fill(0); }

/**
 * Command (mutates w). A fresh town record at a site; returns it.
 */
export function newTown(w, site, name) {
  site.town = w.towns.length;
  const t = {id: w.towns.length, name, site: site.id, x: site.x, z: site.z, biome: site.biome, res: {...site.res}, founded: w.day,
    alive: true, stage: 0, rings: 0, plotCap: BASE_PLOTS, houses: 0, ruinedHouses: 0, workplaces: {}, ruinedWork: {}, built: [], venue: null, venueRuined: false,
    library: false, projects: [], stock: zeros(GOODS.length), price: GOODS.map(g => GOOD[g].seed), use: zeros(GOODS.length),
    importEma: zeros(GOODS.length), exportEma: zeros(GOODS.length), produced: zeros(GOODS.length), treasury: 0, level: 1,
    wageEma: 6, threat: 0, bounties: [], nextBounty: 0, performers: [], shelf: [], festival: null, lastFestival: -999, target: zeros(JOBS.length),
    popNow: 0, landRatio: 1, foodRatio: 1, foodDays: FOOD_START_DAYS, bedRatio: 1, lastShow: -1, noOrder: {}, blight: 1, blightUntil: -1, jobless: 0, effort: 1, demand: zeros(GOODS.length), askedToday: zeros(GOODS.length), works: 0, foodMult: 1, spoilMult: 1, need: zeros(JOBS.length), jobPay: JOBS.map(() => 6) /* same start as wageEma */, openings: zeros(JOBS.length), bonus: zeros(JOBS.length)};
  if (ID.v9.hunt) t.herd = {n: t.res.forest >= ID.siteMin ? HUNT.startDeer : 0, found: false, born: 0, killed: 0, away: t.res.forest >= ID.siteMin ? 0 : null}; // hunt.js: the town's one herd of deer (none in a town with no wood: away null, never recolonised); every deer that ever lived there is in start, born (a pair from the wild counts as born) or killed
  startMarket(t); // market.js: the stall books (nothing with the switch off)
  w.towns.push(t);
  return t;
}

/** Pure function. Spread points over the square at least TOWN_GAP apart (seeded dart throwing). */
function placeSpots(seed, n) {
  const pts = [], margin = TOWN_GAP / 2;
  for (let tries = 0; tries < n * 400 && pts.length < n; tries++) {
    const x = margin + rand(seed, CH.world, 1, tries, 0) * (WORLD_SIZE - 2 * margin);
    const z = margin + rand(seed, CH.world, 2, tries, 0) * (WORLD_SIZE - 2 * margin);
    if (pts.every(p => (p[0] - x) * (p[0] - x) + (p[1] - z) * (p[1] - z) >= TOWN_GAP * TOWN_GAP)) pts.push([Math.round(x), Math.round(z)]);
  }
  return pts;
}

/**
 * Pure function. Biomes for sites: the starting towns stand on different land (plains and coast always among them, for the tornado and
 * pirate stories), free sites are seeded.
 */
function biomeOrder(seed, n, nTowns) {
  const rest = BIOMES.filter(b => b !== "plains" && b !== "coast");
  for (let i = rest.length - 1; i > 0; i--) { const k = mix(seed, CH.world, 3, i, 0) % (i + 1); [rest[i], rest[k]] = [rest[k], rest[i]]; }
  const start = ["plains", "coast", ...rest];
  for (let i = Math.min(nTowns, start.length) - 1; i > 0; i--) { const k = mix(seed, CH.world, 6, i, 0) % (i + 1); [start[i], start[k]] = [start[k], start[i]]; }
  const out = [];
  for (let i = 0; i < n; i++) out.push(i < nTowns && i < start.length ? start[i] : BIOMES[mix(seed, CH.world, 4, i, 0) % BIOMES.length]);
  return out;
}

/** Pure function. Site richness: biome base +- SITE_NOISE/2, kept within 0..1 (it is a fraction). */
function siteOf(seed, i, biome) {
  const out = {};
  let k = 0;
  for (const [r, v] of Object.entries(BIOME_SITE[biome])) out[r] = Math.min(1, Math.max(0, v + (rand(seed, CH.world, 5, i * 8 + k++, 0) - 0.5) * SITE_NOISE));
  return out;
}

/**
 * Pure function. Yearly death hazard at an age (report 4).
 *
 * @example deathHazard(20) // 0.003
 * @example deathHazard(70) // 0.099
 */
export function deathHazard(age) {
  return DEATH_BASE + (age > 30 ? DEATH_AGE * (age - 30) * (age - 30) : 0);
}

/**
 * Pure function. Cumulative weights of a stationary population by whole age 0..MAX_AGE (survival to each age).
 *
 * @example agePyramid()[0] // 1 (everyone is alive at birth); later entries add the share surviving to each age
 */
function agePyramid() {
  const cum = [];
  let alive = 1, total = 0;
  for (let a = 0; a <= MAX_AGE; a++) { total += alive; cum.push(total); alive *= 1 - deathHazard(a); }
  return cum.map(c => c / total);
}

/**
 * Command (mutates w). Residents drawn from the stationary age pyramid; adults pair up into couples, children go to a couple whose
 * mother is of an age to have had them.
 */
function populate(w, t, pop) {
  const s = w.seed, cum = agePyramid();
  const people = [];
  for (let i = 0; i < pop; i++) {
    const u = rand(s, CH.npc, t.id, i, 1);
    const age = cum.findIndex(c => c >= u) + rand(s, CH.npc, t.id, i, 2);
    people.push(newNpc(w, t.id, rand(s, CH.npc, t.id, i, 3) < 0.5 ? "f" : "m", age, familyName(s, t.id * 1000 + i), -1, -1));
  }
  const age = n => ageOf(w, n);
  const women = people.filter(n => n.sex === "f" && age(n) >= ADULT_AGE), men = people.filter(n => n.sex === "m" && age(n) >= ADULT_AGE);
  for (const a of people.filter(n => age(n) >= ADULT_AGE)) { // v8: sex-blind pairing by who may love whom (identity.js mutual); the partner found takes the other's family name
    if (a.spouse >= 0) continue;
    const b = people.find(b => b !== a && b.spouse < 0 && age(b) >= ADULT_AGE && Math.abs(age(b) - age(a)) <= MARRY_GAP && mutual(a, b));
    if (b && rand(s, CH.marry, a.id, 0, 0) < 0.8) { a.spouse = b.id; b.spouse = a.id; b.fam = a.fam; }
  }
  for (const k of people.filter(n => age(n) < ADULT_AGE)) {
    const mom = women.find(f => f.spouse >= 0 && w.npcs[f.spouse].sex === "m" && age(f) - age(k) >= FERTILE[0] && age(f) - age(k) <= FERTILE[1]);
    if (!mom) continue;
    const dad = w.npcs[mom.spouse];
    k.mother = mom.id; k.father = dad.id; k.fam = dad.fam; mom.kids.push(k.id); dad.kids.push(k.id);
  }
  t.treasury = FOUNDING_COIN_PER_HEAD * pop; // parked here only until sim.js endowFounders hands it to the founding households (no town keeps it)
}

/**
 * Command (mutates w). A new person; returns it. Skill grows with age in no job yet: index.js gives starting skill once jobs are set.
 */
export function newNpc(w, townId, sex, age, fam, mother, father) {
  const id = w.nextNpc++, traits = mix(w.seed, CH.trait, id, 0, 0);
  const mom = mother >= 0 ? w.npcs[mother] : null, dad = father >= 0 ? w.npcs[father] : null;
  const tr = traitsOf(w.seed, id, mom && dad ? mom.tr : null, mom && dad ? dad.tr : null), orient = orientationOf(w.seed, id, sex);
  const taste = likesOf(w.seed, id, [...(mom ? mom.likes : []), ...(dad ? dad.likes : [])]);
  const n = {id, name: givenName(w.seed, id, orient.gender === "x" ? sex : orient.gender), fam, sex, born: w.day - Math.round(age * DAYS_PER_YEAR), town: townId, alive: true,
    job: J.idle, skill: zeros(JOBS.length), base: zeros(BASE_SKILLS.length), musical: (traits % 1000) / 1000 < MUSIC_TRAIT_P, 
    // v8 identity (identity.js): traits, values, calling (a trade or -1), gender and attraction, likes; family group; loved people and defining memories (mind.js keeps them)
    values: valuesOf(w.seed, id, tr), calling: taste.calling, likes: taste.likes, gender: orient.gender, orient: orient.orient, attract: orient.attract, queer: orient.queer,
    line: dad ? dad.line : mom ? mom.line : id, loved: [], defining: [], guardian: -1, timeShare: 1, joy: ID.act.joyRef, company: ID.act.companyRef, blocks: zeros(KINDS.length), week: [], together: {}, rainDay: -1e9, activity: null, projects: [], finished: [], mastered: [], chores: -1, termed: false, term: null, leftHome: false,
    coin: age >= ADULT_AGE ? START_COIN : 0, spouse: -1, mother, father, kids: [], hungry: 0, health: 1, away: -1, trip: -1,
    reading: -1, bookProgress: 0, milestone: -1, died: -1, cause: "", hunger: 0, fear: 0, fearEvent: -1,
    // v6 mind (mind.js): traits, control group, beliefs (pay per job, towns, roads), why a belief changed, ties, memories, plan, own tools
    tr,
    naive: rand(w.seed, CH.mind, id, 0, 0) < MIND.naive, bp: [], bp0: [], bt: {}, br: {}, why: {}, ties: {}, mem: [], plan: null, tool: 0,
    pt: 0, earned: 0, workDays: 0, jobSince: -1e9, conf: [], debts: {}, goal: null, need: null, taught: 0, asked: {}, side: null, finer: null, wonder: null, lastLoss: -1, fireDay: -1, reason: -1, home: -1, homeTown: -1, bed: -1, head: -1, outside: false, camp: -1, origin: -1, joinEv: -1, brokeEv: -1, debtEv: -1, know: [], grown: false, jobBefore: -1, joinWhy: -1, selfShare: 0};
  startBeliefs(w, n, w.towns[townId]);
  if (mom || dad) inheritBeliefs(n, [mom, dad].filter(Boolean)); // v8 item 5: a baby takes over the household's beliefs at ID.familyShare of their confidence
  startTaste(w, w.towns[townId], n, [mom, dad].filter(Boolean));
  startHold(n);
  n.pb = GOODS.map(g => GOOD[g].seed); n.lr = n.pb.slice(); n.cost = GOODS.map(() => null); n.inc = 0; n.iou = []; n.cr = {}; n.carry = {}; // v9 credit.js: what they owe (IOUs) and their record with each lender {kept, broken}. (economy.js): what they believe one unit of each good fetches (the seed belief, invented), what each cost them to make (null: they never made it), coin earned from sales and service this month
  w.npcs.push(n);
  return n;
}

/** Pure function. Age in years (fractional) on the world's current day. */
export function ageOf(w, n) { return (w.day - n.born) / DAYS_PER_YEAR; }

/**
 * Command (mutates t). Houses for everyone plus spare beds, a tavern from village size, starting stock; the old town gets a wall ring,
 * a library and a little fireworks.
 */
function fitTown(w, t, old) {
  const pop = w.npcs.filter(n => n.town === t.id).length;
  t.houses = Math.ceil((pop * 1.1 + 2) / HOUSE_BEDS);
  if (pop >= 15) t.venue = "tavern";
  if (old) { t.rings = 1; t.library = true; t.stock[G.fireworks] = 3 * Q; }
  t.plotCap = BASE_PLOTS + t.rings * RING_PLOTS;
  // v5: the food works a town of its age and size has built (one per WORKS_START_YEARS, each only past its population)
  while (t.works < FOOD_WORKS.length && (t.works + 1) * WORKS_START_YEARS <= -t.founded / DAYS_PER_YEAR && pop >= FOOD_WORKS[t.works].pop) t.works++;
  for (let k = 0; k < t.works; k++) { t.foodMult *= FOOD_WORKS[k].yield; t.spoilMult *= FOOD_WORKS[k].spoil; }
  for (const g of GOODS) {
    if (HUNT_GOOD_IDS.has(g)) continue; // hunt.js: nobody starts with chop, hide, arrows, bows, fiber or pies: they come from deer and work
    const kinds = ID.v9.kiln ? GOODS.filter(k => GOOD[k].food > 0 && !HUNT_GOOD_IDS.has(k)).length : FOOD_GOODS; // kiln: wheat is no food, the meals are split over the foods there are
    const u = USE_FLOOR[g] * pop + (GOOD[g].food ? pop / kinds / GOOD[g].food : 0); // food: START_DAYS of meals in all
    t.stock[G[g]] += Math.round((u * START_DAYS + (START_MATERIALS[g] || 0) * pop) * Q);
  }
  for (let g = 0; g < GOODS.length; g++) w.ledger.produced[g] += t.stock[g];
}

/** Pure function. Town pairs to link: each town's two nearest, plus links until the graph is connected (Kruskal by distance). */
function neighbourPairs(T) {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), keys = new Set(), out = [];
  const add = (a, b) => { const k = Math.min(a.id, b.id) + "-" + Math.max(a.id, b.id); if (!keys.has(k)) { keys.add(k); out.push([a, b]); } };
  for (const a of T) for (const b of T.filter(b => b !== a).sort((p, q) => dist(a, p) - dist(a, q) || p.id - q.id).slice(0, 2)) add(a, b);
  const comp = T.map((_, i) => i), find = i => (comp[i] === i ? i : (comp[i] = find(comp[i])));
  for (const [a, b] of out) comp[find(a.id)] = find(b.id);
  const all = [];
  for (const a of T) for (const b of T) if (a.id < b.id) all.push([dist(a, b), a, b]);
  all.sort((p, q) => p[0] - q[0] || p[1].id - q[1].id || p[2].id - q[2].id);
  for (const [, a, b] of all) if (find(a.id) !== find(b.id)) { add(a, b); comp[find(a.id)] = find(b.id); }
  return out;
}

/**
 * Command (mutates w). A road between two towns: segments of SEG_BLOCKS, some built from the bigger town's end at the start.
 */
export function addEdge(w, a, b, start) {
  const id = w.edges.length;
  const length = Math.round(Math.hypot(a.x - b.x, a.z - b.z) * (1.15 + rand(w.seed, CH.world, 9, id, 0) * 0.5));
  const n = Math.ceil(length / SEG_BLOCKS), built = zeros(n);
  const water = a.biome === "coast" || b.biome === "coast" || rand(w.seed, CH.world, 10, id, 0) < 0.3;
  if (start) {
    const popA = w.npcs.filter(p => p.town === a.id).length, popB = w.npcs.filter(p => p.town === b.id).length;
    const k = Math.floor(n * (ROAD_START[0] + rand(w.seed, CH.world, 11, id, 0) * (ROAD_START[1] - ROAD_START[0])));
    for (let i = 0; i < k; i++) built[popA >= popB ? i : n - 1 - i] = 1;
  }
  const e = {id, a: a.id, b: b.id, length, built, water, traffic: 0, trafficEma: 0, camp: -1};
  w.edges.push(e);
  return e;
}
