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
import {stallOpen, stallClose, stallPut, stallTake, takeBack, forSaleOf, listsOf} from "./stallsync.js";
import {shopOpen, shopClose, stallDeal, playerSell, wantsIn, wantsOf, goodsWantedIn} from "./shopsync.js";
import {ovenBooks} from "./ovenbooks.js";
import {packUp, packDown, packGive, foundingGrant, crateStock, crateOutside, nearWorkCmd, nearEatCmd, nearFoodCmd, estateOfCmd} from "./packs.js";
import {nearUp, packMake, nearDown, nearGive, nearMint, nearStash, nearFetch, trayBake, trayBurn} from "./nearitems.js";
import {fieldStateOf} from "./fields.js";
import {tabAdd, tabCancel, tabSettle, tabDefault, tabSale, tabStallClose, owes, headOf, PLAYER} from "./tabs.js";
import {tabAsk} from "./tabrule.js";
import {refuseGone} from "./gone.js";
import {blockPlace, blockBreak, blockSale, blockUnbooked} from "./placed.js";
import {kinOf} from "../viewkin.js";
import {roadDanger} from "./mind.js";
import {projectText} from "./projects.js";
import {recordOutcome} from "./outcome.js";
import {pathsOn, walkCreditOn, parseRows, parsePersons, recordWalk, recordTimes, tripsOf, tripsIndex, pathFieldsOf} from "./paths.js";
import {ledgerOn, startLedger} from "./ledger.js";
import {startBook} from "./commitments.js";
import {TRAITS} from "./identity.js";
import {reviveActivities, KINDS} from "./activity.js";
import {tasteView} from "./taste.js";
import {householdView} from "./goods.js";
import {split, practisedIn, knowTrades, inheritBeliefs} from "./beliefs.js";
import {HUNT_ON} from "./hunt.js";
import {ID, MIND, ADULT_AGE, GOODS, JOBS, J, Q, DAYS_PER_YEAR, WORK_AGE, HAZARDS, STAGES, WORKPLACE_SLOTS, JOB, HOUSE_BEDS, FAMINE_STORM_U, FOOD_WORKS, FESTIVAL_NOTICE} from "./data.js";

/** Starting skill: years in the job since WORK_AGE times this, at most START_SKILL_MAX (an old hand, not yet a master). */
const STOCK_DIGITS = 6; // decimals of a unit a snapshot shows of a stock: goods are fractional centi-units and sums of thirds leave -3.6e-17 (the sweep's hard-fail check read it as a negative stock, seed s15 year 26); a real negative stock is far larger and still fails
const SKILL_PER_YEAR = 1.2, START_SKILL_MAX = 60;

/** Kind of each job for the harness's goods-trade metrics (adapter SNAPSHOT.jobKinds; idle is never listed in town.jobs). */
const JOB_KINDS = {woodcutter: "goods", sawyer: "goods", quarrier: "goods", miner: "goods", smith: "goods", papermaker: "goods", pyrotechnist: "goods", farmer: "food", fisher: "food", baker: "food", scribe: "service", builder: "service", trader: "service", guard: "service", musician: "service", ...(HUNT_ON ? {hunter: "goods", fletcher: "goods", bowyer: "goods", gatherer: "goods", pieman: "food"} : {})};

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
      stock: Object.fromEntries(GOODS.map((g, i) => [g, +(t.stock[i] / Q).toFixed(STOCK_DIGITS)])), price: Object.fromEntries(GOODS.map((g, i) => [g, +t.price[i].toFixed(2)])),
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
  let m = w.outside - (w.minted ?? 0); // v7: coin newcomers brought in (a negative balance of the world beyond the frontier); minted: coin struck by near bodies (near_mint), matched by the metal that left
  for (const n of w.npcs) m += n.coin;
  for (const p of w.pools ?? []) m += p.coin; // estate chests and pools hold coin in a named place
  for (const t of w.towns) { m += t.coinGround || 0; m += t.treasury; for (const b of t.bounties) m += b.escrow; for (const p of t.projects) m += p.coin || 0; } // v5: works projects hold their coin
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
 * Query. What the day layer needs of a person's company and larder, per person id (view fields of people(): the sim runs in a worker, so the day cannot ask it): `larder` = the food goods the person's own
 * household holds (units by good: the members' stores summed, goods.js householdView; none without the goods switch) with `householdSize`, and `friends` = the living people of their town they trust at MIND.friendTie or more, `tieWith` = the person's own tie weight (0..1, rounded to 3 digits) for each of those friends (need4: a giver is chosen by tie strength).
 * @param {object} w - the world @param {object[]} living - the living people of one town @returns {Map<number, {larder?: object, householdSize?: number, friends: number[], tieWith: Object<number, number>}>}
 * @example socialOf(w, people).get(5).friends // [8, 12]
 * @example socialOf(w, people).get(5).tieWith // {8: 0.62, 12: 0.31}
 */
function socialOf(w, living) {
  const out = new Map(), homes = ID.goods.on ? householdsOf(w, living.filter(n => n.away < 0)) : [];
  for (const n of living) { const friends = Object.keys(n.ties).map(Number).filter(id => n.ties[id] >= MIND.friendTie && w.npcs[id]?.alive && w.npcs[id].town === n.town); out.set(n.id, {friends, tieWith: Object.fromEntries(friends.map(id => [id, +n.ties[id].toFixed(3)]))}); }
  for (const members of homes) { const {store} = householdView(members, 1); for (const n of members) Object.assign(out.get(n.id), {larder: store, householdSize: members.length}); }
  return out;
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
  if (ledgerOn()) { startLedger(w); startBook(w); } // ledger.js: the opening balance is the world as created or loaded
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
    people: townId => { const trips = pathsOn() ? tripsIndex(w.towns[townId]) : null, wants = wantsIn(w, townId), others = goodsWantedIn(w, townId), living = w.living.filter(n => n.alive && n.town === townId), social = socialOf(w, living); return living.map(n => ({...social.get(n.id), id: n.id, name: nameOf(n), job: JOBS[n.job], age: Math.floor(((n.alive ? w.day : n.died) - n.born) / DAYS_PER_YEAR), forSale: forSaleOf(w, n), lists: listsOf(w, n), wants: wants.get(n.id) ?? null, wantsGoods: others.get(n.id) ?? [], away: n.away >= 0 || n.away === -2, performer: w.towns[n.town].performers.includes(n.id), hunger: +n.hunger.toFixed(3), fear: +n.fear.toFixed(3), kin: kinOf(n, w.npcs, r => ((r.alive ? w.day : r.died) - r.born) / DAYS_PER_YEAR),
      roles: n.job === J.idle ? [] : [{role: n.finer || JOBS[n.job], share: +(n.side ? 1 - n.side.share : 1).toFixed(2)}, ...(n.side ? [{role: JOBS[n.side.job], share: +n.side.share.toFixed(2)}] : [])],
      possessed: !!(w.possessed && w.possessed[n.id]), mind: mindOf(w, n), home: homeOf(w, n), income: {earned: n.earned, workDays: n.workDays, coin: n.coin}, ...(ID.v9.mendUpkeep ? {payHour: +(w.towns[townId].jobPay[n.job] / ID.paths.workHoursPerDay).toFixed(4)} : {}), ...(ID.v9.scarcePay && n.dayValue !== undefined ? {dayValue: +n.dayValue.toFixed(2)} : {}), ...(w.tabs ? {tab: owes(w, n.id, PLAYER)} : {}), ...(trips ? {trips: trips.get(n.id) ?? []} : {})})); }, // paths.js: with the switch on each person has the regular trips they know (one pass over the town's cells for all); v6 optional view fields: roles (time budget) and what is on their mind; v7: home and bed, lifetime income
    capabilities: ["damage_building", "walked", "outcome", ...(ID.v9.stallSync ? ["stall_open", "stall_close"] : []), ...(ID.v9.stallSync && ID.v9.packs ? ["shop_open", "shop_close", "stall_deal", "player_sell", "stall_put", "stall_take"] : []), ...(ID.v9.packs ? ["pack_up", "pack_down", "pack_give", "crate_outside", "crate_stock", "estate_of", "take_back", ...(ID.v9.wantsHeld ? ["wants_of"] : []), ...(ID.v9.ovenRent ? ["oven_books"] : []), ...(ID.v9.placedOwner ? ["block_owner", "block_sale", "block_unbooked"] : []), ...(ID.v9.nearWork ? ["near_work"] : []), ...(ID.v9.nearEat ? ["near_eat", "near_food"] : []), "near_up", "pack_make", "near_down", "near_give", "near_mint", "near_stash", "near_fetch", "tray_bake", "tray_burn", "block_place", "block_break"] : []), ...(ID.v9.tabs ? ["tab_add", "tab_cancel", "tab_settle", "tab_default", "tab_sale", "tab_ask", "tab_owes", ...(ID.v9.tabHouse ? ["tab_head"] : []), ...(ID.v9.farmField ? ["crop_state"] : [])] : [])], // commands a tool can rely on (simworker.js passes the list to the runtime); "sicken" is in no iteration, so the Sneeze tool says so
    command(cmd) {
      if (cmd.kind === "batch") return cmd.list.map(each => this.command(each)); // kernel23 (not approved by the owner): the commands of `list` run in this order in ONE worker round trip, and the answers come back as a list; the first one that throws stops the batch (the ones before it stay done). The page marks 80 people in a batch or two, not in 250 round trips
      refuseGone(w, cmd); // gone.js: a market command for a person who died or left while it waited is dropped, logged and counted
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
      if (cmd.kind === "stall_open") return stallOpen(w, cmd); // stallsync.js
      if (cmd.kind === "stall_take") return stallTake(w, cmd); // stallsync.js (kernel18): the inverse of stall_put
      if (cmd.kind === "take_back") return takeBack(w, cmd); // stallsync.js (kernel18): his own listing back into his store
      if (cmd.kind === "stall_put") return stallPut(w, cmd); // stallsync.js (kernel17): the keeper's pack goods into his open stall's crate
      if (cmd.kind === "stall_close") return cmd.tab ? tabStallClose(w, cmd) : stallClose(w, cmd); // stallsync.js; with a tab {centi, price?, settle?}: tabs.js (the player bought on a tab)
      if (cmd.kind === "shop_open") return shopOpen(w, cmd); // shopsync.js
      if (cmd.kind === "shop_close") return shopClose(w, cmd); // shopsync.js
      if (cmd.kind === "stall_deal") return stallDeal(w, cmd); // shopsync.js
      if (cmd.kind === "player_sell") return playerSell(w, cmd); // shopsync.js
      if (cmd.kind === "pack_up") return packUp(w, cmd); // packs.js
      if (cmd.kind === "pack_down") return packDown(w, cmd); // packs.js
      if (cmd.kind === "pack_give") return packGive(w, cmd); // packs.js
      if (cmd.kind === "founding_grant") return foundingGrant(w, cmd); // packs.js
      if (cmd.kind === "crate_stock") return crateStock(w, cmd); // packs.js
      if (cmd.kind === "crate_outside") return crateOutside(w, cmd); // packs.js: the player puts goods in / takes goods out of a villager household crate
      if (cmd.kind === "near_work") return nearWorkCmd(w, cmd); // packs.js
      if (cmd.kind === "near_eat") return nearEatCmd(w, cmd); // packs.js
      if (cmd.kind === "oven_books") return ovenBooks(w, cmd); // ovenbooks.js: a query, the town's wood and wheat prices and the baker's pay for the oven toll (switch ovenRent)
      if (cmd.kind === "wants_of") return wantsOf(w, cmd); // shopsync.js: a query, what the household of a person wants to buy now (switch wantsHeld)
      if (cmd.kind === "estate_of") return estateOfCmd(w, cmd); // packs.js: a query, the heirs of a dead person and what their stores hold
      if (cmd.kind === "near_food") return nearFoodCmd(w, cmd); // packs.js: the body's food pool to the sim (or the sim's to the body, with no food)
      if (cmd.kind === "near_up") return nearUp(w, cmd); // nearitems.js
      if (cmd.kind === "pack_make") return packMake(w, cmd); // nearitems.js
      if (cmd.kind === "near_down") return nearDown(w, cmd); // nearitems.js
      if (cmd.kind === "near_give") return nearGive(w, cmd); // nearitems.js
      if (cmd.kind === "near_mint") return nearMint(w, cmd); // nearitems.js
      if (cmd.kind === "near_stash") return nearStash(w, cmd); // nearitems.js: pack -> tray (kiln tray, kernel19)
      if (cmd.kind === "near_fetch") return nearFetch(w, cmd); // nearitems.js: tray -> pack
      if (cmd.kind === "tray_bake") return trayBake(w, cmd); // nearitems.js: dough -> bread in place
      if (cmd.kind === "tray_burn") return trayBurn(w, cmd); // nearitems.js: dough or bread -> burnt_loaf in place
      if (cmd.kind === "tab_add") return tabAdd(w, cmd); // tabs.js
      if (cmd.kind === "tab_cancel") return tabCancel(w, cmd); // tabs.js
      if (cmd.kind === "tab_settle") return tabSettle(w, cmd); // tabs.js
      if (cmd.kind === "tab_default") return tabDefault(w, cmd); // tabs.js
      if (cmd.kind === "tab_sale") return tabSale(w, cmd); // tabs.js
      if (cmd.kind === "crop_state") { if (!ID.v9.farmField) throw new Error("frontier v9 crop_state: switch farmField is off (the far farm is a rate: no crop in the ground)"); const n = w.npcs[cmd.person]; if (!n?.alive || n.town < 0) throw new Error("frontier v9 crop_state: the person is not alive in a town " + JSON.stringify(cmd)); return fieldStateOf(w.towns[n.town], n.id); } // fields.js: a query, the far field of a farmer (cells, yields) for the near side to put the standing crop on its fields
      if (cmd.kind === "tab_head") return {head: headOf(w, cmd.person)}; // tabs.js: a query, the household head that keys this person's tab (the person himself with the switch tabHouse off)
      if (cmd.kind === "tab_owes")return owes(w, cmd.debtor, cmd.creditor); // tabs.js: a query, centi-copper (market9: the near side reads a pair's tab before a sale)
      if (cmd.kind === "tab_ask") return tabAsk(w, cmd); // tabrule.js: a query, changes nothing
      if (cmd.kind === "block_place") return blockPlace(w, cmd); // placed.js
      if (cmd.kind === "block_sale") return blockSale(w, cmd); // placed.js (switch placedOwner)
      if (cmd.kind === "block_unbooked") return blockUnbooked(w, cmd); // placed.js (switch placedOwner)
      if (cmd.kind === "block_break") return blockBreak(w, cmd); // placed.js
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
