/**
 * The registry of the workshop trades on the rig, in a file of its own so that a trade module (smith.js, imported by workrounds.js, which schedule.js reaches) can register without a cycle through shopcrew.js.
 */

/** The trades registered, by job (shops.js builds one crew for each when a WorkView is made). */
export const TRADES = new Map();

/** Command. Registers a trade (mutates the module registry); registering a job twice is a bug and throws. @param {{job: string}} trade */
export function registerTrade(trade) {
  if (TRADES.has(trade.job)) throw new Error(`registerTrade: job "${trade.job}" already has a trade`);
  TRADES.set(trade.job, trade);
}

/** Prefix of the act name a plan of a workshop trade plays under ("shop:smith"; shopcrew.js shopAt, shops.js seen). */
export const SHOP_ACT = "shop:";
