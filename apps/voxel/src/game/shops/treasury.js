/**
 * The town treasury (review289 idea 4): the hall of a settlement takes a tax on what its shops sell, spends a share of its coffers every day on repairs and
 * wages, and pays the rewards of the notice board out of what is left. So the shops feed the board, and a settlement whose folk buy little cannot pay for
 * much. Tax comes from two places: the folk of the settlement (the roster's daily use of goods, by price) and every purchase the player makes at a counter.
 *
 * Plain numbers. The state is one number per settlement (shops/civic.js keeps it); the maths here has no clock of its own: it takes the days that passed.
 */
import {valueOf, ASK_RATE} from "./value.js";

/** Share of the price of a sale at a counter that goes to the hall. */
export const TAX_RATE = 0.1;
/** Share of the coffers the town spends each day. It also bounds the treasury: income and spending meet at income / UPKEEP_RATE. */
export const UPKEEP_RATE = 0.25;

/**
 * Query. Coins a day the folk of a settlement pay in tax: the daily use of every good on the roster, at the price a shop asks, times the tax rate.
 * Reads the price table.
 *
 * @param {{folk: Object<string, number>}} roster - from shops/chain.js `buildRoster`
 * @returns {number}
 * @example dailyIncome({folk: {}}) // 0
 * @example dailyIncome({folk: {stone: 20}}) // 20 stone a day at 0.05 each, asked at 1.3, taxed at 0.1: 0.13
 */
export const dailyIncome = roster => TAX_RATE * Object.entries(roster.folk).reduce((sum, [item, perDay]) => sum + perDay * valueOf(item) * ASK_RATE, 0);

/**
 * Pure function. The treasury after some days: it gains `income` a day and loses UPKEEP_RATE of itself a day. The exact solution of that rule, so a long
 * absence needs no stepping and cannot run away.
 *
 * @param {number} coins - treasury now
 * @param {number} income - coins a day
 * @param {number} days - days that passed
 * @returns {number}
 * @example steadyTreasury(10) // 40
 * @example treasuryAfter(40, 10, 5) // 40 (already at rest)
 * @example treasuryAfter(0, 10, 1000) // 40 (a long time ends at rest)
 * @example treasuryAfter(0, 10, 1) // 10 (one day: the income less a quarter of what was there)
 */
export const treasuryAfter = (coins, income, days) => {
  const rest = steadyTreasury(income);
  return rest + (coins - rest) * (1 - UPKEEP_RATE) ** days;
};

/** Pure function. The treasury a settlement settles to. @example steadyTreasury(10) // 40 */
export const steadyTreasury = income => income / UPKEEP_RATE;

/** Pure function. Tax on a sale of some coins. @example taxOn(30) // 3 */
export const taxOn = coins => coins * TAX_RATE;
