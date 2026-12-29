// Frontier v6 (copied from v5, then changed; report section 23) day step. v6: people decide for themselves (mind.js); the board posts openings.
// v5 header: Frontier v5 (copied from v4, then changed; report section 22) day step. v5 changes: food works (mill, granary, irrigation, plough teams).
// v4 header: Frontier v4 (copied from v3, then changed; report section 21) day step.
// v4 changes: household comforts, exports capped by real buyers (spare hands stay idle), hunger and fear per person, need-ordered slots,
// pushed moves that name their cause, blight. v5 drops v3's standing orders (98% were cancelled in v4) and moves trade before work.
// v3 header: One call = one day for every town, in a fixed order (report section 18):
// hazards -> job board -> work -> trade -> eating and heat -> culture -> life -> town planning.
// The job board (allocate) is the core change from v1: each town staffs jobs from its shortages, a few moves per day.
// v3 changes (report section 20): standing orders between towns, households gather their own firewood, resident and edge indexes.
import {rand} from "./rng.js";
import {GOODS, G, GOOD, FOODS, USE_FLOOR, JOBS, J, JOB, MAKER, Q, DAYS_PER_YEAR, SEASON_DAYS, SITE_K, POOR_SITE, WORKPLACE_MULT,
  WORKPLACE_SLOTS, TOOL_WEAR, TOOL_BONUS, FARM_SEASON, SKILL_BASE, SKILL_SPAN, SKILL_GAIN, BOOK_MULT, ADJUST_DAYS, MOVE_SHARE,
  BUILD_HORIZON, WORK_AGE, ADULT_AGE, MEALS, STARVE_DAYS, STARVE_P, BIRTH_RATE, FERTILE, KID_DAMP, SLACK_SPAN, MARRY_RATE,
  MARRY_GAP, COMFORT_BUFFER, SPEND, BIRTH_FOOD_DAYS, TREASURY_PER_HEAD, MOVE_P, MOVE_EDGE, MOVE_STAY_YEARS, HOUSE_BEDS, BUILD, REPAIR_SHARE, RING_PLOTS, RING_COST,
  STAGES, STAGE_AT, STAGE_DOWN, VENUE_SLOTS, SEG_LABOR, SEG_STONE, TRAIL_SPEED, ROAD_SPEED, CARRY_FOOT, CARRY_CART, TRADE_MIN_DAYS,
  ORDER_GOODS, ORDER_REVIEW_DAYS, ORDER_KEEP, ORDER_RETRY_YEARS, ORDER_FEE, ORDER_MIN_LOAD, ORDER_GRACE_REVIEWS,
  TRADER_CUT, TRADE_MARGIN, CAMP_P, TRAFFIC_REF, CAMP_STRENGTH, RAID_P, CLEAR_RATE, THREAT_PER_GUARD, THREAT_DECAY, HAZARDS, FIRE_P,
  ZOMBIE_RATE, PRACTICE_GAIN, HIRE_SKILL, MILESTONES, TICKET, ATTEND_P, PERFORMANCE_EVERY, BOOK_DAYS, BOOK_PER_RESIDENTS,
  FESTIVAL_GAP, FESTIVAL_NOTICE, SHOW_FIREWORKS, TRIP_COST, TRIP_P, TRIP_MAX_DAYS, FOUND_POP, FOUND_GROUP, FOUND_GAP_YEARS, CH,
  BLIGHT, FORCED_STORM_U, HUNGER_EMA, HUNGER_DRAG, FEAR_RAID, FEAR_ZOMBIE, FEAR_STORM, FEAR_DECAY, NEED_HUNGER, NEED_POOR, NEED_KID, NEED_SKILL,
  PUSH, PUSH_ATTRACT, JOBLESS_WEIGHT, GLUT_COVER, FOOD_SPARE, HUNGER_SAFE, HEALTH_LOSS, HOUSEHOLD_GOODS, HOUSEHOLD_UPKEEP, COMFORT_SPEND, ORDER_SELF_KEEP, FOOD_WORKS, WORKS_COIN_MARGIN, MIND, ROLES} from "./data.js";
import {ageOf, deathHazard, newNpc, newTown, addEdge, zeros} from "./world.js";
import {townName} from "./names.js";
import {output} from "./econ.js";
import {decide, afterWork, apprenticeK, toolK, talk, seeTown, safeTrip, robbed, chooseRoute, escortFor, patrolRoad, remember, tie, savingGoal} from "./mind.js";

/** Pull of each grown relative living in the town (parents, grown children) against moving away. */
const KIN_TIE = 0.15;
/** Weight of each pull on a mover (price level counts 1): food in store, free beds, free land. Each pull is capped at 2 so one
 * huge store cannot outweigh everything else. */
const MOVE_WEIGHT = 0.5, MOVE_PULL_CAP = 2;
/** A good is bought from a neighbour instead of made when the neighbour needs less than this share of the labor per unit. */
const IMPORT_EDGE = 0.8;
/** v5: a town buys a good instead of making it when a neighbour makes it with less than this share of the labor (margin traders bring it). */
const BUY_EDGE = 0.95;
/** A worker who would add less than this share of a lone worker's output is not asked for. */
const MIN_MARGINAL = 0.25;
/** A worker whose day would be less than this share busy for the town's own needs is not hired for them; the town buys the rest. */
const PART_TIME = 0.5;
/** Days of food a town wants in store, and the share of meals it wants as bread. */
const FOOD_COVER = 8, BREAD_SHARE = 0.3;
/** EMA weight per day for use, trade flows and wages. */
const EMA = 0.2;
/** Service jobs (builder, guard, musician) earn this share of the town's producer wage. */
const SERVICE_WAGE = 0.9;
/** Reward per destroyed building of a hazard's repair bounty (coin). */
const REPAIR_REWARD = 8;
/** Guard bounty reward (coin), paid to the town's guards when the camp on its road is cleared. */
const GUARD_REWARD = 30;
/** Book bounty reward (coin) paid to the writer who fills a library's order. */
const BOOK_REWARD = 25;
/** Camps slowly rebuild strength per day while not patrolled. */
const CAMP_REGROW = 0.01;

// ---------------------------------------------------------------- small helpers

/** Pure function. Probability factor from a ratio (1 = just enough): 0.5 at 1, 1 from 1 + SLACK_SPAN/2, 0 below 1 - SLACK_SPAN/2.
 * @example slack(1) // 0.5
 * @example slack(1.3) // 1
 */
export function slack(ratio) { return Math.min(1, Math.max(0, 0.5 + (ratio - 1) / SLACK_SPAN)); }

/** Pure function. Skill factor of a skill 0..100. @example skillF(50) // 1 */
export function skillF(s) { return SKILL_BASE + SKILL_SPAN * s / 100; }

/** Pure function. Price factor from cover r = stock / target: 4x at 0, 1x at 1, toward 0.25x on a glut (no hard clamp).
 * @example priceFactor(1) // 1
 * @example priceFactor(0) // 4
 */
export function priceFactor(r) { return 0.25 + 0.75 * 1.25 / (r + 0.25); }

/** Pure function. Meals a person eats per day by age. @example mealsOf(10) // 0.6 */
export function mealsOf(age) { return age < ADULT_AGE ? MEALS.child : age >= WORK_AGE[1] ? MEALS.elder : MEALS.adult; }

/** Pure function. Season index 0..3 of a day. @example seasonOf(13) // 0 */
export function seasonOf(day) { return Math.floor((day % DAYS_PER_YEAR) / SEASON_DAYS); }

/**
 * Pure function. Units of good g a town wants in store: GOOD.cover days of its use (at least USE_FLOOR per resident) plus what its
 * projects still need; a village or bigger also wants its festival fireworks. Traders bring goods up to this and take only what is above it.
 */
export function want(t, g) {
  let need = 0; for (const p of t.projects) need += (p.need[GOODS[g]] || 0) / Q;
  const festival = g === G.fireworks && t.stage >= 1 ? SHOW_FIREWORKS / FESTIVAL_GAP : 0;
  return GOOD[GOODS[g]].cover * Math.max(useOf(t, g), USE_FLOOR[GOODS[g]] * (t.popNow || 1), festival) + need;
}

/**
 * Pure function. Daily use of good g a town plans for: what it used, or what its households asked for if that was more (v4).
 * @example useOf({use: [30], demand: [780]}, 0) // 780 (households asked for 7.8 a day but only 0.3 was there to use)
 */
export function useOf(t, g) { return Math.max(t.use[g], t.demand[g]); }

/** Pure function. Food in a town's store, in meals. */
function foodMeals(t) { let m = 0; for (const g of FOODS) m += t.stock[g] / Q * GOOD[GOODS[g]].food; return m; }

/**
 * Pure function. Workers of job j needed for `rate` units/day, at most `most`; out(j, L) = the town's output of L workers. On a site that cannot give the rate, it stops where the
 * next worker would add less than MIN_MARGINAL of a lone worker's output (more hands on a worked-out field are wasted).
 */
function workersFor(out, j, rate, most) {
  if (rate <= 0) return 0;
  const lone = out(j, 1);
  for (let L = 1; L <= most; L++) {
    if (out(j, L) >= rate) return L;
    if (out(j, L + 1) - out(j, L) < MIN_MARGINAL * lone) return L;
  }
  return most;
}

/** Pure function. Worker-days per unit of job j's output in town t with n workers (one more than its plan if n is not given). */
function unitLabor(t, j, n = (t.target[j] || 0) + 1) { return n / Math.max(1e-6, output(t, j, n)); }

/** Derived indexes of a world (edges per town, living people per town). Not state: rebuilt on demand, never saved or hashed. */
const derivedOf = new WeakMap();
/** Command (creates the cache entry on first use, nothing in the world changes). The derived-index record of a world. */
function derived(w) { let c = derivedOf.get(w); if (!c) derivedOf.set(w, (c = {edgeCount: -1, edges: [], people: null})); return c; }

/** Query (refreshes the derived edge index when an edge was added). Edges touching a town, in edge id order. */
export function edgesOf(w, id) {
  const c = derived(w);
  if (c.edgeCount !== w.edges.length) {
    c.edges = w.towns.map(() => []);
    for (const e of w.edges) { c.edges[e.a].push(e); c.edges[e.b].push(e); }
    c.edgeCount = w.edges.length;
  }
  return c.edges[id] || [];
}

/** Query (refreshes the derived people index after any birth, death or move). Living people whose home is town id (travellers included), in id order. */
export function peopleOf(w, id) {
  const c = derived(w);
  if (!c.people) {
    c.people = w.towns.map(() => []);
    for (const n of w.living) if (n.alive) c.people[n.town].push(n);
  }
  return c.people[id] || [];
}
/** Command. Marks the per-town people index stale (call after a birth, death or move). */
function peopleChanged(w) { derived(w).people = null; }

/** Input goods of each job as [good index, units per unit of output] pairs (precomputed from JOB). */
const INPUTS = JOBS.map(name => Object.entries(JOB[name].inputs || {}).map(([g, r]) => [G[g], r]));
export const otherEnd = (e, id) => (e.a === id ? e.b : e.a);

/** Pure function. Centi-units one carrier takes over edge e: a cart load on a finished road, a back load on a trail. */
function carryOf(e) { return (roadProgress(e) >= 1 ? CARRY_CART : CARRY_FOOT) * Q; }

/** Query. The edge between two towns (null if they are not neighbours). */
function edgeBetween(w, a, b) { return edgesOf(w, a).find(e => otherEnd(e, a) === b) || null; }

/** Query. Centi-units of good g on the way to town id (caravans not yet arrived). */
function inTransit(w, id, g) { let q = 0; for (const c of w.caravans) if (c.to === id && c.good === g) q += c.q; return q; }

/** Pure function. Days to walk an edge (built segments at ROAD_SPEED, the rest at TRAIL_SPEED), at least 1. */
export function tripDays(e) {
  let built = 0; for (const b of e.built) built += b;
  const seg = e.length / e.built.length;
  return Math.max(1, Math.ceil((built * seg / ROAD_SPEED + (e.built.length - built) * seg / TRAIL_SPEED)));
}
/** Pure function. Share of an edge's segments built (0..1). */
export function roadProgress(e) { let b = 0; for (const x of e.built) b += x; return b / e.built.length; }

/** Command. Appends an event (adapter EVENT) and returns its index. */
export function log(w, kind, town, actors, cause, text, data = {}) {
  w.events.push({day: w.day, kind, town, actors, cause, text, data});
  return w.events.length - 1;
}
export const nameOf = n => n.name + " " + n.fam;

/**
 * Pure function. Harm of a hunger level (share of meals missed): 0 up to HUNGER_SAFE, then rising as a square to 1 at no food.
 * @example hungerHarm(0.3) // 0
 * @example hungerHarm(0.7) // 0.25
 * @example hungerHarm(1) // 1
 */
export function hungerHarm(h) { const x = Math.max(0, (h - HUNGER_SAFE) / (1 - HUNGER_SAFE)); return x * x; }

/** Pure function. Work effort of a person: 1 fed, down to 1 - HUNGER_DRAG starving. @example effort({hunger: 0.5}) // 0.75 */
export function effort(n) { return 1 - HUNGER_DRAG * n.hunger; }

/** Query. A person's need for a paid slot: hunger, poverty, young children (NEED_* weights). */
function needOf(w, n) {
  let kids = 0; for (const id of n.kids) { const k = w.npcs[id]; if (k.alive && k.town === n.town && ageOf(w, k) < ADULT_AGE) kids++; }
  return NEED_HUNGER * n.hunger + (n.coin < COMFORT_BUFFER ? NEED_POOR : 0) + NEED_KID * kids;
}

/** Query. A person, the spouse in the same town and their young children in it. */
function householdOf(w, n) {
  const fam = [n];
  if (n.spouse >= 0 && w.npcs[n.spouse].alive && w.npcs[n.spouse].town === n.town) fam.push(w.npcs[n.spouse]);
  for (const p of fam.slice()) for (const id of p.kids) { const k = w.npcs[id]; if (k.alive && k.town === n.town && ageOf(w, k) < ADULT_AGE && !fam.includes(k)) fam.push(k); }
  return fam;
}

/** Command. Adds fear to people (capped at 1) and remembers the event that caused it when it is the biggest scare so far. */
function scare(people, amount, ev) {
  for (const p of people) { if (amount >= p.fear) p.fearEvent = ev; p.fear = Math.min(1, p.fear + amount); }
}

/** Command. Treasury pays a person up to `amount` coin (never more than it has); returns the coin paid. */
function pay(t, n, amount) {
  const c = Math.max(0, Math.min(t.treasury, Math.floor(amount)));
  t.treasury -= c; n.coin += c;
  return c;
}

/** Command. Takes up to q centi-units of good g from a town's store for use (ledger "used"); returns what it got. */
export function take(w, t, g, q) {
  const got = Math.max(0, Math.min(t.stock[g], Math.ceil(q)));
  t.stock[g] -= got; w.ledger.used[g] += got; t.usedToday[g] += got;
  return got;
}

// ---------------------------------------------------------------- the day

/**
 * Command. Advances the world by one day (mutates w).
 */
export function stepDay(w) {
  const res = residents(w);
  hazards(w, res);
  for (const t of w.towns) if (t.alive) { t.usedToday = zeros(GOODS.length); t.askedToday = zeros(GOODS.length); t.madeToday = zeros(GOODS.length); t.importToday = zeros(GOODS.length); t.exportToday = zeros(GOODS.length); }
  for (const t of w.towns) if (t.alive) allocate(w, t, res[t.id], false);
  trade(w, res); // v5: before work, so buyers pay for cargo out of yesterday's takings (after work the producers' pay has emptied the treasury and v4 trade died)
  for (const t of w.towns) if (t.alive) work(w, t, res[t.id]);
  for (const t of w.towns) if (t.alive) consume(w, t, res[t.id]);
  for (const t of w.towns) if (t.alive) culture(w, t, res[t.id], res);
  for (const t of w.towns) if (t.alive) talk(w, t, res[t.id]); // v6: evening talk spreads beliefs
  life(w, res);
  camps(w);
  for (const t of w.towns.slice()) if (t.alive) plan(w, t, res[t.id] || []);
  w.living = w.living.filter(n => n.alive);
  w.day++;
}

/** Query. Living people at home (not travelling), grouped by town id, in id order. */
export function residents(w) {
  const res = w.towns.map(() => []);
  for (const n of w.living) if (n.alive && n.away < 0) res[n.town].push(n);
  return res;
}

// ---------------------------------------------------------------- hazards

/** Command. Forced and natural hazards: tornado and storm (biome-bound), workplace fires, zombie nights. */
function hazards(w, res) {
  const s = w.seed, d = w.day;
  for (const f of w.forced.splice(0)) {
    if (f.kind === "blight") blight(w, w.towns[f.town]);
    else storm(w, w.towns[f.town], res[f.town], f.kind, f.u ?? FORCED_STORM_U);
  }
  for (const t of w.towns) {
    if (!t.alive) continue;
    for (let h = 0; h < HAZARDS.length; h++) {
      const H = HAZARDS[h];
      if (H.biome !== t.biome || rand(s, CH.hazard, t.id, h, d) >= H.rate / DAYS_PER_YEAR) continue;
      if (H.kind === "blight") blight(w, t); else storm(w, t, res[t.id], H.kind, rand(s, CH.hazard, t.id, h + 50, d));
    }
    for (const j in t.workplaces) for (let k = 0; k < t.workplaces[j]; k++) {
      if (rand(s, CH.fire, t.id, +j * 100 + k, d) >= FIRE_P / DAYS_PER_YEAR) continue;
      t.workplaces[j]--; t.ruinedWork[j] = (t.ruinedWork[j] || 0) + 1;
      const ev = log(w, "hazard", t.id, [], -1, "Fire in the " + JOBS[j] + "s' workshop of " + t.name, {hazard: "fire"});
      log(w, "building_destroyed", t.id, [], ev, "A workshop of " + t.name + " burned down", {count: 1});
      addProject(t, {kind: "repair", what: "workplace", job: +j, urgent: true, cause: ev}, scaled(BUILD.workplace, REPAIR_SHARE));
      break;
    }
    const list = res[t.id];
    if (list.length && rand(s, CH.zombie, t.id, 0, d) < ZOMBIE_RATE[t.biome] / DAYS_PER_YEAR / (1 << t.rings)) {
      const ev = log(w, "hazard", t.id, [], -1, "Zombies came over the edge of " + t.name + " in the night", {hazard: "zombies"});
      const victim = list[Math.floor(rand(s, CH.zombie, t.id, 1, d) * list.length)];
      victim.health -= 0.4;
      scare(householdOf(w, victim), FEAR_ZOMBIE, ev);
      t.threat += THREAT_PER_GUARD / 2;
      if (victim.health <= 0) kill(w, victim, "zombies", ev);
    }
  }
}

/** Pure function. A building spec with cost and labor scaled (repairs). */
function scaled(spec, k) {
  const cost = {}; for (const g in spec.cost) cost[g] = Math.ceil(spec.cost[g] * k);
  return {plots: 0, cost, labor: Math.ceil(spec.labor * k)};
}

/** Command. A tornado or storm: a heavy-tailed share of buildings destroyed, a few deaths, urgent repairs and a repair bounty. */
function storm(w, t, list, kind, u) {
  const s = w.seed, d = w.day, sev = 0.05 + 0.3 * u * u * u;
  const ev = log(w, "hazard", t.id, [], -1, (kind === "tornado" ? "A tornado tore through " : "A storm hit ") + t.name, {hazard: kind, severity: sev});
  let lost = 0;
  const roll = k => rand(s, CH.hazard, t.id, 1000 + k, d) < sev;
  let k = 0;
  for (let i = t.houses; i > 0; i--) if (roll(k++)) { t.houses--; t.ruinedHouses++; lost++; addProject(t, {kind: "repair", what: "house", urgent: true, cause: ev}, scaled(BUILD.house, REPAIR_SHARE)); }
  for (const j in t.workplaces) for (let i = t.workplaces[j]; i > 0; i--) if (roll(k++)) {
    t.workplaces[j]--; t.ruinedWork[j] = (t.ruinedWork[j] || 0) + 1; lost++;
    addProject(t, {kind: "repair", what: "workplace", job: +j, urgent: true, cause: ev}, scaled(BUILD.workplace, REPAIR_SHARE));
  }
  if (t.venue && !t.venueRuined && roll(k++)) { t.venueRuined = true; lost++; addProject(t, {kind: "repair", what: "venue", urgent: true, cause: ev}, scaled(BUILD[t.venue], REPAIR_SHARE)); }
  if (lost) {
    log(w, "building_destroyed", t.id, [], ev, lost + " buildings in " + t.name + " were destroyed by the " + kind, {count: lost});
    postBounty(w, t, "repair", REPAIR_REWARD * lost, "Builders wanted in " + t.name + " to rebuild after the " + kind, ev, {hazard: ev});
  }
  scare(list, FEAR_STORM, ev);
  for (const n of list) if (rand(s, CH.hazard, n.id, 7, d) < 0.02 * sev) kill(w, n, kind, ev);
}

/** Command. A blight: most food in store rots (ledger "spoiled") and farm and fishing yields fall to BLIGHT.yield for BLIGHT.days. */
function blight(w, t) {
  let lost = 0;
  for (const g of FOODS) { const q = Math.floor(t.stock[g] * BLIGHT.store); t.stock[g] -= q; w.ledger.spoiled[g] += q; lost += q; }
  t.blightUntil = w.day + BLIGHT.days; t.blight = BLIGHT.yield;
  log(w, "hazard", t.id, [], -1, "Blight struck the fields and stores of " + t.name, {hazard: "blight", lost: lost / Q});
}

// ---------------------------------------------------------------- the job board

/**
 * Command. The town's job board: computes how many workers each job needs this day (t.target) from shortages, in priority order
 * (food, guards, builders, heat, culture, goods in use, trade, then exports by comparative advantage), and moves at most
 * max(1, MOVE_SHARE x workforce) people toward it (newly grown-up people are placed freely). `immediate` places everyone (world creation).
 */
export function allocate(w, t, list, immediate) {
  const season = seasonOf(w.day);
  // v4: planned output x the town's mean work effort (hungry hands make less: the board sends more of them to the fields)
  const memo = new Map(), out = (j, L) => { const k = j * 4096 + L; let v = memo.get(k); if (v === undefined) memo.set(k, (v = output(t, j, L) * t.effort)); return v; };
  const workers = [];
  let meals = 0;
  for (const n of list) {
    const age = ageOf(w, n);
    meals += mealsOf(age);
    if (age >= WORK_AGE[0] && age < WORK_AGE[1]) workers.push(n);
    else if (n.job !== J.idle && age >= WORK_AGE[1]) n.job = J.idle; // retires
  }
  const away = w.caravans.filter(c => c.home === t.id).length;
  const pop = list.length + away;
  let left = workers.length;
  const target = zeros(JOBS.length);
  const give = (j, n) => { const k = Math.max(0, Math.min(left, n)); target[j] += k; left -= k; return k; };
  const rateOf = g => {
    const use = Math.max(useOf(t, g), USE_FLOOR[GOODS[g]] * pop);
    const want = GOOD[GOODS[g]].cover * use;
    return Math.max(0, use + t.exportEma[g] - t.importEma[g] + (want - t.stock[g] / Q) / ADJUST_DAYS);
  };
  // 1. food: farmers or fishers, whichever adds more meals for the next worker; bakers turn part of the grain into bread
  let importMeals = 0; for (const g of FOODS) importMeals += t.importEma[g] * GOOD[GOODS[g]].food;
  const foodRate = Math.max(0, meals - importMeals + (meals * FOOD_COVER - foodMeals(t)) / ADJUST_DAYS);
  let fa = 0, fi = 0;
  const mealsAt = (a, b) => out(J.farmer, a) * GOOD.grain.food + out(J.fisher, b) * GOOD.fish.food;
  while (left > 0 && mealsAt(fa, fi) < foodRate) {
    if (mealsAt(fa + 1, fi) >= mealsAt(fa, fi + 1)) fa++; else fi++;
    left--;
  }
  target[J.farmer] += fa; target[J.fisher] += fi;
  const fedBy = [fa, fi];
  // v4: the land signal below uses the hands the town needs for food, not spare hands parked in the fields
  if (fa > 0) give(J.baker, Math.min(workersFor(out, J.baker, BREAD_SHARE * meals / GOOD.bread.food, left), Math.floor(out(J.farmer, fa) / 2 / JOB.baker.base)));
  // 2. guards against raids and zombie nights
  give(J.guard, Math.round(t.threat / THREAT_PER_GUARD)); // a faint threat does not keep a guard on duty forever
  // 3. builders for the backlog (materials on hand or coming)
  let backlog = 0; for (const p of t.projects) if (p.ready) backlog += p.labor - p.done; // builders only for work they can do
  give(J.builder, Math.ceil(backlog / BUILD_HORIZON));
  // 4. musicians already hired keep their place; scribes when a library wants books
  give(J.musician, t.performers.length);
  const wantBooks = t.library && t.shelf.length < pop / BOOK_PER_RESIDENTS;
  if (wantBooks) give(J.scribe, t.bounties.some(b => b.kind === "book" && !b.filled) ? 2 : 1);
  // 5. goods in use, downstream first so their inputs count upstream
  const rates = GOODS.map((_, g) => rateOf(g));
  for (const p of t.projects) for (const g in p.need) rates[G[g]] += p.need[g] / Q / BUILD_HORIZON;
  if (t.stage >= 1) rates[G.fireworks] += SHOW_FIREWORKS / FESTIVAL_GAP;
  rates[G.paper] += target[J.scribe] * JOB.scribe.inputs.paper;
  // workers needed per good (uncapped), then shared out in proportion if there are not enough hands
  const order = ["pyrotechnist", "smith", "papermaker", "sawyer", "quarrier", "miner", "woodcutter"];
  const ask = {}, frac = {}; // v6: frac = the unrounded need of a good the town makes itself (side roles fill part-time needs)
  for (const name of order) {
    const j = J[name], g = G[JOB[name].out];
    if (t.stock[g] / Q > GLUT_COVER * want(t, g)) { ask[name] = 0; continue; } // v4: a glutted store stops its makers
    // A part-time need is bought: no one works a fraction of a day for the town, so the last half-busy hand is dropped. The town still
    // makes its own while its store is below half of what it wants (deliveries late or missing).
    const need = workersFor(out, j, rates[g], workers.length);
    // v5 (standing orders dropped): bought instead of made when a neighbour makes it with less than BUY_EDGE of the labor; margin
    // traders bring it, and the neighbour's exports (exportEma in its rates) keep its makers busy
    const bought = edgesOf(w, t.id).some(e => { const o = w.towns[otherEnd(e, t.id)]; return o.alive && unitLabor(o, j) < BUY_EDGE * unitLabor(t, j); });
    const part = need > 0 && (rates[g] - out(j, need - 1)) / (out(j, need) - out(j, need - 1)) < PART_TIME;
    const stocked = t.stock[g] / Q >= want(t, g) / 2;
    ask[name] = !stocked ? need : bought ? 0 : part ? need - 1 : need;
    frac[j] = !stocked || !bought ? rates[g] / Math.max(1e-6, out(j, 1)) : 0;
    const made = out(j, ask[name]);
    for (const [ig, r] of INPUTS[j]) rates[ig] += made * r;
  }
  const asked = order.reduce((a, n) => a + ask[n], 0), share = asked > left ? left / asked : 1;
  const got = Object.fromEntries(order.map(n => [n, Math.floor(ask[n] * share)]));
  let rest = Math.min(left, asked) - order.reduce((a, n) => a + got[n], 0); // v5: hands lost to rounding go to the largest remainders
  for (const n of [...order].sort((a, b) => (ask[b] * share - got[b]) - (ask[a] * share - got[a]) || order.indexOf(a) - order.indexOf(b))) if (rest > 0 && ask[n] * share > got[n]) { got[n]++; rest--; }
  for (const name of order) give(J[name], got[name]);
  // 6. traders by the margin waiting on the roads
  give(J.trader, Math.max(0, (t.tradeWant || 0) - away));
  // 7. the rest: the good whose next worker earns most at the best price among neighbours (comparative advantage)
  // a neighbour's price counts only if it wants more of the good (else nobody will carry it there)
  const best = GOODS.map((_, g) => Math.max(t.price[g], ...edgesOf(w, t.id).map(e => w.towns[otherEnd(e, t.id)]).filter(o => o.alive && o.stock[g] / Q < want(o, g)).map(o => o.price[g])));
  const exportJobs = ["farmer", "fisher", "woodcutter", "quarrier", "miner", "sawyer", "papermaker", "smith"].map(n => J[n]);
  // v4: exports only to real buyers. A good's export rate is what the neighbours that pay more are short of (want - store - on the way,
  // over ADJUST_DAYS); an export job takes hands only up to that rate on top of the town's own use, and none while the store is glutted.
  const demand = GOODS.map((_, g) => {
    if (t.stock[g] / Q > GLUT_COVER * want(t, g)) return 0;
    let d = 0;
    for (const e of edgesOf(w, t.id)) {
      const o = w.towns[otherEnd(e, t.id)];
      if (o.alive && o.price[g] > t.price[g] * (1 + TRADE_MARGIN)) d += Math.max(0, want(o, g) - (o.stock[g] + inTransit(w, o.id, g)) / Q) / ADJUST_DAYS;
    }
    return d;
  });
  const glutted = g => t.stock[g] / Q > GLUT_COVER * want(t, g);
  const cap = j => { const g = G[JOB[JOBS[j]].out]; return glutted(g) ? 0 : workersFor(out, j, rates[g] + demand[g], workers.length); }; // a glutted store sells from stock
  // inputs a processing job may use beyond the planned rates: the stock above its target, spread over ADJUST_DAYS
  const spare = GOODS.map((g, i) => Math.max(0, t.stock[i] / Q - GOOD[g].cover * Math.max(useOf(t, i), USE_FLOOR[g] * pop)) / ADJUST_DAYS + t.importEma[i]);
  while (left > 0) {
    let bj = -1, bv = 0;
    for (const j of exportJobs) {
      const gain = out(j, target[j] + 1) - out(j, target[j]);
      if (INPUTS[j].some(([ig, r]) => out(j, target[j] + 1) * r > rates[ig] + spare[ig])) continue; // no input to spare
      if (target[j] + 1 > cap(j)) continue; // v4: no buyer for more
      let v = gain * best[G[JOB[JOBS[j]].out]];
      for (const [ig, r] of INPUTS[j]) v -= gain * r * t.price[ig];
      if (v > bv) { bv = v; bj = j; }
    }
    if (bj < 0 && t.foodRatio < FOOD_SPARE) bj = out(J.farmer, target[J.farmer] + 1) >= out(J.fisher, target[J.fisher] + 1) ? J.farmer : J.fisher;
    if (bj < 0) break; // v4: nobody buys more of anything and the food store is full; the rest stay idle (no wage), which pushes them to move
    target[bj]++; left--;
  }
  t.jobless = workers.length ? left / workers.length : 0;
  t.target = target;
  t.need = JOBS.map((_, j) => (j === J.farmer ? fa : j === J.fisher ? fi : j in frac ? Math.max(target[j], frac[j]) : target[j])); // v6: workers each job needs: the board's plan, or the unrounded part-time need it dropped
  // land: meals the next food worker would add, against the meals a worker must bring home (residents per worker); a full land means fewer children
  // v5: the land signal ignores the food works: people judge a full land by its acres, so works free hands instead of feeding more
  // children (with works counted, towns grew until food took as many hands per head as before and the world population ran past 4x)
  const raw = (j, L) => out(j, L) / t.foodMult, rawAt = (a, b) => raw(J.farmer, a) * GOOD.grain.food + raw(J.fisher, b) * GOOD.fish.food;
  let ra = 0, ri = 0;
  const rawRate = Math.max(0, meals - importMeals); // what the town eats, not what it wants to add to a store the works keep full
  while (ra + ri < workers.length && rawAt(ra, ri) < rawRate) { if (rawAt(ra + 1, ri) >= rawAt(ra, ri + 1)) ra++; else ri++; }
  const nextMeals = Math.max(raw(J.farmer, ra + 1) - raw(J.farmer, ra), (raw(J.fisher, ri + 1) - raw(J.fisher, ri)) * GOOD.fish.food);
  t.landRatio = nextMeals / Math.max(1, pop / Math.max(1, workers.length));
  // v6: the board no longer moves people. It posts openings (jobs short of hands, with a daily bonus) and people decide (mind.js)
  const count = zeros(JOBS.length);
  for (const n of workers) if (n.job !== J.idle) count[n.job]++;
  for (const c of w.caravans) if (c.home === t.id) count[J.trader]++;
  t.openings = target.map((k, j) => Math.max(0, k - count[j]));
  t.bonus = t.openings.map((k, j) => (k > 0 && j !== J.idle && j !== J.musician ? MIND.bonusShare * t.wageEma : 0));
  if (!immediate) { decide(w, t, workers, target, count); return sideRoles(w, t, workers); }
  for (const n of workers) { // world creation and new towns: everyone is placed once
    if (n.job !== J.idle) continue;
    let bj = -1; for (let j = 0; j < JOBS.length; j++) if (target[j] - count[j] > 0 && (bj < 0 || target[j] - count[j] > target[bj] - count[bj])) bj = j;
    if (bj < 0) break;
    setJob(w, t, n, bj, true); count[bj]++;
  }
}

/**
 * Command. v6 time budgets: a job the town needs less than a full worker more of (unmet need >= ROLES.sideMin) goes as a side role to
 * whoever has spare time: a worker in a job with more hands than it needs, least skilled first. Share = the unmet need, at most
 * ROLES.sideMax. Side roles that are no longer needed end. Big towns need whole workers, so their people stay specialists. In a town of
 * ROLES.finerPop or more, the second and later workers of a craft (by skill) take its finer roles.
 */
function sideRoles(w, t, workers) {
  const have = zeros(JOBS.length);
  for (const n of workers) { if (n.job === J.idle) continue; have[n.job] += n.side ? 1 - n.side.share : 1; if (n.side) have[n.side.job] += n.side.share; }
  for (const n of workers) if (n.side && have[n.side.job] - n.side.share >= t.need[n.side.job]) { have[n.side.job] -= n.side.share; have[n.job] += n.side.share; n.side = null; }
  const spare = workers.filter(n => n.job !== J.idle && !n.side && JOB[JOBS[n.job]].out && have[n.job] - 1 >= t.need[n.job] - 1e-9).sort((a, b) => a.skill[a.job] - b.skill[b.job] || a.id - b.id);
  for (let j = 0; j < JOBS.length && spare.length; j++) {
    if (!JOB[JOBS[j]].out) continue;
    let gap = t.need[j] - have[j];
    while (gap >= ROLES.sideMin && spare.length) {
      const n = spare.shift();
      if (n.job === j || have[n.job] - 1 < t.need[n.job] - 1e-9) continue;
      const share = Math.min(ROLES.sideMax, gap);
      n.side = {job: j, share}; have[j] += share; have[n.job] -= share; gap -= share;
    }
  }
  const pop = peopleOf(w, t.id).length;
  for (const n of workers) n.finer = null;
  if (pop < ROLES.finerPop) return;
  for (const name in ROLES.finer) {
    const crew = workers.filter(n => n.job === J[name]).sort((a, b) => b.skill[a.job] - a.skill[b.job] || a.id - b.id);
    if (crew.length < ROLES.finerMin) continue;
    crew.slice(1).forEach((n, k) => { n.finer = ROLES.finer[name][k % ROLES.finer[name].length]; });
  }
}

/** Pure function. Share of a day a person gives their main job (1 without a side role). @example mainShare({side: {job: 3, share: 0.3}}) // 0.7 */
export function mainShare(n) { return n.side ? 1 - n.side.share : 1; }

/** Pure function. Effective labor a person gives their main job: the time share x ROLES.splitEff when split. @example mainLabor({side: {job: 3, share: 0.5}}) // 0.425 */
export function mainLabor(n) { return n.side ? mainShare(n) * ROLES.splitEff : 1; }

/** Command. Gives a person a job; logs a job_change unless the world is being created. */
export function setJob(w, t, n, j, quiet) {
  const was = n.job;
  n.job = j; n.jobSince = w.day; if (n.side && n.side.job === j) n.side = null; // v6: when the job began (mind.js gives a new job MIND.commitDays)
  if (!quiet && was !== J.idle) log(w, "job_change", t.id, [n.id], -1, nameOf(n) + " of " + t.name + " became a " + JOBS[j] + " (was " + JOBS[was] + ")", {from: JOBS[was], to: JOBS[j]});
}

// ---------------------------------------------------------------- work

/** Command. A day of work: producers make goods and are paid on output by the town; builders, guards, scribes, musicians work. */
function work(w, t, list) {
  const d = w.day, season = seasonOf(d);
  const L = zeros(JOBS.length);
  for (const n of list) if (n.job !== J.idle && ageOf(w, n) >= WORK_AGE[0]) { L[n.job] += mainLabor(n); if (n.side) L[n.side.job] += n.side.share * ROLES.splitEff; } // v6: effective labor
  let wageSum = 0, wageN = 0, toolUse = 0, effortSum = 0, effortN = 0;
  const service = Math.floor(t.wageEma * SERVICE_WAGE * t.level);
  const ready = t.projects.filter(p => p.ready).sort((a, b) => b.urgent - a.urgent || a.id - b.id);
  const guardEdges = edgesOf(w, t.id).filter(e => e.camp >= 0);
  for (let k = 0; k < t.works; k++) for (const g in FOOD_WORKS[k].upkeep) { // v5: works upkeep, asked for in full, used as far as the store has it
    const q = FOOD_WORKS[k].upkeep[g] * Q;
    t.askedToday[G[g]] += q; take(w, t, G[g], q);
  }
  const daySum = zeros(JOBS.length), dayN = zeros(JOBS.length);
  const one = n => { // returns the main job's pay
      const age = ageOf(w, n);
      if (n.musical && age >= ADULT_AGE) practise(w, t, n, n.job === J.musician ? 2 : 1);
      if (n.job === J.idle || age < WORK_AGE[0]) return 0;
      const j = n.job, spec = JOB[JOBS[j]];
      effortSum += effort(n); effortN++;
      if (spec.out) {
        const share = output(t, j, L[j]) / L[j];
        let q = Math.floor(share * skillF(n.skill[j]) * effort(n) * toolK(n, j) * mainLabor(n) * (n.finer ? ROLES.finerGain : 1) * (j === J.farmer ? FARM_SEASON[season] : 1) * Q); // v6: own tools, time budget, finer role
        for (const [ig, r] of INPUTS[j]) q = Math.min(q, Math.floor(t.stock[ig] / r));
        if (q <= 0) return 0;
        let cost = 0;
        for (const [ig, r] of INPUTS[j]) { take(w, t, ig, q * r); cost += q * r / Q * t.price[ig]; }
        const g = G[spec.out];
        t.stock[g] += q; w.ledger.produced[g] += q; t.produced[g] += q; t.madeToday[g] += q;
        const prem = Math.min(t.premPool[g], q / Q * t.premRate[g]); t.premPool[g] -= prem; // v6: their share of what exports of g earned
        const paid = pay(t, n, q / Q * t.price[g] + prem - cost);
        wageSum += paid; wageN++;
        if (spec.tools) toolUse += TOOL_WEAR;
        learn(w, t, n, j, apprenticeK(w, n, j) * mainShare(n)); // v6: faster beside a master; skill grows with the time share
        return paid;
      } else if (j === J.builder) {
        const p = ready[n.id % Math.max(1, ready.length)];
        if (!p) return 0;
        p.done += skillF(n.skill[j]) * effort(n);
        p.crew[n.id] = 1;
        const c = pay(t, n, service);
        learn(w, t, n, j, 1);
        if (p.done >= p.labor) { finish(w, t, p); ready.splice(ready.indexOf(p), 1); }
        return c;
      } else if (j === J.guard) {
        const focus = patrolRoad(w, n, guardEdges); // v6: a smart guard patrols the road they fear most
        for (const e of focus ? [focus] : guardEdges) { const c = w.camps[e.camp]; if (c) { c.strength -= CLEAR_RATE * skillF(n.skill[j]) / (focus ? 1 : guardEdges.length); c.patrolled = w.day; } }
        learn(w, t, n, j, 1);
        return pay(t, n, service);
      } else if (j === J.musician) {
        return pay(t, n, service);
      } else if (j === J.scribe) {
        if (take(w, t, G.paper, JOB.scribe.inputs.paper * Q) < JOB.scribe.inputs.paper * Q) return 0;
        n.bookProgress += skillF(n.skill[j]) / BOOK_DAYS;
        const c = pay(t, n, service);
        learn(w, t, n, j, 1);
        if (n.bookProgress >= 1) { n.bookProgress = 0; writeBook(w, t, n); }
        return c;
      }
      return 0;
};
  for (const n of list) {
    const c0 = n.coin;
    let main = one(n);
    const side = n.side && n.job !== J.idle ? sideWork(w, t, n, L, season) : 0;
    if (n.job !== J.idle && t.bonus[n.job] > 0 && ageOf(w, n) >= WORK_AGE[0]) main += pay(t, n, t.bonus[n.job]); // v6: a job short of hands pays everyone in it the posted bonus
    const full = main / mainShare(n); // the main job's pay per full day
    if (n.job !== J.idle) { daySum[n.job] += full; dayN[n.job]++; }
    afterWork(w, t, n, n.coin - c0, full, side);
  }
  for (let j = 0; j < JOBS.length; j++) if (dayN[j]) t.jobPay[j] += EMA * (daySum[j] / dayN[j] - t.jobPay[j]);
  for (let g = 0; g < GOODS.length; g++) { // v6: export premium per unit = the pool spread over MIND.premDays of output (at least one unit a day: no divide by zero)
    t.madeEma[g] += EMA * (t.madeToday[g] / Q - t.madeEma[g]);
    t.premRate[g] = t.premPool[g] / (Math.max(1, t.madeEma[g]) * MIND.premDays);
  }
  if (toolUse > 0) take(w, t, G.tools, Math.round(toolUse * Q));
  if (wageN) t.wageEma += EMA * (wageSum / wageN - t.wageEma);
  t.effort = effortN ? effortSum / effortN : 1;
}

/**
 * Command. A person's side role for the day: output of the side job at their skill x share x ROLES.splitEff, inputs taken, paid at the
 * town price like any producer; skill grows by the share.
 */
function sideWork(w, t, n, L, season) {
  const j = n.side.job, spec = JOB[JOBS[j]], g = G[spec.out], crew = Math.max(n.side.share * ROLES.splitEff, L[j]); // L counts this share already
  let q = Math.floor(output(t, j, crew) / crew * skillF(n.skill[j]) * effort(n) * n.side.share * ROLES.splitEff * (j === J.farmer ? FARM_SEASON[season] : 1) * Q);
  for (const [ig, r] of INPUTS[j]) q = Math.min(q, Math.floor(t.stock[ig] / r));
  if (q <= 0) return 0;
  let cost = 0;
  for (const [ig, r] of INPUTS[j]) { take(w, t, ig, q * r); cost += q * r / Q * t.price[ig]; }
  t.stock[g] += q; w.ledger.produced[g] += q; t.produced[g] += q; t.madeToday[g] += q;
  const prem = Math.min(t.premPool[g], q / Q * t.premRate[g]); t.premPool[g] -= prem;
  const c = pay(t, n, q / Q * t.price[g] + prem - cost);
  learn(w, t, n, j, n.side.share);
  return c;
}

/** Command. Skill gain from a day of work in job j (x BOOK_MULT while a library book on j is above the worker's level). */
function learn(w, t, n, j, k) {
  const before = n.skill[j];
  let book = null;
  if (t.library) for (const id of t.shelf) { const b = w.books[id]; if (b.topic === j && b.level > before) { book = b; break; } }
  n.skill[j] = before + SKILL_GAIN * k * (1 - before / 120) * (book ? BOOK_MULT : 1);
  if (book && MILESTONES.some(m => before < m && n.skill[j] >= m)) { // only milestones are news (v2 logged every 10 points: 5000 per 12 seeds x 60 y)
    log(w, "book_read_gain", t.id, [n.id, book.author], book.event, nameOf(n) + " reached " + JOBS[j] + " skill " + Math.floor(n.skill[j]) + " with the help of a book by " + nameOf(w.npcs[book.author]), {job: JOBS[j], level: Math.floor(n.skill[j]), book: book.id});
  }
}

/** Command. An evening of music practice; logs skill milestones (the musician story). */
function practise(w, t, n, k) {
  const before = n.skill[J.musician];
  n.skill[J.musician] = before + PRACTICE_GAIN * k * (1 - before / 120);
  for (const m of MILESTONES) if (before < m && n.skill[J.musician] >= m) {
    n.milestone = log(w, "skill_milestone", t.id, [n.id], -1, nameOf(n) + " of " + t.name + " now plays music at skill " + m, {job: "musician", level: m});
  }
}

/** Command. A scribe finishes a book on their best craft; a library order (here or next door) is filled first, else it goes on this town's shelf. */
function writeBook(w, t, n) {
  let topic = J.farmer;
  for (let j = 0; j < JOBS.length; j++) if (j !== J.scribe && j !== J.idle && n.skill[j] > n.skill[topic]) topic = j;
  const book = {id: w.books.length, author: n.id, topic, level: Math.floor(n.skill[topic]), event: -1};
  w.books.push(book);
  book.event = log(w, "book_written", t.id, [n.id], -1, nameOf(n) + " of " + t.name + " wrote a book on the " + JOBS[topic] + "'s craft (level " + book.level + ")", {book: book.id, topic: JOBS[topic], level: book.level});
  const towns = [t, ...edgesOf(w, t.id).map(e => w.towns[otherEnd(e, t.id)])];
  for (const o of towns) {
    const bo = o.bounties.find(b => b.kind === "book" && !b.filled);
    if (!bo) continue;
    o.shelf.push(book.id);
    fillBounty(w, o, bo, [n], nameOf(n) + " delivered a book to the library of " + o.name);
    return;
  }
  if (t.library) t.shelf.push(book.id);
}

// ---------------------------------------------------------------- building

/** Command. Queues a project with its materials (centi-units still to collect) and labor. */
export function addProject(t, p, spec) {
  p.id = t.nextProject = (t.nextProject || 0) + 1;
  p.need = {}; for (const g in spec.cost) p.need[g] = spec.cost[g] * Q;
  p.labor = spec.labor; p.done = 0; p.ready = false; p.crew = {};
  p.plots = spec.plots || 0;
  t.projects.push(p);
  return p;
}

/** Command. Finishes a project: a house, workplace, venue, library, wall ring, road segment or repair. */
function finish(w, t, p) {
  t.projects.splice(t.projects.indexOf(p), 1);
  const k = p.kind === "repair" ? p.what : p.kind;
  if (p.kind === "repair") {
    if (k === "house") { t.ruinedHouses--; t.houses++; }
    else if (k === "workplace") { t.ruinedWork[p.job]--; t.workplaces[p.job] = (t.workplaces[p.job] || 0) + 1; }
    else if (k === "venue") t.venueRuined = false;
    const bo = t.bounties.find(b => b.kind === "repair" && !b.filled && b.data.hazard === p.cause);
    if (bo && !t.projects.some(q => q.kind === "repair" && q.cause === p.cause)) {
      fillBounty(w, t, bo, Object.keys(p.crew).map(id => w.npcs[+id]).filter(n => n.alive), t.name + " is rebuilt; the repair bounty is paid to its builders");
    }
    return;
  }
  if (k === "works") { // v5: the project's coin goes to the builders who worked on it (to the treasury if none of them is here)
    t.works++; t.foodMult *= FOOD_WORKS[p.tier].yield; t.spoilMult *= FOOD_WORKS[p.tier].spoil;
    const crew = Object.keys(p.crew).map(id => w.npcs[+id]).filter(n => n.alive && n.town === t.id);
    if (crew.length) { const each = Math.floor(p.coin / crew.length); crew.forEach((n, i) => { n.coin += each + (i === 0 ? p.coin - each * crew.length : 0); }); }
    else t.treasury += p.coin;
    p.coin = 0;
    const W = FOOD_WORKS[p.tier];
    log(w, "building_done", t.id, crew.map(n => n.id), -1, t.name + " finished its " + W.name + (W.yield > 1 ? ": each farmer and fisher brings in more food" : ": food keeps longer in store"), {kind: W.name});
    return;
  }
  if (k === "house") t.houses++;
  else if (k === "workplace") t.workplaces[p.job] = (t.workplaces[p.job] || 0) + 1;
  else if (k === "tavern" || k === "hall") t.venue = k;
  else if (k === "library") t.library = true;
  else if (k === "ring") {
    t.rings++; t.plotCap += RING_PLOTS;
    log(w, "wall_done", t.id, [], -1, t.name + " finished wall ring " + t.rings + " and has room to build outward", {rings: t.rings});
    return;
  } else if (k === "road") {
    const e = w.edges[p.edge];
    e.built[p.seg] = 1;
    if (roadProgress(e) >= 1) log(w, "road_done", t.id, [], -1, "The road between " + w.towns[e.a].name + " and " + w.towns[e.b].name + " is finished", {edge: e.id});
    else if (p.seg % 4 === 0) log(w, "road_segment", t.id, [], -1, "Builders of " + t.name + " paved more of the road to " + w.towns[otherEnd(e, t.id)].name, {edge: e.id, progress: roadProgress(e)});
    return;
  }
  log(w, "building_done", t.id, [], -1, t.name + " finished a " + (k === "workplace" ? JOBS[p.job] + "s' workshop" : k), {kind: k});
}

/** Query. Plots a town's buildings, ruins and new-building projects take. */
export function plotsUsed(t) {
  let n = t.houses + t.ruinedHouses + (t.venue || t.projects.some(p => p.kind === "tavern") ? 1 : 0) + (t.library ? 2 : 0);
  for (const j in t.workplaces) n += t.workplaces[j];
  for (const j in t.ruinedWork) n += t.ruinedWork[j];
  for (let k = 0; k < t.works; k++) n += FOOD_WORKS[k].plots;
  for (const p of t.projects) if (p.kind !== "tavern") n += p.plots;
  return n;
}

// ---------------------------------------------------------------- trade

/**
 * Command. Traders at home pick the best (edge, good) by margin and leave with goods; caravans arriving sell, pay the seller town and
 * the trader's fee, and pick a load for the way home. Raids happen on edges with a camp.
 */
function trade(w, res) {
  const d = w.day;
  for (const c of w.caravans.slice()) {
    if (c.arrive > d) continue;
    const to = w.towns[c.to], from = w.towns[c.from], n = w.npcs[c.trader];
    if (c.q > 0) {
      to.stock[c.good] += c.q; to.importToday[c.good] += c.q;
      const settle = Math.max(c.pFrom, to.price[c.good] / (1 + TRADE_MARGIN)); // v6: export parity (the buyer's price less the margin)
      const cost = Math.min(to.treasury, Math.floor(c.q / Q * settle));
      to.treasury -= cost; from.treasury += cost;
      from.premPool[c.good] += Math.max(0, cost - Math.floor(c.q / Q * c.pFrom)); // owed to the seller's makers of the good
      if (n.alive) pay(to, n, c.order >= 0 ? c.q / Q * c.pFrom * ORDER_FEE : c.q / Q * Math.max(0, to.price[c.good] - c.pFrom) * TRADER_CUT);
      log(w, "caravan_arrived", to.id, [n.id], -1, nameOf(n) + " brought " + (c.q / Q).toFixed(0) + " " + GOODS[c.good] + " from " + from.name + " to " + to.name, {good: GOODS[c.good], qty: c.q / Q, order: c.order});
    }
    w.caravans.splice(w.caravans.indexOf(c), 1);
    if (!n.alive) continue;
    if (!n.naive) { seeTown(w, n, to, attractOf(to)); if (!c.robbed) safeTrip(w, n, w.edges[c.edge]); } // v6: what the trader saw
    if (c.to === c.home) { n.away = -1; continue; }
    depart(w, to, n, w.edges[c.edge], true);
  }
  for (const t of w.towns) {
    if (!t.alive) continue;
    let want = 0;
    for (const e of edgesOf(w, t.id)) {
      const o = w.towns[otherEnd(e, t.id)];
      if (!o.alive) continue;
      const b = bestLoad(t, o, e);
      if (b && b.value > 0) want += Math.ceil(b.value * TRADER_CUT / (2 * tripDays(e)) / Math.max(1, t.wageEma));
    }
    t.tradeWant = want;
    for (const n of res[t.id]) {
      if (n.job !== J.trader || n.away >= 0 || ageOf(w, n) < WORK_AGE[0]) continue;
      const cands = [];
      for (const e of edgesOf(w, t.id)) {
        const o = w.towns[otherEnd(e, t.id)];
        if (!o.alive) continue;
        const b = bestLoad(t, o, e);
        if (b && b.value >= TRADE_MIN_DAYS * t.wageEma * tripDays(e) * TRADER_CUT) cands.push({e, b: {...b, cargo: b.q / Q * t.price[b.good]}});
      }
      const pick = chooseRoute(w, t, n, cands); // v6: margin minus the loss the trader fears on that road; an escort when it pays
      if (!pick) continue;
      let escort = null;
      if (pick.escort) {
        escort = escortFor(w, t, res[t.id]);
        if (escort) {
          const fee = Math.min(n.coin, MIND.escortFee); n.coin -= fee; escort.coin += fee;
          const fearEv = n.br[pick.e.id] ? n.br[pick.e.id].ev ?? -1 : -1;
          log(w, "escort_hired", t.id, [n.id, escort.id], fearEv, nameOf(n) + " paid " + nameOf(escort) + " " + fee + " coin to ride along to " + w.towns[otherEnd(pick.e, t.id)].name + ": " + (n.sex === "f" ? "she" : "he") + " fears that road", {edge: pick.e.id, fee});
          tie(n, escort.id, MIND.apprenticeTie / 3);
        }
      }
      depart(w, t, n, pick.e, false, null, escort ? escort.id : -1);
    }
  }
}

/** Pure function. Best good to carry from t to o on edge e: {good, q (centi), value (coin margin)} or null. */
function bestLoad(t, o, e) {
  const carry = carryOf(e);
  let best = null;
  for (let g = 0; g < GOODS.length; g++) {
    const keep = want(t, g) * Q, room = want(o, g) * Q;
    const q = Math.floor(Math.min(carry, t.stock[g] - keep, room - o.stock[g]));
    if (q < Q) continue;
    const gap = o.price[g] - t.price[g] * (1 + TRADE_MARGIN);
    if (gap <= 0 || o.treasury < q / Q * t.price[g]) continue;
    const value = q / Q * gap;
    if (!best || value > best.value) best = {good: g, q, value};
  }
  return best;
}

/**
 * Command. A trader leaves town t along e with `load` ({good, q, order}) or else the best margin load (empty when there is none, e.g.
 * heading home); a camp on the edge may rob the caravan.
 */
function depart(w, t, n, e, homeward, load = null, escort = -1) {
  const o = w.towns[otherEnd(e, t.id)];
  const b = load || (o.alive ? bestLoad(t, o, e) : null);
  const q = b ? b.q : 0, g = b ? b.good : 0;
  if (q > 0) { t.stock[g] -= q; t.exportToday[g] += q; e.traffic += q / Q; }
  const c = {id: (w.nextCaravan = (w.nextCaravan || 0) + 1), trader: n.id, home: n.town, from: t.id, to: o.id, edge: e.id, good: g, q,
    pFrom: t.price[g], left: w.day, arrive: w.day + tripDays(e), order: load ? load.order : -1, escort, robbed: false};
  if (homeward && !o.alive) return;
  w.caravans.push(c);
  n.away = c.id;
  const camp = e.camp >= 0 ? w.camps[e.camp] : null;
  // v6: bandits go for rich-looking cargo (value / MIND.raidValueRef) and leave escorted caravans mostly alone
  const lure = Math.min(1, q / Q * t.price[g] / MIND.raidValueRef) * (escort >= 0 ? MIND.escortCut : 1);
  if (camp && q > 0 && rand(w.seed, CH.raid, c.id, 0, w.day) < RAID_P * Math.min(1, camp.strength / CAMP_STRENGTH) * lure) {
    const stolen = Math.floor(q / 2);
    c.q -= stolen; camp.loot[g] += stolen;
    const home = w.towns[n.town];
    const value = stolen / Q * t.price[g];
    home.threat += value; t.threat += value / 2;
    home.lastRaid = log(w, "raid", home.id, [n.id], camp.event, (e.water ? "Pirates" : "Bandits") + " robbed " + nameOf(n) + " of " + home.name + " on the road to " + w.towns[otherEnd(e, home.id)].name, {camp: camp.id, edge: e.id, value});
    scare(householdOf(w, n), FEAR_RAID, home.lastRaid);
    c.robbed = true; robbed(w, n, e, home.lastRaid); // v6: the trader remembers and fears that road
  }
}

/** Command. Camps form on roads (more likely with traffic), regrow, and are cleared by guards; clearing pays the guard bounties. */
function camps(w) {
  const d = w.day;
  for (const e of w.edges) {
    e.trafficEma += EMA * (e.traffic - e.trafficEma); e.traffic = 0;
    const A = w.towns[e.a], B = w.towns[e.b];
    if (e.camp < 0) {
      if (A.alive && B.alive && rand(w.seed, CH.camp, e.id, 0, d) < CAMP_P / DAYS_PER_YEAR * (1 + e.trafficEma / TRAFFIC_REF)) {
        const c = {id: w.camps.length, edge: e.id, strength: CAMP_STRENGTH, loot: zeros(GOODS.length), event: -1, cleared: -1};
        c.event = log(w, "camp_formed", A.id, [], -1, (e.water ? "Pirates" : "Bandits") + " made camp on the road between " + A.name + " and " + B.name, {edge: e.id});
        w.camps.push(c); e.camp = c.id;
      }
      continue;
    }
    const c = w.camps[e.camp];
    c.strength += CAMP_REGROW;
    if (c.patrolled === d && c.strength > 0 && c.strength < MIND.campFlee * CAMP_STRENGTH && d - (c.movedDay ?? -1e9) >= DAYS_PER_YEAR) { // v6: bandits leave a patrolled road
      const quiet = [...edgesOf(w, e.a), ...edgesOf(w, e.b)].filter(x => x !== e && x.camp < 0 && w.towns[x.a].alive && w.towns[x.b].alive).sort((x, y) => y.trafficEma - x.trafficEma || x.id - y.id)[0];
      if (quiet) {
        e.camp = -1; quiet.camp = c.id; c.edge = quiet.id; c.movedDay = d;
        log(w, "camp_moved", A.id, [], c.event, (quiet.water ? "Pirates" : "Bandits") + " left the guarded road between " + A.name + " and " + B.name + " for the road between " + w.towns[quiet.a].name + " and " + w.towns[quiet.b].name, {from: e.id, edge: quiet.id});
        continue;
      }
    }
    if (c.strength > 0) continue;
    c.cleared = d; e.camp = -1;
    const back = A.alive ? A : B;
    for (let g = 0; g < GOODS.length; g++) { back.stock[g] += c.loot[g]; c.loot[g] = 0; }
    log(w, "camp_cleared", back.id, [], c.event, "Guards cleared the camp on the road between " + A.name + " and " + B.name, {edge: e.id});
    for (const t of [A, B]) {
      const bo = t.bounties.find(b => b.kind === "guard" && !b.filled);
      if (bo) fillBounty(w, t, bo, peopleOf(w, t.id).filter(n => n.job === J.guard), "The guard bounty of " + t.name + " was paid out");
    }
  }
}

// ---------------------------------------------------------------- eating and spending

/**
 * Command. Everyone eats from the town store (bread first, then the cheapest meal); adults pay for their family as they can. v3: households
 * gather their own firewood (common right), so heat is no longer a good (v2 heat wood made every town a lumber town).
 */
function consume(w, t, list) {
  const order = [G.bread, ...[G.fish, G.grain].sort((a, b) => t.price[a] / GOOD[GOODS[a]].food - t.price[b] / GOOD[GOODS[b]].food || a - b)];
  // v4 rationing: a short store is shared out evenly, so everyone eats less (and works less) before anyone goes without
  let wanted = 0; for (const n of list) wanted += mealsOf(ageOf(w, n));
  const projectNeed = zeros(GOODS.length); for (const p of t.projects) for (const g in p.need) projectNeed[G[g]] += Math.max(0, p.need[g]);
  const ration = Math.min(1, foodMeals(t) / Math.max(1e-6, wanted));
  for (const n of list) {
    const age = ageOf(w, n);
    let need = mealsOf(age) * ration, cost = 0;
    for (const g of order) {
      if (need <= 0) break;
      const got = take(w, t, g, need / GOOD[GOODS[g]].food * Q);
      need -= got / Q * GOOD[GOODS[g]].food; cost += got / Q * t.price[g];
    }
    const payer = age >= ADULT_AGE ? n : [n.mother, n.father].map(id => (id >= 0 ? w.npcs[id] : null)).find(p => p && p.alive && p.town === t.id);
    if (payer) { const c = Math.min(payer.coin, Math.floor(cost)); payer.coin -= c; t.treasury += c; }
    const missed = Math.max(0, need) + mealsOf(age) * (1 - ration); // meals short today: the ration cut plus what the store could not give
    const short = missed / mealsOf(age);
    if (short > 1 / 4) n.hungry++; else n.hungry = 0;
    n.health = short > HUNGER_SAFE ? n.health - HEALTH_LOSS * hungerHarm(short) : Math.min(1, n.health + 0.05);
    n.hunger += HUNGER_EMA * (short - n.hunger);
    n.fear *= FEAR_DECAY;
    if (age >= ADULT_AGE) for (const name in HOUSEHOLD_UPKEEP) { // v4: upkeep, needed whatever the coin
      const g = G[name], spare = t.stock[g] - projectNeed[g];
      t.askedToday[g] += HOUSEHOLD_UPKEEP[name] * Q;
      if (spare <= 0) continue;
      const got = take(w, t, g, Math.min(spare, HOUSEHOLD_UPKEEP[name] * Q));
      const c = Math.min(n.coin, Math.floor(got / Q * t.price[g])); n.coin -= c; t.treasury += c;
    }
    const saving = savingGoal(n) > 0; // v6: a person saving (tools, a goal) skips comforts and the market
    if (age >= ADULT_AGE && n.coin > COMFORT_BUFFER / 2 && !saving) { // v4: comforts out of spare coin give goods real buyers
      const budget = (n.coin - COMFORT_BUFFER / 2) * COMFORT_SPEND;
      for (const name in HOUSEHOLD_GOODS) {
        const g = G[name], spare = t.stock[g] - Math.max(projectNeed[g], want(t, g) * Q); // v5: comforts only from stock above what the town keeps (its want, projects included), so a surplus can build up and be sold away
        t.askedToday[g] += budget * HOUSEHOLD_GOODS[name] / Math.max(1e-6, t.price[g]) * Q;
        if (spare <= 0) continue;
        const got = take(w, t, g, Math.min(spare, budget * HOUSEHOLD_GOODS[name] / Math.max(1e-6, t.price[g]) * Q));
        const c = Math.min(n.coin, Math.floor(got / Q * t.price[g])); n.coin -= c; t.treasury += c;
      }
    }
    if (n.coin > COMFORT_BUFFER && !saving) { const c = Math.floor((n.coin - COMFORT_BUFFER) * SPEND); n.coin -= c; t.treasury += c; }
  }
}

// ---------------------------------------------------------------- culture

/** Command. Evening shows, hiring musicians, festivals and family trips to them, trips coming home. */
function culture(w, t, list, res) {
  const s = w.seed, d = w.day;
  t.performers = t.performers.filter(id => { const m = w.npcs[id]; return m.alive && m.town === t.id; });
  for (const id of t.performers) w.npcs[id].job = J.musician;
  if (t.venue && !t.venueRuined && t.performers.length) {
    let audience = 0, takings = 0;
    for (const n of list) if (n.coin > COMFORT_BUFFER / 2 && ageOf(w, n) >= ADULT_AGE && rand(s, CH.attend, n.id, 0, d) < ATTEND_P) { n.coin -= TICKET; takings += TICKET; audience++; }
    const each = Math.floor(takings / t.performers.length);
    t.performers.forEach((id, i) => { w.npcs[id].coin += each + (i === 0 ? takings - each * t.performers.length : 0); });
    if (d % PERFORMANCE_EVERY === t.id % PERFORMANCE_EVERY && audience >= 5) {
      const m = w.npcs[t.performers[0]];
      log(w, "performance", t.id, [m.id], -1, nameOf(m) + " played to " + audience + " in the " + t.venue + " of " + t.name, {audience, skill: Math.floor(m.skill[J.musician])});
    }
  }
  if (t.venue && !t.venueRuined && d % 3 === t.id % 3 && t.performers.length < VENUE_SLOTS[t.venue]) hire(w, t, res);
  // festivals: announce when the fireworks are in store, families from towns a short trip away come to see them
  if (t.festival && t.festival.day === d) {
    const used = take(w, t, G.fireworks, SHOW_FIREWORKS * Q);
    const visitors = w.living.filter(n => n.alive && n.trip === t.festival.event).length;
    log(w, "festival", t.id, [], t.festival.event, "Fireworks over " + t.name + " for " + (list.length + visitors) + " people" + (visitors ? ", " + visitors + " of them visitors" : ""), {phase: "show", visitors, used: used / Q});
    t.lastFestival = d; t.festival = null;
  } else if (!t.festival && t.stage >= 1 && t.stock[G.fireworks] >= SHOW_FIREWORKS * Q && d - t.lastFestival >= FESTIVAL_GAP) {
    const ev = log(w, "festival", t.id, [], -1, t.name + " announces a fireworks night in " + FESTIVAL_NOTICE + " days", {phase: "announce", day: d + FESTIVAL_NOTICE});
    t.festival = {day: d + FESTIVAL_NOTICE, event: ev};
    for (const e of edgesOf(w, t.id)) {
      const o = w.towns[otherEnd(e, t.id)], days = tripDays(e);
      if (!o.alive || days > TRIP_MAX_DAYS) continue;
      for (const n of res[o.id]) {
        if (n.sex !== "f" || n.spouse < 0 || n.away >= 0) continue;
        const h = w.npcs[n.spouse];
        if (!h.alive || h.town !== o.id || h.away >= 0 || n.coin + h.coin < TRIP_COST * 2 || rand(s, CH.trip, n.id, 0, d) >= TRIP_P) continue;
        const fam = [n, h, ...n.kids.map(id => w.npcs[id]).filter(k => k.alive && k.town === o.id && k.away < 0 && ageOf(w, k) < ADULT_AGE)];
        for (const p of [n, h]) { const c = Math.min(p.coin, TRIP_COST); p.coin -= c; t.treasury += c; }
        for (const p of fam) { p.away = -2; p.trip = ev; p.back = d + FESTIVAL_NOTICE + days; }
        log(w, "trip_start", o.id, fam.map(p => p.id), ev, "The " + h.fam + " family (" + fam.length + ") set out from " + o.name + " to see the fireworks in " + t.name, {to: t.id});
      }
    }
  }
}

/** Command. Hires the best musician (skill >= HIRE_SKILL) of this town or a neighbour into a free venue place; a neighbour moves here. */
function hire(w, t, res) {
  const towns = [t.id, ...edgesOf(w, t.id).map(e => otherEnd(e, t.id))].filter(id => w.towns[id].alive);
  const playing = new Set(w.towns.flatMap(o => o.performers));
  let best = null;
  for (const id of towns) for (const n of res[id]) {
    if (playing.has(n.id) || n.skill[J.musician] < HIRE_SKILL || ageOf(w, n) < ADULT_AGE || ageOf(w, n) >= WORK_AGE[1]) continue;
    if (n.spouse >= 0 && playing.has(n.spouse) && w.npcs[n.spouse].town !== t.id) continue; // the move would pull the spouse out of their venue (v2 ping-pong)
    if (!best || n.skill[J.musician] > best.skill[J.musician]) best = n;
  }
  if (!best) return;
  const from = w.towns[best.town];
  if (from !== t) moveHousehold(w, best, t, "to play in the " + t.venue);
  best.job = J.musician;
  t.performers.push(best.id);
  log(w, "hired", t.id, [best.id], best.milestone, nameOf(best) + " (music skill " + Math.floor(best.skill[J.musician]) + ")" + (from !== t ? " left " + from.name + " to play" : " now plays") + " in the " + t.venue + " of " + t.name, {role: "musician", from: from.id, skill: Math.floor(best.skill[J.musician])});
}

/** Command. Moves a person with spouse and young children to another town. */
function moveHousehold(w, n, to, why, cause = -1, reason = "") {
  const from = n.town, fam = [n];
  if (n.spouse >= 0 && w.npcs[n.spouse].alive && w.npcs[n.spouse].town === from) fam.push(w.npcs[n.spouse]);
  for (const p of fam.slice()) for (const id of p.kids) { const k = w.npcs[id]; if (k.alive && k.town === from && ageOf(w, k) < ADULT_AGE && !fam.includes(k)) fam.push(k); }
  for (const p of fam) { if (!p.naive) seeTown(w, p, w.towns[from], attractOf(w.towns[from])); p.town = to.id; p.movedDay = w.day; } // v6: they know the town they left
  peopleChanged(w);
  w.towns[from].performers = w.towns[from].performers.filter(id => !fam.some(p => p.id === id));
  log(w, "moved", to.id, fam.map(p => p.id), cause, "The " + n.fam + " household (" + fam.length + ") moved from " + w.towns[from].name + " to " + to.name + " " + why, {from, ...(reason ? {why: reason} : {})});
}

// ---------------------------------------------------------------- life

/** Command. Deaths, trips ending, marriages and births. */
function life(w, res) {
  const s = w.seed, d = w.day;
  for (const n of w.living) {
    if (!n.alive) continue;
    if (n.away === -2 && n.back <= d) {
      n.away = -1;
      if (n.sex === "f") log(w, "trip_end", n.town, [n.id, n.spouse], n.trip, "The " + n.fam + " family came home to " + w.towns[n.town].name + " from the fireworks", {});
      n.trip = -1;
    }
    const age = ageOf(w, n);
    if (rand(s, CH.death, n.id, 0, d) < deathHazard(age) / DAYS_PER_YEAR) { kill(w, n, "old age", -1); continue; }
    if (n.hungry >= STARVE_DAYS && rand(s, CH.death, n.id, 1, d) < STARVE_P * hungerHarm(n.hunger)) { kill(w, n, "starvation", -1); continue; }
    if (n.health <= 0) kill(w, n, n.hungry ? "starvation" : "sickness", -1);
  }
  for (const t of w.towns) {
    if (!t.alive) continue;
    const list = res[t.id].filter(n => n.alive && n.away < 0);
    const bedF = slack(t.bedRatio), foodF = slack(t.foodDays / BIRTH_FOOD_DAYS), landF = slack(t.landRatio);
    for (const n of list) {
      if (n.sex !== "f") continue;
      const age = ageOf(w, n);
      if (n.spouse < 0 || !w.npcs[n.spouse].alive) {
        if (age >= ADULT_AGE && age < 46 && rand(s, CH.marry, n.id, 0, d) < MARRY_RATE / DAYS_PER_YEAR) marry(w, t, n, list);
        continue;
      }
      const h = w.npcs[n.spouse];
      if (age < FERTILE[0] || age > FERTILE[1] || h.town !== t.id || h.away >= 0) continue;
      const kids = n.kids.filter(id => w.npcs[id].alive && ageOf(w, w.npcs[id]) < ADULT_AGE).length;
      if (rand(s, CH.birth, n.id, 0, d) >= BIRTH_RATE / DAYS_PER_YEAR * bedF * foodF * landF / (1 + KID_DAMP * kids)) continue;
      const baby = newNpc(w, t.id, rand(s, CH.birth, n.id, 1, d) < 0.5 ? "f" : "m", 0, h.fam, n.id, h.id);
      n.kids.push(baby.id); h.kids.push(baby.id);
      w.living.push(baby);
      peopleChanged(w);
      w.stats.births++;
      log(w, "born", t.id, [baby.id, n.id, h.id], -1, baby.name + " " + baby.fam + " was born in " + t.name, {});
    }
  }
}

/** Command. An unmarried woman marries a man of her town (or of a neighbouring town, who moves to hers). */
function marry(w, t, n, list) {
  const age = ageOf(w, n);
  const kin = m => m.mother === n.mother && n.mother >= 0 || m.id === n.father || m.father === n.father && n.father >= 0;
  const ok = m => m.alive && m.sex === "m" && (m.spouse < 0 || !w.npcs[m.spouse].alive) && m.away < 0 && ageOf(w, m) >= ADULT_AGE && Math.abs(ageOf(w, m) - age) <= MARRY_GAP && !kin(m);
  let cands = list.filter(ok), moved = false;
  if (!cands.length) {
    const near = new Set(edgesOf(w, t.id).map(e => otherEnd(e, t.id)));
    cands = w.living.filter(m => near.has(m.town) && ok(m));
    moved = true;
  }
  if (!cands.length) return;
  const friend = n.naive ? null : cands.filter(c => (n.ties[c.id] || 0) > 0).sort((a, b) => n.ties[b.id] - n.ties[a.id] || a.id - b.id)[0]; // v6: the closest friend first
  const m = friend || cands[Math.floor(rand(w.seed, CH.marry, n.id, 2, w.day) * cands.length)];
  if (moved) moveHousehold(w, m, t, "to marry");
  n.spouse = m.id; m.spouse = n.id; n.fam = m.fam;
  log(w, "married", t.id, [n.id, m.id], -1, nameOf(n) + " married " + m.name + " " + m.fam, {});
}

/** Command. A death: coin goes to the spouse, else a grown child in town, else the treasury. */
function kill(w, n, cause, ev) {
  if (!n.alive) return;
  n.alive = false; n.died = w.day; n.cause = cause;
  peopleChanged(w);
  w.stats.deaths++;
  if (cause === "starvation") w.stats.starved++;
  const t = w.towns[n.town];
  const heir = [n.spouse, ...n.kids].map(id => (id >= 0 ? w.npcs[id] : null)).find(p => p && p.alive && p.town === n.town && ageOf(w, p) >= ADULT_AGE);
  if (heir) heir.coin += n.coin; else t.treasury += n.coin;
  n.coin = 0;
  t.performers = t.performers.filter(id => id !== n.id);
  const c = n.away > 0 ? w.caravans.find(k => k.id === n.away) : null;
  if (c) { t.stock[c.good] += c.q; w.caravans.splice(w.caravans.indexOf(c), 1); } // the cargo comes home with the news
  const dev = log(w, "died", n.town, [n.id], ev, nameOf(n) + " of " + t.name + " died (" + cause + ")", {cause});
  for (const id of [n.spouse, n.mother, n.father, ...n.kids]) { const p = id >= 0 ? w.npcs[id] : null; if (p && p.alive && !p.naive) remember(w, p, "loss", dev); } // v6: grief
}

// ---------------------------------------------------------------- town planning

/** Command. A town's daily bookkeeping and decisions: use, prices, level, stage, spoilage, projects, bounties, founding, moving. */
function plan(w, t, list) {
  const d = w.day;
  const people = peopleOf(w, t.id).slice();
  const pop = people.length;
  if (pop === 0) {
    t.alive = false;
    log(w, "town_abandoned", t.id, [], -1, t.name + " is empty now", {});
    for (const bo of t.bounties) if (!bo.filled) { t.treasury += bo.escrow; bo.escrow = 0; bo.filled = true; }
    return;
  }
  for (let g = 0; g < GOODS.length; g++) {
    t.use[g] += EMA * (t.usedToday[g] / Q - t.use[g]);
    t.demand[g] += EMA * (t.askedToday[g] / Q - t.demand[g]); // v4: what households asked for, met or not
    t.importEma[g] += EMA * (t.importToday[g] / Q - t.importEma[g]);
    t.exportEma[g] += EMA * (t.exportToday[g] / Q - t.exportEma[g]);
    const spoil = Math.floor(t.stock[g] * GOOD[GOODS[g]].spoil * (GOOD[GOODS[g]].food ? t.spoilMult : 1)); // v5: a granary keeps food
    t.stock[g] -= spoil; w.ledger.spoiled[g] += spoil;
  }
  t.popNow = pop;
  if (t.blightUntil >= 0 && d >= t.blightUntil) { t.blight = 1; t.blightUntil = -1; }
  t.level = 0.5 + t.treasury / (t.treasury + TREASURY_PER_HEAD * pop);
  for (let g = 0; g < GOODS.length; g++) {
    const use = Math.max(useOf(t, g), USE_FLOOR[GOODS[g]] * pop, 0.01);
    t.price[g] = GOOD[GOODS[g]].base * priceFactor(t.stock[g] / Q / (use * GOOD[GOODS[g]].cover)) * t.level;
  }
  let meals = 0; for (const n of people) meals += mealsOf(ageOf(w, n));
  t.foodRatio = foodMeals(t) / Math.max(1, meals * FOOD_COVER);
  t.foodDays = foodMeals(t) / Math.max(1, meals);
  t.bedRatio = t.houses * HOUSE_BEDS / pop;
  let st = t.stage;
  while (st < STAGE_AT.length - 1 && pop >= STAGE_AT[st + 1]) st++;
  while (st > 0 && pop < STAGE_AT[st] * STAGE_DOWN) st--;
  if (st !== t.stage) { log(w, "stage_change", t.id, [], -1, t.name + " is now a " + STAGES[st], {from: STAGES[t.stage], to: STAGES[st]}); t.stage = st; }
  t.threat *= THREAT_DECAY;
  // guards wanted after raids
  const guards = list.filter(n => n.job === J.guard).length;
  if (t.threat > THREAT_PER_GUARD && guards < Math.ceil(t.threat / THREAT_PER_GUARD) && !t.bounties.some(b => b.kind === "guard" && !b.filled) && t.lastRaid !== undefined && d - w.events[t.lastRaid].day < DAYS_PER_YEAR) {
    postBounty(w, t, "guard", GUARD_REWARD, "Guards wanted in " + t.name + ": the roads are not safe", t.lastRaid, {});
  }
  // library book orders
  if (t.library && t.shelf.length < pop / BOOK_PER_RESIDENTS && !t.bounties.some(b => b.kind === "book" && !b.filled)) {
    postBounty(w, t, "book", BOOK_REWARD, "The library of " + t.name + " wants a new book", -1, {});
  }
  reserve(w, t);
  chooseProjects(w, t, pop);
  if (d % 6 === t.id % 6) { found(w, t, people); migrate(w, t, people); }
}

/** Command. Collects materials for projects from the store, urgent ones first; a project with all its materials is ready for builders. */
function reserve(w, t) {
  const order = t.projects.filter(p => p.urgent).concat(t.projects.filter(p => !p.urgent));
  for (const p of order) {
    if (p.ready) continue;
    let all = true;
    for (const g in p.need) {
      if (p.need[g] > 0) p.need[g] -= take(w, t, G[g], Math.min(p.need[g], t.stock[G[g]]));
      if (p.need[g] > 0) all = false;
    }
    p.ready = all;
  }
}

/** Command. Starts new projects: houses (or a wall ring when plots run out), workplaces for crowded jobs, a venue, a library, one road stretch. */
function chooseProjects(w, t, pop) {
  const pending = kind => t.projects.filter(p => p.kind === kind);
  const free = t.plotCap - plotsUsed(t);
  const beds = (t.houses + pending("house").length) * HOUSE_BEDS;
  // one new building waiting for materials at a time (repairs and roads apart): a town does not start what it cannot supply
  if (t.projects.some(p => !p.ready && !p.urgent && p.kind !== "road")) return roads(w, t);
  if (beds < pop * 1.1 + 2) {
    if (free >= 1) addProject(t, {kind: "house"}, BUILD.house);
    else if (!pending("ring").length) addProject(t, {kind: "ring"}, {plots: 0, cost: {stone: RING_COST.stone * (t.rings + 1)}, labor: RING_COST.labor * (t.rings + 1)});
  }
  // v5: the next food works, when the town is big enough, has room and can pay for it twice over
  const works = FOOD_WORKS[t.works];
  if (works && !pending("works").length && pop >= works.pop && free >= works.plots && t.treasury >= WORKS_COIN_MARGIN * works.coin) {
    const p = addProject(t, {kind: "works", tier: t.works}, works);
    p.coin = works.coin; t.treasury -= works.coin;
  }
  const L = zeros(JOBS.length);
  for (const n of peopleOf(w, t.id)) L[n.job]++;
  for (let j = 0; j < JOBS.length; j++) {
    if (!JOB[JOBS[j]].out || L[j] < 2 || (t.workplaces[j] || 0) * WORKPLACE_SLOTS >= L[j] || free < 2) continue;
    if (t.projects.some(p => p.kind === "workplace" && p.job === j)) continue;
    addProject(t, {kind: "workplace", job: j}, BUILD.workplace);
    break;
  }
  if (t.stage >= 1 && !t.venue && !pending("tavern").length) addProject(t, {kind: "tavern"}, BUILD.tavern);
  if (t.stage >= 2 && t.venue === "tavern" && !t.venueRuined && !pending("hall").length) addProject(t, {kind: "hall"}, {...BUILD.hall, plots: 0});
  if (t.stage >= 1 && !t.library && free >= 3 && !pending("library").length) addProject(t, {kind: "library"}, BUILD.library);
  roads(w, t);
}

/** Command. Starts one road stretch from this town's end of its busiest unfinished road (when none is under way). */
function roads(w, t) {
  if (!t.projects.some(p => p.kind === "road")) {
    const edges = edgesOf(w, t.id).filter(e => roadProgress(e) < 1).sort((a, b) => b.trafficEma - a.trafficEma || a.id - b.id);
    for (const e of edges) {
      const n = e.built.length;
      const order = e.a === t.id ? [...Array(n).keys()] : [...Array(n).keys()].reverse();
      const seg = order.find(k => !e.built[k] && !w.towns.some(o => o.projects.some(p => p.kind === "road" && p.edge === e.id && p.seg === k)));
      if (seg === undefined) continue;
      addProject(t, {kind: "road", edge: e.id, seg}, {plots: 0, cost: {stone: SEG_STONE}, labor: SEG_LABOR});
      break;
    }
  }
}

/** Command. Posts a bounty: the reward moves from the treasury into escrow (as much as the treasury has). */
function postBounty(w, t, kind, reward, text, cause, data) {
  const escrow = Math.max(0, Math.min(t.treasury, Math.floor(reward)));
  t.treasury -= escrow;
  const bo = {id: ++t.nextBounty, kind, escrow, reward: escrow, text, filled: false, posted: w.day, data, event: -1};
  bo.event = log(w, "bounty_posted", t.id, [], cause, text + " (reward " + escrow + ")", {bounty: bo.id, kind, reward: escrow});
  t.bounties.push(bo);
  return bo;
}

/** Command. Pays a bounty's escrow to the people who filled it (to the treasury if nobody did) and logs it. */
function fillBounty(w, t, bo, people, text) {
  bo.filled = true;
  if (people.length) {
    const each = Math.floor(bo.escrow / people.length);
    people.forEach((n, i) => { n.coin += each + (i === 0 ? bo.escrow - each * people.length : 0); });
  } else t.treasury += bo.escrow;
  bo.escrow = 0;
  log(w, "bounty_filled", t.id, people.map(n => n.id), bo.event, text, {bounty: bo.id, kind: bo.kind});
  t.bounties = t.bounties.filter(b => !b.filled || w.day - b.posted < DAYS_PER_YEAR);
}

/** Command. A crowded town sends a group of households to found a town on the nearest free site. */
function found(w, t, people) {
  if (people.length < FOUND_POP || t.bedRatio > 1.05 || t.foodRatio < 0.75 || w.day - w.lastFound < FOUND_GAP_YEARS * DAYS_PER_YEAR) return;
  const site = w.sites.filter(s => s.town < 0).sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z) || a.id - b.id)[0];
  if (!site) return;
  const group = [];
  for (const n of people) {
    if (group.length >= FOUND_GROUP) break;
    if (n.sex !== "f" || n.spouse < 0 || n.away >= 0 || group.includes(n)) continue;
    const h = w.npcs[n.spouse];
    if (!h.alive || h.town !== t.id || h.away >= 0 || t.performers.includes(h.id) || t.performers.includes(n.id)) continue;
    group.push(n, h, ...n.kids.map(id => w.npcs[id]).filter(k => k.alive && k.town === t.id && k.away < 0 && ageOf(w, k) < ADULT_AGE));
  }
  if (group.length < FOUND_GROUP) return;
  const o = newTown(w, site, townName(w.seed, w.towns.length, site.biome, new Set(w.towns.map(x => x.name))));
  o.houses = Math.ceil(group.length * 1.2 / HOUSE_BEDS);
  for (const n of group) n.town = o.id;
  peopleChanged(w);
  let meals = 0; for (const n of group) meals += mealsOf(ageOf(w, n));
  for (const g of FOODS) { const q = Math.min(t.stock[g], Math.ceil(meals * FOOD_COVER * 1.5 / GOOD[GOODS[g]].food / FOODS.length * Q)); t.stock[g] -= q; o.stock[g] += q; }
  for (const [g, u] of [["wood", 15], ["plank", 15], ["stone", 10], ["tools", 2]]) { const q = Math.min(t.stock[G[g]], u * Q); t.stock[G[g]] -= q; o.stock[G[g]] += q; }
  const gift = Math.floor(Math.min(t.treasury / 3, TREASURY_PER_HEAD * group.length));
  t.treasury -= gift; o.treasury += gift;
  w.lastFound = w.day;
  addEdge(w, t, o, false);
  const near = w.towns.filter(x => x.alive && x !== t && x !== o).sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z) || a.id - b.id)[0];
  if (near) addEdge(w, near, o, false);
  for (const n of group) if (!n.naive) seeTown(w, n, t, attractOf(t)); // v6: settlers know the town they came from
  log(w, "town_founded", o.id, group.map(n => n.id), -1, group.length + " people of " + t.name + " founded " + o.name, {from: t.id});
  allocate(w, o, group, true);
  for (const n of peopleOf(w, t.id)) if (!n.naive) seeTown(w, n, o, attractOf(o)); // v6: the town they left saw them go and knows where
}

/** Pure function. How a town looks to a would-be mover: price level plus food, beds and land (each capped at MOVE_PULL_CAP) minus joblessness. */
function attractOf(o) { return o.level + MOVE_WEIGHT * (Math.min(MOVE_PULL_CAP, o.foodRatio) + Math.min(MOVE_PULL_CAP, o.bedRatio) + Math.min(MOVE_PULL_CAP, o.landRatio)) - JOBLESS_WEIGHT * o.jobless; }

/** Command. Now and then a household moves to a neighbouring town that is clearly better (price level, food, beds). v6: smart households judge other towns by what they believe of them (seen or heard) and say so first. */
function migrate(w, t, people) {
  // free land pulls settlers out of crowded towns into young ones (the restoring force between towns)
  const attract = attractOf;
  const kinHere = n => [n.mother, n.father, ...n.kids].filter(id => id >= 0 && w.npcs[id].alive && w.npcs[id].town === t.id && ageOf(w, w.npcs[id]) >= ADULT_AGE).length;
  for (const n of people) {
    if (n.away >= 0 || ageOf(w, n) < ADULT_AGE || (n.sex === "f" && n.spouse >= 0 && w.npcs[n.spouse].alive) || t.performers.includes(n.id)) continue;
    // v4: the household's own needs push: the most afraid, hungriest and jobless adult of it counts
    const fam = householdOf(w, n), adults = fam.filter(p => ageOf(w, p) >= ADULT_AGE);
    const pushes = {fear: Math.max(...fam.map(p => p.fear)), hunger: Math.max(...fam.map(p => p.hunger)),
      jobless: adults.some(p => p.job === J.idle && ageOf(w, p) < WORK_AGE[1]) && !adults.some(p => p.job !== J.idle) ? 1 : 0};
    let push = 0; for (const k in PUSH) push += PUSH[k] * pushes[k];
    if (w.day - (n.movedDay ?? -1e9) < MOVE_STAY_YEARS * DAYS_PER_YEAR || rand(w.seed, CH.move, n.id, 0, w.day) >= MOVE_P / DAYS_PER_YEAR * 6 * (1 + push)) continue;
    let best = null, bv = attract(t) + MOVE_EDGE + KIN_TIE * kinHere(n) - PUSH_ATTRACT * push; // grown kin in town hold a household here
    for (const e of edgesOf(w, t.id)) {
      const o = w.towns[otherEnd(e, t.id)];
      if (!o.alive || o.houses * HOUSE_BEDS - peopleOf(w, o.id).length < 4) continue;
      const known = n.naive ? null : n.bt[o.id];
      if (!n.naive && !known) continue; // v6: a town nobody told them about is not an option
      const v = n.naive ? attract(o) : known.a;
      if (v > bv) { bv = v; best = o; }
    }
    if (!best) continue;
    const why = Object.keys(PUSH).reduce((a, k) => (PUSH[k] * pushes[k] > PUSH[a] * pushes[a] ? k : a), "fear");
    const main = PUSH[why] * pushes[why] > 0 ? why : "life";
    const scared = fam.reduce((a, p) => (p.fear > a.fear ? p : a), fam[0]);
    const raid = main === "fear" && scared.fearEvent >= 0 && w.events[scared.fearEvent].kind === "raid" ? w.events[scared.fearEvent] : null;
    const text = raid ? "after the robbery on the road to " + w.towns[otherEnd(w.edges[raid.data.edge], t.id)].name
      : {fear: "to feel safe again", hunger: "away from hunger", jobless: "to find work", life: "for a better life"}[main];
    if (!n.naive) { // v6: the plan, with what they know of the new town and who told them
      const k = n.bt[best.id], via = k.via !== n.id ? w.npcs[k.via] : null;
      const ev = log(w, "plan", t.id, fam.map(p => p.id), main === "fear" ? scared.fearEvent : -1, "The " + n.fam + " household decides to move to " + best.name + " " + text + ": " + (via ? nameOf(via) + " told them" : "they saw for themselves") + " it is better there", {plan: "move", to: best.id, why: main, via: k.via});
      for (const p of fam) remember(w, p, "move", ev);
    }
    moveHousehold(w, n, best, text, main === "fear" ? scared.fearEvent : -1, main);
    for (const p of fam) if (!p.naive) seeTown(w, p, best, attractOf(best));
  }
}
