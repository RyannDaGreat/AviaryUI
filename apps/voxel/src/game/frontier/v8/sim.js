// Frontier v7 (copied from v6, which was copied from v5, then changed; report section 23) day step. v6: people decide for themselves (mind.js); the board posts openings.
// v5 header: Frontier v5 (copied from v4, then changed; report section 22) day step. v5 changes: food works (mill, granary, irrigation, plough teams).
// v4 header: Frontier v4 (copied from v3, then changed; report section 21) day step.
// v4 changes: household comforts, exports capped by real buyers (spare hands stay idle), hunger and fear per person, need-ordered slots,
// pushed moves that name their cause, blight. v5 drops v3's standing orders (98% were cancelled in v4) and moves trade before work.
// v3 header: One call = one day for every town, in a fixed order (report section 18):
// hazards -> job board -> work -> trade -> eating and heat -> culture -> life -> town planning.
// The job board (allocate) is the core change from v1: each town staffs jobs from its shortages, a few moves per day.
// v3 changes (report section 20): standing orders between towns, households gather their own firewood, resident and edge indexes.
import {rand} from "./rng.js";
import {ID, BASE_PLOTS, NEWCOMER_PER_YEAR, NEWCOMER_AGE, NEWCOMER_SPAN, BANDIT, GOODS, G, GOOD, FOODS, USE_FLOOR, JOBS, J, JOB, MAKER, Q, DAYS_PER_YEAR, SEASON_DAYS, SITE_K, POOR_SITE, WORKPLACE_MULT,
  WORKPLACE_SLOTS, TOOL_WEAR, TOOL_BONUS, FARM_SEASON, SKILL_BASE, SKILL_SPAN, SKILL_GAIN, BOOK_MULT, BOOK_MIN_LEVEL, FEAR_AFTER_MOVE, ADJUST_DAYS, MOVE_SHARE,
  BUILD_HORIZON, WORK_AGE, ADULT_AGE, MEALS, STARVE_DAYS, STARVE_P, BIRTH_RATE, FERTILE, KID_DAMP, SLACK_SPAN, MARRY_RATE, MARRY_EACH, MARRY_MAX_AGE, ELDER_AGE,
  MARRY_GAP, COMFORT_BUFFER, SPEND, BIRTH_FOOD_DAYS, TREASURY_PER_HEAD, MOVE_P, MOVE_EDGE, MOVE_STAY_YEARS, HOUSE_BEDS, BUILD, REPAIR_SHARE, RING_PLOTS, RING_COST,
  STAGES, STAGE_AT, STAGE_DOWN, VENUE_SLOTS, SEG_LABOR, SEG_STONE, TRAIL_SPEED, ROAD_SPEED, CARRY_FOOT, CARRY_CART, TRADE_MIN_DAYS,
  ORDER_GOODS, ORDER_REVIEW_DAYS, ORDER_KEEP, ORDER_RETRY_YEARS, ORDER_FEE, ORDER_MIN_LOAD, ORDER_GRACE_REVIEWS,
  TRADER_CUT, TRADE_MARGIN, CAMP_P, TRAFFIC_REF, CAMP_STRENGTH, RAID_P, CLEAR_RATE, THREAT_PER_GUARD, THREAT_DECAY, HAZARDS, FIRE_P,
  ZOMBIE_RATE, ZOMBIE_HURT, ZOMBIE_PACK, PRACTICE_GAIN, HIRE_SKILL, MILESTONES, TICKET, ATTEND_P, PERFORMANCE_EVERY, BOOK_DAYS, BOOK_PER_RESIDENTS,
  FESTIVAL_GAP, FESTIVAL_NOTICE, SHOW_FIREWORKS, TRIP_COST, TRIP_P, TRIP_MAX_DAYS, FOUND_POP, FOUND_GROUP, FOUND_GAP_YEARS, CH,
  BLIGHT, FORCED_STORM_U, HUNGER_EMA, HUNGER_DRAG, FEAR_RAID, FEAR_ZOMBIE, FEAR_STORM, FEAR_DECAY, NEED_HUNGER, NEED_POOR, NEED_KID, NEED_SKILL,
  PUSH, PUSH_ATTRACT, JOBLESS_WEIGHT, GLUT_COVER, FOOD_SPARE, HUNGER_SAFE, HEALTH_LOSS, HOUSEHOLD_GOODS, HOUSEHOLD_UPKEEP, COMFORT_SPEND, ORDER_SELF_KEEP, FOOD_WORKS, WORKS_COIN_MARGIN, MIND, ROLES, aJob} from "./data.js";
import {ageOf, deathHazard, newNpc, newTown, addEdge, zeros} from "./world.js";
import {townName, givenName, familyName} from "./names.js";
import {output, richness} from "./econ.js";
import {decide, afterWork, apprenticeK, toolK, talk, seeTown, safeTrip, robbed, chooseRoute, routeOf, escortFor, patrolRoad, remember, lovedOf, tie, savingGoal, comfortCoin, tripDone, roadDanger} from "./mind.js";
import {possessed, order} from "./possess.js";
import {mutual, kinOf} from "./identity.js";
import {giveStart} from "./projects.js";
import {chores, term, leftHome, noteLeftHome} from "./schedule.js";
import {believe, knows, knowTrades, practisedIn} from "./beliefs.js";
import {wantedCost, mealCap, eaten} from "./taste.js";
import {keeps, keepOf, keep, buildPools, heldMeals, heldOf, eatHeld, restock, shareOf, cheapestFirst, bequeath, householdView} from "./goods.js";
import {rotated, fairShare, withdraw, lose, listFor, payTown, payBasket, buyCommon, gather, askMove, bookFlow, raiseLevy, repayDebts, forgiveDebts, endowShares, splitEqual, bookMeals} from "./market.js";
import {storesOn, setCovers, spoilStores} from "./stores.js";
import {pathsOn, walkCreditOn, buyPaths, applyWalkCredit} from "./paths.js";
import {hireOn, hireOrSelf, mendOwn, diyProgress, hireDays, hireRestore} from "./hire.js";
import {activities} from "./activity.js";
import {travelMeals} from "./travelfood.js";
import {trainBase} from "./skills.js";
import {curved, curveYes, curvedBold, curveNumbers, yearOf} from "./curves.js";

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
/** v7 H1: fear and health lost per night outside without a bed (invented, not approved by owner; health heals 0.05 a fed day). */
const OUTSIDE_FEAR = 0.005, OUTSIDE_HEALTH = 0.01;
/** v7: share of each day the grown members of a household without beds spend raising their own cabin (not approved by owner). */
export const SELF_BUILD_SHARE = 0.5;
/** v7: a bread meal is worth this many plain meals to an eater (a baked meal; invented, not approved by owner). */
const BREAD_TASTE = 1.5;
/** EMA weight per day for use, trade flows and wages. */
const EMA = 0.2;
/** Service jobs (builder, guard, musician) earn this share of the town's producer wage. */
export const SERVICE_WAGE = 0.9;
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
  if (lone <= 0) return 0; // no site here (SITE_MIN): nobody works it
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
    for (const n of w.living) if (n.alive && n.town >= 0) c.people[n.town].push(n); // v7: bandits (town -1) belong to no town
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

/** Event kinds that are a person's own decision (v7 V1: the first actor's mind.lastReason is the latest of them). */
const DECISIONS = new Set(["plan", "plan_set", "plan_step", "plan_done", "plan_failed", "plan_revised", "apprentice", "apprenticed", "service", "need_shift", "trader_scouts", "trader_broke", "escort_hired", "decision"]);

/** Command. Appends an event (adapter EVENT) and returns its index; a decision kind becomes its first actor's last reason (v7). */
export function log(w, kind, town, actors, cause, text, data = {}) {
  w.events.push({day: w.day, kind, town, actors, cause, text, data});
  const ev = w.events.length - 1;
  if (DECISIONS.has(kind) && actors.length) w.npcs[actors[0]].reason = ev;
  return ev;
}
export const nameOf = n => n.name + " " + n.fam;

/**
 * Query (reads w.npcs). The ids of the given ids whose person is alive, for event actor lists (the dead are not part of an event logged today).
 * @example liveIds(w, [3, 9]) // [3] when person 9 is dead
 */
const liveIds = (w, ids) => ids.filter(id => w.npcs[id].alive);

/**
 * Pure function. Harm of a hunger level (share of meals missed): 0 up to HUNGER_SAFE, then rising as a square to 1 at no food.
 * @example hungerHarm(0.3) // 0
 * @example hungerHarm(0.7) // 0.25
 * @example hungerHarm(1) // 1
 */
export function hungerHarm(h) { const x = Math.max(0, (h - HUNGER_SAFE) / (1 - HUNGER_SAFE)); return x * x; }

/** Pure function. Work effort of a person: 1 fed, down to 1 - HUNGER_DRAG starving. @example effort({hunger: 0.5}) // 0.75 */
export function effort(n) { return (1 - HUNGER_DRAG * n.hunger) * (1 - n.selfShare); } // v7: less while building their own cabin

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

/** The day's wages owed (person -> coin) while work() runs with ID.fix.wageShare on; null otherwise (then pay() pays at once, in call order). */
let owedBook = null;

/**
 * Command. Treasury pays a person up to `amount` coin (never more than it has); returns the coin paid. While work() collects the day's
 * wages (owedBook set) nothing moves: the whole amount is written down as owed and returned, and settleWages pays it.
 */
function pay(t, n, amount) {
  if (owedBook) { const c = Math.max(0, Math.floor(amount)); owedBook.set(n, (owedBook.get(n) || 0) + c); return c; }
  const c = Math.max(0, Math.min(t.treasury, Math.floor(amount)));
  t.treasury -= c; n.coin += c; bookFlow(t, "wages", -c);
  return c;
}

/**
 * Pure function. The share of what is owed that a treasury can pay: 1 when it covers everything, else the treasury over the total.
 * @param {number} owed - total coin owed (>= 0)
 * @param {number} treasury - coin the treasury has
 * @returns {number} in [0, 1]
 * @example wageShareOf(100, 40) // 0.4 (everyone gets 40% of what they are owed)
 * @example wageShareOf(100, 250) // 1
 */
export function wageShareOf(owed, treasury) { return owed <= 0 ? 1 : Math.max(0, Math.min(1, treasury / owed)); }

/**
 * Command. Pays a day's wages from the town treasury: each person owed gets floor(owed x share) coin, the same share for all (wageShareOf).
 * Moves coin from t.treasury to the people only (money is conserved); rounding down keeps the total within the treasury.
 * @param {Map<object, number>} owed - person -> coin owed
 * @returns {number} the share paid
 * @example settleWages(t, new Map([[a, 60], [b, 40]])) // treasury 50: a gets 30, b gets 20, returns 0.5
 */
export function settleWages(t, owed) {
  let total = 0; for (const c of owed.values()) total += c;
  const share = wageShareOf(total, t.treasury);
  for (const [n, c] of owed) { const got = Math.floor(c * share); t.treasury -= got; n.coin += got; bookFlow(t, "wages", -got); }
  return share;
}

/** Command. Takes up to q centi-units of good g from a town's store for use (ledger "used"); returns what it got. */
export function take(w, t, g, q) {
  const got = Math.max(0, Math.min(t.stock[g], Math.ceil(q)));
  t.stock[g] -= got; w.ledger.used[g] += got; t.usedToday[g] += got;
  return got;
}

/** Pay a producer is believed to earn but nobody paid (market on: what their output would have fetched; the sale pays later): the sum of today's work(), and the part of one person's day. Never read with the market off. */
let imputedSum = 0, imputedNow = 0;

/**
 * Command. A maker's inputs for q centi-units of output (job j, person n): with the market off they come out of the town's store free and q is cut to what the store holds (the pay is the output's
 * worth less the inputs'); with it on from their household's store, then bought from the stall with their coin (market.js gather). Returns the centi-units they can make; the inputs are taken.
 * @param {number[]|null} short the stall's share of each good a maker may take today (stallShare), market on only
 */
function takeInputs(w, t, n, j, q, pools, short) {
  if (ID.market.on) return INPUTS[j].length ? gather(w, t, n, pools.of.get(n.id).members, INPUTS[j], q, short, take) : q;
  for (const [ig, r] of INPUTS[j]) q = Math.min(q, Math.floor(t.stock[ig] / r));
  if (q <= 0) return 0;
  for (const [ig, r] of INPUTS[j]) take(w, t, ig, q * r);
  return q;
}

/** Pure function. Worth in coin of the inputs of q centi-units of job j's output at the town's prices. @example inputCost({price: [2]}, J.baker, 100) // 4 (a loaf takes 2 grain, grain is 2 coin) */
function inputCost(t, j, q) { let c = 0; for (const [ig, r] of INPUTS[j]) c += q * r / Q * t.price[ig]; return c; }

/** Pure function. For each good, the share of what makers ask of the stall that it can give (1: all of it), asked as `makers` = [{n, q}] (person, planned output) with their household's own store counted first. */
function stallShare(t, makers, pools) {
  const short = new Array(GOODS.length).fill(1), demand = zeros(GOODS.length);
  for (const {n, q} of makers) { const members = pools.of.get(n.id).members; for (const [ig, r] of INPUTS[n.job]) demand[ig] += Math.max(0, q * r - heldOf(members, ig)); }
  for (let g = 0; g < GOODS.length; g++) if (demand[g] > 0) short[g] = fairShare(t.stock[g], demand[g]);
  return short;
}

/**
 * Command (market off: pays from the treasury). What a producer's output is worth to them today: the treasury pays it (pay) with the market off; with it on nobody pays it (it is sold from the stall later) and the number is the
 * belief about the job's pay, a whole number of coin at least 0, added to the person's imputed pay.
 */
function outputPay(t, n, amount) {
  return ID.market.on ? Math.max(0, Math.floor(amount)) : pay(t, n, amount);
}

/** Command. The town takes q centi-units of good g for its common use (project materials, tools worn, paper, fireworks, works upkeep): the treasury pays the stall's owners for them with the market on (market.js buyCommon: only what it can pay for); with it off they come out of the store free, as before. Returns what it got. */
export function takeCommon(w, t, g, q) { return ID.market.on ? buyCommon(w, t, g, q, take) : take(w, t, g, q); }

/** Command (market on only). Person n takes everything they have on any town's stall back into their own store (a trader's cargo may lie in a town that is not their home; it goes to them wherever they are). */
function withdrawAll(w, n) { for (const o of w.towns) withdraw(o, n); }

/**
 * Command (market on only; stage (b)). The town levies `amount` coin (rounded up) from its households, an equal share per adult (market.js raiseLevy; what a household cannot pay it owes), and the coin collected goes
 * into the treasury. Returns the coin collected. The rule is invented, not approved by owner.
 * @param {object[][]} households the town's households today, as householdsOf gives them @param {string} key the cause the treasury books the coin under
 * @example levyTo(w, t, 30, householdsOf(w, peopleOf(w, t.id)), "levy") // 30 asked of 10 adults: 3 coin each; t.treasury grows by what they paid
 */
function levyTo(w, t, amount, households, key) {
  const got = raiseLevy(t, households, n => ageOf(w, n) >= ADULT_AGE, Math.ceil(amount), w.day);
  t.treasury += got; bookFlow(t, key, got);
  return got;
}

/**
 * Command (market on only; stage (b)). Every project the town has decided and not yet levied for is levied for now: the materials it needs at today's town prices go into the treasury (it buys them from the stall's
 * owners as the project takes them), a works' coin for its builders goes into the project (p.coin, paid to its builders when it is done). A project the households build themselves is not levied.
 * @example // a road stretch of 4 stone at price 3 decided today: the town levies 12 coin, once (p.levied)
 */
function levyProjects(w, t) {
  let hh = null;
  for (const p of t.projects) {
    if (p.levied) continue;
    p.levied = true;
    if (p.selfBuilt) continue;
    hh = hh || householdsOf(w, peopleOf(w, t.id).filter(n => n.away < 0));
    let materials = 0; for (const g in p.cost0) materials += p.cost0[g] / Q * t.price[G[g]];
    if (materials > 0) levyTo(w, t, materials, hh, "levy");
    if (p.kind === "works") { const got = raiseLevy(t, hh, n => ageOf(w, n) >= ADULT_AGE, FOOD_WORKS[p.tier].coin, w.day); p.coin = got; bookFlow(t, "levy", got); bookFlow(t, "worksCoin", -got); }
  }
}

/** Query. Coin the town could raise today: its treasury and what its residents hold (stage (b): a town decides a works or a wall when it could pay for it; with the market off the treasury alone is asked). */
function townCoin(w, t) {
  let c = t.treasury;
  if (ID.market.on) for (const n of peopleOf(w, t.id)) c += n.coin;
  return c;
}

/**
 * Command (world creation; stage (d), market on only). The founding endowment of each original town (TREASURY_PER_HEAD per head, which world.js put in its treasury) goes to its founding households instead,
 * equal per person (market.js endowShares), and within a household equal among its adults (a household with no adult: its first member). Money is conserved. Off: nothing.
 */
export function endowFounders(w) {
  if (!ID.market.on) return;
  for (const t of w.towns) {
    const hh = householdsOf(w, peopleOf(w, t.id));
    if (!hh.length || t.treasury <= 0) continue;
    const total = t.treasury, give = endowShares(total, hh.map(h => h.length));
    hh.forEach((h, i) => { const adults = h.filter(n => ageOf(w, n) >= ADULT_AGE), who = adults.length ? adults : [h[0]]; splitEqual(give[i], who.length, 0).forEach((c, k) => { who[k].coin += c; }); });
    t.treasury = 0; bookFlow(t, "endowment", -total);
  }
}

/**
 * Query. The household pools of a town's people today (goods.js buildPools), made once for `list` (the day's residents: work and consume share it).
 * Only called when ID.goods.on.
 */
const POOLS = new WeakMap();
function poolsOf(w, list) {
  if (!POOLS.has(list)) {
    const pools = buildPools(householdsOf(w, list), n => mealsOf(ageOf(w, n)), n => ageOf(w, n) >= ADULT_AGE);
    if (storesOn()) setCovers(pools.all, w.day); // stores.js: a household's food cover is the months until its own food next comes in
    POOLS.set(list, pools);
  }
  return POOLS.get(list);
}

/**
 * Command. Fresh output q (centi-units of good g, made by person n in trade j) goes to the town's stock, except the share their household keeps (goods.js keepOf);
 * the ledger, the town's production and today's making count all of it. Returns the centi-units kept.
 */
function deposit(w, t, n, j, g, q, pools) {
  const kept = pools && keeps(j) ? keepOf(pools.of.get(n.id), g, q) : 0;
  t.stock[g] += q - kept; if (kept) keep(n, g, kept);
  if (ID.market.on) listFor(t, n, g, q - kept); // market.js: what the household does not keep is on the stall, theirs until it sells
  w.ledger.produced[g] += q; t.produced[g] += q; t.madeToday[g] += q;
  if (ID.market.on) { bookMeals(t, "made", g, q); bookMeals(t, "kept", g, kept); } // measurement only
  return kept;
}

/** Query. The household of person n (the people of their town who share a store with them) as goods.js householdView shows it, or null if they are not in a town. Needs the switch on. */
export function larderOf(w, n) {
  if (n.town < 0) return null;
  const members = householdsOf(w, peopleOf(w, n.town).filter(m => m.away < 0)).find(f => f.includes(n)) || [n];
  return householdView(members, members.reduce((s, m) => s + mealsOf(ageOf(w, m)), 0));
}

// ---------------------------------------------------------------- the day

/**
 * Command. Advances the world by one day (mutates w). Throws if a possessed person waits for an order (turn-based mode: use dayOf).
 */
export function stepDay(w) {
  if (!dayOf(w).next().done) throw new Error("frontier v8: a possessed person is waiting for an order; step through the adapter (turn-based)");
}

/**
 * Command (generator). One day; yields {person, at, auto, options, sheet} when a possessed person needs an order in turn-based mode and
 * goes on with the order passed to next() (possess.js).
 */
export function* dayOf(w) {
  const res = residents(w);
  hazards(w, res);
  res.forEach((list, i) => { res[i] = list.filter(n => n.alive); }); // storms and fires kill people today: the dead make no decisions (a possessed dead person would be asked for an order)
  for (const t of w.towns) if (t.alive) { t.usedToday = zeros(GOODS.length); t.askedToday = zeros(GOODS.length); t.madeToday = zeros(GOODS.length); t.importToday = zeros(GOODS.length); t.exportToday = zeros(GOODS.length); if (ID.market.on) t.soldToday.fill(0); }
  for (const t of w.towns) if (t.alive) { const a = allocate(w, t, res[t.id], false); yield* decide(w, t, a.workers, a.target, a.count); sideRoles(w, t, a.workers); }
  if (ID.fix.travelFood) travelMeals(w, (t, n) => eat(w, t, n, 1, mealCosts(t))); // a trader on a leg eats at the nearest town (travelfood.js)
  yield* trade(w, res); // v5: before work, so buyers pay for cargo out of yesterday's takings (after work the producers' pay has emptied the treasury and v4 trade died)
  if (ID.act.on) for (const t of w.towns) if (t.alive) activities(w, t, res[t.id]); // v8 step A: how each adult spends the month's blocks (sets timeShare, which work reads)
  if (walkCreditOn()) for (const t of w.towns) if (t.alive) applyWalkCredit(w, t, res[t.id]); // paths.js: walking time is time not worked (timeShare scaled by what the month's walk leaves of the work month)
  if (hireOn()) hireDays(w); // hire.js: the days people hired for work on a house project, instead of at their own job (their time share is 0 until work is done)
  for (const t of w.towns) if (t.alive) work(w, t, res[t.id]);
  if (hireOn()) hireRestore();
  for (const t of w.towns) if (t.alive) consume(w, t, res[t.id]);
  for (const t of w.towns) if (t.alive) yield* culture(w, t, res[t.id], res);
  for (const t of w.towns) if (t.alive) talk(w, t, res[t.id]); // v6: evening talk spreads beliefs
  life(w, res);
  newcomer(w);
  yield* camps(w);
  for (const t of w.towns.slice()) if (t.alive) yield* plan(w, t, (res[t.id] || []).filter(n => n.alive)); // life() has killed people since the day began
  w.living = w.living.filter(n => n.alive);
  w.day++;
}

/** Query. Living people at home (not travelling), grouped by town id, in id order. */
export function residents(w) {
  const res = w.towns.map(() => []);
  for (const n of w.living) if (n.alive && n.away < 0 && n.town >= 0) res[n.town].push(n); // v7: bandits (town -1) are nobody's residents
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
      const ev = log(w, "hazard", t.id, [], -1, "Fire in the " + JOBS[j] + "s' workshop of " + t.name, {hazard: "fire"});
      // v7: everyone of working age at home drops work for the day to fight it (the shadow-villager audit: people run to a fire)
      const hands = res[t.id].filter(n => ageOf(w, n) >= WORK_AGE[0] && n.away < 0);
      for (const n of hands) n.fireDay = d;
      const saved = rand(s, CH.fire, t.id, 999, d) < hands.length / (hands.length + MIND.fireHands);
      if (hands.length) log(w, "fire_fought", t.id, hands.map(n => n.id), ev, hands.length + " people of " + t.name + " left their work to fight the fire" + (saved ? " and saved the workshop" : ", but the workshop was lost"), {saved, hands: hands.length, job: JOBS[j]});
      if (saved) break;
      t.workplaces[j]--; t.ruinedWork[j] = (t.ruinedWork[j] || 0) + 1; ruinBuilding(t, "workplace", +j);
      log(w, "building_destroyed", t.id, [], ev, "A workshop of " + t.name + " burned down", {count: 1});
      addProject(t, {kind: "repair", what: "workplace", job: +j, urgent: true, cause: ev}, scaled(BUILD.workplace, REPAIR_SHARE));
      break;
    }
    const list = res[t.id];
    if (list.length && rand(s, CH.zombie, t.id, 0, d) < ZOMBIE_RATE[t.biome] / DAYS_PER_YEAR / 2 ** ringProtection(t)) {
      const victim = list[Math.floor(rand(s, CH.zombie, t.id, 1, d) * list.length)];
      const pack = 1 + Math.floor(rand(s, CH.zombie, t.id, 2, d) * ZOMBIE_PACK); // how many came: its own draw, so no other draw moves. The event records who was struck, for how much and how many came (the 3D demo acts it out from these)
      const ev = log(w, "hazard", t.id, [], -1, "Zombies came over the edge of " + t.name + " in the night", {hazard: "zombies", victim: victim.id, hurt: ZOMBIE_HURT, zombies: pack});
      t.lastZombie = ev;
      victim.health -= ZOMBIE_HURT;
      scare(householdOf(w, victim), FEAR_ZOMBIE, ev);
      t.threat += THREAT_PER_GUARD / 2;
      if (victim.health <= 0) kill(w, victim, "zombies", ev);
    }
  }
}

/** Pure function. A building spec with cost and labor scaled (repairs). */
/**
 * Query. How many wall rings guard the town counting damage: each standing ring counts 1 minus the share of it lost (play-god and block-loss damage, damage_building on a ring). The zombie
 * night chance falls with 2 to this power, so an unbroken wall keeps its old 1 << rings and a hole lets the dark in again (no other effect).
 * @param {{rings: number, built: Array<{kind: string, ruined: boolean, damage?: number}>}} t
 * @returns {number} 0..t.rings
 * @example ringProtection({rings: 2, built: [{kind: "ring", ruined: false, damage: 0.25}, {kind: "ring", ruined: false}]}) // 1.75
 * @example ringProtection({rings: 1, built: []}) // 1
 */
export function ringProtection(t) {
  return t.rings - t.built.filter(b => b.kind === "ring" && !b.ruined).reduce((s, b) => s + (b.damage || 0), 0);
}

/**
 * Query. v7: what a house (k = 1) or its repair (k = REPAIR_SHARE) costs in town t: plank and stone when the store has them, else a log
 * cabin of wood. @example houseSpec(t, 1) // {plots: 1, cost: {wood: 16}, labor: 8, cabin: true} when the store has 3 plank
 */
export function houseSpec(t, k) {
  const h = BUILD.house, short = Object.keys(h.cost).some(g => t.stock[G[g]] < h.cost[g] * k * Q);
  const spec = short ? BUILD.cabin : h;
  return {...(k === 1 ? spec : scaled(spec, k)), cabin: short};
}

export function scaled(spec, k) {
  const cost = {}; for (const g in spec.cost) cost[g] = Math.ceil(spec.cost[g] * k);
  return {plots: 0, cost, labor: Math.ceil(spec.labor * k)};
}

/** Command. A tornado or storm: a heavy-tailed share of buildings destroyed, a few deaths, urgent repairs and a repair bounty. */
function storm(w, t, list, kind, u) {
  const s = w.seed, d = w.day, sev = 0.05 + 0.3 * u * u * u;
  const ev = log(w, "hazard", t.id, [], -1, (kind === "tornado" ? "A tornado tore through " : "A storm hit ") + t.name, {hazard: kind, severity: sev});
  t.lastStorm = ev;
  let lost = 0;
  const roll = k => rand(s, CH.hazard, t.id, 1000 + k, d) < sev;
  let k = 0;
  for (let i = t.houses; i > 0; i--) if (roll(k++)) { t.houses--; t.ruinedHouses++; lost++; ruinBuilding(t, "house"); { const spec = houseSpec(t, REPAIR_SHARE); addProject(t, {kind: "repair", what: "house", urgent: true, cause: ev, cabin: spec.cabin}, spec); } }
  for (const j in t.workplaces) for (let i = t.workplaces[j]; i > 0; i--) if (roll(k++)) {
    t.workplaces[j]--; t.ruinedWork[j] = (t.ruinedWork[j] || 0) + 1; lost++; ruinBuilding(t, "workplace", +j);
    addProject(t, {kind: "repair", what: "workplace", job: +j, urgent: true, cause: ev}, scaled(BUILD.workplace, REPAIR_SHARE));
  }
  if (t.venue && !t.venueRuined && roll(k++)) { t.venueRuined = true; lost++; ruinBuilding(t, t.venue); addProject(t, {kind: "repair", what: "venue", urgent: true, cause: ev}, scaled(BUILD[t.venue], REPAIR_SHARE)); }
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
  for (const g of FOODS) { const q = Math.floor(t.stock[g] * BLIGHT.store); t.stock[g] -= q; if (ID.market.on) lose(t, g, q); w.ledger.spoiled[g] += q; lost += q; }
  t.blightUntil = w.day + BLIGHT.days; t.blight = BLIGHT.yield;
  t.lastBlight = log(w, "hazard", t.id, [], -1, "Blight struck the fields and stores of " + t.name, {hazard: "blight", lost: lost / Q});
}

// ---------------------------------------------------------------- the job board

/**
 * Command. The town's job board: computes how many workers each job needs this day (t.target) from shortages, in priority order
 * (food, guards, builders, heat, culture, goods in use, trade, then exports by comparative advantage), and moves at most
 * max(1, MOVE_SHARE x workforce) people toward it (newly grown-up people are placed freely). `immediate` places everyone (world creation);
 * else returns {workers, target, count} for the day's decisions.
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
    if (n.job !== J.idle && richness(t, n.job) <= 0) setJob(w, t, n, J.idle, true); // came from a town with a site this one lacks (no lake, no fishing)
    if (age >= WORK_AGE[0] && age < WORK_AGE[1]) workers.push(n);
    else if (n.job !== J.idle && age >= WORK_AGE[1]) { // retires (a performer keeps playing: culture() puts them back on the stage daily, so they are not retired)
      if (!t.performers.includes(n.id)) log(w, "retired", t.id, [n.id], -1, nameOf(n) + " of " + t.name + " retired from work as a " + JOBS[n.job], {job: JOBS[n.job]});
      n.job = J.idle;
    }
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
  t.need = JOBS.map((_, j) => (j === J.farmer ? fa : j === J.fisher ? fi : j === J.trader ? Math.max(target[j], t.tradeWant || 0) : j in frac ? Math.max(target[j], frac[j]) : target[j])); // v7: traders: the margin waiting on the roads (in traders), not what is left of the board's hands // v6: workers each job needs: the board's plan, or the unrounded part-time need it dropped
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
  if (!immediate) return {workers, target, count}; // v7: the day step runs decide (a generator, for possession) and sideRoles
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

/** Pure function. Effective labor a person gives their main job: the time share x ROLES.splitEff when split, x the share of a month's work they chose to do (v8 step A timeShare). @example mainLabor({side: {job: 3, share: 0.5}, timeShare: 1}) // 0.425 @example mainLabor({timeShare: 0.5}) // 0.5 */
export function mainLabor(n) { return (n.side ? mainShare(n) * ROLES.splitEff : 1) * n.timeShare; }

/** Command. Gives a person a job; logs a job_change unless the world is being created. */
export function setJob(w, t, n, j, quiet) {
  const was = n.job;
  if (!knows(n, j)) believe(n, j, t.jobPay[j] || t.wageEma, MIND.confGuess, {src: "own"}); // taking a trade up (the board, an order) is learning of it
  n.job = j; n.jobSince = w.day; if (n.side && n.side.job === j) n.side = null; // v6: when the job began (mind.js gives a new job MIND.commitDays)
  if (!quiet && was !== J.idle) log(w, "job_change", t.id, [n.id], -1, nameOf(n) + " of " + t.name + " became " + aJob(j) + " (was " + JOBS[was] + ")", {from: JOBS[was], to: JOBS[j]});
}

// ---------------------------------------------------------------- work

/** Command. A day of work: producers make goods and are paid on output by the town; builders, guards, scribes, musicians work. */
function work(w, t, list) {
  const d = w.day, season = seasonOf(d);
  const L = zeros(JOBS.length), pools = ID.goods.on ? poolsOf(w, list) : null; // goods.js: households keep a share of what they make
  for (const n of list) if (n.job !== J.idle && ageOf(w, n) >= WORK_AGE[0]) { L[n.job] += mainLabor(n); if (n.side) L[n.side.job] += n.side.share * ROLES.splitEff * n.timeShare; } // v6: effective labor
  let wageSum = 0, wageN = 0, toolUse = 0, effortSum = 0, effortN = 0;
  const service = Math.floor(t.wageEma * SERVICE_WAGE * t.level);
  const ready = t.projects.filter(p => p.ready).sort((a, b) => b.urgent - a.urgent || a.id - b.id);
  const guardEdges = edgesOf(w, t.id).filter(e => e.camp >= 0);
  for (let k = 0; k < t.works; k++) for (const g in FOOD_WORKS[k].upkeep) { // v5: works upkeep, asked for in full, used as far as the store has it
    const q = FOOD_WORKS[k].upkeep[g] * Q;
    t.askedToday[G[g]] += q; takeCommon(w, t, G[g], q);
  }
  const daySum = zeros(JOBS.length), dayN = zeros(JOBS.length);
  const planned = n => Math.floor(output(t, n.job, L[n.job]) / L[n.job] * skillF(n.skill[n.job]) * effort(n) * toolK(n, n.job) * mainLabor(n) * (n.finer ? ROLES.finerGain : 1) * (n.job === J.farmer ? FARM_SEASON[season] : 1) * Q); // v6: own tools, time budget, finer role. Output a main-job producer makes today before inputs limit it
  const short = ID.market.on ? stallShare(t, list.filter(n => n.job !== J.idle && JOB[JOBS[n.job]].out && INPUTS[n.job].length && n.fireDay !== d && n.timeShare !== 0 && ageOf(w, n) >= WORK_AGE[0]).map(n => ({n, q: planned(n)})), pools) : null; // market.js: the makers' requests of the stall are cut to what it holds, all by the same share
  imputedSum = 0;
  const one = n => { // returns the main job's pay
      const age = ageOf(w, n);
      if (n.musical && age >= ADULT_AGE) practise(w, t, n, n.job === J.musician ? 2 : 1);
      if (n.job === J.idle || age < WORK_AGE[0] || n.fireDay === d || n.timeShare === 0) return 0; // v7: fighting a fire today; v8: nobody worked this month
      const ts = n.timeShare;
      const j = n.job, spec = JOB[JOBS[j]];
      effortSum += effort(n); effortN++;
      if (spec.out) {
        let q = planned(n);
        q = takeInputs(w, t, n, j, q, pools, short);
        if (q <= 0) return 0;
        const cost = inputCost(t, j, q);
        const g = G[spec.out], kept = deposit(w, t, n, j, g, q, pools), inKind = kept / Q * t.price[g]; // goods.js: the household keeps a share; its worth counts as pay in the wage and in what they believe the job pays
        const paid = outputPay(t, n, (q - kept) / Q * t.price[g] - cost) + inKind; // v7: no export premium (the margin is the merchant's)
        if (ID.market.on) { imputedSum += paid; imputedNow += paid; }
        wageSum += paid; wageN++;
        if (spec.tools) toolUse += TOOL_WEAR * ts;
        learn(w, t, n, j, apprenticeK(w, n, j) * mainShare(n) * ts); // v6: faster beside a master; skill grows with the time share
        return paid;
      } else if (j === J.builder) {
        const able = ready.filter(p => canBuild(w, t, p, n)); // v7 N2: work they know, or work led by someone who knows it
        const p = able[n.id % Math.max(1, able.length)];
        if (!p) return 0;
        const c = pay(t, n, service * ts);
        buildStep(w, t, p, n);
        p.done += skillF(n.skill[j]) * effort(n) * ts;
        p.crew[n.id] = 1;
        learn(w, t, n, j, ts);
        if (p.done >= p.labor) { finish(w, t, p); ready.splice(ready.indexOf(p), 1); }
        return c;
      } else if (j === J.guard) {
        const focus = patrolRoad(w, n, guardEdges); // v6: a smart guard patrols the road they fear most
        for (const e of focus ? [focus] : guardEdges) { const c = w.camps[e.camp]; if (c) { c.pressure += CLEAR_RATE * skillF(n.skill[j]) * ts / (focus ? 1 : guardEdges.length); c.patrolled = w.day; c.lastGuard = n.id; } } // v7: patrols build pressure that catches members (camps.js)
        learn(w, t, n, j, ts);
        return pay(t, n, service * ts);
      } else if (j === J.musician) {
        return pay(t, n, service * ts);
      } else if (j === J.scribe) {
        if (takeCommon(w, t, G.paper, JOB.scribe.inputs.paper * Q * ts) < JOB.scribe.inputs.paper * Q * ts) return 0;
        n.bookProgress += skillF(n.skill[j]) * ts / BOOK_DAYS;
        const c = pay(t, n, service * ts);
        learn(w, t, n, j, ts);
        if (n.bookProgress >= 1) { n.bookProgress = 0; writeBook(w, t, n); } // writeBook drops the draft when the scribe has no skill to write about
        return c;
      }
      return 0;
};
  const learnPay = ({n, c0, main, side, imMain, imSide}, share) => { // the person's pay beliefs move by what they were really paid (imputed pay, market on, is not cut by the treasury's share)
    const full = ((main - imMain) * share + imMain) / (mainShare(n) * n.timeShare); // the main job's pay per full day (of a full month of work)
    if (n.job !== J.idle) { daySum[n.job] += full; dayN[n.job]++; }
    afterWork(w, t, n, n.coin - c0, full, ((side - imSide) * share + imSide) / n.timeShare);
  };
  owedBook = ID.fix.wageShare ? new Map() : null; // wageShare: wages are only written down while everyone works, then paid pro rata
  const rows = [], ordered = ID.market.on ? rotated(list, d) : list; // market on: the day's work starts one person further each day (nobody takes the stall's goods first for ever)
  for (const n of ordered) {
    const c0 = n.coin;
    imputedNow = 0;
    let main = one(n);
    const imMain = imputedNow;
    imputedNow = 0;
    const side = n.side && n.job !== J.idle && n.fireDay !== d && n.timeShare > 0 ? sideWork(w, t, n, L, season, pools, short) : 0;
    const imSide = imputedNow;
    if (n.job !== J.idle && t.bonus[n.job] > 0 && ageOf(w, n) >= WORK_AGE[0]) main += pay(t, n, t.bonus[n.job] * n.timeShare); // v6: a job short of hands pays everyone in it the posted bonus
    if (n.timeShare === 0) continue; // v8: they chose no work this month: nothing earned, no belief about pay moves
    const row = {n, c0, main, side, imMain, imSide};
    if (owedBook) rows.push(row); else learnPay(row, 1); // switch off: paid at once, beliefs move person by person as before
  }
  if (owedBook) {
    if (ID.market.on) { let owed = 0; for (const c of owedBook.values()) owed += c; if (owed > t.treasury) levyTo(w, t, owed - t.treasury, pools.all.map(p => p.members), "levy"); } // stage (b): the town levies what the day's wages are short
    const share = settleWages(t, owedBook); // one share for everyone owed today
    owedBook = null;
    wageSum = (wageSum - imputedSum) * share + imputedSum;
    for (const row of rows) learnPay(row, share);
  }
  for (let j = 0; j < JOBS.length; j++) if (dayN[j]) t.jobPay[j] += EMA * (daySum[j] / dayN[j] - t.jobPay[j]);
  if (toolUse > 0) takeCommon(w, t, G.tools, Math.round(toolUse * Q));
  if (wageN) t.wageEma += EMA * (wageSum / wageN - t.wageEma);
  t.effort = effortN ? effortSum / effortN : 1;
}

/**
 * Command. A person's side role for the day: output of the side job at their skill x share x ROLES.splitEff, inputs taken, paid at the
 * town price like any producer; skill grows by the share.
 */
function sideWork(w, t, n, L, season, pools, short) {
  const j = n.side.job, spec = JOB[JOBS[j]], g = G[spec.out], crew = Math.max(n.side.share * ROLES.splitEff * n.timeShare, L[j]); // L counts this share already
  let q = Math.floor(output(t, j, crew) / crew * skillF(n.skill[j]) * effort(n) * n.side.share * ROLES.splitEff * n.timeShare * (j === J.farmer ? FARM_SEASON[season] : 1) * Q);
  q = takeInputs(w, t, n, j, q, pools, short);
  if (q <= 0) return 0;
  const cost = inputCost(t, j, q);
  const kept = deposit(w, t, n, j, g, q, pools);
  const c = outputPay(t, n, (q - kept) / Q * t.price[g] - cost) + kept / Q * t.price[g]; // goods.js: what the household keeps counts as pay in beliefs, not as coin
  if (ID.market.on) imputedNow += c;
  learn(w, t, n, j, n.side.share * n.timeShare);
  return c;
}

/** Command. Skill gain from a day of work in job j (x BOOK_MULT while a library book on j is above the worker's level). */
export function learn(w, t, n, j, k) {
  const before = n.skill[j];
  let book = null;
  if (t.library) for (const id of t.shelf) { const b = w.books[id]; if (b.topic === j && b.level > before) { book = b; break; } }
  trainBase(n, j, SKILL_GAIN * k * (1 - before / 120) * (book ? BOOK_MULT : 1));
  if (book && MILESTONES.some(m => before < m && n.skill[j] >= m)) { // only milestones are news (v2 logged every 10 points: 5000 per 12 seeds x 60 y)
    log(w, "book_read_gain", t.id, [n.id, book.author], book.event, nameOf(n) + " reached " + JOBS[j] + " skill " + Math.floor(n.skill[j]) + " with the help of a book by " + nameOf(w.npcs[book.author]), {job: JOBS[j], level: Math.floor(n.skill[j]), book: book.id});
  }
}

/** Command. An evening of music practice; logs skill milestones (the musician story). */
export function practise(w, t, n, k) {
  const before = n.skill[J.musician];
  n.skill[J.musician] = before + PRACTICE_GAIN * k * (1 - before / 120);
  for (const m of MILESTONES) if (before < m && n.skill[J.musician] >= m) {
    n.milestone = log(w, "skill_milestone", t.id, [n.id], -1, nameOf(n) + " of " + t.name + " now plays music at skill " + m, {job: "musician", level: m});
  }
}

/** Command. A scribe finishes a book on their best craft (nothing is written when that skill is below BOOK_MIN_LEVEL: the draft is dropped); a library order (here or next door) is filled first, else it goes on this town's shelf. */
function writeBook(w, t, n) {
  let topic = J.farmer;
  for (let j = 0; j < JOBS.length; j++) if (j !== J.scribe && j !== J.idle && n.skill[j] > n.skill[topic]) topic = j;
  if (Math.floor(n.skill[topic]) < BOOK_MIN_LEVEL) return;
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

/**
 * Command. v7 N1: registers a standing building of town t (kind house | workplace | tavern | hall | library | ring | a works name, job
 * for workshops) built by event ev; returns the record {id, kind, job, ev, ruined}. Ids count up over the world and never change.
 */
export function addBuilding(w, t, kind, job, ev) {
  const b = {id: (w.nextBuilding = (w.nextBuilding || 0) + 1), kind, job: job ?? -1, ev, ruined: false};
  t.built.push(b);
  return b;
}

/** Command. The last standing building of a kind (and job) is ruined (house numbers of the others stay as they were). */
function ruinBuilding(t, kind, job = -1) {
  for (let i = t.built.length - 1; i >= 0; i--) { const b = t.built[i]; if (!b.ruined && b.kind === kind && b.job === job) { b.ruined = true; return b; } }
  throw new Error("frontier v8: " + t.name + " has no standing " + kind + " to ruin");
}

/** Command. A ruined building of a kind (and job) stands again, moved to the end of the list (it gets the highest house number). */
function repairBuilding(t, kind, job, ev) {
  const i = t.built.findIndex(b => b.ruined && b.kind === kind && b.job === job);
  if (i < 0) throw new Error("frontier v8: " + t.name + " has no ruined " + kind + " to repair");
  const [b] = t.built.splice(i, 1); b.ruined = false; b.repaired = ev; t.built.push(b);
}

/** Query. Ids of a town's standing houses in house-number order (v7 H1: house k of a household is houseIds(t)[k]). */
export function houseIds(t) { const out = []; for (const b of t.built) if (b.kind === "house" && !b.ruined) out.push(b.id); return out; }

/** Recipes (v7 N2): what a builder must know to lead the work on a project; house and road are everyone's knowledge from coming of age. */
export const RECIPES = ["house", "road", "workplace", "tavern", "hall", "library", "ring", ...FOOD_WORKS.map(x => x.name)];
export const COMMON = ["house", "road"];

/** Query. The recipe a project needs (null: none, e.g. clearing land). @example recipeOf(t, {kind: "works", tier: 0}) // "mill" */
export function recipeOf(t, p) {
  if (p.kind === "clearing") return null;
  if (p.kind === "repair") return p.what === "venue" ? t.venue : p.what;
  return p.kind === "works" ? FOOD_WORKS[p.tier].name : p.kind;
}

/** Query. A resident of t at home who knows recipe r (the first by id), or null. */
export function knowerOf(w, t, r) {
  if (!r) return null;
  for (const n of peopleOf(w, t.id)) if (n.away < 0 && n.know.includes(r)) return n;
  return null;
}

/** Command. Person n learns recipe r from `source` (how: taught | family | settled); an event names both (v7 N2). */
export function learnRecipe(w, t, n, r, source, how, cause = -1) {
  if (n.know.includes(r)) return;
  n.know.push(r);
  log(w, "recipe_learned", t.id, source >= 0 ? [n.id, source] : [n.id], cause, nameOf(n) + " learned how to build a " + r + (source >= 0 ? " from " + nameOf(w.npcs[source]) : "") + " (" + how + ")", {recipe: r, source, how});
}

/**
 * Query. Who shows the builders how to work on project p (recipe r): its leader when alive and in town, else any resident of the town who knows r (a town starts a building because
 * someone here knows how, who need not be a builder), else null.
 */
function leaderOf(w, t, p, r) {
  const lead = p.leader >= 0 ? w.npcs[p.leader] : null;
  return lead && lead.alive && lead.town === t.id ? lead : knowerOf(w, t, r);
}

/** Query. Whether builder n can work on project p (v7 N2): they know its recipe, or someone in town who knows it (its leader, else any resident who does) shows them. */
export function canBuild(w, t, p, n) {
  const r = recipeOf(t, p);
  return !r || n.know.includes(r) || !!leaderOf(w, t, p, r);
}

/** Command. Builder n works on project p (canBuild holds): the first who knows its recipe leads it; others learn it after MIND.learnDays beside the leader. */
function buildStep(w, t, p, n) {
  const r = recipeOf(t, p);
  if (!r || n.know.includes(r)) { if (r && !(p.leader >= 0)) p.leader = n.id; return; }
  const lead = leaderOf(w, t, p, r);
  n.learnDays = n.learnDays || {};
  n.learnDays[r] = (n.learnDays[r] || 0) + 1;
  if (n.learnDays[r] >= MIND.learnDays) learnRecipe(w, t, n, r, lead.id, "taught", p.cause ?? -1);
}

/** Command (world creation). Logs one day-0 "married" event per starting couple (the lower id first), so every marriage in the story has an event. */
export function startMarriages(w) {
  for (const n of w.npcs) {
    const m = n.spouse > n.id ? w.npcs[n.spouse] : null;
    if (m) log(w, "married", n.town, [n.id, m.id], -1, nameOf(n) + " and " + nameOf(m) + " were already married when the story starts", {sexes: n.sex + m.sex, genders: n.gender + m.gender, start: true});
  }
}

/**
 * Command (world creation, v7 N1/N2). Every building a starting town has gets a pre-history event: what, how many years ago, built by
 * whom (living residents who were grown then, else named forebears). Starting adults know house and road, the recipes they built, each
 * other building of their town with MIND.knowStart and any other recipe with MIND.knowRare.
 */
export function prehistory(w) {
  for (const t of w.towns) {
    const people = peopleOf(w, t.id), age = n => ageOf(w, n), founded = -t.founded / DAYS_PER_YEAR;
    for (const n of people) if (age(n) >= ADULT_AGE) { n.grown = true; n.know = COMMON.slice(); }
    const kinds = [];
    for (let k = 0; k < t.houses; k++) kinds.push(["house", -1]);
    for (const j in t.workplaces) for (let k = 0; k < t.workplaces[j]; k++) kinds.push(["workplace", +j]);
    if (t.venue) kinds.push([t.venue, -1]);
    if (t.library) kinds.push(["library", -1]);
    for (let k = 0; k < t.works; k++) kinds.push([FOOD_WORKS[k].name, -1]);
    for (let k = 0; k < t.rings; k++) kinds.push(["ring", -1]);
    kinds.forEach(([kind, job], i) => {
      const ago = Math.floor(rand(w.seed, CH.town, t.id, 3000 + i, 0) * founded);
      const able = people.filter(n => age(n) - ago >= ADULT_AGE);
      const crew = able.length ? [able[Math.floor(rand(w.seed, CH.town, t.id, 4000 + i, 0) * able.length)]] : [];
      const names = crew.length ? crew.map(nameOf) : [givenName(w.seed, 100000 + t.id * 1000 + i, "m") + " " + (people[0] ? people[0].fam : t.name)];
      for (const n of crew) if (!n.know.includes(kind)) n.know.push(kind);
      const ev = log(w, "prehistory", t.id, crew.map(n => n.id), -1, (kind === "workplace" ? "The " + JOBS[job] + "s' workshop" : "A " + kind) + " of " + t.name + " was built " + ago + " years ago by " + names.join(" and "), {kind, job, yearsAgo: ago, crew: names});
      addBuilding(w, t, kind, job, ev);
    });
    const here = new Set(kinds.map(k => k[0]));
    for (const n of people) {
      if (!n.grown) continue;
      RECIPES.forEach((r, i) => { if (!n.know.includes(r) && rand(w.seed, CH.mind, n.id, 7000 + i, 0) < (here.has(r) ? MIND.knowStart : MIND.knowRare)) n.know.push(r); });
    }
  }
}

/** Command. Queues a project with its materials (centi-units still to collect) and labor. */
export function addProject(t, p, spec) {
  p.id = t.nextProject = (t.nextProject || 0) + 1;
  p.need = {}; for (const g in spec.cost) p.need[g] = spec.cost[g] * Q;
  p.cost0 = {...p.need}; // v7: materials asked for at the start (the adapter's project stage)
  p.labor = spec.labor; p.done = 0; p.ready = false; p.crew = {};
  p.plots = spec.plots || 0;
  t.projects.push(p);
  return p;
}

/** Command. Finishes a project: a house, workplace, venue, library, wall ring, road segment or repair. */
export function finish(w, t, p) {
  t.projects.splice(t.projects.indexOf(p), 1);
  const k = p.kind === "repair" ? p.what : p.kind;
  const crew = liveIds(w, Object.keys(p.crew).map(Number)); // v7 N1: everyone who worked on it (and is still alive), named in the event
  if (p.kind === "repair") {
    if (p.mend) { // a partly damaged building that stood the whole time (damage.js): its damage is gone
      const b = t.built.find(x => x.id === p.mend); b.damage = 0; b.repaired = log(w, "building_repaired", t.id, crew, p.cause ?? -1, t.name + " mended " + (k === "ring" ? "its town wall" : "a " + k), {kind: k, leader: p.leader ?? -1, mend: p.mend});
      return;
    }
    const ev = log(w, "building_repaired", t.id, crew, p.cause ?? -1, t.name + " rebuilt a " + (k === "workplace" ? JOBS[p.job] + "s' workshop" : k === "venue" ? t.venue : p.cabin ? "house as a log cabin" : k), {kind: k, leader: p.leader ?? -1, ...(p.cabin ? {cabin: true} : {})});
    if (k === "house") { t.ruinedHouses--; t.houses++; repairBuilding(t, "house", -1, ev); }
    else if (k === "workplace") { t.ruinedWork[p.job]--; t.workplaces[p.job] = (t.workplaces[p.job] || 0) + 1; repairBuilding(t, "workplace", p.job, ev); }
    else if (k === "venue") { t.venueRuined = false; repairBuilding(t, t.venue, -1, ev); }
    const bo = t.bounties.find(b => b.kind === "repair" && !b.filled && b.data.hazard === p.cause);
    if (bo && !t.projects.some(q => q.kind === "repair" && q.cause === p.cause)) {
      fillBounty(w, t, bo, Object.keys(p.crew).map(id => w.npcs[+id]).filter(n => n.alive), t.name + " is rebuilt; the repair bounty is paid to its builders");
    }
    return;
  }
  if (k === "works") { // v5: the project's coin goes to the builders who worked on it (to the treasury if none of them is here)
    t.works++; t.foodMult *= FOOD_WORKS[p.tier].yield; t.spoilMult *= FOOD_WORKS[p.tier].spoil;
    const paid = Object.keys(p.crew).map(id => w.npcs[+id]).filter(n => n.alive && n.town === t.id);
    if (paid.length) { const each = Math.floor(p.coin / paid.length); paid.forEach((n, i) => { n.coin += each + (i === 0 ? p.coin - each * paid.length : 0); }); }
    else { t.treasury += p.coin; bookFlow(t, "worksCoin", p.coin); }
    p.coin = 0;
    const W = FOOD_WORKS[p.tier];
    addBuilding(w, t, W.name, -1, log(w, "building_done", t.id, crew, p.cause ?? -1, t.name + " finished its " + W.name + (W.yield > 1 ? ": each farmer and fisher brings in more food" : ": food keeps longer in store"), {kind: W.name, leader: p.leader ?? -1}));
    return;
  }
  if (k === "house") t.houses++;
  else if (k === "workplace") t.workplaces[p.job] = (t.workplaces[p.job] || 0) + 1;
  else if (k === "tavern" || k === "hall") t.venue = k;
  else if (k === "library") t.library = true;
  else if (k === "clearing") {
    t.plotCap += RING_PLOTS;
    log(w, "land_cleared", t.id, crew, -1, t.name + " cleared land beyond its edge for " + RING_PLOTS + " more plots", {plots: RING_PLOTS});
    return;
  } else if (k === "ring") {
    t.rings++; t.plotCap += RING_PLOTS;
    addBuilding(w, t, "ring", -1, log(w, "wall_done", t.id, crew, p.cause ?? -1, t.name + " finished wall ring " + t.rings + " and has room to build outward", {rings: t.rings, leader: p.leader ?? -1}));
    return;
  } else if (k === "road") {
    const e = w.edges[p.edge];
    e.built[p.seg] = 1;
    if (roadProgress(e) >= 1) log(w, "road_done", t.id, [], -1, "The road between " + w.towns[e.a].name + " and " + w.towns[e.b].name + " is finished", {edge: e.id});
    else if (p.seg % 4 === 0) log(w, "road_segment", t.id, [], -1, "Builders of " + t.name + " paved more of the road to " + w.towns[otherEnd(e, t.id)].name, {edge: e.id, progress: roadProgress(e)});
    return;
  }
  const ev = log(w, "building_done", t.id, crew, p.cause ?? -1, t.name + " finished a " + (k === "workplace" ? JOBS[p.job] + "s' workshop" : p.cabin ? "log cabin" : k), {kind: k, leader: p.leader ?? -1, ...(p.cabin ? {cabin: true} : {})});
  if (k === "hall") { const tav = t.built.find(b => b.kind === "tavern"); if (tav) { tav.kind = "hall"; tav.ev = ev; } else addBuilding(w, t, "hall", -1, ev); } // the hall is the tavern built up (a ruined tavern becomes a ruined hall)
  else addBuilding(w, t, k, k === "workplace" ? p.job : -1, ev);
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
 * Pure function. Share of a good lost to spoilage over `days` on the road (v7): its store rate x MIND.roadSpoil, compounded per day.
 * @example spoilShare(G.fish, 5) // 1 - (1 - 0.04 * 2) ** 5 = 0.34
 * @example spoilShare(G.tools, 9) // 0
 */
export function spoilShare(g, days) { return 1 - (1 - GOOD[GOODS[g]].spoil * MIND.roadSpoil) ** days; }

/**
 * Query. A town's market as anyone in it can see it today (v7): the coin in its treasury, price per good (rounded to 0.01) and the room in its store per good
 * (want - stock - cargo already on the way, centi-units, never below 0).
 */
export function marketOf(w, o) {
  return {coin: o.treasury, price: o.price.map(p => Math.round(p * 100) / 100), room: GOODS.map((_, g) => Math.max(0, Math.floor(want(o, g) * Q - o.stock[g] - inTransit(w, o.id, g))))};
}

/**
 * Pure function. The best load to buy in town t and sell at the far end of edge e, judged by a market view `m` of the far town
 * ({coin, price, room}: the trader's belief, or the truth for the board and naive traders) and the coin the buyer has: q is limited by the
 * cart, t's stock above MIND.sellFloor of its own want, the room believed at the far end and the coin. value = expected sale (less road spoilage) - cost.
 * Returns {good, q (centi), value, cost} or null when nothing pays.
 * @example pickLoad(t, m, e, 500) // {good: 5, q: 2500, value: 41.5, cost: 87.5}: 25 planks bought at 3.5, believed to sell at 5.16
 */
export function pickLoad(t, m, e, coin) {
  const carry = carryOf(e), days = tripDays(e);
  let best = null;
  for (let g = 0; g < GOODS.length; g++) {
    const buy = t.price[g], sell = m.price[g] * (1 - spoilShare(g, days));
    if (sell <= buy) continue;
    const q = Math.floor(Math.min(carry, t.stock[g] - MIND.sellFloor * want(t, g) * Q, m.room[g], coin / buy * Q, m.coin / m.price[g] * Q)); // and what the buyer can pay // v7: the store sells down to sellFloor of its want (its price rises as it empties)
    if (q < Q) continue;
    const value = q / Q * (sell - buy);
    if (!best || value > best.value) best = {good: g, q, value, cost: Math.ceil(q / Q * buy)};
  }
  return best;
}

/**
 * Query. What person n in town t believes a trader would earn per day from the best price gap they know of: the best load over t's
 * roads (their own market beliefs, their own coin) over a round trip (2 x the trip days). conf = 1 - age of that belief / MIND.scoutDays
 * (at least MIND.confGuess). Returns {pay, conf, text} or null when they know of no gap.
 */
export function gapPay(w, t, n) {
  let best = null;
  for (const e of edgesOf(w, t.id)) {
    const o = w.towns[otherEnd(e, t.id)], m = o.alive ? beliefOf(w, n, o) : null, b = m ? pickLoad(t, m, e, n.coin) : null;
    if (!b) continue;
    const pay = b.value / (2 * tripDays(e));
    if (!best || pay > best.pay) best = {pay, conf: Math.max(MIND.confGuess, 1 - (w.day - (m.day ?? w.day)) / MIND.scoutDays), text: GOODS[b.good] + " costs " + t.price[b.good].toFixed(1) + " here and " + (n.sex === "f" ? "she" : "he") + " believes it fetches " + m.price[b.good].toFixed(1) + " in " + o.name};
  }
  return best;
}

/**
 * Query. What one more worker of self-employed job j would earn a day in town t at today's prices (v7: what anyone can read off the
 * market): their share of the town's output with count[j] + 1 hands (work() shares output equally; average skill, the town's tools)
 * x the price of the good, less the inputs at their prices. @example marketPay(w, t, J.farmer, count) // 9.2: 4.6 grain a day at 2.0
 */
export function marketPay(w, t, j, count) {
  const L = count[j], key = j * MARKET_KEY + L;
  let memo = marketMemo.get(t);
  if (!memo || memo.day !== w.day) marketMemo.set(t, memo = {day: w.day, v: new Map()});
  if (!memo.v.has(key)) memo.v.set(key, marketPayNow(t, j, L));
  return memo.v.get(key);
}

/** Speed: marketPay per town for one day (prices and output do not change while people decide), by job x MARKET_KEY + hands. Not saved. */
const marketMemo = new WeakMap(), MARKET_KEY = 1 << 20; // MARKET_KEY: above any head count, so job and hands share one number

/** Query. marketPay's sum for L hands now (see marketPay). */
function marketPayNow(t, j, L) {
  const extra = output(t, j, L + 1) / (L + 1);
  let v = extra * t.price[G[JOB[JOBS[j]].out]];
  for (const [ig, r] of INPUTS[j]) v -= extra * r * t.price[ig];
  return v;
}

/** Query. What a trader knows of the market at town o: their belief (v7), or the truth for a naive trader (control: v5's board traders saw true prices). */
function beliefOf(w, n, o) { return n.naive ? marketOf(w, o) : n.bt[o.id] && n.bt[o.id].price ? n.bt[o.id] : null; }

/**
 * Command. v7 merchant trade. Caravans arriving sell their cargo to the town store at its price, paid from its treasury (all of it if
 * the treasury runs short: a loss the trader did not foresee); the leg's profit (sale - cost - escort fee) is the trader's, and the
 * trader learns from it. A trader at home picks a load and a road from their own beliefs, or goes to look at a neighbour they have not
 * seen lately, or waits. The board's trade estimate (tradeWant) uses true prices, as a public guess of how many traders the roads feed.
 */
function* trade(w, res) {
  const d = w.day;
  for (const c of w.caravans.slice()) {
    if (c.arrive > d) continue;
    const to = w.towns[c.to], from = w.towns[c.from], n = w.npcs[c.trader];
    w.caravans.splice(w.caravans.indexOf(c), 1);
    sell(w, c, n, from, to);
    if (!n.alive) continue;
    if (!n.naive) { seeTown(w, n, to, attractOf(to), marketOf(w, to)); if (c.robbed < 0) safeTrip(w, n, w.edges[c.edge]); } // v6: what the trader saw
    if (c.to === c.home) { n.away = -1; brokeCheck(w, to, n); continue; }
    const home = w.towns[c.home];
    if (!home.alive) { n.away = -1; moveHousehold(w, n, to, "after " + home.name + " was abandoned", -1, "abandoned"); continue; } // v7: no home to go back to (v6 left the trader on the road forever)
    const e = w.edges[c.edge], m = beliefOf(w, n, home);
    depart(w, to, n, e, m ? pickLoad(to, m, e, n.coin) : null, -1, 0);
  }
  for (const t of w.towns) {
    if (!t.alive) continue;
    let want = 0;
    for (const e of edgesOf(w, t.id)) {
      const o = w.towns[otherEnd(e, t.id)];
      if (!o.alive) continue;
      const b = pickLoad(t, marketOf(w, o), e, Infinity);
      if (b) want += Math.ceil(b.value / (2 * tripDays(e)) / Math.max(1, t.wageEma));
    }
    t.tradeWant = want;
    for (const n of res[t.id]) {
      if (n.job !== J.trader || n.away >= 0 || ageOf(w, n) < WORK_AGE[0]) continue;
      seeTown(w, n, t, attractOf(t), marketOf(w, t)); // they know their own town's market as they leave (for the load home)
      const all = [];
      for (const e of edgesOf(w, t.id)) {
        const o = w.towns[otherEnd(e, t.id)];
        if (!o.alive) continue;
        const m = beliefOf(w, n, o), b = m ? pickLoad(t, m, e, n.coin) : null;
        if (b) all.push({e, b: {...b, cargo: b.cost}});
      }
      const cands = all.filter(c => c.b.value >= MIND.tripMin * t.wageEma * tripDays(c.e));
      const pick = chooseRoute(w, t, n, cands); // v6: margin minus the loss the trader fears on that road; an escort when it pays
      if (possessed(w, n)) { // v7: the order, with what the automated trader would have done
        const sc = pick ? null : scoutTarget(w, t, n), loadOf = c => ({kind: "trade", edge: c.e.id, good: GOODS[c.b.good]});
        const auto = pick ? loadOf(cands.find(c => c.e === pick.e)) : sc ? {kind: "scout", edge: sc.e.id} : {kind: "wait"};
        const options = [{kind: "wait"}, ...all.map(loadOf), ...edgesOf(w, t.id).filter(e => w.towns[otherEnd(e, t.id)].alive).map(e => ({kind: "scout", edge: e.id}))];
        const act = yield* order(w, t, n, "trade", auto, options, {kind: "wait"}, tradeReason(w, t, n, all, cands, pick, sc));
        if (act.kind === "scout") scoutGo(w, t, n, w.edges[act.edge], sc && sc.e.id === act.edge ? sc.age : w.day - (n.bt[otherEnd(w.edges[act.edge], t.id)]?.day ?? -Infinity));
        else if (act.kind === "trade") { const c = all.find(x => x.e.id === act.edge); goTrade(w, t, n, res, c, routeOf(w, n, c).escort); }
        continue;
      }
      if (!pick) { const sc = scoutTarget(w, t, n); if (sc) scoutGo(w, t, n, sc.e, sc.age); continue; }
      goTrade(w, t, n, res, cands.find(c => c.e === pick.e), pick.escort);
    }
  }
}

/**
 * Query. The automated trader's own reason for its pick (item 6), with the numbers it weighed: per load (road, good, margin, what is
 * left of it after the loss they fear on that road, whether it clears the bar), the bar itself (MIND.tripMin x the town's wage x trip
 * days) and what waiting is worth (nothing: a day without pay). Returns {text, numbers}.
 */
function tradeReason(w, t, n, all, cands, pick, sc) {
  const loads = all.map(c => ({edge: c.e.id, good: GOODS[c.b.good], margin: +c.b.value.toFixed(2), left: +routeOf(w, n, c).v.toFixed(2), bar: +(MIND.tripMin * t.wageEma * tripDays(c.e)).toFixed(2), clears: cands.includes(c)}));
  const numbers = {coin: n.coin, wait: 0, loads};
  if (pick) { const c = cands.find(x => x.e === pick.e); return {text: "the best load is " + GOODS[c.b.good] + " along road " + c.e.id + ": a margin of " + c.b.value.toFixed(1) + " less the loss they fear there (" + pick.fear.toFixed(2) + ") leaves " + pick.v.toFixed(1) + (pick.escort ? ", with an escort" : ""), numbers: {...numbers, fear: +pick.fear.toFixed(2), escort: pick.escort}}; }
  if (sc) return {text: "no load clears the bar, so they go to look at " + w.towns[otherEnd(sc.e, t.id)].name + " (" + (sc.age === Infinity ? "they have never seen its market" : "the last news is " + sc.age + " days old") + ")", numbers: {...numbers, newsAge: sc.age === Infinity ? null : sc.age}};
  return {text: "no load clears the bar and no market is due a look, so they wait at home (a day without pay)", numbers};
}

/** Command. A trader sets out with candidate load c ({e, b}), hiring an escort (a guard at home, MIND.escortFee) when `wantEscort`. */
function goTrade(w, t, n, res, c, wantEscort) {
  let escort = null, fee = 0;
  if (wantEscort) {
    escort = escortFor(w, t, res[t.id]);
    if (escort) {
      fee = Math.min(n.coin, MIND.escortFee); n.coin -= fee; escort.coin += fee;
      const fearEv = n.br[c.e.id] ? n.br[c.e.id].ev ?? -1 : -1;
      log(w, "escort_hired", t.id, [n.id, escort.id], fearEv, nameOf(n) + " paid " + nameOf(escort) + " " + fee + " coin to ride along to " + w.towns[otherEnd(c.e, t.id)].name + ": " + (n.sex === "f" ? "she" : "he") + " fears that road", {edge: c.e.id, fee});
      tie(n, escort.id, MIND.apprenticeTie / 3);
    }
  }
  depart(w, t, n, c.e, c.b, escort ? escort.id : -1, fee);
}

/**
 * Query. Where a smart trader with nothing worth carrying goes to look: the neighbour they have seen least lately (never seen first) when
 * that was MIND.scoutDays ago or more and they do not fear the road more than MIND.rumorAt. Returns {e, age} or null (they wait: a day without pay).
 */
function scoutTarget(w, t, n) {
  if (n.naive) return null;
  let best = null, bd = -1;
  for (const e of edgesOf(w, t.id)) {
    const o = w.towns[otherEnd(e, t.id)], k = n.bt[o.id];
    if (!o.alive || roadDanger(n.br[e.id], w.day) * (1.2 - curvedBold(n, "scout")) > MIND.rumorAt) continue; // v8 L7: the bold scout over roads that frighten the timid (the same fear factor as routeOf)
    const age = k && k.price ? w.day - k.day : Infinity;
    if (age >= MIND.scoutDays && age > bd && (!curved("scout") || curveYes(w.seed, "scout", n, e.id, yearOf(w)).yes)) { best = e; bd = age; } // curves: one draw per road per year on the courage curve
  }
  return best ? {e: best, age: bd} : null;
}

/** Command. A trader goes, empty, along `best` to see the market at its far end (their last news of it is `bd` days old, Infinity: never). */
function scoutGo(w, t, n, best, bd) {
  const o = w.towns[otherEnd(best, t.id)];
  log(w, "trader_scouts", t.id, [n.id], -1, nameOf(n) + " goes to see what " + o.name + " pays: " + (bd === Infinity ? (n.sex === "f" ? "she has" : "he has") + " never seen its market" : "the last news is " + bd + " days old"), {edge: best.id, to: o.id});
  depart(w, t, n, best, null, -1, 0);
}

/**
 * Command. A trader leaves town t along e, buying `load` ({good, q, cost}) from the town store with their own coin (none: empty); a
 * camp on the edge may rob the caravan of half its cargo (the trader's loss).
 */
function depart(w, t, n, e, load, escort, fee) {
  const o = w.towns[otherEnd(e, t.id)];
  const g = load ? load.good : 0;
  let q = load ? load.q : 0, cost = load ? load.cost : 0;
  if (ID.market.on && cost > n.coin) { q = Math.floor(q * n.coin / cost); cost = Math.ceil(q / Q * t.price[g]); } // market on: the escort's fee has come out of the coin the load was priced with, so they buy only what is left to pay for (the stall's owners are paid in full; with it off the old rule stands)
  if (q > 0) { t.stock[g] -= q; t.exportToday[g] += q; e.traffic += q / Q; n.coin -= cost; payTown(w, t, g, q, cost); } // the trader pays the stall's owners (the treasury with the market off)
  const c = {id: (w.nextCaravan = (w.nextCaravan || 0) + 1), trader: n.id, home: n.town, from: t.id, to: o.id, edge: e.id, good: g, q,
    pFrom: t.price[g], cost, fee, left: w.day, arrive: w.day + tripDays(e), escort, robbed: -1};
  w.caravans.push(c);
  n.away = c.id;
  const camp = e.camp >= 0 ? w.camps[e.camp] : null;
  // v6: bandits go for rich-looking cargo (value / MIND.raidValueRef) and leave escorted caravans mostly alone
  const lure = Math.min(1, cost / MIND.raidValueRef) * (escort >= 0 ? MIND.escortCut : 1);
  if (camp && q > 0 && rand(w.seed, CH.raid, c.id, 0, w.day) < RAID_P * Math.min(1, camp.strength / CAMP_STRENGTH) * lure) {
    const stolen = Math.floor(q / 2);
    c.q -= stolen; camp.loot[g] += stolen;
    const home = w.towns[n.town];
    const value = stolen / Q * t.price[g];
    home.threat += value; t.threat += value / 2;
    home.lastRaid = log(w, "raid", home.id, [n.id], camp.event, (e.water ? "Pirates" : "Bandits") + " robbed " + nameOf(n) + " of " + home.name + " on the road to " + w.towns[otherEnd(e, home.id)].name, {camp: camp.id, edge: e.id, value, caravan: c.id, good: GOODS[g], carried: q / Q, taken: stolen / Q, bandits: camp.members.slice(), escorted: escort >= 0}); // the amounts and the bandits are what the 3D demo acts out on the road
    scare(householdOf(w, n), FEAR_RAID, home.lastRaid);
    c.robbed = home.lastRaid; robbed(w, n, e, home.lastRaid); // v6: the trader remembers and fears that road
  }
}

/**
 * Command. A caravan arrives: road spoilage, then the cargo goes into the town store and the town pays the trader its price (as far
 * as its treasury goes). The leg's result is the trader's; a loss is an event naming its cause (robbery, spoilage, a price that was
 * not what they believed, or a treasury that could not pay).
 */
function sell(w, c, n, from, to) {
  const g = c.good, days = c.arrive - c.left;
  let paid = 0, rot = 0;
  if (c.q > 0) {
    rot = Math.floor(c.q * spoilShare(g, days)); c.q -= rot; w.ledger.spoiled[g] += rot;
    to.stock[g] += c.q; to.importToday[g] += c.q;
    const due = Math.floor(c.q / Q * to.price[g]);
    if (ID.market.on) { paid = due; if (n.alive) listFor(to, n, g, c.q); } // stage (b): the treasury pays no caravan; the cargo is the trader's claim on the stall, paid for as buyers take it (what it is worth today stands in for the leg's pay in what the trader learns)
    else { paid = Math.min(to.treasury, due); to.treasury -= paid; n.coin += paid; }
    const ev = log(w, "caravan_arrived", to.id, [n.id], -1, nameOf(n) + " brought " + (c.q / Q).toFixed(0) + " " + GOODS[g] + " from " + from.name + " to " + to.name + " and sold it for " + paid + " coin (paid " + c.cost + ")", {good: GOODS[g], qty: c.q / Q, paid, cost: c.cost, fee: c.fee, spoiled: rot / Q, profit: paid - c.cost - c.fee, ...(c.meals !== undefined && {meals: c.meals})}); // meals: coin the trader paid for food on the leg (travelFood), not part of profit
    const profit = paid - c.cost - c.fee;
    if (profit < 0) {
      const why = c.robbed >= 0 ? "robbed" : paid < due ? "unpaid" : rot / Q * to.price[g] > -profit / 2 ? "spoiled" : "price";
      const text = {robbed: "bandits took half the load", unpaid: to.name + " could not pay in full", spoiled: (rot / Q).toFixed(0) + " " + GOODS[g] + " spoiled on the road", price: GOODS[g] + " sells for less in " + to.name + " than " + (n.sex === "f" ? "she" : "he") + " believed"}[why];
      n.lastLoss = log(w, "trade_loss", to.id, [n.id], why === "robbed" ? c.robbed : ev, nameOf(n) + " lost " + (-profit) + " coin on the trip: " + text, {why, loss: -profit, good: GOODS[g]});
    }
  }
  if (n.alive) {
    if (ID.fix.trade) learn(w, to, n, J.trader, ID.tripTraining); // a trader works through caravans, so the trip is their practice
    tripDone(w, n, paid - c.cost - c.fee, Math.max(1, days));
  }
}

/** Command. A trader home with less than MIND.tradeStake coin cannot buy a load worth the walk: they quit trading (event naming their last loss). */
function brokeCheck(w, t, n) {
  if (n.job !== J.trader || n.coin >= MIND.tradeStake) return;
  n.brokeEv = log(w, "trader_broke", t.id, [n.id], n.lastLoss ?? -1, nameOf(n) + " is out of coin (" + n.coin + ") and gives up trading", {coin: n.coin});
  setJob(w, t, n, J.idle, true);
}

/**
 * Query. v7 P1: why a person might turn bandit, as {why, ev} with their own event behind it, or null: a trader gone broke, a broken
 * promise of theirs (debt), a robbery they suffered, famine (hungry past BANDIT.hunger after a blight of their town), or no work and
 * no coin (their latest failed plan), or poverty (no coin, idle or going hungry, and their latest decision was a loss: a failed plan, a
 * need shift, going broke). Only working-age adults who are not on the road.
 */
export function despairOf(w, n) {
  const age = ageOf(w, n);
  if (age < ADULT_AGE || age >= WORK_AGE[1] || n.away !== -1 && n.away !== undefined && n.away >= 0 || n.camp >= 0) return null;
  if (n.job === J.idle && n.brokeEv >= 0 && w.day - w.events[n.brokeEv].day < DAYS_PER_YEAR * BANDIT.memoryYears) return {why: "broke", ev: n.brokeEv};
  if (n.debtEv >= 0 && n.coin < COMFORT_BUFFER / 2 && w.day - w.events[n.debtEv].day < DAYS_PER_YEAR * BANDIT.memoryYears) return {why: "debt", ev: n.debtEv};
  const t = w.towns[n.town];
  if (n.hunger > BANDIT.hunger && t.lastBlight >= 0 && w.day - w.events[t.lastBlight].day < DAYS_PER_YEAR * BANDIT.memoryYears) return {why: "famine", ev: t.lastBlight};
  if (n.job === J.idle && n.coin < COMFORT_BUFFER / 2 && n.reason >= 0 && w.events[n.reason].kind === "plan_failed") return {why: "lost work", ev: n.reason};
  const r = n.mem.find(m => m.kind === "robbed" && m.ev >= 0 && w.day - m.day < DAYS_PER_YEAR * BANDIT.memoryYears);
  if (r && n.coin < COMFORT_BUFFER / 2) return {why: "robbed", ev: r.ev};
  if (n.coin < COMFORT_BUFFER / 2 && (n.job === J.idle || n.hunger > BANDIT.poorHunger) && n.reason >= 0 && POOR_KINDS.has(w.events[n.reason].kind) && w.day - w.events[n.reason].day < DAYS_PER_YEAR * BANDIT.memoryYears) return {why: "poverty", ev: n.reason};
  return null;
}

/** Event kinds of a person's own that count as a loss behind poverty (v7 P1). */
const POOR_KINDS = new Set(["plan_failed", "need_shift", "trader_broke", "plan_revised"]);

/** Pure function. A camp's strength from its members (v7 P1: BANDIT.band members make a camp of CAMP_STRENGTH). @example campStrength(3) // 6 */
export function campStrength(members) { return members * CAMP_STRENGTH / BANDIT.band; }

/** Command. Person n joins camp c (its leader if first): they leave town life (town -1, origin kept); event bandit_joined caused by their despair. */
function joinCamp(w, c, n, d) {
  const from = w.towns[n.town];
  if (ID.market.on) withdrawAll(w, n); // market.js: a bandit has no stall
  n.origin = n.town; n.jobBefore = n.job; n.town = -1; n.camp = c.id; n.away = -3; n.side = null; n.job = J.idle;
  if (n.plan) n.plan = null;
  from.performers = from.performers.filter(id => id !== n.id);
  peopleChanged(w);
  c.members.push(n.id); if (c.leader < 0) c.leader = n.id;
  c.strength = campStrength(c.members.length) - c.pressure;
  const text = {poverty: "out of coin and hope", broke: "after going broke as a trader", debt: "owing money " + (n.sex === "f" ? "she" : "he") + " cannot pay back", famine: "after the famine", "lost work": "with no work and no coin", robbed: "after being robbed and left with nothing"}[d.why];
  const ev = log(w, "bandit_joined", from.id, [n.id, c.leader], d.ev, nameOf(n) + " of " + from.name + (c.leader === n.id ? " gathered bandits on the road " : " joined the bandits on the road ") + text, {camp: c.id, why: d.why, leader: c.leader});
  n.joinEv = ev; n.joinWhy = d.ev; remember(w, n, "outlaw", ev);
  return ev;
}

/**
 * Command. Member n leaves camp c: how = "reformed" | "returned" (recruited back by kin) | "caught" (by a guard, actor) | "died".
 * The living go home (their origin town, else an end town of the camp's road) with no job; the caught lose their coin to that town
 * (loot stays in the camp).
 */
export function leaveCamp(w, c, n, how, actor = -1) {
  c.members = c.members.filter(id => id !== n.id);
  if (c.leader === n.id) c.leader = c.members.length ? c.members[0] : -1;
  const e = w.edges[c.edge], back = w.towns[n.origin] && w.towns[n.origin].alive ? w.towns[n.origin] : w.towns[e.a].alive ? w.towns[e.a] : w.towns[e.b];
  n.camp = -1;
  if (how === "caught") { back.treasury += n.coin; bookFlow(back, "caught", n.coin); n.coin = 0; } // the guards take what they carry
  if (how !== "died") { n.town = back.id; n.away = -1; peopleChanged(w); }
  else n.town = back.id;
  c.strength = campStrength(c.members.length) - c.pressure;
  const text = {reformed: " left the bandits and went back to " + back.name, returned: " was talked into coming home to " + back.name + " by family", caught: " was caught by guards and brought to " + back.name, died: " died among the bandits"}[how];
  return log(w, "bandit_left", back.id, actor >= 0 ? [n.id, actor] : [n.id], n.joinEv ?? -1, nameOf(n) + text, {camp: c.id, how});
}

/** Command. A camp with no members left breaks up: its loot goes to an end town; guard bounties are paid to that town's guards. */
function breakCamp(w, e, c, d) {
  const A = w.towns[e.a], B = w.towns[e.b];
  c.cleared = d; e.camp = -1; c.strength = 0;
  const back = A.alive ? A : B;
  for (let g = 0; g < GOODS.length; g++) { back.stock[g] += c.loot[g]; c.loot[g] = 0; }
  log(w, "camp_cleared", back.id, [], c.event, "The camp on the road between " + A.name + " and " + B.name + " is gone", {edge: e.id});
  for (const t of [A, B]) {
    const bo = t.bounties.find(b => b.kind === "guard" && !b.filled);
    if (bo) fillBounty(w, t, bo, peopleOf(w, t.id).filter(n => n.job === J.guard), "The guard bounty of " + t.name + " was paid out");
  }
}

/** Query. The most desperate person (first by id) of towns A and B, with their despair, or null. */
function recruitOf(w, A, B) {
  for (const t of [A, B]) for (const n of peopleOf(w, t.id)) { const d = despairOf(w, n); if (d) return {n, d}; }
  return null;
}

/**
 * Query. Whether the automated policy has member n leave camp c today (random draws, the same as before item 6): {how: "returned" (kin at
 * home talk them back, actor = that kin) | "reformed", actor}, or null.
 */
function leavesCamp(w, c, n, d) {
  const home = w.towns[n.origin], kin = home && home.alive ? [n.spouse, n.mother, n.father, ...n.kids].find(k => k >= 0 && w.npcs[k].alive && w.npcs[k].town === home.id) : undefined;
  if (kin !== undefined && rand(w.seed, CH.camp, n.id, 2, d) < BANDIT.returnP / DAYS_PER_YEAR) return {how: "returned", actor: kin};
  return rand(w.seed, CH.camp, n.id, 3, d) < BANDIT.reformP / DAYS_PER_YEAR ? {how: "reformed", actor: -1} : null;
}

/**
 * Command (generator). A possessed bandit's decision point (item 6): stay in the camp or leave it (the sim has no individual raid action:
 * raids are the camp's, see depart). Asked at the usual cadence and whenever the automated policy would have them leave. Returns the
 * leaving ({how, actor}) or null.
 */
function* campDecision(w, c, n, policy) {
  const home = w.towns[n.origin], at = w.towns[c.edge >= 0 ? w.edges[c.edge].a : n.origin], years = +((w.day - w.events[n.joinEv].day) / DAYS_PER_YEAR).toFixed(1);
  const why = {text: policy ? (policy.how === "returned" ? "family at home would talk them back to " : "they have had enough of the road and would go back to ") + home.name : "nobody has talked them home and they have not had enough yet: the camp holds them",
    numbers: {yearsInCamp: years, members: c.members.length, campStrength: +c.strength.toFixed(2), pressure: +c.pressure.toFixed(2), coin: n.coin, reformP: BANDIT.reformP, returnP: BANDIT.returnP}};
  const act = yield* order(w, at, n, "camp", policy ? {kind: "leave"} : {kind: "stay"}, [{kind: "stay"}, {kind: "leave"}], {kind: "stay"}, why);
  return act.kind === "stay" ? null : policy || {how: "reformed", actor: -1};
}

/**
 * Command (generator: a possessed member is asked, see campDecision). v7 P1 camps are people. A camp forms on a road (more likely with traffic) only when someone of an end town is desperate
 * (they lead it); camps recruit more desperate people; guards' patrols build pressure and each full point of it catches a member;
 * members leave by reforming, by being talked home by kin, or die (old age in life()). Strength comes only from members. A camp with no
 * members is gone. Bandits leave a patrolled road for a quieter one.
 */
function* camps(w) {
  const d = w.day;
  for (const e of w.edges) {
    e.trafficEma += EMA * (e.traffic - e.trafficEma); e.traffic = 0;
    const A = w.towns[e.a], B = w.towns[e.b];
    if (e.camp < 0) {
      if (A.alive && B.alive && rand(w.seed, CH.camp, e.id, 0, d) < CAMP_P / DAYS_PER_YEAR * (1 + e.trafficEma / TRAFFIC_REF)) {
        const r = recruitOf(w, A, B);
        if (!r) continue;
        const c = {id: w.camps.length, edge: e.id, strength: 0, pressure: 0, loot: zeros(GOODS.length), event: -1, cleared: -1, members: [], leader: -1};
        w.camps.push(c); e.camp = c.id;
        c.event = log(w, "camp_formed", A.id, [r.n.id], r.d.ev, (e.water ? "Pirates" : "Bandits") + " made camp on the road between " + A.name + " and " + B.name + ", led by " + nameOf(r.n), {edge: e.id, leader: r.n.id});
        joinCamp(w, c, r.n, r.d);
      }
      continue;
    }
    const c = w.camps[e.camp];
    if (A.alive && B.alive && rand(w.seed, CH.camp, e.id, 1, d) < BANDIT.recruitP / DAYS_PER_YEAR) { const r = recruitOf(w, A, B); if (r) joinCamp(w, c, r.n, r.d); }
    for (const id of c.members.slice()) {
      const n = w.npcs[id];
      let go = leavesCamp(w, c, n, d);
      if (possessed(w, n) && (go || (d + n.id) % MIND.decideDays === 0)) go = yield* campDecision(w, c, n, go);
      if (go) leaveCamp(w, c, n, go.how, go.actor);
    }
    while (c.pressure >= BANDIT.catchAt && c.members.length) { // guards' patrols catch one member per full point of pressure
      c.pressure -= BANDIT.catchAt;
      const guard = c.lastGuard >= 0 && w.npcs[c.lastGuard] && w.npcs[c.lastGuard].alive ? c.lastGuard : -1;
      leaveCamp(w, c, w.npcs[c.members[c.members.length - 1]], "caught", guard);
    }
    c.strength = campStrength(c.members.length) - c.pressure;
    if (!c.members.length) { breakCamp(w, e, c, d); continue; }
    if (c.patrolled === d && c.strength < MIND.campFlee * CAMP_STRENGTH && d - (c.movedDay ?? -1e9) >= DAYS_PER_YEAR) { // v6: bandits leave a patrolled road
      const quiet = [...edgesOf(w, e.a), ...edgesOf(w, e.b)].filter(x => x !== e && x.camp < 0 && w.towns[x.a].alive && w.towns[x.b].alive).sort((x, y) => y.trafficEma - x.trafficEma || x.id - y.id)[0];
      if (quiet) {
        e.camp = -1; quiet.camp = c.id; c.edge = quiet.id; c.movedDay = d; c.pressure = 0;
        log(w, "camp_moved", A.id, c.members.slice(), c.event, (quiet.water ? "Pirates" : "Bandits") + " left the guarded road between " + A.name + " and " + B.name + " for the road between " + w.towns[quiet.a].name + " and " + w.towns[quiet.b].name, {from: e.id, edge: quiet.id});
      }
    }
  }
}

// ---------------------------------------------------------------- eating and spending

/** Query. Price per meal of each food kind (index = position in FOODS) in town t; a bread meal counts as BREAD_TASTE plain meals. */
function mealCosts(t) { return FOODS.map(g => t.price[g] / GOOD[GOODS[g]].food / (g === G.bread ? BREAD_TASTE : 1)); }
const EAT = {shares: [0, 0, 0], craving: [0, 0, 0], order: [0, 1, 2], bought: new Array(GOODS.length).fill(0)}; // reused for every person (no new arrays per person-month); bought: centi-units taken from the stall by good, this person (market on)

/**
 * Command. Person n eats up to `want` meals through fetch(g, centi-units) -> centi-units got, in the order EAT.order (taste); `total` = all the meals of the month
 * (the curious take a mix first; what is left, any kind, is never refused). Adds the meals eaten per kind to EAT.shares. Returns the meals still wanted.
 */
function feed(n, want, total, fetch) {
  const {shares, order} = EAT;
  let need = want;
  for (const cap of ID.taste.on ? [mealCap(n) * total, total] : [total]) {
    for (const k of order) {
      if (need <= 0) break;
      const g = FOODS[k], food = GOOD[GOODS[g]].food, room = cap - shares[k];
      if (room <= 0) continue;
      const got = fetch(g, Math.min(need, room) / food * Q);
      shares[k] += got / Q * food; need -= got / Q * food;
    }
  }
  return need;
}

/**
 * Command. Person n eats a month's meals (x ration) from town t's store: cheapest meal first, or by taste when taste is on, a kind they
 * ate little lately first for the curious. The payer (the adult, or a child's parent in town) pays min(coin, price) to the treasury: someone
 * who cannot pay still eats. Short meals cost hunger and health. Returns the coin the payer paid (0 with no payer).
 * v7: meals are bought by price per meal over taste (v6 ate bread first at any price, so bread was always sold out, its price sat at the ceiling and
 * bakers earned 5-10x the median job). Step A part 2 (taste.js): each person ranks the kinds by that price over what they want to eat.
 * @param {number} ration share of the month's meals the town can give everyone (consume: 1 or less; a traveller: 1)
 * @param {number[]} cost mealCosts(t)
 * @param {object|null} pool their household's pool (goods.js buildPools) when goods are on: they eat from its store first and only the rest is asked of the town
 */
function eat(w, t, n, ration, cost, pool = null) {
  const {shares, craving, order} = EAT, age = ageOf(w, n), full = mealsOf(age);
  wantedCost(n, cost, craving); shares.fill(0); order[0] = 0; order[1] = 1; order[2] = 2; order.sort((a, b) => craving[a] - craving[b] || FOODS[a] - FOODS[b]);
  let paid = 0, coin = 0;
  const payer = age >= ADULT_AGE ? n : [n.mother, n.father].map(id => (id >= 0 ? w.npcs[id] : null)).find(p => p && p.alive && p.town === t.id);
  const atHome = pool ? full - feed(n, full, full, (g, q) => { const got = eatHeld(w, t, pool.members, g, q); if (ID.market.on) bookMeals(t, "eatenHome", g, got); return got; }) : 0, asked = full - atHome; // goods.js: meals from their household's store first, then the meals asked of the town
  const meals = asked * ration, total = atHome + meals;
  if (ID.market.on) EAT.bought.fill(0);
  const need = feed(n, meals, total, (g, q) => { const got = take(w, t, g, q); paid += got / Q * t.price[g]; if (ID.market.on) { EAT.bought[g] += got; bookMeals(t, "eatenStall", g, got); } return got; });
  const ate = total - need || 1;
  if (ID.taste.on && total > 0) { for (let k = 0; k < FOODS.length; k++) shares[k] /= ate; eaten(w, t, n, shares); }
  if (payer) { coin = Math.min(payer.coin, Math.floor(paid)); payer.coin -= coin; if (!ID.market.on) t.treasury += coin; }
  if (ID.market.on) payBasket(w, t, EAT.bought, t.price, coin); // market.js: the sellers of what they took are paid what the payer could pay (nothing with no payer: they still eat)
  if (ID.market.on) bookFlow(t, "~mealsUnpaid", Math.max(0, paid - coin)); // not coin (the "~" marks it): what the stall gave the payer for nothing, the sellers carry it
  const missed = Math.max(0, need) + asked * (1 - ration); // meals short today: the ration cut plus what the store could not give
  const short = missed / full;
  if (short > 1 / 4) n.hungry++; else n.hungry = 0;
  n.health = short > HUNGER_SAFE ? n.health - HEALTH_LOSS * hungerHarm(short) : Math.min(1, n.health + 0.05);
  n.hunger += HUNGER_EMA * (short - n.hunger);
  return coin;
}

/**
 * Command. Everyone eats from the town store (bread first, then the cheapest meal); adults pay for their family as they can. v3: households
 * gather their own firewood (common right), so heat is no longer a good (v2 heat wood made every town a lumber town).
 */
function consume(w, t, list) {
  const cost = mealCosts(t);
  if (ID.market.on) repayDebts(t, w.npcs); // stage (b): levy debts are repaid from coin above what a person keeps
  // v4 rationing: a short store is shared out evenly, so everyone eats less (and works less) before anyone goes without
  const pools = ID.goods.on ? poolsOf(w, list) : null; // goods.js: a household eats from its own store first, and only what that cannot give is asked of the town
  let wanted = 0; if (pools) for (const p of pools.all) wanted += Math.max(0, p.meals - heldMeals(p.members)); else for (const n of list) wanted += mealsOf(ageOf(w, n));
  const projectNeed = zeros(GOODS.length); for (const p of t.projects) for (const g in p.need) projectNeed[G[g]] += Math.max(0, p.need[g]);
  const ration = Math.min(1, foodMeals(t) / Math.max(1e-6, wanted));
  for (const n of ID.market.on ? rotated(list, w.day) : list) { // market on: the day starts one person further each day, so nobody always gets the comforts first
    const age = ageOf(w, n);
    eat(w, t, n, ration, cost, pools && pools.of.get(n.id));
    n.fear *= FEAR_DECAY;
    if (age >= ADULT_AGE) for (const name in HOUSEHOLD_UPKEEP) { // v4: upkeep, needed whatever the coin
      const g = G[name], spare = t.stock[g] - projectNeed[g];
      t.askedToday[g] += HOUSEHOLD_UPKEEP[name] * Q;
      if (spare <= 0) continue;
      const got = take(w, t, g, Math.min(spare, HOUSEHOLD_UPKEEP[name] * Q));
      const c = Math.min(n.coin, Math.floor(got / Q * t.price[g])); n.coin -= c; payTown(w, t, g, got, c);
    }
    const saving = savingGoal(n) > 0 || (age >= ADULT_AGE && age < MIND.retireAge && n.coin < ID.cushion * comfortCoin(t)); // v6: a person saving skips comforts and the market; v8: so does any working adult below the cushion (the v7 comfort-saving exemption, gini fix)
    if (age >= ADULT_AGE && n.coin > COMFORT_BUFFER / 2 && !saving) { // v4: comforts out of spare coin give goods real buyers
      const budget = (n.coin - COMFORT_BUFFER / 2) * COMFORT_SPEND;
      for (const name in HOUSEHOLD_GOODS) {
        const g = G[name], spare = t.stock[g] - Math.max(projectNeed[g], want(t, g) * Q); // v5: comforts only from stock above what the town keeps (its want, projects included), so a surplus can build up and be sold away
        t.askedToday[g] += budget * HOUSEHOLD_GOODS[name] / Math.max(1e-6, t.price[g]) * Q;
        if (spare <= 0) continue;
        const got = take(w, t, g, Math.min(spare, budget * HOUSEHOLD_GOODS[name] / Math.max(1e-6, t.price[g]) * Q));
        const c = Math.min(n.coin, Math.floor(got / Q * t.price[g])); n.coin -= c; payTown(w, t, g, got, c);
      }
    }
    if (!ID.market.on && n.coin > COMFORT_BUFFER && !saving) { const c = Math.floor((n.coin - COMFORT_BUFFER) * SPEND); n.coin -= c; t.treasury += c; } // stage (b): with the market on there is no daily sweep of coin into the treasury
  }
  if (pools) { // goods.js: below cover, a household buys ahead at the market; with the market on they all get the same share of their gap when the store is short, and start one household further each day
    const cheapest = cheapestFirst(cost), share = ID.market.on ? shareOf(pools.all, foodMeals(t), t.stock[G.wood] - projectNeed[G.wood]) : undefined;
    for (const p of ID.market.on ? rotated(pools.all, w.day) : pools.all) restock(w, t, p, cheapest, projectNeed, share);
  }
}

// ---------------------------------------------------------------- culture

/** Command (generator: a possessed adult of a family that could go is asked, see tripDecision). Evening shows, hiring musicians, festivals and family trips to them, trips coming home. */
function* culture(w, t, list, res) {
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
    const used = takeCommon(w, t, G.fireworks, SHOW_FIREWORKS * Q);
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
        if (!leads(w, n) || n.spouse < 0 || n.away >= 0) continue; // one roll per couple, whoever leads it
        const h = w.npcs[n.spouse];
        if (!h.alive || h.town !== o.id || h.away >= 0 || n.coin + h.coin < TRIP_COST * 2 || rand(s, CH.trip, n.id, 0, d) >= TRIP_P) continue;
        const fam = [n, h, ...n.kids.map(id => w.npcs[id]).filter(k => k.alive && k.town === o.id && k.away < 0 && ageOf(w, k) < ADULT_AGE)];
        if (!(yield* tripDecision(w, o, t, [n, h], fam, days))) continue; // item 6: a possessed person is never sent on a trip by the sim, they are asked
        for (const p of [n, h]) { const c = Math.min(p.coin, TRIP_COST); p.coin -= c; t.treasury += c; bookFlow(t, "trips", c); }
        for (const p of fam) { p.away = -2; p.trip = ev; p.back = d + FESTIVAL_NOTICE + days; }
        log(w, "trip_start", o.id, fam.map(p => p.id), ev, "The " + h.fam + " family (" + fam.length + ") set out from " + o.name + " to see the fireworks in " + t.name, {to: t.id});
      }
    }
  }
}

/**
 * Command (generator). A family (fam) that the automated policy would send to the fireworks of town t (the policy rolled TRIP_P and the
 * parents have the coin): each possessed parent in `parents` is asked (options: stay, or go to t); every one of them must say go. The
 * policy's family goes without being asked unless a parent is possessed. Returns whether the family goes.
 */
function* tripDecision(w, home, t, parents, fam, days) {
  for (const p of parents) {
    if (!possessed(w, p)) continue;
    const go = {kind: "trip", to: t.id}, coin = parents[0].coin + parents[1].coin;
    const why = {text: "the family can pay the trip to the fireworks in " + t.name + " (" + coin + " coin, it costs " + TRIP_COST + " each) and the chance of going came up (the automated policy sends " + Math.round(TRIP_P * 100) + "% of such families)", numbers: {familyCoin: coin, tripCost: TRIP_COST, tripDays: days, children: fam.length - parents.length, tripP: TRIP_P}};
    if ((yield* order(w, home, p, "trip", go, [{kind: "stay"}, go], {kind: "stay"}, why)).kind !== "trip") return false;
  }
  return true;
}

/** Command. Hires the best musician (skill >= HIRE_SKILL) of this town or a neighbour into a free venue place; a neighbour moves here. */
function hire(w, t, res) {
  const towns = [t.id, ...edgesOf(w, t.id).map(e => otherEnd(e, t.id))].filter(id => w.towns[id].alive);
  const playing = new Set(w.towns.flatMap(o => o.performers));
  let best = null;
  for (const id of towns) for (const n of res[id]) {
    if (playing.has(n.id) || (n.town !== t.id && w.day - (n.movedDay ?? -1e9) < MOVE_STAY_YEARS * DAYS_PER_YEAR) || n.skill[J.musician] < HIRE_SKILL || ageOf(w, n) < ADULT_AGE || ageOf(w, n) >= WORK_AGE[1]) continue;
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
  const left = marketOf(w, w.towns[from]);
  for (const p of fam) { if (ID.market.on) withdrawAll(w, p); if (!p.naive) seeTown(w, p, w.towns[from], attractOf(w.towns[from]), left); p.town = to.id; p.movedDay = w.day; if (reason === "fear") p.fear *= FEAR_AFTER_MOVE; } // v6: they know the town they left
  peopleChanged(w);
  w.towns[from].performers = w.towns[from].performers.filter(id => !fam.some(p => p.id === id));
  log(w, "moved", to.id, fam.map(p => p.id), cause, "The " + n.fam + " household (" + fam.length + ") moved from " + w.towns[from].name + " to " + to.name + " " + why, {from, ...(reason ? {why: reason} : {})});
}

// ---------------------------------------------------------------- life

/**
 * Pure function. Whether n speaks for their couple on a trip or a founding (owner rule: no sexism, so no "the wife"): an adult with no living spouse, or
 * the one of the two with the lower id. Switch blind off: every woman (the old rule). Reads ID.fix.blind.
 * @example leads(w, wifeWithLowerId) // true; leads(w, herHusband) // false
 */
export function leads(w, n) {
  if (!ID.fix.blind) return n.sex === "f";
  return ageOf(w, n) >= ADULT_AGE && (n.spouse < 0 || !w.npcs[n.spouse].alive || n.id < n.spouse);
}

/** Pure function. The age of the younger of a couple (the lead's own age when single or with the switch blind off): a family is young when its younger adult is. Reads ID.fix.blind. @example coupleAge(w, n) // 31 */
function coupleAge(w, n) { return ID.fix.blind && n.spouse >= 0 ? Math.min(ageOf(w, n), ageOf(w, w.npcs[n.spouse])) : ageOf(w, n); }

/**
 * Pure function. Whether the couple a and b could have a child of their own: births need a mother (sex f) in her fertile years and a father (sex m);
 * any other couple adopts (the biology stays as it is). Reads ID.fix.blind (off: any fertile woman with a spouse).
 * @example canBear(w, mother30, father40) // true; canBear(w, father40, mother30) // false (asked the wrong way round: a is the mother)
 */
export function canBear(w, a, b) { const age = ageOf(w, a); return a.sex === "f" && age >= FERTILE[0] && age <= FERTILE[1] && (!ID.fix.blind || b.sex === "m"); }

/** Command. Deaths, trips ending, marriages and births. */
function life(w, res) {
  const s = w.seed, d = w.day;
  for (const n of w.living) {
    if (!n.alive) continue;
    if (n.away === -2 && n.back <= d) {
      n.away = -1;
      if (leads(w, n)) log(w, "trip_end", n.town, liveIds(w, [n.id, n.spouse].filter(id => id >= 0)), n.trip, "The " + n.fam + " family came home to " + w.towns[n.town].name + " from the fireworks", {});
      n.trip = -1;
    }
    const age = ageOf(w, n);
    if (!n.grown && age >= ADULT_AGE && n.town >= 0) comeOfAge(w, n);
    if (!n.grown && n.town >= 0) chores(w, n); // v8: a month of chores beside the household trade
    term(w, n); // v8: a term of apprenticeship or service runs out (schedule.js)
    if ((d + n.id) % DAYS_PER_YEAR === 0) n.loved = lovedOf(w, n); // v8: who they love, refreshed once a year
    if (rand(s, CH.death, n.id, 0, d) < deathHazard(age) / DAYS_PER_YEAR) { kill(w, n, deathCause(rand(s, CH.death, n.id, 2, d), age), -1); continue; }
    if (n.hungry >= STARVE_DAYS && rand(s, CH.death, n.id, 1, d) < STARVE_P * hungerHarm(n.hunger)) { kill(w, n, "starvation", -1); continue; }
    if (n.health <= 0) kill(w, n, n.hungry ? "starvation" : "sickness", -1);
  }
  for (const t of w.towns) {
    if (!t.alive) continue;
    const list = res[t.id].filter(n => n.alive && n.away < 0);
    const bedF = slack(t.bedRatio), foodF = slack(t.foodDays / BIRTH_FOOD_DAYS), landF = slack(t.landRatio);
    if (d % DAYS_PER_YEAR === 0) adoptOrphans(w, t, list); // v8: once a year the orphans of a town are taken in
    for (const n of list) {
      const age = ageOf(w, n);
      if (n.spouse < 0 || !w.npcs[n.spouse].alive) { // v8: anyone may start a courtship (sex-blind; MARRY_EACH per person)
        if (age >= ADULT_AGE && age < MARRY_MAX_AGE && rand(s, CH.marry, n.id, 0, d) < MARRY_EACH * (n.projects.some(p => p.kind === "court") ? ID.courtBoost : 1) / DAYS_PER_YEAR) marry(w, t, n, list);
        continue;
      }
      const h = w.npcs[n.spouse];
      if (n.sex !== "f" || h.sex !== "m") continue; // v8: a birth needs a mother (sex f) and a father (sex m); any other couple adopts (adoptOrphans)
      if (age < FERTILE[0] || age > FERTILE[1] || h.town !== t.id || h.away >= 0) continue;
      if (peopleOf(w, t.id).length >= t.houses * HOUSE_BEDS) continue; // v7 H1: a birth needs a free bed in town
      const kids = n.kids.filter(id => w.npcs[id].alive && ageOf(w, w.npcs[id]) < ADULT_AGE).length;
      if (rand(s, CH.birth, n.id, 0, d) >= BIRTH_RATE / DAYS_PER_YEAR * bedF * foodF * landF / (1 + KID_DAMP * kids)) continue;
      const baby = newNpc(w, t.id, rand(s, CH.birth, n.id, 1, d) < 0.5 ? "f" : "m", 0, h.fam, n.id, h.id);
      n.kids.push(baby.id); h.kids.push(baby.id);
      w.living.push(baby);
      peopleChanged(w);
      w.stats.births++;
      const bev = log(w, "born", t.id, [baby.id, n.id, h.id], -1, baby.name + " " + baby.fam + " was born in " + t.name, {});
      for (const p of [n, h]) remember(w, p, "born", bev);
    }
  }
}

/** Command. v7 N2: a person comes of age: they know how to build a house and a road, and a parent at home teaches them one craft of theirs. */
function comeOfAge(w, n) {
  n.grown = true;
  for (const r of COMMON) if (!n.know.includes(r)) n.know.push(r);
  const t = w.towns[n.town];
  const start = giveStart(w, t, n); // v8: a parent who was putting a start by for the child hands it over
  if (start > 0) log(w, "start_given", t.id, [n.id, ...[n.mother, n.father, n.guardian].filter(id => id >= 0 && w.npcs[id].alive)], -1, nameOf(n) + " came of age and was given " + start + " coin to start with", {coin: start});
  for (const id of [n.mother, n.father]) {
    const p = id >= 0 ? w.npcs[id] : null;
    if (!p || !p.alive || p.town !== n.town) continue;
    const r = p.know.find(k => !n.know.includes(k));
    if (r) { learnRecipe(w, t, n, r, p.id, "family"); return; }
  }
}

/**
 * Command. v7: now and then (NEWCOMER_PER_YEAR) a young adult from beyond the frontier settles in the most attractive town with a free
 * bed and land to feed one more (landRatio >= 1), bringing START_COIN (newNpc) from the outside account (w.outside); they know what every grown person knows (COMMON) and their
 * family name is new. Event newcomer_arrived.
 */
function newcomer(w) {
  const d = w.day;
  if (rand(w.seed, CH.found, 1, 0, d) >= NEWCOMER_PER_YEAR / DAYS_PER_YEAR) return;
  const open = w.towns.filter(t => t.alive && t.landRatio >= 1 && t.houses * HOUSE_BEDS > peopleOf(w, t.id).length);
  if (!open.length) return;
  const t = open.reduce((a, b) => (attractOf(b) > attractOf(a) ? b : a));
  const sex = rand(w.seed, CH.found, 2, 0, d) < 0.5 ? "f" : "m";
  const n = newNpc(w, t.id, sex, NEWCOMER_AGE + rand(w.seed, CH.found, 3, 0, d) * NEWCOMER_SPAN, familyName(w.seed, NEWCOMER_NAMES + w.nextNpc), -1, -1);
  w.outside -= n.coin; // newNpc gave the adult START_COIN: it came from beyond
  n.grown = true; n.know = COMMON.slice();
  knowTrades(w, t, n, practisedIn(peopleOf(w, t.id))); // a newcomer sees the trades of the town they settle in
  w.living.push(n); peopleChanged(w);
  remember(w, n, "arrived", log(w, "newcomer_arrived", t.id, [n.id], -1, nameOf(n) + " came from beyond the frontier and settled in " + t.name, {}));
}

/** Family-name seeds of newcomers start here (above town x 1000 + resident seeds of the starting towns). */
const NEWCOMER_NAMES = 900000;

/**
 * Pure function. How many grown kin (parents, children) of person n live in town `townId`: what holds them there.
 * @example rootsOf({mother: 1, father: -1, kids: [2]}, ...) // 2 when persons 1 and 2 are grown and live there
 */
function rootsOf(w, n, townId) { return [n.mother, n.father, ...n.kids].filter(id => id >= 0 && w.npcs[id].alive && w.npcs[id].town === townId && ageOf(w, w.npcs[id]) >= ADULT_AGE).length; }

/**
 * Command. v8, sex-blind: an unmarried adult courts someone of their town (or of a neighbouring town) whom they may love and who may
 * love them back (identity.js mutual), within MARRY_GAP years and not kin; their closest friend first, else by a draw. The partner
 * with fewer grown kin where they live moves to the other's town and takes the other's family name (a draw when equal). No rule here
 * looks at anyone's sex, gender or orientation beyond who may love whom.
 */
function marry(w, t, n, list) {
  const age = ageOf(w, n);
  const kin = m => kinOf(n, m);
  const near = new Set(edgesOf(w, t.id).map(e => otherEnd(e, t.id)));
  const ok = gap => m => m !== n && m.alive && (m.spouse < 0 || !w.npcs[m.spouse].alive) && m.away < 0 && ageOf(w, m) >= ADULT_AGE && Math.abs(ageOf(w, m) - age) <= gap && !kin(m) && mutual(n, m);
  const pool = gap => { const here = list.filter(ok(gap)); return here.length ? here : w.living.filter(m => m.town !== t.id && near.has(m.town) && ok(gap)(m)); };
  let cands = pool(MARRY_GAP);
  if (!cands.length) cands = pool(MARRY_GAP * ID.thinGap); // v8: a thin pool lowers the standards before it leaves someone single
  if (!cands.length) return;
  const court = n.projects.find(p => p.kind === "court"), sweetheart = court ? cands.find(c => c.id === court.subject.id) : null; // v8: the person they court comes first
  const friend = sweetheart || (n.naive ? null : cands.filter(c => (n.ties[c.id] || 0) > 0).sort((a, b) => n.ties[b.id] - n.ties[a.id] || a.id - b.id)[0]); // v6: the closest friend first
  const m = friend || cands[Math.floor(rand(w.seed, CH.marry, n.id, 2, w.day) * cands.length)];
  const rn = rootsOf(w, n, n.town), rm = rootsOf(w, m, m.town);
  let mover = rn !== rm ? (rn < rm ? n : m) : rand(w.seed, CH.marry, n.id, 3, w.day) < 0.5 ? n : m, stayer = mover === n ? m : n;
  if (!hasRoom(w, mover, stayer)) { [mover, stayer] = [stayer, mover]; if (!hasRoom(w, mover, stayer)) return; } // v8: no home, no marriage
  const home = w.towns[stayer.town];
  if (mover.town !== stayer.town) moveHousehold(w, mover, home, "to marry");
  mover.fam = stayer.fam;
  n.spouse = m.id; m.spouse = n.id;
  const ev = log(w, "married", home.id, [n.id, m.id], -1, nameOf(n) + " married " + nameOf(m), {sexes: n.sex + m.sex, genders: n.gender + m.gender});
  for (const p of [n, m]) remember(w, p, "wed", ev);
}

/**
 * Query. v8: whether a couple has a home: a mover into another town needs a free bed there; two people of one town marry only if the
 * town has a free bed, or one of them already has a house (heads a household). Beds are houses x HOUSE_BEDS (the same count `homes` uses).
 * @param {object} w - world
 * @param {object} mover - the one who would move in with the other
 * @param {object} stayer - the one who stays
 * @returns {boolean}
 * @example hasRoom(w, ada, bo) // false: Bo's town has 40 beds and 40 people, and neither of them has a house
 */
function hasRoom(w, mover, stayer) {
  const t = w.towns[stayer.town], free = t.houses * HOUSE_BEDS > peopleOf(w, t.id).length;
  return mover.town !== stayer.town ? free : free || [mover, stayer].some(p => p.head === p.id && p.bed >= 0);
}

/**
 * Command. v8: orphans (under ADULT_AGE, both parents and any guardian dead) of a town are adopted once a year by an adult of the
 * town: a couple without children of their own first (same-sex couples among them), then whoever has the fewest children to raise
 * (lower id first). The child joins the adopter's household (guardian field and the adopter's kids list); events adopted.
 */
function adoptOrphans(w, t, list) {
  const alive = id => id >= 0 && w.npcs[id].alive;
  const orphans = list.filter(n => ageOf(w, n) < ADULT_AGE && !alive(n.mother) && !alive(n.father) && !alive(n.guardian));
  if (!orphans.length) return;
  const adults = list.filter(n => ageOf(w, n) >= ADULT_AGE && ageOf(w, n) < WORK_AGE[1] && n.away < 0 && (n.spouse < 0 || n.id < n.spouse || !alive(n.spouse)));
  const dependants = a => a.kids.filter(id => alive(id) && ageOf(w, w.npcs[id]) < ADULT_AGE).length;
  const score = a => dependants(a) - (a.spouse >= 0 && alive(a.spouse) && a.kids.length === 0 ? 1 : 0);
  for (const o of orphans) {
    const home = adults.filter(a => a.id !== o.id).sort((a, b) => score(a) - score(b) || a.id - b.id)[0];
    if (!home) continue;
    o.guardian = home.id; home.kids.push(o.id); if (home.spouse >= 0 && alive(home.spouse)) w.npcs[home.spouse].kids.push(o.id);
    peopleChanged(w);
    const ev = log(w, "adopted", t.id, [o.id, home.id, ...(home.spouse >= 0 && alive(home.spouse) ? [home.spouse] : [])], -1, nameOf(home) + " took in the orphan " + nameOf(o), {sexes: home.spouse >= 0 && alive(home.spouse) ? home.sex + w.npcs[home.spouse].sex : home.sex});
    for (const p of [o, home]) remember(w, p, "adopt", ev);
  }
}

/**
 * Pure function. The cause of a death by chance at this age: a child dies of childhood illness or an accident, a person under ELDER_AGE
 * of illness or an accident, and only from ELDER_AGE is it old age (v7 labelled every such death "old age", children included).
 * @example deathCause(0.4, 3) // "childhood illness"
 * @example deathCause(0.9, 30) // "accident"
 * @example deathCause(0.1, 70) // "old age"
 */
export function deathCause(u, age) {
  if (age < ADULT_AGE) return u < 0.7 ? "childhood illness" : "accident";
  if (age < ELDER_AGE) return u < 0.7 ? "illness" : "accident";
  return "old age";
}

/**
 * Query. Who inherits a dead person's coin: a grown person leaves it to the spouse and all children living in the same town, minors included (a minor holds
 * it until they come of age); a child who dies leaves it to the living parents in that town. Empty when there is no such heir (the treasury takes it).
 * Switch estate off: the old rule, the first of the spouse and the children who is alive, in town and grown (one heir at most). Reads ID.fix.estate.
 * @example estateHeirs(w, widower).map(p => p.id) // [12, 15, 19] (the spouse is dead, so two children and a third child; ids are examples)
 */
export function estateHeirs(w, n) {
  if (!ID.fix.estate) return [n.spouse, ...n.kids].map(id => (id >= 0 ? w.npcs[id] : null)).filter(p => p && p.alive && p.town === n.town && ageOf(w, p) >= ADULT_AGE).slice(0, 1);
  const kin = ageOf(w, n) >= ADULT_AGE ? [n.spouse, ...n.kids] : [n.mother, n.father];
  return kin.map(id => (id >= 0 ? w.npcs[id] : null)).filter(p => p && p.alive && p.id !== n.id && p.town === n.town);
}

/** Command. A death: the coin is split among the heirs (estateHeirs), else goes to the treasury. */
export function kill(w, n, cause, ev) {
  if (!n.alive) return;
  if (n.camp >= 0) leaveCamp(w, w.camps[n.camp], n, "died"); // v7: a bandit's death; their town for the heir is their origin
  n.alive = false; n.died = w.day; n.cause = cause;
  peopleChanged(w);
  w.stats.deaths++;
  if (cause === "starvation") w.stats.starved++;
  const t = w.towns[n.town];
  const heirs = estateHeirs(w, n);
  if (heirs.length) { // the estate is split equally among the heirs; the rounding remainder goes to the first
    const share = Math.floor(n.coin / heirs.length);
    heirs.forEach((p, i) => { p.coin += share + (i === 0 ? n.coin - share * heirs.length : 0); });
  } else { t.treasury += n.coin; bookFlow(t, "estates", n.coin); }
  n.coin = 0;
  if (ID.market.on) { withdrawAll(w, n); forgiveDebts(w.towns, n.id); } // market.js: what they had on any stall (a trader's cargo may be in another town) comes back to their store first; what they owed the levy is forgiven (booked)
  if (n.hold) bequeath(n, heirs, t); // goods.js: their store goes the way their coin does
  t.performers = t.performers.filter(id => id !== n.id);
  const c = n.away > 0 ? w.caravans.find(k => k.id === n.away) : null;
  if (c) { t.stock[c.good] += c.q; w.caravans.splice(w.caravans.indexOf(c), 1); } // the cargo comes home with the news
  const dev = log(w, "died", n.town, [n.id], ev, nameOf(n) + " of " + t.name + " died (" + cause + ")", {cause, job: JOBS[n.job], age: Math.floor(ageOf(w, n))}); // job and age: the 3D demo draws a death scene from the record when the person is no longer in the town's list
  for (const id of [n.spouse, n.mother, n.father, ...n.kids]) { const p = id >= 0 ? w.npcs[id] : null; if (p && p.alive) remember(w, p, "loss", dev); } // v6: grief
}

// ---------------------------------------------------------------- town planning

/** Command. A town's daily bookkeeping and decisions: use, prices, level, stage, spoilage, projects, bounties, founding, moving. */
function* plan(w, t, list) {
  const d = w.day;
  const people = peopleOf(w, t.id).slice();
  const pop = people.length;
  if (pop === 0) {
    t.alive = false; t.abandoned = d;
    log(w, "town_abandoned", t.id, [], -1, t.name + " is empty now", {});
    for (const bo of t.bounties) if (!bo.filled) { t.treasury += bo.escrow; bookFlow(t, "bounties", bo.escrow); bo.escrow = 0; bo.filled = true; }
    return;
  }
  for (let g = 0; g < GOODS.length; g++) {
    t.use[g] += EMA * (t.usedToday[g] / Q - t.use[g]);
    t.demand[g] += EMA * (t.askedToday[g] / Q - t.demand[g]); // v4: what households asked for, met or not
    t.importEma[g] += EMA * (t.importToday[g] / Q - t.importEma[g]);
    t.exportEma[g] += EMA * (t.exportToday[g] / Q - t.exportEma[g]);
    const spoil = Math.floor(t.stock[g] * GOOD[GOODS[g]].spoil * (GOOD[GOODS[g]].food ? t.spoilMult : 1)); // v5: a granary keeps food
    t.stock[g] -= spoil; if (ID.market.on) lose(t, g, spoil); w.ledger.spoiled[g] += spoil;
    if (ID.market.on) bookMeals(t, "spoiledStall", g, spoil); // measurement only
  }
  if (storesOn()) spoilStores(w, t, people); // stores.js: a household's food store loses food at the town store's plain rates
  t.popNow = pop;
  if (t.blightUntil >= 0 && d >= t.blightUntil) { t.blight = 1; t.blightUntil = -1; }
  t.level = 0.5 + t.treasury / (t.treasury + TREASURY_PER_HEAD * pop);
  for (let g = 0; g < GOODS.length; g++) {
    const use = Math.max(useOf(t, g), USE_FLOOR[GOODS[g]] * pop, 0.01);
    t.price[g] = GOOD[GOODS[g]].base * priceFactor(t.stock[g] / Q / (use * GOOD[GOODS[g]].cover)) * t.level;
    if (ID.market.on) { askMove(t, g, want(t, g)); t.price[g] *= t.askK[g]; } // market.js: what the sellers ask over the town price, moved by today's sales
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
  const fams = homes(w, t, people);
  if (hireOn()) yield* mendOwn(w, t, fams); // hire.js: a household mends damage to its own house itself or pays someone to
  yield* selfBuild(w, t, fams);
  reserve(w, t);
  chooseProjects(w, t, pop);
  if (ID.market.on) levyProjects(w, t); // stage (b): what the town just decided is paid by a levy
  if (pathsOn()) buyPaths(w, t, people.filter(n => n.away < 0)); // paths.js: the households that walk a cell the most pay the builders for a path on it
  if (d % 6 === t.id % 6) { found(w, t, people); yield* migrate(w, t, people); }
}

/**
 * Pure function. Households of a town's people (v7 H1): a married couple living there with their children under ADULT_AGE (a child
 * whose parents live elsewhere or died heads their own); a grown unmarried child stays with the parents while their house has a
 * free bed, else heads their own household. Returns arrays of people (head = the lower id of a couple, then the spouse, then the
 * others by id), in head id order.
 * @example householdsOf(w, people) // [[Ada, Bo, Cy], [Dee]]: Ada and Bo married with young Cy; Dee single
 */
export function householdsOf(w, people) {
  const here = new Set(people.map(n => n.id)), byHead = new Map(), late = [];
  const parentHead = n => { for (const id of [n.mother, n.father, n.guardian]) if (id >= 0 && here.has(id)) { const p = w.npcs[id]; return p.spouse >= 0 && here.has(p.spouse) ? Math.min(p.id, p.spouse) : p.id; } return -1; };
  for (const n of people) {
    const adult = ageOf(w, n) >= ADULT_AGE, married = n.spouse >= 0 && here.has(n.spouse) && w.npcs[n.spouse].alive;
    let head = married ? Math.min(n.id, n.spouse) : -1;
    if (head < 0 && !adult) head = parentHead(n);
    if (head < 0 && adult && parentHead(n) >= 0) { late.push(n); continue; }
    if (head < 0) head = n.id;
    if (!byHead.has(head)) byHead.set(head, []);
    byHead.get(head).push(n);
  }
  for (const n of late) { // grown, unmarried, parents here: with them while a bed is free
    const h = parentHead(n), fam = byHead.get(h);
    if (fam && fam.length < HOUSE_BEDS) fam.push(n); else if (byHead.has(n.id)) byHead.get(n.id).push(n); else byHead.set(n.id, [n]); // n may already head a household of their own children (unmarried parent): join it, never replace it
  }
  return [...byHead.keys()].sort((a, b) => a - b).map(h => byHead.get(h).sort((a, b) => (a.id === h ? -1 : b.id === h ? 1 : (a.id === w.npcs[h].spouse ? -1 : b.id === w.npcs[h].spouse ? 1 : a.id - b.id))));
}

/**
 * Command. v7 homes and beds: each household keeps its house (number 0..houses-1) while the house stands and nobody earlier holds it,
 * else takes the lowest free one; members take its HOUSE_BEDS beds in household order. Members beyond its beds and households left
 * without a house share: they take the free beds of the town's houses, lowest house first, in household order. Anyone without a bed sleeps outside: a fear and health
 * cost each night, and an event when it starts (cause: the storm that took the house, if any).
 */
function homes(w, t, people) {
  for (const n of people) n.selfShare = 0;
  const taken = new Uint8Array(t.houses), used = new Uint8Array(t.houses), fams = householdsOf(w, people), want = [], spill = [];
  for (const fam of fams) { const k = fam[0].home; if (k >= 0 && k < t.houses && !taken[k] && fam[0].homeTown === t.id) { taken[k] = 1; want.push(k); } else want.push(-1); }
  let free = 0;
  fams.forEach((fam, i) => {
    if (want[i] < 0) { while (free < t.houses && taken[free]) free++; if (free < t.houses) { taken[free] = 1; want[i] = free; } }
    fam.forEach((n, b) => {
      const was = n.head;
      n.home = want[i]; n.homeTown = t.id; n.bed = want[i] >= 0 && b < HOUSE_BEDS ? b : -1; n.head = fam[0].id;
      if (leftHome(w, n, was)) noteLeftHome(w, n, was); // v8: leaving home is an event of its own
      if (n.bed < 0) spill.push(n); else used[n.home]++;
    });
  });
  let k = 0;
  for (const n of spill) {
    while (k < t.houses && used[k] >= HOUSE_BEDS) k++;
    if (k >= t.houses) break;
    n.home = k; n.bed = used[k]++;
  }
  for (const fam of fams) for (const n of fam) {
    if (n.bed >= 0) { n.outside = false; continue; }
    if (n.away >= 0 || n.away === -2) continue;
    n.fear = Math.min(1, n.fear + OUTSIDE_FEAR); n.health -= OUTSIDE_HEALTH;
    if (!n.outside) { n.outside = true; log(w, "slept_outside", t.id, [n.id], t.lastStorm ?? -1, nameOf(n) + " has no bed in " + t.name + " and sleeps outside", {house: n.home}); }
  }
  return fams;
}

/**
 * Command. v7: each household with someone sleeping outside, or wanting room (no free bed in town and a couple who could have a child, canBear), works on the town's first house project their hands can do (a ready one, or
 * a log cabin they cut the logs for themselves), or starts a cabin on a free plot, or (no plot free, no builder in town and fewer than
 * BASE_PLOTS plots, as in a couple start) clears land by hand. Its grown members give SELF_BUILD_SHARE of their day
 * (effort() is lower by that share) and join the crew; the house is finished as any other.
 */
function* selfBuild(w, t, fams) {
  const builders = fams.some(f => f.some(n => n.job === J.builder));
  const full = fams.reduce((k, f) => k + f.length, 0) >= t.houses * HOUSE_BEDS; // no free bed in town
  for (const fam of fams) {
    const wantsRoom = full && fam.some(n => n.spouse >= 0 && w.npcs[n.spouse].alive && canBear(w, n, w.npcs[n.spouse]));
    if (!wantsRoom && !fam.some(n => n.outside && n.away < 0 && n.away !== -2)) continue;
    const hands = fam.filter(n => ageOf(w, n) >= ADULT_AGE && n.away < 0 && n.away !== -2);
    if (!hands.length) continue;
    let p = t.projects.find(p => (p.kind === "house" || p.what === "house") && (p.ready || p.cabin));
    if (!p && t.plotCap - plotsUsed(t) >= 1) p = addProject(t, {kind: "house", cabin: true, selfBuilt: true}, BUILD.cabin);
    if (!p && !builders && t.plotCap < BASE_PLOTS) p = t.projects.find(p => p.kind === "clearing") || addProject(t, {kind: "clearing", selfBuilt: true}, {plots: 0, cost: {}, labor: Math.ceil(RING_COST.labor / 2)}); // the first fields: no plot, no builder, less land than a town site
    if (!p) continue;
    if (hireOn() && p.ready && (yield* hireOrSelf(w, t, fams, fam, hands, p))) continue; // hire.js: this household pays someone to do the work (or has already hired them), its hands keep to their own jobs
    for (const n of hands) {
      n.selfShare = SELF_BUILD_SHARE; p.crew[n.id] = 1;
      if (!p.ready && p.cabin) { p.need.wood = Math.max(0, p.need.wood - SELF_BUILD_SHARE * JOB.woodcutter.base * Q); p.ready = Object.values(p.need).every(q => q <= 0); continue; }
      p.ready = true; // a clearing needs no materials
      p.done += hireOn() ? diyProgress(n) : SELF_BUILD_SHARE * skillF(n.skill[J.builder]); // hire.js: with it on a tool counts for a day of their work too
      if (p.done >= p.labor) { finish(w, t, p); break; }
    }
  }
}

/** Command. Collects materials for projects from the store, urgent ones first; a project with all its materials is ready for builders. */
function reserve(w, t) {
  const order = t.projects.filter(p => p.urgent).concat(t.projects.filter(p => !p.urgent));
  for (const p of order) {
    if (p.ready) continue;
    let all = true;
    for (const g in p.need) {
      if (p.need[g] > 0) p.need[g] -= takeCommon(w, t, G[g], Math.min(p.need[g], t.stock[G[g]]));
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
    if (free >= 1) { const spec = houseSpec(t, 1); addProject(t, {kind: "house", cabin: spec.cabin}, spec); }
    else if (!pending("ring").length && !pending("clearing").length) wallOrClearing(w, t);
  }
  // v5: the next food works, when the town is big enough, has room and can pay for it twice over
  const works = FOOD_WORKS[t.works];
  if (works && !pending("works").length && pop >= works.pop && free >= works.plots && townCoin(w, t) >= WORKS_COIN_MARGIN * works.coin && knowerOf(w, t, works.name)) { // v7 N2: someone here must know how
    const p = addProject(t, {kind: "works", tier: t.works}, works);
    if (ID.market.on) p.coin = 0; else { p.coin = works.coin; t.treasury -= works.coin; } // market on: the works' coin is levied at once (levyProjects), not taken from the treasury
  }
  const L = zeros(JOBS.length);
  for (const n of peopleOf(w, t.id)) L[n.job]++;
  for (let j = 0; j < JOBS.length; j++) {
    if (!JOB[JOBS[j]].out || L[j] < 2 || (t.workplaces[j] || 0) * WORKPLACE_SLOTS >= L[j] || free < 2) continue;
    if (t.projects.some(p => p.kind === "workplace" && p.job === j) || !knowerOf(w, t, "workplace")) continue;
    addProject(t, {kind: "workplace", job: j}, BUILD.workplace);
    break;
  }
  if (t.stage >= 1 && !t.venue && !pending("tavern").length && knowerOf(w, t, "tavern")) addProject(t, {kind: "tavern"}, BUILD.tavern);
  if (t.stage >= 2 && t.venue === "tavern" && !t.venueRuined && !pending("hall").length && knowerOf(w, t, "hall")) addProject(t, {kind: "hall"}, {...BUILD.hall, plots: 0});
  if (t.stage >= 1 && !t.library && free >= 3 && !pending("library").length && knowerOf(w, t, "library")) addProject(t, {kind: "library"}, BUILD.library);
  roads(w, t);
}

/**
 * Command. v7 N3: a town out of plots builds a wall ring only after a threat (a raid on its people or a zombie night in the last
 * MIND.wallYears), when someone here knows how and it has the stone to spare (store above want) or the coin for it; the person who
 * knows how (the first such) argues for it: event wall_decided, caused by the threat. Without a threat it clears land beyond its edge
 * (labor only, no wall).
 */
function wallOrClearing(w, t) {
  const threats = [t.lastRaid, t.lastZombie].filter(ev => ev >= 0 && w.day - w.events[ev].day < MIND.wallYears * DAYS_PER_YEAR);
  const threat = threats.length ? Math.max(...threats) : -1;
  const cost = {stone: RING_COST.stone * (t.rings + 1)}, labor = RING_COST.labor * (t.rings + 1);
  if (threat < 0) {
    addProject(t, {kind: "clearing"}, {plots: 0, cost: {}, labor: Math.ceil(labor / 2)});
    return;
  }
  const decider = knowerOf(w, t, "ring");
  const spare = t.stock[G.stone] - want(t, G.stone) * Q >= cost.stone * Q || townCoin(w, t) >= cost.stone * t.price[G.stone];
  if (!decider || !spare) return;
  const ev = log(w, "wall_decided", t.id, [decider.id], threat, nameOf(decider) + " convinced " + t.name + " to build wall ring " + (t.rings + 1) + " after " + (w.events[threat].kind === "raid" ? "the robbery on the road" : "the zombie night"), {rings: t.rings + 1, threat});
  addProject(t, {kind: "ring", cause: ev}, {plots: 0, cost, labor});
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
  t.treasury -= escrow; bookFlow(t, "bounties", -escrow);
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
  } else { t.treasury += bo.escrow; bookFlow(t, "bounties", bo.escrow); }
  bo.escrow = 0;
  log(w, "bounty_filled", t.id, people.map(n => n.id), bo.event, text, {bounty: bo.id, kind: bo.kind});
  t.bounties = t.bounties.filter(b => !b.filled || w.day - b.posted < DAYS_PER_YEAR);
}

/** Command. A crowded town sends a group of households to found a town on the nearest free site. */
function found(w, t, people) {
  // v7: crowded = short of beds or of land (with a birth needing a free bed, beds alone no longer run short). Founding from smaller
  // land-short towns made more small towns that died (report 24.3), so a town still needs FOUND_POP residents.
  if (people.length < FOUND_POP || (t.bedRatio > 1.05 && t.landRatio >= 1) || t.foodRatio < 0.75 || w.day - w.lastFound < FOUND_GAP_YEARS * DAYS_PER_YEAR) return;
  const site = w.sites.filter(s => s.town < 0).sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z) || a.id - b.id)[0];
  if (!site) return;
  const group = [];
  const young = people.filter(n => leads(w, n) && coupleAge(w, n) < FERTILE[1]).sort((a, b) => coupleAge(w, a) - coupleAge(w, b) || a.id - b.id); // v7: settlers are young families (v6 took the oldest couples first, and their towns died with them)
  for (const n of young) {
    if (group.length >= FOUND_GROUP) break;
    if (n.spouse < 0 || n.away >= 0 || group.includes(n)) continue;
    const h = w.npcs[n.spouse];
    if (!h.alive || h.town !== t.id || h.away >= 0 || t.performers.includes(h.id) || t.performers.includes(n.id)) continue;
    group.push(n, h, ...n.kids.map(id => w.npcs[id]).filter(k => k.alive && k.town === t.id && k.away < 0 && ageOf(w, k) < ADULT_AGE));
  }
  if (group.length < FOUND_GROUP) return;
  const o = newTown(w, site, townName(w.seed, w.towns.length, site.biome, new Set(w.towns.map(x => x.name))));
  o.houses = Math.ceil(group.length * 1.2 / HOUSE_BEDS);
  for (const n of group) { if (ID.market.on) withdraw(t, n); n.town = o.id; }
  peopleChanged(w);
  let meals = 0; for (const n of group) meals += mealsOf(ageOf(w, n));
  for (const g of FOODS) { const q = Math.min(t.stock[g], Math.ceil(meals * FOOD_COVER * 1.5 / GOOD[GOODS[g]].food / FOODS.length * Q)); t.stock[g] -= q; if (ID.market.on) lose(t, g, q); o.stock[g] += q; }
  for (const [g, u] of [["wood", 15], ["plank", 15], ["stone", 10], ["tools", 2]]) { const q = Math.min(t.stock[G[g]], u * Q); t.stock[G[g]] -= q; if (ID.market.on) lose(t, G[g], q); o.stock[G[g]] += q; }
  const gift = Math.floor(Math.min(t.treasury / 3, TREASURY_PER_HEAD * group.length));
  t.treasury -= gift; o.treasury += gift; bookFlow(t, "gifts", -gift); bookFlow(o, "gifts", gift);
  w.lastFound = w.day;
  addEdge(w, t, o, false);
  const near = w.towns.filter(x => x.alive && x !== t && x !== o).sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z) || a.id - b.id)[0];
  if (near) addEdge(w, near, o, false);
  const tm = marketOf(w, t);
  for (const n of group) if (!n.naive) seeTown(w, n, t, attractOf(t), tm); // v6: settlers know the town they came from
  const fev = log(w, "town_founded", o.id, group.map(n => n.id), -1, group.length + " people of " + t.name + " founded " + o.name, {from: t.id});
  const raised = log(w, "building_done", o.id, group.filter(n => n.alive && ageOf(w, n) >= ADULT_AGE).map(n => n.id), fev, "The settlers of " + o.name + " raised " + o.houses + " houses", {kind: "house", count: o.houses}); // v7 N1: their first houses, built by them
  for (let k = 0; k < o.houses; k++) addBuilding(w, o, "house", -1, raised);
  allocate(w, o, group, true);
  const om = marketOf(w, o);
  for (const n of peopleOf(w, t.id)) if (!n.naive) seeTown(w, n, o, attractOf(o), om); // v6: the town they left saw them go and knows where
}

/** Pure function. How a town looks to a would-be mover: price level plus food, beds and land (each capped at MOVE_PULL_CAP) minus joblessness. */
function attractOf(o) { return o.level + MOVE_WEIGHT * (Math.min(MOVE_PULL_CAP, o.foodRatio) + Math.min(MOVE_PULL_CAP, o.bedRatio) + Math.min(MOVE_PULL_CAP, o.landRatio)) - JOBLESS_WEIGHT * o.jobless; }

/** Command. Now and then a household moves to a neighbouring town that is clearly better (price level, food, beds). v6: smart households judge other towns by what they believe of them (seen or heard) and say so first. */
function* migrate(w, t, people) {
  // free land pulls settlers out of crowded towns into young ones (the restoring force between towns)
  const attract = attractOf;
  const kinHere = n => [n.mother, n.father, ...n.kids].filter(id => id >= 0 && w.npcs[id].alive && w.npcs[id].town === t.id && ageOf(w, w.npcs[id]) >= ADULT_AGE).length;
  for (const n of people) {
    if (n.away >= 0 || ageOf(w, n) < ADULT_AGE || (n.spouse >= 0 && w.npcs[n.spouse].alive && n.id > n.spouse) || t.performers.includes(n.id)) continue; // v8: a couple moves on the lower id's decision (v7: the man's)
    // v4: the household's own needs push: the most afraid, hungriest and jobless adult of it counts
    const fam = householdOf(w, n), adults = fam.filter(p => ageOf(w, p) >= ADULT_AGE);
    const pushes = {fear: Math.max(...fam.map(p => p.fear)), hunger: Math.max(...fam.map(p => p.hunger)),
      jobless: adults.some(p => p.job === J.idle && ageOf(w, p) < WORK_AGE[1]) && !adults.some(p => p.job !== J.idle) ? 1 : 0};
    let push = 0; for (const k in PUSH) push += PUSH[k] * pushes[k];
    if ((ID.fix.move ? fam.some(p => w.day - (p.movedDay ?? -1e9) < MOVE_STAY_YEARS * DAYS_PER_YEAR) : w.day - (n.movedDay ?? -1e9) < MOVE_STAY_YEARS * DAYS_PER_YEAR) || rand(w.seed, CH.move, n.id, 0, w.day) >= MOVE_P / DAYS_PER_YEAR * 6 * (1 + push)) continue;
    let best = null, bv = attract(t) + MOVE_EDGE * (1.5 - curvedBold(n, "move_town")) + KIN_TIE * kinHere(n) - PUSH_ATTRACT * push; // grown kin in town hold a household here
    const options = [{kind: "stay"}], hold = bv, seen = possessed(w, n) ? [] : null; // hold: what staying is worth to the household; seen: the towns they know, for the reason
    for (const e of edgesOf(w, t.id)) {
      const o = w.towns[otherEnd(e, t.id)];
      if (!o.alive || o.houses * HOUSE_BEDS - peopleOf(w, o.id).length < 4) continue;
      const known = n.naive ? null : n.bt[o.id];
      if (!n.naive && !known) continue; // v6: a town nobody told them about is not an option
      options.push({kind: "move", town: o.id});
      const v = n.naive ? attract(o) : known.a;
      if (seen) seen.push({town: o.id, name: o.name, value: +v.toFixed(2)});
      if (v > bv) { bv = v; best = o; }
    }
    const better = best, draw = best && curved("move_town") ? curveYes(w.seed, "move_town", n, best.id, yearOf(w)) : null; // curves: a better town is moved to only if a draw on the courage curve says so (one draw per town per year)
    if (draw && !draw.yes) best = null;
    if (seen) { // v7: the order, with the automated household's choice beside it (item 6: and its reason)
      const why = {text: best ? best.name + " looks better to the household (" + bv.toFixed(2) + " against " + hold.toFixed(2) + " for staying)" : draw && better ? better.name + " looks better (" + bv.toFixed(2) + " against " + hold.toFixed(2) + " for staying) but courage " + n.tr.bold.toFixed(2) + " gives only " + Math.round(draw.p * 100) + "% of daring to move (draw " + draw.roll.toFixed(2) + ")" : "no town they know beats staying (" + hold.toFixed(2) + ")",
        numbers: {stay: +hold.toFixed(2), best: best ? +bv.toFixed(2) : null, push: +push.toFixed(2), fear: +pushes.fear.toFixed(2), hunger: +pushes.hunger.toFixed(2), jobless: pushes.jobless, kinHere: kinHere(n), towns: seen, ...(draw && curveNumbers("move_town", draw))}};
      const act = yield* order(w, t, n, "move", best ? {kind: "move", town: best.id} : {kind: "stay"}, options, {kind: "stay"}, why);
      best = act.kind === "move" ? w.towns[act.town] : null;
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
    const bm = marketOf(w, best);
    for (const p of fam) if (!p.naive) seeTown(w, p, best, attractOf(best), bm);
  }
}
