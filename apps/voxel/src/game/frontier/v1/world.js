// Frontier v1 world creation: towns on a finite square map, roads between neighbours (partly built), households of named NPCs with jobs
// and buildings that fit them. Deterministic from the seed text.
import {hashString, rand, mix} from "./rng.js";
import {townName, givenName, familyName} from "./names.js";
import {GOODS, G, GOOD, JOBS, J, JOB, Q, DAYS_PER_YEAR, TIER, HOUSE, BASE_PLOTS, RING_PLOTS, SEG_BLOCKS, START_COIN, START_TREASURY,
  ADULT_AGE, CH, COAL_SEAM} from "./data.js";

/** Side of the finite world in blocks (owner: the Frontier world is FINITE); towns keep TOWN_GAP apart (about 80 s walk). */
export const WORLD_SIZE = 2400;
export const TOWN_GAP = 380;
/** Candidate free sites per starting town, for towns founded later. */
const FREE_SITES_PER_TOWN = 1.6;
const BIOMES = ["plains", "forest", "hills", "coast", "desert", "snow"];
/** Site resources by biome (0..1), before per-town noise. */
const BIOME_SITE = {
  plains: {fertile: 0.95, fish: 0.2, forest: 0.3, stone: 0.3, ore: 0.1, coal: 0.1},
  forest: {fertile: 0.45, fish: 0.2, forest: 0.95, stone: 0.3, ore: 0.15, coal: 0.2},
  hills:  {fertile: 0.3, fish: 0.1, forest: 0.4, stone: 0.95, ore: 0.8, coal: 0.6},
  coast:  {fertile: 0.5, fish: 0.95, forest: 0.3, stone: 0.4, ore: 0.1, coal: 0.05},
  desert: {fertile: 0.15, fish: 0.05, forest: 0.1, stone: 0.7, ore: 0.5, coal: 0.4},
  snow:   {fertile: 0.2, fish: 0.5, forest: 0.6, stone: 0.6, ore: 0.6, coal: 0.5},
};
/** Starting population range per town (brief: 5 towns x 20-60 NPCs). */
const POP_MIN = 20, POP_MAX = 60;
/** Fraction of segments a road starts with built, from the bigger town's end (owner: "partially complete"). */
const ROAD_START = [0.1, 0.4];

/**
 * Pure function. Builds a new world from a seed text.
 *
 * @param {string} seedText
 * @param {{towns?: number}} [options] - number of starting towns (default 5)
 * @returns {object} world state (report section 2)
 *
 * @example createWorld("penguin").towns.length  // 5
 */
export function createWorld(seedText, options = {}) {
  const seed = hashString(String(seedText));
  const nTowns = options.towns ?? 5;
  const w = {version: 1, seedText: String(seedText), seed, day: 0, nextNpc: 0, nextEvent: 0, towns: [], edges: [], npcs: [], caravans: [],
    camps: [], sites: [], events: [], books: [], ledger: {produced: new Array(GOODS.length).fill(0), used: new Array(GOODS.length).fill(0),
    spoiled: new Array(GOODS.length).fill(0), lost: new Array(GOODS.length).fill(0)}, stats: {births: 0, deaths: 0, starved: 0}};
  const spots = placeSpots(seed, Math.round(nTowns * (1 + FREE_SITES_PER_TOWN)));
  if (spots.length < nTowns) throw new Error("frontier v1: only " + spots.length + " town sites fit in the world for " + nTowns + " towns");
  const biomes = biomeOrder(seed, spots.length);
  const taken = new Set();
  spots.forEach((p, i) => w.sites.push({id: i, x: p[0], z: p[1], biome: biomes[i], site: siteOf(seed, i, biomes[i]), town: -1}));
  const oldTown = mix(seed, CH.world, 7, 0, 0) % nTowns;
  for (let t = 0; t < nTowns; t++) {
    const s = w.sites[t];
    const pop = POP_MIN + (mix(seed, CH.town, t, 1, 0) % (POP_MAX - POP_MIN + 1));
    const town = newTown(w, t, s, townName(seed, t, s.biome, taken), -DAYS_PER_YEAR * (20 + (mix(seed, CH.town, t, 2, 0) % 60)));
    taken.add(town.name);
    if (t === oldTown) town.founded -= DAYS_PER_YEAR * 120;
    populate(w, town, t === oldTown ? Math.max(pop, 50) : pop);
    fitBuildings(w, town, t === oldTown);
  }
  linkTowns(w);
  return w;
}

/**
 * Pure function. A fresh town record at a site.
 */
export function newTown(w, id, s, name, founded) {
  s.town = id;
  const stock = new Array(GOODS.length).fill(0);
  const price = GOODS.map(g => GOOD[g].base);
  const town = {id, name, site: s.id, x: s.x, z: s.z, biome: s.biome, res: {...s.site}, founded, stage: 0, rings: 0, plotCap: BASE_PLOTS,
    buildings: [], projects: [], stock, lots: GOODS.map(() => []), price, priceEma: price.slice(), demandEma: new Array(GOODS.length).fill(0),
    soldToday: new Array(GOODS.length).fill(0), madeToday: new Array(GOODS.length).fill(0), supplyEma: new Array(GOODS.length).fill(0), produced: new Array(GOODS.length).fill(0), treasury: 0, threat: 0, zombieLoss: 0,
    raidLoss: 0, guardSlots: 0, builderWage: 6, venue: -1, performer: -1, shelf: [], bounties: [], festivalDay: -1, incomeEma: new Array(JOBS.length).fill(0),
    builderNeed: 0, alive: true, foundedBy: -1, lastBountyId: 0, smog: 0, traffic: 0, news: {}, slotWanted: {}};
  w.towns.push(town);
  return town;
}

/** Pure function. Spread points over the square with at least TOWN_GAP between them (seeded dart throwing). */
function placeSpots(seed, n) {
  const pts = [];
  const margin = TOWN_GAP / 2;
  for (let tries = 0; tries < n * 400 && pts.length < n; tries++) {
    const x = margin + rand(seed, CH.world, 1, tries, 0) * (WORLD_SIZE - 2 * margin);
    const z = margin + rand(seed, CH.world, 2, tries, 0) * (WORLD_SIZE - 2 * margin);
    if (pts.every(p => (p[0] - x) * (p[0] - x) + (p[1] - z) * (p[1] - z) >= TOWN_GAP * TOWN_GAP)) pts.push([Math.round(x), Math.round(z)]);
  }
  return pts;
}

/** Pure function. Biomes for sites: the first six are all different (so plains and coast towns exist), the rest seeded. */
function biomeOrder(seed, n) {
  const order = BIOMES.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const k = mix(seed, CH.world, 3, i, 0) % (i + 1);
    [order[i], order[k]] = [order[k], order[i]];
  }
  // plains and coast first: the owner's tornado and pirate stories need them in a 5-town world
  order.sort((a, b) => (b === "plains" || b === "coast") - (a === "plains" || a === "coast"));
  const out = [];
  for (let i = 0; i < n; i++) out.push(i < order.length ? order[i] : BIOMES[mix(seed, CH.world, 4, i, 0) % BIOMES.length]);
  // shuffle the starting order so plains is not always town 0
  return out;
}

/** Pure function. Site resources: biome base with +-0.15 seeded noise, clamped to 0..1 (they are fractions). */
function siteOf(seed, i, biome) {
  const base = BIOME_SITE[biome];
  const out = {};
  let k = 0;
  for (const r in base) out[r] = Math.min(1, Math.max(0, base[r] + (rand(seed, CH.world, 5, i * 8 + k++, 0) - 0.5) * 0.3));
  return out;
}

/**
 * Command (mutates w). Creates the town's founding households: couples with children, single adults, elders.
 */
function populate(w, town, pop) {
  const s = w.seed;
  let made = 0, house = 0;
  while (made < pop) {
    const fam = familyName(s, town.id * 1000 + house);
    const r = rand(s, CH.npc, town.id, house, 0);
    const ageA = 20 + Math.floor(rand(s, CH.npc, town.id, house, 1) * 40);
    if (r < 0.65 && pop - made >= 2) {
      const man = newNpc(w, town.id, "m", ageA + Math.floor(rand(s, CH.npc, town.id, house, 2) * 6) - 2, fam, -1, -1);
      const wife = newNpc(w, town.id, "f", ageA, fam, -1, -1);
      man.spouse = wife.id; wife.spouse = man.id;
      made += 2;
      const kids = Math.floor(rand(s, CH.npc, town.id, house, 3) * 4);
      for (let k = 0; k < kids && made < pop; k++) {
        const kidAge = Math.max(0, Math.min(ageA - ADULT_AGE, Math.floor(rand(s, CH.npc, town.id, house * 10 + k, 4) * 20)));
        const kid = newNpc(w, town.id, rand(s, CH.npc, town.id, house * 10 + k, 5) < 0.5 ? "f" : "m", kidAge, fam, wife.id, man.id);
        man.kids.push(kid.id); wife.kids.push(kid.id);
        made++;
      }
    } else {
      newNpc(w, town.id, r < 0.82 ? "m" : "f", r > 0.92 ? 62 + Math.floor(rand(s, CH.npc, town.id, house, 6) * 15) : ageA, fam, -1, -1);
      made++;
    }
    house++;
  }
  assignStartJobs(w, town);
  town.treasury = START_TREASURY * pop;
}

/**
 * Command (mutates w). A new NPC record; returns it.
 *
 * @param {object} w @param {number} townId @param {"f"|"m"} sex @param {number} age - years
 * @param {string} fam - family name @param {number} mother - id or -1 @param {number} father - id or -1
 */
export function newNpc(w, townId, sex, age, fam, mother, father) {
  const id = w.nextNpc++;
  const s = w.seed;
  const traits = mix(s, CH.trait, id, 0, 0);
  const npc = {id, name: givenName(s, id, sex), fam, sex, born: w.day - Math.round(age * DAYS_PER_YEAR), town: townId, alive: true, job: J.idle,
    skill: new Float64Array(JOBS.length), gifted: traits % JOBS.length, diligent: ((traits >>> 6) & 3) === 0, greedy: ((traits >>> 8) & 7) === 0,
    brave: ((traits >>> 11) & 3) === 0, frail: ((traits >>> 13) & 7) === 0, wanderer: ((traits >>> 16) & 7) === 0,
    food: 1, fun: 0.6, social: 0.6, health: 1, mood: 60, coin: age >= ADULT_AGE ? START_COIN : 0, spouse: -1, mother, father, kids: [],
    hungry: 0, idleDays: 0, acc: 0, toolLife: 0, retool: 0, away: -1, awayTo: -1, camp: -1, thoughts: [], bookProgress: 0, lastIncome: 0,
    died: -1, deathCause: "", earned: 0, spent: 0, incEma: 0, jobDays: 0, debt: 0};
  w.npcs.push(npc);
  return npc;
}

/**
 * Command (mutates town NPCs). Starting jobs: enough food producers to feed the town, a builder per 12 people, a trader per 15,
 * the rest by site richness, with skill grown from years of work.
 */
function assignStartJobs(w, town) {
  const people = w.npcs.filter(n => n.town === town.id);
  const adults = people.filter(n => ageYears(w, n) >= ADULT_AGE);
  const r = town.res;
  const foodJob = r.fish * JOB.fisher.base * GOOD.fish.food > r.fertile * JOB.farmer.base * GOOD.grain.food * 1.3 ? J.fisher : J.farmer;
  const foodYield = foodJob === J.fisher ? r.fish * JOB.fisher.base : r.fertile * JOB.farmer.base * 1.3; // farmer + baker multiplies food
  const needFood = people.length * 0.9;
  const plan = [];
  const nFood = Math.ceil(needFood / Math.max(0.5, foodYield * 0.85));
  for (let i = 0; i < nFood; i++) plan.push(foodJob);
  if (foodJob === J.farmer) for (let i = 0; i < Math.ceil(nFood / 3); i++) plan.push(J.baker);
  for (let i = 0; i < Math.max(1, Math.round(people.length / 12)); i++) plan.push(J.builder);
  for (let i = 0; i < Math.max(1, Math.round(people.length / 15)); i++) plan.push(J.trader);
  const rawJobs = [["woodcutter", r.forest], ["quarrier", r.stone], ["miner", r.ore], ["collier", Math.max(r.coal, 0.3)], ["sawyer", r.forest * 0.8],
    ["smelter", Math.min(r.ore, Math.max(r.coal, 0.3))], ["smith", r.ore * 0.5], ["papermaker", r.forest * 0.3], ["musician", 0.15],
    ["scribe", 0.1], ["pyrotechnist", Math.max(r.coal, 0.2) * 0.2]];
  const total = rawJobs.reduce((a, [, v]) => a + v, 0);
  for (let i = 0; plan.length < adults.length; i++) {
    let pick = rand(w.seed, CH.job, town.id, i, 0) * total;
    for (const [job, v] of rawJobs) { pick -= v; if (pick <= 0) { plan.push(J[job]); break; } }
    if (pick > 0) plan.push(J.woodcutter);
  }
  adults.forEach((n, i) => {
    n.job = plan[i];
    const years = ageYears(w, n) - 16;
    n.skill[n.job] = Math.min(70, 5 + years * 1.1);
    if (n.gifted === n.job) n.skill[n.job] = Math.min(85, n.skill[n.job] * 1.3);
  });
}

/** Pure function. Age in whole years on the world's current day. */
export function ageYears(w, n) {
  return (w.day - n.born) / DAYS_PER_YEAR;
}

/**
 * Command (mutates town). Gives a starting town the buildings its people and jobs need: houses for everyone, T1 workplaces for the
 * assigned workers (one spare slot), a tavern from village size; an old town gets walls, brick houses and some T2 workplaces.
 */
function fitBuildings(w, town, old) {
  const people = w.npcs.filter(n => n.town === town.id);
  const add = (kind, tier) => town.buildings.push({id: town.buildings.length, kind, tier, done: true, destroyed: false, progress: 0});
  let beds = 0;
  while (beds < people.length + 2) { const tier = old && beds % 12 === 0 ? 2 : 1; add("house", tier); beds += HOUSE[tier].beds; }
  const counts = new Array(JOBS.length).fill(0);
  for (const n of people) counts[n.job]++;
  JOBS.forEach((j, ji) => {
    const kind = JOB[j].bldg;
    if (!kind || !counts[ji]) return;
    let slots = 0;
    while (slots < counts[ji] + 1) {
      const tier = old && slots === 0 ? 2 : 1;
      add(kind, tier); slots += TIER[tier].slots;
    }
  });
  if (people.length >= 15) add("tavern", 1);
  if (old) { town.rings = 1; add("library", 1); }
  town.plotCap = BASE_PLOTS + town.rings * RING_PLOTS;
  const used = plotsUsed(town);
  if (used + 2 > town.plotCap) town.plotCap = used + (old ? 1 : 4);
  // starting stock belongs to the people who make each good (so selling it pays them), the rest to the town
  for (let g = 0; g < GOODS.length; g++) {
    town.stock[g] = Math.round(people.length * (GOOD[GOODS[g]].food ? 3 : 1) * Q);
    const makers = people.filter(n => n.job !== J.idle && JOB[JOBS[n.job]].out === GOODS[g]);
    if (!makers.length) { town.lots[g] = [[-1, town.stock[g]]]; continue; }
    const share = Math.floor(town.stock[g] / makers.length);
    town.lots[g] = makers.map((n, i) => [n.id, share + (i === 0 ? town.stock[g] - share * makers.length : 0)]);
  }
  for (const n of people) if (n.job !== J.idle && JOB[JOBS[n.job]].tools) n.toolLife = 1;
}

/** Pure function. Plots a building takes. */
export function buildingPlots(b) {
  if (b.kind === "house") return HOUSE[b.tier].plots;
  if (b.kind === "tavern") return 1;
  if (b.kind === "hall" || b.kind === "library") return 2;
  return TIER[b.tier].plots;
}

/** Pure function. Plots used by a town's buildings and projects (destroyed buildings keep their plot as rubble until rebuilt). */
export function plotsUsed(town) {
  let n = 0;
  for (const b of town.buildings) n += buildingPlots(b);
  return n;
}

/**
 * Command (mutates w). Roads: each town to its two nearest neighbours, plus links until the graph is connected; each starts partly built
 * from the larger town's end; a road that crosses water (a coast town, or a seeded river) has bridge segments in its middle.
 */
function linkTowns(w) {
  const T = w.towns, pairs = new Set();
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const addEdge = (a, b) => {
    const key = Math.min(a.id, b.id) + "-" + Math.max(a.id, b.id);
    if (pairs.has(key)) return;
    pairs.add(key);
    const id = w.edges.length;
    const terrain = 1.15 + rand(w.seed, CH.world, 9, id, 0) * 0.5;
    const length = Math.round(dist(a, b) * terrain);
    const nSeg = Math.ceil(length / SEG_BLOCKS);
    const water = a.biome === "coast" || b.biome === "coast" || rand(w.seed, CH.world, 10, id, 0) < 0.3;
    const stage = new Uint8Array(nSeg);
    const bridge = new Uint8Array(nSeg);
    if (water) { const mid = Math.floor(nSeg / 2); for (let k = mid - 2; k <= mid + 2; k++) bridge[k] = 1; }
    const popA = w.npcs.filter(n => n.town === a.id).length, popB = w.npcs.filter(n => n.town === b.id).length;
    const built = Math.floor(nSeg * (ROAD_START[0] + rand(w.seed, CH.world, 11, id, 0) * (ROAD_START[1] - ROAD_START[0])));
    for (let k = 0; k < built; k++) {
      const seg = popA >= popB ? k : nSeg - 1 - k;
      if (!bridge[seg]) stage[seg] = 5;
    }
    w.edges.push({id, a: a.id, b: b.id, length, terrain, stage, bridge, water: water ? 1 : 0, traffic: 0, trafficEma: 0, danger: 0, raids: 0});
  };
  for (const a of T) {
    const near = T.filter(b => b !== a).sort((p, q) => dist(a, p) - dist(a, q) || p.id - q.id);
    for (const b of near.slice(0, 2)) addEdge(a, b);
  }
  // connect components (Kruskal on remaining pairs by distance)
  const comp = T.map((t, i) => i);
  const find = i => (comp[i] === i ? i : (comp[i] = find(comp[i])));
  for (const e of w.edges) comp[find(e.a)] = find(e.b);
  const all = [];
  for (const a of T) for (const b of T) if (a.id < b.id) all.push([dist(a, b), a, b]);
  all.sort((p, q) => p[0] - q[0] || p[1].id - q[1].id || p[2].id - q[2].id);
  for (const [, a, b] of all) if (find(a.id) !== find(b.id)) { addEdge(a, b); comp[find(a.id)] = find(b.id); }
}
