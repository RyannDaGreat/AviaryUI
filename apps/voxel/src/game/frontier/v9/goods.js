// Frontier v9 household goods (stressor 0 of the owner-approved programme, 2026-12-29). World fact only: a household owns goods. Its people hold food (grain, fish,
// bread), wood, tools and coin of their own; a household's store is what its members hold together. The responses (theft, locks, shops, stockpiling by bakers,
// ordering materials) are not here: villagers and the planner must find them. Ownership is general: a holder is anything with a `hold` list (centi-units per good,
// like a town's stock); only people are wired now, so a shop or a caravan can be given one later. Coin is the person's coin as before (a household's coin is the sum).
// Nothing spoils in a store yet. Switch: ID.goods.on (OFF worlds have no `hold` field, so their digest is the old one). Every number is in ID.goods (invented).
import {ID, G, GOODS, GOOD, FOODS, JOBS, MIND, Q} from "./data.js";
const H = ID.goods;

/**
 * Command. Gives a new person an empty store when the switch is on (OFF: nothing is added, so saved worlds are unchanged).
 * @example const n = {}; startHold(n); n.hold // [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] (switch on)
 */
export function startHold(n) { if (H.on) n.hold = new Array(GOODS.length).fill(0); }

/** Pure function. Whether a trade keeps its household's share of what it makes (with the market on every trade does: what the household does not need goes on the stall). @example keeps(0) // true (farmer) */
export function keeps(job) { return H.on === 1 && (ID.market.on === 1 || H.kept.includes(JOBS[job])); }

/** Pure function. Centi-units of good g held by `members` together. @example heldOf([{hold: [0, 150]}, {hold: [0, 50]}], 1) // 200 */
export function heldOf(members, g) { let q = 0; for (const m of members) q += m.hold[g]; return q; }

/** Pure function. Meals of food held by `members` together. @example heldMeals([{hold: [200, 100, 0, 0, 0, 0, 0, 0, 0, 0]}]) // 3.2 (2 grain + 1 fish at 1.2 meals) */
export function heldMeals(members) { let m = 0; for (const g of FOODS) m += heldOf(members, g) / Q * GOOD[GOODS[g]].food; return m; }

/**
 * Pure function. The households of a town as pools: {members, adults, meals (a month's meals for all of them)}; `of` maps a person id to their pool, `all` lists them.
 * fams: arrays of people (householdsOf in sim.js); mealsOf(n) and isAdult(n) are the sim's.
 * @example buildPools([[{id: 1}, {id: 2}]], () => 1, () => true).of.get(2).meals // 2
 */
export function buildPools(fams, mealsOf, isAdult) {
  const of = new Map(), all = fams.map(members => ({members, adults: members.filter(isAdult), pledged: 0, meals: members.reduce((s, n) => s + mealsOf(n), 0)}));
  for (const p of all) for (const n of p.members) of.set(n.id, p);
  return {of, all};
}

/**
 * Pure function. Meals of food a household lacks to its food cover: pool.cover months of its meals (set by stores.js when the stores switch is on), else ID.goods.coverDays; 0 when it holds more.
 * @example foodGap({members: [{hold: [0, 0, 0]}], meals: 2}) // 1 (cover 0.5 month of 2 meals)
 * @example foodGap({members: [{hold: [0, 0, 0]}], meals: 2, cover: 3}) // 6
 */
export function foodGap(pool) { return Math.max(0, (pool.cover ?? H.coverDays) * pool.meals - heldMeals(pool.members)); }

/**
 * Pure function. Centi-units of the q just made (good g) the household keeps: up to what lacks to its cover (ID.goods.coverDays months of meals for food; woodUse per
 * person for wood), the rest is sold to the town as before.
 * @example keepOf({members: [{hold: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}], meals: 1}, 0, 500) // 200 (cover 2 months of 1 meal: 2 grain)
 */
export function keepOf(pool, g, q) {
  const food = GOOD[GOODS[g]].food;
  if (food) return Math.min(q, Math.max(0, Math.ceil(foodGap(pool) / food * Q)));
  if (g === G.wood) return Math.min(q, Math.max(0, Math.ceil(H.coverDays * H.woodUse * pool.members.length * Q) - heldOf(pool.members, g)));
  return 0;
}

/** Command. Person n puts q centi-units of good g into their own store (the caller took it from somewhere; the ledger is unchanged). */
export function keep(n, g, q) { n.hold[g] += q; }

/**
 * Command. Takes up to q centi-units of good g out of the members' stores, first member first; returns what it got. The caller books it.
 * @example const a = {hold: [100]}; drawHeld([a], 0, 150) // 100 (and a.hold[0] is 0)
 */
export function drawHeld(members, g, q) {
  let need = Math.ceil(q);
  for (const m of members) { const got = Math.min(m.hold[g], need); m.hold[g] -= got; need -= got; }
  return Math.ceil(q) - need;
}

/** Command. The household eats good g from its store: like take() in sim.js (ledger "used", the town's use today) but from the members' stores; returns centi-units eaten. */
export function eatHeld(w, t, members, g, q) {
  const got = drawHeld(members, g, q);
  w.ledger.used[g] += got; t.usedToday[g] += got;
  return got;
}

/** Command. A person who has a tool in their store but none in hand takes it up (an inherited tool); true if they did. */
export function takeUpTool(n) {
  if (n.tool > 0 || n.hold[G.tools] < Q) return false;
  n.tool = MIND.toolLife;
  return true;
}

/** Command. A tool in use has lost a day of its life; when its days are gone the tool is used up (ledger) and the next one in their store is taken up. */
export function wearTool(w, n) {
  if (--n.tool > 0) return;
  const q = Math.min(Q, n.hold[G.tools]);
  n.hold[G.tools] -= q; w.ledger.used[G.tools] += q;
  takeUpTool(n);
}

/**
 * Command. A death: the dead person's store is split among the heirs (people) the way the coin is (centi-units, equal shares, the rounding remainder to the first),
 * else it goes to the town's stock (the goods are not lost).
 * @example const d = {hold: [5]}, a = {hold: [0]}, b = {hold: [0]}; bequeath(d, [a, b], {stock: [0]}); [a.hold[0], b.hold[0]] // [3, 2]
 */
export function bequeath(n, heirs, t) {
  for (let g = 0; g < GOODS.length; g++) {
    if (heirs.length) { const share = Math.floor(n.hold[g] / heirs.length); heirs.forEach((p, i) => { p.hold[g] += share + (i === 0 ? n.hold[g] - share * heirs.length : 0); }); }
    else t.stock[g] += n.hold[g];
    n.hold[g] = 0;
  }
}

/**
 * Pure function. A household as the snapshot and the sheet show it: members (ids), store by good in units, coin, days (months) of food, wood, and the larder in words.
 * @example householdView([{id: 4, coin: 9, hold: [300, 0, 0, 200, 0, 0, 0, 0, 0, 0]}], 1).larder // "your household holds 3 days of food, 2 wood"
 */
export function householdView(members, mealsPerDay) {
  const food = heldMeals(members) / Math.max(1e-6, mealsPerDay), wood = heldOf(members, G.wood) / Q;
  return {members: members.map(n => n.id), store: Object.fromEntries(GOODS.map((g, i) => [g, heldOf(members, i) / Q]).filter(x => x[1] > 0)), coin: members.reduce((s, n) => s + n.coin, 0),
    foodDays: +food.toFixed(1), wood: +wood.toFixed(2), larder: "your household holds " + +food.toFixed(1) + " days of food, " + +wood.toFixed(1) + " wood"};
}
