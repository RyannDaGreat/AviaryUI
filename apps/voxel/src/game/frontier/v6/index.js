// Frontier iteration v6 (report section 23; copied from v5) behind the adapter (../adapter.js): create, step, snapshot, events, hash, save/load, command.
import {createWorld, ageOf} from "./world.js";
import {stepDay, allocate, residents, roadProgress, plotsUsed, want, tripDays} from "./sim.js";
import {travellersOf} from "../travellers.js";
import {damageRoad, roadworksOf} from "../roads.js";
import {playerCommand} from "./player.js";
import {kinOf} from "../viewkin.js";
import {roadDanger} from "./mind.js";
import {GOODS, JOBS, J, Q, DAYS_PER_YEAR, WORK_AGE, HAZARDS, STAGES, WORKPLACE_SLOTS, JOB, HOUSE_BEDS, FAMINE_STORM_U, FOOD_WORKS, FESTIVAL_NOTICE} from "./data.js";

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
      want: Object.fromEntries(GOODS.map((g, i) => [g, +want(t, i).toFixed(3)])), // v4 optional view field: units the town wants in store
      bounties: t.bounties.filter(b => !b.filled).map(b => ({id: b.id, kind: b.kind, text: b.text, reward: b.reward})),
      ...rolesOf(w, t, res), // v6 optional view fields: specialization (mean main-role share), distinct roles, finer role counts
      wealth, produced: Object.fromEntries(GOODS.map((g, i) => [g, t.produced[i] / Q])), beds: t.houses * HOUSE_BEDS, workplaces: work,
      venue: t.venue, library: t.library, shelf: t.shelf.length, performers: t.performers.length, level: +t.level.toFixed(3),
      buildings: {houses: t.houses, ruinedHouses: t.ruinedHouses, workplaces: jobCounts(t.workplaces), ruinedWorkplaces: jobCounts(t.ruinedWork),
        venue: t.venue, venueRuined: t.venueRuined, library: t.library, rings: t.rings, plotCap: t.plotCap, works: FOOD_WORKS.slice(0, t.works).map(x => x.name), // v5 optional view field
        underway: t.projects.filter(p => p.kind !== "road" && p.kind !== "repair").map(p => (p.kind === "workplace" ? JOBS[p.job] : p.kind === "works" ? FOOD_WORKS[p.tier].name : p.kind))}};
  });
  const coins = w.living.filter(n => n.alive).map(n => n.coin);
  return {iteration: "v6", day: w.day, daysPerYear: DAYS_PER_YEAR, towns, jobKinds: JOB_KINDS,
    edges: w.edges.map(e => ({id: e.id, a: e.a, b: e.b, length: e.length, progress: roadProgress(e), traffic: e.trafficEma, segments: e.built.slice(), water: e.water, days: tripDays(e)})), // days: trip days at the road as it is now (the sim's own tripDays)
    roadworks: roadworksOf(w), // optional view field: the road stretches under construction (roads.js)
    travellers: travellersOf(w, {GOODS, JOBS, Q, tripDays, ageOf, noticeDays: FESTIVAL_NOTICE}), // optional view field: every journey under way (travellers.js)
    people: {alive: coins.length, births: w.stats.births, deaths: w.stats.deaths, starved: w.stats.starved, coins},
    camps: w.camps.filter(c => c.cleared < 0).map(c => ({edge: c.edge, strength: +Math.max(0, c.strength).toFixed(2)})),
    money: moneyOf(w)};
}

/**
 * Pure function. A town's division of labour (v6): specialization = mean main-role share of its working people (1 = everyone full
 * time in one role), roles = distinct roles worked (finer roles and side roles count), finer = people per finer role.
 */
function rolesOf(w, t, res) {
  const seen = new Set(), finer = {}; let share = 0, k = 0;
  for (const n of res) {
    if (n.job === J.idle || ageOf(w, n) < WORK_AGE[0]) continue;
    share += n.side ? 1 - n.side.share : 1; k++;
    seen.add(n.finer || JOBS[n.job]); if (n.side) seen.add(JOBS[n.side.job]);
    if (n.finer) finer[n.finer] = (finer[n.finer] || 0) + 1;
  }
  return {specialization: k ? +(share / k).toFixed(3) : null, roles: seen.size, finer};
}

/** Pure function. Workplace counts keyed by job name instead of job index. @example jobCounts({7: 2}) // {smith: 2} */
function jobCounts(byIndex) { const out = {}; for (const j in byIndex) if (byIndex[j] > 0) out[JOBS[+j]] = byIndex[j]; return out; }

/** Pure function. All coin: people (the dead hold none), treasuries, bounty escrow. Constant in v3 (closed supply). */
export function moneyOf(w) {
  let m = 0;
  for (const n of w.npcs) m += n.coin;
  for (const t of w.towns) { m += t.treasury; for (const b of t.bounties) m += b.escrow; for (const p of t.projects) m += p.coin || 0; } // v5: works projects hold their coin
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

/**
 * Pure function. What a person has on their mind (v6 view field for the demo's speech and inspector): traits, control group or not,
 * current plan, the job they believe pays best and what they believe it pays, the roads they fear, ties, latest memories (event index
 * and kind), own tools (days left), trust in the player.
 */
function mindOf(w, n) {
  let bj = -1; for (let j = 0; j < JOBS.length; j++) if (j !== J.idle && (bj < 0 || n.bp[j] > n.bp[bj])) bj = j;
  const roads = Object.keys(n.br).map(e => ({edge: +e, danger: +roadDanger(n.br[e], w.day).toFixed(2)})).filter(r => r.danger >= 0.05);
  return {traits: {bold: +n.tr.bold.toFixed(2), greed: +n.tr.greed.toFixed(2), social: +n.tr.social.toFixed(2)}, naive: n.naive,
    plan: n.plan ? {...n.plan, job: n.plan.job >= 0 ? JOBS[n.plan.job] : undefined} : null, bestJob: JOBS[bj], bestJobPay: +n.bp[bj].toFixed(2),
    payHere: n.job !== J.idle ? +n.bp[n.job].toFixed(2) : 0, roads, ties: Object.keys(n.ties).length, memories: n.mem.slice(), tools: n.tool, player: +n.pt.toFixed(2)};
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
    people: townId => w.living.filter(n => n.alive && n.town === townId).map(n => ({id: n.id, name: n.name + " " + n.fam, job: JOBS[n.job], age: Math.floor(ageOf(w, n)), away: n.away >= 0 || n.away === -2, performer: w.towns[n.town].performers.includes(n.id), hunger: +n.hunger.toFixed(3), fear: +n.fear.toFixed(3), kin: kinOf(n, w.npcs, r => ageOf(w, r)),
      roles: n.job === J.idle ? [] : [{role: n.finer || JOBS[n.job], share: +(n.side ? 1 - n.side.share : 1).toFixed(2)}, ...(n.side ? [{role: JOBS[n.side.job], share: +n.side.share.toFixed(2)}] : [])],
      mind: mindOf(w, n)})), // v6 optional view fields: roles (time budget) and what is on their mind
    command(cmd) {
      if (cmd.kind === "famine") { // v4: forced blight plus the worst storm of the town's biome kind, if its biome has one (tornadoes stay in plains)
        const t = w.towns[cmd.town], h = HAZARDS.find(x => x.biome === t.biome && x.kind !== "blight");
        w.forced.push({town: t.id, kind: "blight"});
        if (h) w.forced.push({town: t.id, kind: h.kind, u: FAMINE_STORM_U});
        return true;
      }
      if (cmd.kind === "damage_road") return damageRoad(w, cmd); // roads.js: {kind, edge, segments}
      if (cmd.kind !== "hazard") return playerCommand(w, cmd); // player_trade, player_pay, player_fill_bounty, player_clear_camp (player.js)
      const t = w.towns[cmd.town];
      if (!HAZARDS.some(h => h.kind === cmd.hazard && h.biome === t.biome)) throw new Error("frontier v5: " + cmd.hazard + " cannot happen in " + t.biome + " town " + t.name);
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
export const v6 = {
  id: "v6",
  describe: "Frontier v6 (report section 23): v5 with smart people (own noisy beliefs, gossip, plans, apprentices, own tools, escorts, bandits that pick rich cargo; a naive tenth as control); v5 (report section 22): v4 plus food works (mill, granary, irrigation, plough teams) that free food labor, trade before work, goods bought from a cheaper neighbour, no standing orders; v4 (report section 21) is v3 plus household comforts, exports only to real buyers, hunger and fear per person, need-ordered slots, pushed moves with causes, blight; v3 is regional goods sites (richness squared, weak falloff), guild crafts, standing orders between towns, firewood gathered by households",
  create(seed, options = {}) {
    const w = createWorld(seed, options);
    w.living = w.npcs.filter(n => n.alive);
    settle(w);
    return wrap(w);
  },
  load: json => wrap(loadWorld(json)),
};
