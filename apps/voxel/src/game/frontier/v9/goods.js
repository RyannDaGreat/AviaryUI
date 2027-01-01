// Frontier v9 household goods (stressor 0 of the owner-approved programme, 2026-12-29). World fact only: a household owns goods. Its people hold food (grain, fish,
// bread), wood, tools and coin of their own; a household's store is what its members hold together. The responses (theft, locks, shops, stockpiling by bakers,
// ordering materials) are not here: villagers and the planner must find them. Ownership is general: a holder is anything with a `hold` list (centi-units per good,
// like a town's stock); only people are wired now, so a shop or a caravan can be given one later. Coin is the person's coin as before (a household's coin is the sum).
// Nothing spoils in a store yet. Switch: ID.goods.on (OFF worlds have no `hold` field, so their digest is the old one). Every number is in ID.goods (invented).
import {ID, G, GOODS, GOOD, FOODS, mealsPerUnit, JOBS, MIND, Q, toolLifeOf, toolWearOf} from "./data.js";
import * as led from "./ledger.js";
import {heldGone, heldWear} from "./custody.js";
import {eatenNear} from "./packs.js";
import {initHold, giveGoods, takeGoods} from "./hold.js"; // the door for n.hold
const H = ID.goods;

/**
 * Command. Gives a new person an empty store when the switch is on (OFF: nothing is added, so saved worlds are unchanged).
 * @example const n = {}; startHold(n); n.hold // [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] (switch on)
 */
export function startHold(n) { if (H.on) initHold(n, GOODS.length); }

/** Pure function. Whether a trade keeps its household's share of what it makes (with the market on every trade does: what the household does not need goes on the stall). @example keeps(0) // true (farmer) */
export function keeps(job) { return H.on === 1 && (ID.market.on === 1 || H.kept.includes(JOBS[job])); }

/**
 * Pure function. Centi-units of good g held by `members` together, plus what they carry in their packs (packs.js: w.packs, person id -> {good index: centi-units}; optional).
 * @example heldOf([{hold: [0, 150]}, {hold: [0, 50]}], 1) // 200
 * @example heldOf([{id: 4, hold: [0, 150]}], 1, {4: {1: 300}}) // 450 (the 3 units bought at a stall and not yet in the crate count)
 */
export function heldOf(members, g, packs) { let q = 0; for (const m of members) q += m.hold[g] + (packs?.[m.id]?.[g] ?? 0); return q; }

/**
 * Query (reads the homeBake switch). Meals of food held by `members` together. With homeBake on, wheat counts at its baked value (a household that holds wheat can bake it itself: bakeHome in sim.js), otherwise only what can be eaten counts.
 * @example heldMeals([{hold: [200, 100, 0, 0, 0, 0, 0, 0, 0, 0]}]) // 3.2 (2 grain + 1 fish at 1.2 meals; the old table)
 */
export function heldMeals(members, packs) { let m = 0; for (const g of FOODS) m += heldOf(members, g, packs) / Q * mealsHeldPer(members, g); return m; }

/**
 * Query (reads the homeBake and wheatKiln switches). Meals of one unit of good g held by `members`: as heldMeals counts it. With wheatKiln, wheat is 0 meals unless the household bakes at home (person.kiln, set by kilnown.js flagKilns: it owns a kiln and the value test says bake): wheat is then goods, no meal.
 * @example mealsHeldPer([{kiln: false}], G.grain) // with homeBake and wheatKiln on: 0 (no kiln, wheat is no meal); with {kiln: true}: a third of a loaf's meals
 */
export function mealsHeldPer(members, g) {
  if (!ID.v9.homeBake) return GOOD[GOODS[g]].food;
  return ID.v9.wheatKiln && g === G.grain && !members.some(m => m.kiln) ? 0 : mealsPerUnit(g);
}

/**
 * Pure function. Wheat and bread for the meals a household lacks today: loaves to bake (centi-units) from the wheat it holds, 3 wheat a loaf, never more than the meals lack.
 * @param {number} lack meals the household still needs today @param {number} wheat centi-units of wheat held @param {number} breadMeals meals per loaf @param {number} wheatPerLoaf wheat a loaf takes
 * @example loavesToBake(2, 900, 1, 3) // 200 (two loaves, 6 wheat of the 9 held)
 * @example loavesToBake(5, 300, 1, 3) // 100 (the 3 wheat held make one loaf)
 */
export function loavesToBake(lack, wheat, breadMeals, wheatPerLoaf) { return Math.max(0, Math.min(Math.ceil(lack / breadMeals * Q), Math.floor(wheat / wheatPerLoaf))); }

/**
 * Pure function. The households of a town as pools: {members, adults, meals (a month's meals for all of them)}; `of` maps a person id to their pool, `all` lists them.
 * fams: arrays of people (householdsOf in sim.js); mealsOf(n) and isAdult(n) are the sim's.
 * packsOf: () => w.packs read when asked (w.packs is made on first use, so a pool cannot keep the object itself): pool.packs is what the members carry.
 * @example buildPools([[{id: 1}, {id: 2}]], () => 1, () => true).of.get(2).meals // 2
 */
export function buildPools(fams, mealsOf, isAdult, packsOf = () => undefined) {
  const of = new Map(), all = fams.map(members => ({members, adults: members.filter(isAdult), pledged: 0, get packs() { return packsOf(); }, meals: members.reduce((s, n) => s + mealsOf(n), 0)}));
  for (const p of all) for (const n of p.members) of.set(n.id, p);
  return {of, all};
}

/**
 * Pure function. Meals of food a household lacks to its food cover: pool.cover months of its meals (set by stores.js when the stores switch is on), else ID.goods.coverDays; 0 when it holds more.
 * @example foodGap({members: [{hold: [0, 0, 0]}], meals: 2}) // 1 (cover 0.5 month of 2 meals)
 * @example foodGap({members: [{hold: [0, 0, 0]}], meals: 2, cover: 3}) // 6
 */
export function foodGap(pool) { return Math.max(0, (pool.cover ?? H.coverDays) * pool.meals - heldMeals(pool.members, pool.packs)); }

/**
 * Pure function. Centi-units of the q just made (good g) the household keeps: up to what lacks to its cover (ID.goods.coverDays months of meals for food; woodUse per
 * person for wood), the rest is sold to the town as before.
 * @example keepOf({members: [{hold: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}], meals: 1}, 0, 500) // 200 (cover 2 months of 1 meal: 2 grain)
 */
export function keepOf(pool, g, q) {
  const food = mealsHeldPer(pool.members, g); // homeBake: a farmer keeps the wheat a household will bake (wheatKiln: only a household that bakes at home)
  if (food) return Math.min(q, Math.max(0, Math.ceil(foodGap(pool) / food * Q)));
  if (g === G.wood) return Math.min(q, Math.max(0, Math.ceil(H.coverDays * H.woodUse * pool.members.length * Q) - heldOf(pool.members, g)));
  return 0;
}

/**
 * Query (reads w.nearEaters). The members whose stores the sim may draw from: with switch nearCrate a near_eat person's store is a real crate and is left out (use it wherever heldOf and drawHeld are used together, so what is counted is what can be drawn).
 * @example openMembers({nearEaters: {2: 1}}, [{id: 1}, {id: 2}]) // [{id: 1}] with nearCrate and nearEat on; both members with nearCrate off
 */
export function openMembers(w, members) { return ID.v9.nearCrate ? members.filter(m => !eatenNear(w, m)) : members; }

/** Command. Person n puts q centi-units of good g into their own store (the caller took it from somewhere; the ledger is unchanged). */
export function keep(n, g, q) { giveGoods(undefined, undefined, n, g, q, "make"); }

/**
 * Command. Takes up to q centi-units of good g out of the members' stores, first member first; returns what it got. The caller books it.
 * Switch nearCrate: a near_eat person's store is a real crate, so it is skipped (only the pack desk moves it).
 * @example const a = {hold: [100]}; drawHeld([a], 0, 150) // 100 (and a.hold[0] is 0)
 */
export function drawHeld(members, g, q, w, sink) {
  let need = Math.ceil(q);
  for (const m of members) {
    if (ID.v9.nearCrate && w && eatenNear(w, m)) continue; const got = Math.min(m.hold[g], need); takeGoods(w, undefined, m, g, got, "eat"); need -= got; led.storeOut(w, sink, g, got, m); } // ledger.js: w and sink (a registered sink name) say where the goods went; without them nothing is booked
  return Math.ceil(q) - need;
}

/** Command. The household eats good g from its store: like take() in sim.js (ledger "used", the town's use today) but from the members' stores; returns centi-units eaten. */
export function eatHeld(w, t, members, g, q) {
  const got = drawHeld(members, g, q, w, "eaten");
  w.ledger.used[g] += got; t.usedToday[g] += got;
  return got;
}

/** Command. A person who has a tool in their store but none in hand takes it up (an inherited tool); true if they did. */
export function takeUpTool(n) {
  if (n.tool > 0 || n.hold[G.tools] < Q) return false;
  n.tool = toolLifeOf(n);
  return true;
}

/** Command. A tool in use has lost a day of its life; when its days are gone the tool is used up (ledger) and the next one in their store is taken up. */
export function wearTool(w, n) {
  if (w.held?.length) heldWear(w, n); // custody.js: a day of wear on a tool held for another
  n.tool -= toolWearOf(n);
  if (n.tool > 0) return;
  const q = Math.min(Q, n.hold[G.tools]);
  if (w.held?.length) heldGone(w, n, G.tools, q); // custody.js: a tool worn out that was held for another: the claim becomes an IOU
  takeGoods(w, undefined, n, G.tools, q, "tool"); w.ledger.used[G.tools] += q; led.storeOut(w, "worn", G.tools, q, n);
  takeUpTool(n);
}

/**
 * Command. A death: the dead person's store is split among the heirs (people) the way the coin is (centi-units, equal shares, the rounding remainder to the first),
 * else it goes to the town's stock (the goods are not lost).
 * @example const d = {hold: [5]}, a = {hold: [0]}, b = {hold: [0]}; bequeath(d, [a, b], {stock: [0]}); [a.hold[0], b.hold[0]] // [3, 2]
 */
export function bequeath(n, heirs, t, w) {
  for (let g = 0; g < GOODS.length; g++) {
    if (heirs.length) { const share = Math.floor(n.hold[g] / heirs.length); heirs.forEach((p, i) => { const q = share + (i === 0 ? n.hold[g] - share * heirs.length : 0); giveGoods(w, t, p, g, q, "bequest"); led.handOver(w, "bequest", g, q, n, p); }); }
    else { t.stock[g] += n.hold[g]; led.toGround(w, "bequest", g, n.hold[g], n, t); }
    takeGoods(w, t, n, g, n.hold[g], "bequest"); // leaves 0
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
