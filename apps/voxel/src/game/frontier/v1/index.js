// Frontier iteration v1 behind the adapter (../adapter.js): create, step, snapshot, events, hash, save/load, command.
import {createWorld, ageYears, plotsUsed} from "./world.js";
import {stepDay, decayTraffic, roadProgress} from "./sim.js";
import {GOODS, JOBS, J, Q, DAYS_PER_YEAR, YOUTH_AGE, HAZARDS, STAGES} from "./data.js";

/** Kind of each job for the harness's goods-trade metrics (adapter SNAPSHOT.jobKinds; idle is never listed in town.jobs). */
const JOB_KINDS = {woodcutter: "goods", quarrier: "goods", miner: "goods", collier: "goods", sawyer: "goods", smelter: "goods", smith: "goods", papermaker: "goods", pyrotechnist: "goods", farmer: "food", fisher: "food", baker: "food", scribe: "service", musician: "service", builder: "service", trader: "service", guard: "service"};

/** Pure function. Generic snapshot (adapter SNAPSHOT) of a v1 world. Jobs count working-age residents and leave out idle people. */
export function snapshotOf(w) {
  const towns = w.towns.map(t => {
    const res = w.living.filter(n => n.town === t.id && n.camp < 0);
    const jobs = {};
    let wealth = t.treasury;
    for (const n of res) {
      wealth += n.coin;
      if (ageYears(w, n) >= YOUTH_AGE && n.job !== J.idle) jobs[JOBS[n.job]] = (jobs[JOBS[n.job]] || 0) + 1;
    }
    for (const b of t.bounties) wealth += b.escrow;
    return {id: t.id, name: t.name, x: t.x, z: t.z, biome: t.biome, stage: STAGES[t.stage], pop: res.length, alive: t.alive, jobs,
      stock: Object.fromEntries(GOODS.map((g, i) => [g, t.stock[i] / Q])), price: Object.fromEntries(GOODS.map((g, i) => [g, +t.price[i].toFixed(2)])),
      treasury: t.treasury, plots: {cap: t.plotCap, used: plotsUsed(t)}, rings: t.rings,
      bounties: t.bounties.filter(b => !b.filled).map(b => ({kind: b.kind, text: b.text, reward: b.reward})),
      wealth, produced: Object.fromEntries(GOODS.map((g, i) => [g, t.produced[i] / Q])),
      buildings: t.buildings.filter(b => b.done && !b.destroyed).length, ruined: t.buildings.filter(b => b.destroyed).length,
      shelf: t.shelf.length, performer: t.performer >= 0 ? t.performer : null};
  });
  const coins = w.living.filter(n => n.alive).map(n => n.coin);
  return {iteration: "v1", day: w.day, daysPerYear: DAYS_PER_YEAR, towns, jobKinds: JOB_KINDS,
    edges: w.edges.map(e => ({id: e.id, a: e.a, b: e.b, length: e.length, progress: roadProgress(e), traffic: e.traffic / Q})),
    people: {alive: coins.length, births: w.stats.births, deaths: w.stats.deaths, starved: w.stats.starved, coins},
    camps: w.camps.map(c => ({edge: c.edge, members: c.members.length, raids: c.raids})),
    money: moneyOf(w)};
}

/** Pure function. All coin in the world: people (alive; the dead hold none), treasuries, bounty escrow. Constant in v1 (closed supply). */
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
  for (const c of w.caravans) for (const [i, q] of c.cargo) g[i] += q;
  for (const c of w.camps) c.loot.forEach((v, i) => (g[i] += v));
  return g;
}

/** Pure function. 32-bit FNV hash over the full world state (JSON of save()), used for determinism tests. */
export function hashWorld(w) {
  const text = JSON.stringify(saveWorld(w));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Pure function. Plain-JSON copy of a world (typed arrays become arrays tagged with their type). */
export function saveWorld(w) {
  return JSON.parse(JSON.stringify(w, (k, v) => {
    if (k === "living") return undefined; // rebuilt on load from npcs
    if (v instanceof Float64Array) return {$f64: Array.from(v)};
    if (v instanceof Uint8Array) return {$u8: Array.from(v)};
    return v;
  }));
}

/** Pure function. A world back from saveWorld JSON. */
export function loadWorld(json) {
  const w = JSON.parse(JSON.stringify(json), (k, v) => {
    if (v && v.$f64) return Float64Array.from(v.$f64);
    if (v && v.$u8) return Uint8Array.from(v.$u8);
    return v;
  });
  w.living = w.npcs.filter(n => n.alive);
  return w;
}

/**
 * Command factory. A sim object around a v1 world (adapter interface).
 */
function wrap(w) {
  return {
    world: w,
    step(days) { for (let i = 0; i < days; i++) { stepDay(w); decayTraffic(w); } },
    snapshot: () => snapshotOf(w),
    events: (from = 0) => w.events.slice(from),
    eventCount: () => w.events.length,
    hash: () => hashWorld(w),
    save: () => saveWorld(w),
    command(cmd) {
      if (cmd.kind === "hazard") return forceHazard(w, cmd);
      throw new Error("frontier v1: unknown command " + cmd.kind);
    },
  };
}

/** Command. Debug: forces a hazard on a town (only one its biome allows; the biome rule holds even for debug). */
function forceHazard(w, cmd) {
  const t = w.towns[cmd.town];
  const row = HAZARDS.find(h => h.kind === cmd.hazard && h.biome === t.biome);
  if (!row) throw new Error("frontier v1: " + cmd.hazard + " cannot happen in " + t.biome + " town " + t.name);
  w.forced = w.forced || [];
  w.forced.push({day: w.day, town: t.id, kind: cmd.hazard});
  return true;
}

/** Frontier iteration v1 (report agents/reports/frontier295.md). */
export const v1 = {
  id: "v1",
  describe: "Frontier v1: day-step macro sim, 18 jobs, 13 goods, consignment market, traders, staged roads, biome hazards, camps, culture",
  create(seed, options = {}) {
    const w = createWorld(seed, options);
    w.living = w.npcs.filter(n => n.alive);
    for (const t of w.towns) t.stock.forEach((v, i) => (w.ledger.produced[i] += v));
    return wrap(w);
  },
  load: json => wrap(loadWorld(json)),
};
