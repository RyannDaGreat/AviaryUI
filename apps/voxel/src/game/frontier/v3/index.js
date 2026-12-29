// Frontier iteration v3 behind the adapter (../adapter.js): create, step, snapshot, events, hash, save/load, command.
import {createWorld, ageOf} from "./world.js";
import {stepDay, allocate, residents, roadProgress, plotsUsed, tripDays} from "./sim.js";
import {travellersOf} from "../travellers.js";
import {damageRoad, roadworksOf} from "../roads.js";
import {playerCommand} from "./player.js";
import {kinOf} from "../viewkin.js";
import {GOODS, JOBS, J, Q, DAYS_PER_YEAR, WORK_AGE, HAZARDS, STAGES, WORKPLACE_SLOTS, JOB, HOUSE_BEDS, FESTIVAL_NOTICE} from "./data.js";

/** Starting skill: years in the job since WORK_AGE times this, at most START_SKILL_MAX (an old hand, not yet a master). */
const SKILL_PER_YEAR = 1.2, START_SKILL_MAX = 60;

/** Kind of each job for the harness's goods-trade metrics (adapter SNAPSHOT.jobKinds; idle is never listed in town.jobs). */
const JOB_KINDS = {woodcutter: "goods", sawyer: "goods", quarrier: "goods", miner: "goods", smith: "goods", papermaker: "goods", pyrotechnist: "goods", farmer: "food", fisher: "food", baker: "food", scribe: "service", builder: "service", trader: "service", guard: "service", musician: "service"};

/** Pure function. Generic snapshot (adapter SNAPSHOT) of a v3 world. Jobs count working-age residents and leave out idle people. */
export function snapshotOf(w) {
  const towns = w.towns.map(t => {
    const res = w.living.filter(n => n.alive && n.town === t.id);
    const jobs = {};
    let wealth = t.treasury;
    for (const n of res) {
      wealth += n.coin;
      if (ageOf(w, n) >= WORK_AGE[0] && n.job !== J.idle) jobs[JOBS[n.job]] = (jobs[JOBS[n.job]] || 0) + 1;
    }
    for (const b of t.bounties) wealth += b.escrow;
    let work = 0; for (const j in t.workplaces) work += t.workplaces[j];
    return {id: t.id, name: t.name, x: t.x, z: t.z, biome: t.biome, stage: STAGES[t.stage], pop: res.length, alive: t.alive, jobs,
      stock: Object.fromEntries(GOODS.map((g, i) => [g, t.stock[i] / Q])), price: Object.fromEntries(GOODS.map((g, i) => [g, +t.price[i].toFixed(2)])),
      treasury: t.treasury, plots: {cap: t.plotCap, used: plotsUsed(t)}, rings: t.rings,
      bounties: t.bounties.filter(b => !b.filled).map(b => ({id: b.id, kind: b.kind, text: b.text, reward: b.reward})),
      wealth, produced: Object.fromEntries(GOODS.map((g, i) => [g, t.produced[i] / Q])), beds: t.houses * HOUSE_BEDS, workplaces: work,
      venue: t.venue, library: t.library, shelf: t.shelf.length, performers: t.performers.length, level: +t.level.toFixed(3),
      buildings: {houses: t.houses, ruinedHouses: t.ruinedHouses, workplaces: jobCounts(t.workplaces), ruinedWorkplaces: jobCounts(t.ruinedWork),
        venue: t.venue, venueRuined: t.venueRuined, library: t.library, rings: t.rings, plotCap: t.plotCap,
        underway: t.projects.filter(p => p.kind !== "road" && p.kind !== "repair").map(p => (p.kind === "workplace" ? JOBS[p.job] : p.kind)),
        progress: t.projects.map(p => projectView(p, stallOf(w, t, p)))}}; // optional view field (as v7): every project's days done, so the demo draws no scaffolding on a building nobody has begun
  });
  const coins = w.living.filter(n => n.alive).map(n => n.coin);
  return {iteration: "v3", day: w.day, daysPerYear: DAYS_PER_YEAR, towns, jobKinds: JOB_KINDS,
    edges: w.edges.map(e => ({id: e.id, a: e.a, b: e.b, length: e.length, progress: roadProgress(e), traffic: e.trafficEma, segments: e.built.slice(), water: e.water, days: tripDays(e)})), // days: trip days at the road as it is now (the sim's own tripDays)
    roadworks: roadworksOf(w), // optional view field: the road stretches under construction (roads.js)
    travellers: travellersOf(w, {GOODS, JOBS, Q, tripDays, ageOf, noticeDays: FESTIVAL_NOTICE}), // optional view field: every journey under way (travellers.js)
    people: {alive: coins.length, births: w.stats.births, deaths: w.stats.deaths, starved: w.stats.starved, coins},
    camps: w.camps.filter(c => c.cleared < 0).map(c => ({edge: c.edge, strength: +Math.max(0, c.strength).toFixed(2)})),
    money: moneyOf(w)};
}

/** What a short good is called in a reason a player reads ("no planks"). */
const GOOD_WORDS = {plank: "planks", stone: "stone", wood: "wood", tools: "tools", ore: "ore", fireworks: "fireworks", paper: "paper"};

/**
 * Query. Why project p of town t makes no progress right now, or null: "no planks" (materials not all in the store yet), "no builders" (the town has none).
 * @example stallOf({living: []}, {id: 0}, {ready: false, need: {plank: 300, stone: 0}}) // "no planks"
 */
function stallOf(w, t, p) {
  if (!p.ready) return "no " + Object.keys(p.need).filter(g => p.need[g] > 0).map(g => GOOD_WORDS[g] ?? g).join(" or ");
  return w.living.some(n => n.alive && n.town === t.id && n.job === J.builder) ? null : "no builders";
}

/** Stage thirds: a project is begun below this share done, under way below the next, nearly done after. */
const STAGE_THIRDS = [1 / 3, 2 / 3];

/**
 * Pure function. A project as the demo draws it rising: kind, name, labor days done and needed, stage 0 staked (no work done yet) | 1 begun | 2 under way | 3 nearly done (thirds of its labor).
 * `stalled` is why nothing is being built on it (see stallOf), or null.
 * @example projectView({id: 3, kind: "house", labor: 6, done: 4, ready: true}, null) // {id: 3, kind: "house", name: "house", edge: null, daysDone: 4, daysTotal: 6, stage: 3, stalled: null}
 */

function projectView(p, stalled) {
  const name = p.kind === "workplace" ? JOBS[p.job] : p.kind === "repair" ? "repair " + p.what : p.kind;
  const stage = p.done <= 0 ? 0 : p.done < p.labor * STAGE_THIRDS[0] ? 1 : p.done < p.labor * STAGE_THIRDS[1] ? 2 : 3;
  return {id: p.id, kind: p.kind, name, edge: p.edge ?? null, daysDone: +p.done.toFixed(2), daysTotal: p.labor, stage, stalled};
}

/** Pure function. Workplace counts keyed by job name instead of job index. @example jobCounts({7: 2}) // {smith: 2} */
function jobCounts(byIndex) { const out = {}; for (const j in byIndex) if (byIndex[j] > 0) out[JOBS[+j]] = byIndex[j]; return out; }

/** Pure function. All coin: people (the dead hold none), treasuries, bounty escrow. Constant in v3 (closed supply). */
export function moneyOf(w) {
  let m = 0;
  for (const n of w.npcs) m += n.coin;
  for (const t of w.towns) { m += t.treasury; for (const b of t.bounties) m += b.escrow; }
  return m;
}

/** Pure function. Goods everywhere (town stock, caravan cargo, camp loot) per good, centi-units. */
export function goodsOf(w) {
  const g = new Array(GOODS.length).fill(0);
  for (const t of w.towns) t.stock.forEach((v, i) => (g[i] += v));
  for (const c of w.caravans) g[c.good] += c.q;
  for (const c of w.camps) c.loot.forEach((v, i) => (g[i] += v));
  return g;
}

/** Pure function. 32-bit FNV hash over the full world state (its JSON), used by determinism tests. */
export function hashWorld(w) {
  const text = JSON.stringify(saveWorld(w));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Pure function. Plain-JSON copy of a world (the living list is rebuilt on load). */
export function saveWorld(w) {
  return JSON.parse(JSON.stringify(w, (k, v) => (k === "living" ? undefined : v)));
}

/** Pure function. A world back from saveWorld JSON. */
export function loadWorld(json) {
  const w = JSON.parse(JSON.stringify(json));
  w.living = w.npcs.filter(n => n.alive);
  return w;
}

/** Command factory. A sim object around a v3 world (adapter interface). */
function wrap(w) {
  return {
    world: w,
    step(days) { for (let i = 0; i < days; i++) stepDay(w); },
    snapshot: () => snapshotOf(w),
    events: (from = 0) => w.events.slice(from),
    eventCount: () => w.events.length,
    hash: () => hashWorld(w),
    save: () => saveWorld(w),
    people: townId => w.living.filter(n => n.alive && n.town === townId).map(n => ({id: n.id, name: n.name + " " + n.fam, job: JOBS[n.job], age: Math.floor(ageOf(w, n)), away: n.away >= 0 || n.away === -2, performer: w.towns[n.town].performers.includes(n.id), coin: Math.round(n.coin), kin: kinOf(n, w.npcs, r => ageOf(w, r))})), // kin and coin: optional view fields for what a resident says (world/thoughts.js)
    command(cmd) {
      if (cmd.kind === "damage_road") return damageRoad(w, cmd); // roads.js: {kind, edge, segments}
      if (cmd.kind !== "hazard") return playerCommand(w, cmd); // player_trade, player_pay, player_fill_bounty, player_clear_camp (player.js)
      const t = w.towns[cmd.town];
      if (!HAZARDS.some(h => h.kind === cmd.hazard && h.biome === t.biome)) throw new Error("frontier v3: " + cmd.hazard + " cannot happen in " + t.biome + " town " + t.name);
      w.forced.push({town: t.id, kind: cmd.hazard});
      return true;
    },
  };
}

/**
 * Command (mutates the new world). Runs the job board once with everyone placed, gives starting skill from years worked and a
 * workshop per WORKPLACE_SLOTS workers already in a job.
 */
function settle(w) {
  const res = residents(w);
  for (const t of w.towns) {
    allocate(w, t, res[t.id], true);
    const L = new Array(JOBS.length).fill(0);
    for (const n of res[t.id]) {
      if (n.job === J.idle) continue;
      L[n.job]++;
      n.skill[n.job] = Math.min(START_SKILL_MAX, (ageOf(w, n) - WORK_AGE[0]) * SKILL_PER_YEAR);
    }
    for (let j = 0; j < JOBS.length; j++) if (JOB[JOBS[j]].out && L[j] >= 2) t.workplaces[j] = Math.floor(L[j] / WORKPLACE_SLOTS);
  }
}

/** Frontier iteration v3 (report agents/reports/frontier295.md section 20). */
export const v3 = {
  id: "v3",
  describe: "Frontier v3: v2 plus regional goods sites (richness squared, weak falloff), guild crafts, standing orders between towns, firewood gathered by households",
  create(seed, options = {}) {
    const w = createWorld(seed, options);
    w.living = w.npcs.filter(n => n.alive);
    settle(w);
    return wrap(w);
  },
  load: json => wrap(loadWorld(json)),
};
