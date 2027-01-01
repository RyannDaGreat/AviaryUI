// Frontier v9 held-goods listing (econ9; switch ID.v9.listHeld, needs market=1; main ruling, not approved by the owner). A listing on the town's stall comes from what a household HOLDS in its stores,
// whoever made it: every day each household lists, for every good, what it holds beyond its own need of the coming year. Before, only deposit() (a far worker's day of making) listed goods, so a
// near worker's logs (pack -> store) were never for sale. The ask is the usual one (listFor: ID.v9.askStart, then the market's own moves).
import {ID, G, GOOD, GOODS, JOB, JOBS, Q, DAYS_PER_YEAR, upkeepOf, ADULT_AGE, mealsPerUnit} from "./data.js";
import {ageOf} from "./world.js";
import {listFor} from "./market.js";
import {heldOf, mealsHeldPer} from "./goods.js";
import {takeGoods} from "./hold.js";
import * as led from "./ledger.js";

/**
 * Pure function. Centi-units of good g a household needs over the coming year: food, its meals a year; wood, ID.goods.woodUse per person a day; the trade inputs and tools its members' jobs use
 * up (inputs per unit made x the day's making x days, one tool per tool-using adult); the household upkeep (HOUSEHOLD_UPKEEP) per adult. Anything else: 0.
 * @param {{members: object[], meals: number}} pool - a household (goods.js buildPools)
 * @param {number} g - good index
 * @param {(n: object) => number} ageOfFn - age of a person in years
 * @example reserveOf({members: [{job: 0, hold: []}], meals: 1}, G.grain, () => 30) // 1200 (12 meals a year, 1 meal a grain unit: 12 units)
 */
export function reserveOf(pool, g, ageOfFn) {
  const name = GOODS[g], food = mealsHeldPer(pool.members, g), adults = pool.members.filter(n => ageOfFn(n) >= ADULT_AGE);
  let units = food ? pool.meals * DAYS_PER_YEAR / food : 0;
  if (g === G.wood) units += ID.goods.woodUse * pool.members.length * DAYS_PER_YEAR;
  units += upkeepOf(name) * adults.length * DAYS_PER_YEAR;
  for (const n of adults) {
    const row = JOB[JOBS[n.job]];
    if (!row) continue;
    if (row.inputs?.[name]) units += row.inputs[name] * row.base * DAYS_PER_YEAR;
    if (g === G.tools && row.tools) units += 1;
  }
  return Math.ceil(units * Q);
}

/**
 * Command. Lists the surplus of every household of town t: per good, what the household's members hold above reserveOf goes from their stores to their listing on the town's stall
 * (the town's stock rises by it, like a deposit; the ledger books store -> listing). Mutates the members' holds, t.stock, t.claims. Returns the centi-units listed in all.
 * @param {object} w @param {object} t - the town @param {{all: object[]}} pools - the day's household pools (sim.js poolsOf)
 */
export function listHeld(w, t, pools) {
  let total = 0;
  for (const pool of pools.all) {
    for (let g = 0; g < GOODS.length; g++) {
      let extra = heldOf(pool.members, g) - reserveOf(pool, g, n => ageOf(w, n));
      for (const n of pool.members) {
        if (extra <= 0) break;
        const q = Math.min(n.hold[g], extra);
        if (q <= 0) continue;
        takeGoods(w, t, n, g, q, "list"); t.stock[g] += q; extra -= q; total += q;
        listFor(t, n, g, q); led.toListing(w, "list_held", g, q, t, n);
      }
    }
  }
  return total;
}
