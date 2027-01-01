// Frontier v9 market sub-switch stores (the coordinator's ruling of 2026-12-30; invented, NOT approved by owner; off by default and only does anything while ID.market.on is 1; its siblings barter and noCharity were measured and deleted, see the HOLD note in data.js):
//   stores (h): real household stores. A household that grows, catches or bakes food keeps what its members will eat until its food next comes in and sells only the surplus; its children and elders eat from that store.
// SPOILAGE THE SIM ALREADY HAS: the town's store (t.stock, the stall) loses GOOD.spoil of itself each month (grain 0.5%, fish 4%, bread 3%; a granary lowers food's: t.spoilMult). A household's own store (n.hold) lost
// nothing before (goods.js: "nothing spoils in a store yet"). With stores on a household's food store loses the same plain rates (no granary: it is a common work of the town), so no new rate is invented.
// One sim "day" is a month (DAYS_PER_YEAR 12), a season is 3 of them. The farm has no single harvest: its output in the month is FARM_SEASON[season] (spring 1.0, summer 1.3, autumn 1.2, winter 0.5).
import {ID, G, GOODS, GOOD, FOODS, J, Q, FARM_SEASON} from "./data.js";
import {foodGap} from "./goods.js";
import {bookMeals} from "./market.js";
import {takeGoods} from "./hold.js";
import {seasonOf} from "./sim.js";
import * as led from "./ledger.js";
import {eatenNear} from "./packs.js";

/** Pure function. Whether the stores sub-switch is on (it needs the market on). @example storesOn() // false (default) */
export const storesOn = () => ID.market.on === 1 && ID.market.stores === 1;

/**
 * Pure function. Months until a food of good g has lost ID.market.shelfLoss of a store at the town store's plain rate (infinity for a good that does not spoil).
 * @example shelfMonths(G.fish) // 16.98 (a store of fish is half gone after 17 months at 4% a month)
 * @example shelfMonths(G.wood) // Infinity
 */
export function shelfMonths(g) {
  const s = GOOD[GOODS[g]].spoil;
  return s > 0 ? Math.log(1 - ID.market.shelfLoss) / Math.log(1 - s) : Infinity;
}

/**
 * Pure function. How many months the farm's food has to cover from the month of `day`: this month's meals plus every following month whose farm output is under the average (FARM_SEASON below 1)
 * until a month of full output comes. Throws when no month has full output (the loop would never end).
 * @example leanMonths(4) // 1 (summer: the next month is summer or autumn, food comes in)
 * @example leanMonths(8) // 4 (the last month of autumn: three winter months at half output follow)
 * @example leanMonths(10) // 2 (the second winter month: one more winter month, then spring)
 */
export function leanMonths(day) {
  if (!FARM_SEASON.some(f => f >= 1)) throw new Error("frontier v9 stores: no season has full farm output, a farm household's cover has no end");
  let months = 1;
  while (FARM_SEASON[seasonOf(day + months)] < 1) months++;
  return months;
}

/**
 * Pure function. Months until the food of a person working job j next comes into their household, or null if the job makes no food: a farmer's by the farm's lean months, a fisher's and a baker's
 * every month (they catch and bake each month), never more than the months that food keeps (shelfMonths).
 * @example foodMonths(J.farmer, 8) // 4
 * @example foodMonths(J.fisher, 8) // 1
 * @example foodMonths(J.smith, 8) // null
 */
export function foodMonths(j, day) {
  const g = {[J.farmer]: G.grain, [J.fisher]: G.fish, [J.baker]: G.bread}[j];
  return g === undefined ? null : Math.min(j === J.farmer ? leanMonths(day) : 1, shelfMonths(g));
}

/**
 * Pure function. A household's food cover from the month of `day`: the longest foodMonths of any member's main or side job (the household keeps until its slowest source of food brings more), or
 * ID.market.idleMonths when no member makes food. grows says whether a member makes food (the household then does not buy food ahead at the stall).
 * @example coverOf([{job: J.farmer, side: null}, {job: J.idle, side: null}], 8) // {months: 4, grows: true}
 * @example coverOf([{job: J.smith, side: null}], 8) // {months: 1, grows: false} (idleMonths)
 */
export function coverOf(members, day) {
  let months = null;
  for (const n of members) for (const j of [n.job, n.side ? n.side.job : -1]) { const m = foodMonths(j, day); if (m !== null && (months === null || m > months)) months = m; }
  return months === null ? {months: ID.market.idleMonths, grows: false} : {months, grows: true};
}

/**
 * Command. Sets the food cover of every pool (goods.js buildPools) for today: pool.cover (months of meals) and pool.grows. Mutates the pools only.
 * @example const p = {members: [{job: J.farmer, side: null}]}; setCovers([p], 8); [p.cover, p.grows] // [4, true]
 */
export function setCovers(pools, day) { for (const p of pools) { const c = coverOf(p.members, day); p.cover = c.months + (c.grows ? ID.market.reserveMonths : 0); p.grows = c.grows; } }

/**
 * Command. The food in the stores of people `people` spoils at the town store's plain rate: each person loses floor(hold x rate) centi-units of each food (ledger "spoiled"). Returns the centi-units lost.
 * @example const n = {hold: [1000, 0, 0]}; spoilStores({ledger: {spoiled: [0, 0, 0]}}, {}, [n]) // 5 (0.5% of 10 grain)
 */
export function spoilStores(w, t, people) {
  let lost = 0;
  for (const n of people) for (const g of FOODS) {
    if (ID.v9.nearSpoil && eatenNear(w, n)) continue; // nearSpoil (kernel10, main ruling, not approved by the owner): a near_eat household's food is the crate, and a real crate does not rot yet
    const q = Math.floor(n.hold[g] * GOOD[GOODS[g]].spoil);
    takeGoods(w, t, n, g, q, "spoil"); w.ledger.spoiled[g] += q; lost += q; led.storeOut(w, "spoiled", g, q, n); bookMeals(t, "spoiledHome", g, q);
  }
  return lost;
}
