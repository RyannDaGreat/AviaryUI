// Frontier iteration v9 (owner decision 2026-12-30: no central payer; see economy.js, commons.js, credit.js) behind the adapter (../adapter.js): create, step, snapshot, events, hash, save/load, command. Copied from v8 (which was copied from v7, report section 24).
import {createWorld, ageOf} from "./world.js";
import {larderOf, mealsOf, nameOf, dayOf, allocate, residents, roadProgress, plotsUsed, want, householdsOf, prehistory, endowFounders, startMarriages, houseIds, tripDays, ringProtection} from "./sim.js";
import {stallOf} from "./stall.js";
import {damageBuilding} from "./damage.js";
import {travellersOf} from "../travellers.js";
import {damageRoad, roadworksOf} from "../roads.js";
import {possessCommand, sheetOf, practisingIn} from "./possess.js";
import {setJobSkill} from "./skills.js";
import {playerCommand} from "./player.js";
import {kinOf} from "../viewkin.js";
import {roadDanger} from "./mind.js";
import {projectText} from "./projects.js";
import {recordOutcome} from "./outcome.js";
import {pathsOn, walkCreditOn, parseRows, parsePersons, recordWalk, recordTimes, tripsOf, tripsIndex, pathFieldsOf} from "./paths.js";
import {TRAITS} from "./identity.js";
import {reviveActivities, KINDS} from "./activity.js";
import {tasteView} from "./taste.js";
import {householdView} from "./goods.js";
import {split, practisedIn, knowTrades, inheritBeliefs} from "./beliefs.js";
import {ID, ADULT_AGE, GOODS, JOBS, J, Q, DAYS_PER_YEAR, WORK_AGE, HAZARDS, STAGES, WORKPLACE_SLOTS, JOB, HOUSE_BEDS, FAMINE_STORM_U, FOOD_WORKS, FESTIVAL_NOTICE} from "./data.js";

/** Starting skill: years in the job since WORK_AGE times this, at most START_SKILL_MAX (an old hand, not yet a master). */
const SKILL_PER_YEAR = 1.2, START_SKILL_MAX = 60;

/** Kind of each job for the harness's goods-trade metrics (adapter SNAPSHOT.jobKinds; idle is never listed in town.jobs). */
const JOB_KINDS = {woodcutter: "goods", sawyer: "goods", quarrier: "goods", miner: "goods", smith: "goods", papermaker: "goods", pyrotechnist: "goods", farmer: "food", fisher: "food", baker: "food", scribe: "service", builder: "service", trader: "service", guard: "service", musician: "service"};

/**
 * Pure function. Who lives where in a town, for the demo world's houses: each resident with the id of the house they live in (null: no house), their bed slot there (null: no bed),
 * age in whole years, the id of their spouse and their coin.
 * @param {object} w - world @param {object} t - town @param {object[]} res - the town's living residents
 * @returns {Array<{id: number, age: number, house: number|null, bed: number|null, partner: number|null, coin: number}>}
 */
function residentsOf(w, t, res) {
  const ids = houseIds(t);
  return res.map(n => ({id: n.id, age: Math.floor(ageOf(w, n)), house: n.home >= 0 ? ids[n.home] ?? null : null, bed: n.bed >= 0 ? n.bed : null, partner: n.spouse >= 0 && w.npcs[n.spouse].alive ? n.spouse : null, coin: n.coin}));
}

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
      wealth, produced: Object.fromEntries(GOODS.map((g, i) => [g, t.produced[i] / Q])), beds: t.houses * HOUSE_BEDS, ...(t.blightUntil >= 0 ? {blightUntil: t.blightUntil} : {}), workplaces: work, // blightUntil is absent while there is no blight (the sweep's hard-fail check flags a negative number)
      venue: t.venue, library: t.library, shelf: t.shelf.length, performers: t.performers.length, level: +t.level.toFixed(3),
      households: householdsOf(w, res).map(f => ({head: f[0].id, members: f.map(n => n.id), home: f[0].home >= 0 ? houseIds(t)[f[0].home] ?? null : null, beds: f.map(n => (n.bed >= 0 ? n.bed : null)), ...(ID.goods.on ? householdView(f, f.reduce((s, n) => s + mealsOf(ageOf(w, n)), 0)) : {})})), // v8 goods.js: store, coin, days of food; v7 H1 optional view field (home: building id; bed null: sleeps outside)
      residents: residentsOf(w, t, res), // v7 optional view field for the demo world's houses: who lives where (see residentsOf)
      buildings: {houses: t.houses, ruinedHouses: t.ruinedHouses, workplaces: jobCounts(t.workplaces), ruinedWorkplaces: jobCounts(t.ruinedWork),
        venue: t.venue, venueRuined: t.venueRuined, library: t.library, rings: t.rings, ringProtection: +ringProtection(t).toFixed(3), plotCap: t.plotCap, works: FOOD_WORKS.slice(0, t.works).map(x => x.name), // v5 optional view field
        underway: t.projects.filter(p => p.kind !== "road" && p.kind !== "repair").map(p => (p.kind === "workplace" ? JOBS[p.job] : p.kind === "works" ? FOOD_WORKS[p.tier].name : p.kind)),
        progress: t.projects.map(p => projectView(p, stallOf(w, t, p))), // v7 optional view field: every project's stage (repairs and road stretches included)
        list: t.built.filter(b => !b.ruined).map(b => ({id: b.id, kind: b.kind, job: b.job >= 0 ? JOBS[b.job] : null, event: b.ev, damage: b.damage || 0}))}, // v7 N1 optional view field: standing buildings, each with the event that built it
      status: t.alive ? "alive" : "abandoned", abandonedDay: t.abandoned ?? null, ...(pathsOn() ? pathFieldsOf(t) : {})}; // v7 optional view fields: dead towns stay listed with their id; paths.js: the made paths and the crossings, only with the paths switch on
  });
  const coins = w.living.filter(n => n.alive).map(n => n.coin);
  return {iteration: "v9", day: w.day, daysPerYear: DAYS_PER_YEAR, towns, jobKinds: JOB_KINDS,
    edges: w.edges.map(e => ({id: e.id, a: e.a, b: e.b, length: e.length, progress: roadProgress(e), traffic: e.trafficEma, segments: e.built.slice(), water: e.water, days: tripDays(e)})), // days: trip days at the road as it is now (the sim's own tripDays)
    roadworks: roadworksOf(w), // optional view field: the road stretches under construction (roads.js)
    travellers: travellersOf(w, {GOODS, JOBS, Q, tripDays, ageOf, noticeDays: FESTIVAL_NOTICE}), // optional view field: every journey under way (travellers.js)
    people: {alive: coins.length, births: w.stats.births, deaths: w.stats.deaths, starved: w.stats.starved, coins},
    camps: w.camps.filter(c => c.cleared < 0).map(c => ({id: c.id, edge: c.edge, strength: +Math.max(0, c.strength).toFixed(2), event: c.event, leader: c.leader >= 0 ? c.leader : null, // v7 P1 optional view fields: the bandits
      members: c.members.map(id => { const n = w.npcs[id]; return {id, name: nameOf(n), fromTown: n.origin, job: JOBS[n.jobBefore ?? J.idle], joined: n.joinEv, why: n.joinWhy >= 0 ? n.joinWhy : null}; })})),
    homesteads: [], // v7 H2 optional view field: households outside any town (none are founded yet; the list exists for the harness)
    money: moneyOf(w)};
}

/**
 * Pure function. A project as the demo draws it rising (v7): kind, labor days done and needed, share of materials gathered, stage
 * 0 staked (materials short) | 1 materials in, work not begun | 2 under way (under half done) | 3 nearly done.
 * `stalled` is why nothing is being built on it (stall.js stallOf: "no planks", "no builders", "no builder knows how"), or null.
 * @example projectView({id: 3, kind: "house", labor: 10, done: 6, ready: true, need: {plank: 0}}, null) // {..., daysDone: 6, daysTotal: 10, stage: 3, stalled: null}
 */
function projectView(p, stalled) {
  const name = p.kind === "workplace" ? JOBS[p.job] : p.kind === "works" ? FOOD_WORKS[p.tier].name : p.kind === "repair" ? "repair " + p.what : p.kind;
  let left = 0, all = 0; for (const g in p.need) left += Math.max(0, p.need[g]);
  for (const g in p.cost0 || {}) all += p.cost0[g];
  const stage = !p.ready ? 0 : p.done <= 0 ? 1 : p.done < p.labor / 2 ? 2 : 3;
  return {id: p.id, kind: p.kind, name, edge: p.edge ?? null, daysDone: +p.done.toFixed(2), daysTotal: p.labor, materialsLeft: left / Q, materials: all ? +(1 - left / all).toFixed(3) : 1, stage, stalled, mend: p.mend ?? null};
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

/** Pure function. All coin: people (the dead hold none), treasuries, bounty escrow, works projects, and the outside account (v7). Constant. */
export function moneyOf(w) {
  let m = w.outside; // v7: coin newcomers brought in (a negative balance of the world beyond the frontier)
  for (const n of w.npcs) m += n.coin;
  for (const t of w.towns) { m += t.treasury; for (const b of t.bounties) m += b.escrow; for (const p of t.projects) m += p.coin || 0; } // v5: works projects hold their coin
  return m;
}

/** Pure function. Goods everywhere (town stock, caravan cargo, camp loot, household stores) per good, centi-units. */
export function goodsOf(w) {
  const g = new Array(GOODS.length).fill(0);
  for (const t of w.towns) t.stock.forEach((v, i) => (g[i] += v));
  for (const c of w.caravans) g[c.good] += c.q;
  for (const c of w.camps) c.loot.forEach((v, i) => (g[i] += v));
  for (const n of w.npcs) if (n.hold) n.hold.forEach((v, i) => (g[i] += v)); // goods.js: what households hold (the dead hold nothing: their store went to an heir or the town)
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
  reviveActivities(w);
  w.living = w.npcs.filter(n => n.alive);
  return w;
}

/**
 * Pure function. How a person spends their time (v8 step A view): the current block {kind, did, with, place, reason, numbers}, the kinds of the month's blocks in
 * time order, blocks by kind so far, joy (1 = usual), recent company (share of blocks with someone), the share of the month's work they did. Null before their first month.
 * @example activityOf(n) // {now: {kind: "game", did: "played dice with Emil Reed", with: 7, place: "at home", reason: "...", numbers: {...}}, week: ["work", "game", "work", "rest"], blocks: {work: 40, ...}, joy: 1.02, company: 0.4, timeShare: 1}
 */
function activityOf(n) {
  return n.activity ? {now: n.activity.view(), week: n.week.map(k => KINDS[k]), blocks: Object.fromEntries(KINDS.map((k, i) => [k, n.blocks[i]])), joy: +n.joy.toFixed(2), company: +n.company.toFixed(2), timeShare: n.timeShare} : null;
}

/**
 * Pure function. What a person has on their mind (v6 view field for the demo's speech and inspector): traits, control group or not,
 * current plan, the job they believe pays best and what they believe it pays, the roads they fear (roads: [{edge, danger}], danger 0.05 or more), who else practises each trade in their town (practising), ties, latest memories (event index
 * and kind), own tools (days left), trust in the player.
 */
function mindOf(w, n) {
  const beliefs = split(n), best = beliefs.known.reduce((a, b) => (!a || b.pay > a.pay ? b : a), null); // only what they know
  const roads = Object.keys(n.br).map(e => ({edge: +e, danger: +roadDanger(n.br[e], w.day).toFixed(2)})).filter(r => r.danger >= 0.05);
  return {traits: Object.fromEntries(TRAITS.map(k => [k, +n.tr[k].toFixed(2)])), naive: n.naive, identity: identityOf(w, n),
    activity: activityOf(n), food: tasteView(n), plan: n.plan ? {...n.plan, job: n.plan.job >= 0 ? JOBS[n.plan.job] : undefined} : null, bestJob: best ? best.job : null, bestJobPay: best ? best.pay : null, beliefs,
    goal: n.projects.length ? ownProjectView(w, n.projects[0]) : null, projects: n.projects.map(p => ownProjectView(w, p)), // v7 V1: goal = the first project; v8: all of them
    roads, practising: n.town >= 0 ? practisingIn(w, w.towns[n.town], n) : {}, lastReason: n.reason >= 0 ? {text: w.events[n.reason].text, event: n.reason, kind: w.events[n.reason].kind, day: w.events[n.reason].day} : null};
}

/**
 * Pure function. v7: one person as the inspector shows them, wherever they are (in a town, on the road, in a bandit camp): the people()
 * fields plus camp and their story (the events they are an actor in, oldest first, up to the last `keep`).
 */
function personOf(w, n, keep = 40) {
  const story = [];
  for (let i = 0; i < w.events.length; i++) if (w.events[i].actors.includes(n.id)) story.push(i);
  return {id: n.id, name: nameOf(n), alive: n.alive, town: n.town, camp: n.camp, origin: n.origin, job: JOBS[n.job], age: Math.floor(((n.alive ? w.day : n.died) - n.born) / DAYS_PER_YEAR),
    coin: n.coin, hunger: +n.hunger.toFixed(3), fear: +n.fear.toFixed(3), ...(n.hold && n.alive ? {household: larderOf(w, n)} : {}), mind: n.bp.length ? mindOf(w, n) : null, home: homeOf(w, n), income: {earned: n.earned, workDays: n.workDays}, ...(pathsOn() && n.town >= 0 ? {trips: tripsOf(w, w.towns[n.town], n)} : {}), // paths.js: the regular trips they know and the time they lose on them
    story: story.slice(-keep).map(i => ({event: i, day: w.events[i].day, kind: w.events[i].kind, text: w.events[i].text, cause: w.events[i].cause}))};
}

/** Pure function. v7 H1: a person's home as the adapter shows it: building id (the house's record id), town, house number, bed slot (null: no bed). */
function homeOf(w, n) { const t = w.towns[n.homeTown]; return {building: n.home >= 0 && t ? houseIds(t)[n.home] ?? null : null, town: n.homeTown >= 0 ? n.homeTown : null, house: n.home >= 0 ? n.home : null, bed: n.bed >= 0 ? n.bed : null, head: n.head >= 0 ? n.head : null}; }

/**
 * Command factory. A sim object around a v7 world (adapter interface). v7 possession: step(days) in turn-based mode returns
 * {waiting: {person, at, auto, options, sheet}, daysLeft} when a possessed person needs an order; send it with
 * command({kind: "act", person, action}) and call step(0) (or step(n)) to go on with the same day. Otherwise step returns undefined.
 */
function wrap(w) {
  let day = null, waiting = null; // the day under way (a generator from dayOf) and the decision it stopped at
  return {
    world: w,
    step(days) {
      let left = days;
      for (;;) {
        let r;
        if (day) {
          const slot = w.possessed && w.possessed[waiting.person];
          if (!slot || !slot.order) return {waiting, daysLeft: left};
          const act = slot.order; slot.order = null;
          r = day.next(act);
        } else {
          if (left <= 0) return undefined;
          left--; day = dayOf(w); r = day.next();
        }
        if (r.done) { day = null; waiting = null; continue; }
        waiting = r.value;
        if (w.possessed[waiting.person].order) continue; // an order already queued answers at once
        return {waiting, daysLeft: left};
      }
    },
    waiting: () => waiting,
    person: id => personOf(w, w.npcs[id]), // v7: any person (bandits too) with their story
    sheet: id => sheetOf(w, w.npcs[id]),
    snapshot: () => snapshotOf(w),
    events: (from = 0) => w.events.slice(from),
    eventCount: () => w.events.length,
    hash: () => hashWorld(w),
    save: () => { if (day) throw new Error("frontier v9: cannot save in the middle of a day (a possessed person is waiting for an order)"); return saveWorld(w); },
    people: townId => { const trips = pathsOn() ? tripsIndex(w.towns[townId]) : null; return w.living.filter(n => n.alive && n.town === townId).map(n => ({id: n.id, name: nameOf(n), job: JOBS[n.job], age: Math.floor(((n.alive ? w.day : n.died) - n.born) / DAYS_PER_YEAR), away: n.away >= 0 || n.away === -2, performer: w.towns[n.town].performers.includes(n.id), hunger: +n.hunger.toFixed(3), fear: +n.fear.toFixed(3), kin: kinOf(n, w.npcs, r => ((r.alive ? w.day : r.died) - r.born) / DAYS_PER_YEAR),
      roles: n.job === J.idle ? [] : [{role: n.finer || JOBS[n.job], share: +(n.side ? 1 - n.side.share : 1).toFixed(2)}, ...(n.side ? [{role: JOBS[n.side.job], share: +n.side.share.toFixed(2)}] : [])],
      possessed: !!(w.possessed && w.possessed[n.id]), mind: mindOf(w, n), home: homeOf(w, n), income: {earned: n.earned, workDays: n.workDays, coin: n.coin}, ...(trips ? {trips: trips.get(n.id) ?? []} : {})})); }, // paths.js: with the switch on each person has the regular trips they know (one pass over the town's cells for all); v6 optional view fields: roles (time budget) and what is on their mind; v7: home and bed, lifetime income
    capabilities: ["damage_building", "walked", "outcome"], // commands a tool can rely on (simworker.js passes the list to the runtime); "sicken" is in no iteration, so the Sneeze tool says so
    command(cmd) {
      if (cmd.kind === "damage_building") return !!damageBuilding(w, w.towns[cmd.town], cmd.id, cmd.lost, cmd.by); // damage.js: {kind, town, id, lost, by?} by = the person who saw it; a town wall is a building of kind "ring"
      if (["possess", "turns", "act", "talk", "abandon_plan", "intent"].includes(cmd.kind)) return possessCommand(w, cmd); // v7 possession (possess.js)
      if (cmd.kind === "famine") { // v4: forced blight plus the worst storm of the town's biome kind, if its biome has one (tornadoes stay in plains)
        const t = w.towns[cmd.town], h = HAZARDS.find(x => x.biome === t.biome && x.kind !== "blight");
        w.forced.push({town: t.id, kind: "blight"});
        if (h) w.forced.push({town: t.id, kind: h.kind, u: FAMINE_STORM_U});
        return true;
      }
      if (cmd.kind === "walked") { // paths.js: {kind, town, crossings: [[x, z, count, person?, leg?], ...]} the month's crossings of the town's cells; false (nothing kept) with the paths switch off
        if (!w.towns[cmd.town]) throw new Error("frontier v9: walked in a town that does not exist: " + cmd.town);
        const rows = parseRows(cmd.crossings), times = cmd.persons === undefined ? null : parsePersons(cmd.persons); // persons: {person id: {blocks, seconds}} walked this month on their regular trips (the walkCredit sub-switch; checked always, kept only with it on)
        if (!pathsOn()) return false;
        if (times && walkCreditOn()) recordTimes(w, w.towns[cmd.town], times);
        recordWalk(w.towns[cmd.town], rows);
        return true;
      }
      if (cmd.kind === "outcome") return recordOutcome(w, cmd); // outcome.js: what the game bodies did in a person-month (kept, changes nothing)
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
      setJobSkill(n, n.job, Math.min(START_SKILL_MAX, (ageOf(w, n) - WORK_AGE[0]) * SKILL_PER_YEAR));
    }
    for (let j = 0; j < JOBS.length; j++) if (JOB[JOBS[j]].out && L[j] >= 2) t.workplaces[j] = Math.floor(L[j] / WORKPLACE_SLOTS);
  }
}

/**
 * Command (mutates w, world creation). Gives the first people their beliefs: adults know the trades their town's residents practise
 * (source start); children take over their parents' beliefs at ID.familyShare of their confidence (source family).
 */
function seedBeliefs(w) {
  const res = residents(w);
  for (const t of w.towns) {
    const practised = practisedIn(res[t.id]);
    for (const n of res[t.id]) if (ageOf(w, n) >= ADULT_AGE) knowTrades(w, t, n, practised);
  }
  for (const n of w.npcs) if (ageOf(w, n) < ADULT_AGE && (n.mother >= 0 || n.father >= 0)) inheritBeliefs(n, [n.mother, n.father].filter(id => id >= 0).map(id => w.npcs[id]));
}

/** Frontier iteration v3 (report agents/reports/frontier295.md section 20). */
export const v9 = {
  id: "v9",
  describe: "Frontier v9: v8 with NO central payer (no treasury buying output, no formula price, no levy, no flat wage): households own what they make and trade person to person at the midpoint of bid and ask in a daily auction, common work (walls, roads, hall, guards, scribes, builders) is paid by subscribers only, credit between any two people, coin starts in households (newcomers bring the one outside source). Frontier v7 (report section 24): v6 with merchant traders (own coin, own price beliefs, can go broke, copied when they do well) and no town bonus; v6 (report section 23): v5 with smart people (own noisy beliefs, gossip, plans, apprentices, own tools, escorts, bandits that pick rich cargo; a naive tenth as control); v5 (report section 22): v4 plus food works (mill, granary, irrigation, plough teams) that free food labor, trade before work, goods bought from a cheaper neighbour, no standing orders; v4 (report section 21) is v3 plus household comforts, exports only to real buyers, hunger and fear per person, need-ordered slots, pushed moves with causes, blight; v3 is regional goods sites (richness squared, weak falloff), guild crafts, standing orders between towns, firewood gathered by households",
  create(seed, options = {}) {
    const w = createWorld(seed, options);
    w.living = w.npcs.filter(n => n.alive);
    settle(w);
    seedBeliefs(w);
    startMarriages(w);
    prehistory(w); // v7 N1/N2: who built what is there at year 0, and who knows how
    endowFounders(w); // stage (d): with the market on the founding endowment goes to the founding households
    return wrap(w);
  },
  load: json => wrap(loadWorld(json)),
};

/**
 * Pure function. v8 identity as the inspector and the sheet show it: gender and attraction, values, calling, likes, the people they
 * love (ranked; each with id, name and age: names come from a pool so two people can share one) and their defining memories (each with its event text), family group (line = the founding ancestor's id).
 */
export function identityOf(w, n) {
  return {sex: n.sex, gender: n.gender, orientation: n.orient, values: n.values.slice(), calling: n.calling >= 0 ? JOBS[n.calling] : null, likes: n.likes.slice(), line: n.line, town: n.town, homeTown: n.homeTown,
    loved: n.loved.map(l => ({...l, name: nameOf(w.npcs[l.id]), age: Math.floor(ageOf(w, w.npcs[l.id]))})), defining: n.defining.map(d => ({kind: d.kind, event: d.ev, day: d.day, text: d.ev >= 0 ? w.events[d.ev].text : null}))};
}

/** Pure function. A project as the inspector shows it: kind, subject, step, since, text and the event that set it. */
function ownProjectView(w, p) { return {kind: p.kind, subject: p.subject, step: p.step, since: p.since, text: projectText(p, w), event: p.ev ?? -1}; }
