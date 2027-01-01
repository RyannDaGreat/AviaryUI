// Frontier v9 lots (market8, job 1; main's ruling, not approved by the owner). The smallest coin is 1 copper, and most non-food goods are priced under a copper a unit (stone at 0.05 to 0.61), so such a good cannot be sold one at a time:
// it is sold in LOTS, the fewest whole units whose price reaches 1 copper. A buyer takes a lot when it is worth a copper to THEM (what their household's orders would pay for the units it wants, out of the lot), else refuses in words.
// Pure helpers shared by the sim (appraise: the player sells a lot to a villager) and the near side (a stall quote, a shopper's trip).

/** The smallest coin there is, in copper (the same as world/contracts.js SMALLEST_COIN: a lot is the units that reach it). */
export const COPPER = 1;
/** Slack for float error in `ask x units` against 1 copper (0.1 x 10 must reach 1). A float-comparison tolerance, not a price. */
const SLACK = 1e-9;

/**
 * Pure function. The fewest whole units whose price at `ask` coin a unit reaches 1 copper: the lot a sub-copper good is sold in. A good priced at a copper or more sells by the unit (lot of 1); a free good (ask 0 or less) is a lot of 1
 * (a sale is never for less than 1 copper: world/contracts.js stallCost).
 * @param {number} ask coin per unit
 * @returns {number} whole units, 1 or more
 * @example lotUnits(0.3) // 4 (4 x 0.3 = 1.2 copper; 3 x 0.3 = 0.9 is under a copper)
 * @example lotUnits(0.1) // 10
 * @example lotUnits(2.5) // 1
 * @example lotUnits(0) // 1
 */
export const lotUnits = ask => (ask > 0 ? Math.max(1, Math.ceil(COPPER / ask - SLACK)) : 1);

/**
 * Pure function. What a buyer's household would pay for `units` units of a good, out of its orders: the units it wants, the best bid first, each unit at its own bid; units beyond what it wants are worth nothing to it.
 * @param {{units: number, bid: number}[]} lines the household's orders for the good (whole units wanted, coin per unit at most)
 * @param {number} units the units on offer
 * @returns {number} coin (not rounded)
 * @example lotWorth([{units: 1, bid: 0.3}], 4) // 0.3 (one unit wanted: the other three are worth nothing to them)
 * @example lotWorth([{units: 2, bid: 0.6}, {units: 3, bid: 0.2}], 4) // 1.6 (2 x 0.6 + 2 x 0.2)
 * @example lotWorth([], 4) // 0
 */
export function lotWorth(lines, units) {
  let left = units, worth = 0;
  for (const {units: u, bid} of [...lines].sort((a, b) => b.bid - a.bid)) { const take = Math.min(left, u); worth += take * bid; left -= take; }
  return worth;
}

/**
 * Pure function. Whether a lot of `units` is worth a copper to a household with these orders.
 * @example lotTaken([{units: 1, bid: 0.3}], 4) // false (the one stone they want is worth 0.3 of a copper)
 * @example lotTaken([{units: 4, bid: 0.3}], 4) // true (1.2 copper)
 */
export const lotTaken = (lines, units) => lotWorth(lines, units) >= COPPER - SLACK;

/**
 * Pure function. A price in words a stranger understands: under a copper a unit the lot ("11 for a copper", never a per-unit fraction), else the price a unit, rounded to hundredths.
 * @param {number} ask coin per unit
 * @returns {string}
 * @example askWords(0.093) // "11 for a copper"
 * @example askWords(1.2704) // "1.27 copper each"
 * @example askWords(2) // "2 copper each"
 */
export const askWords = ask => (lotUnits(ask) > 1 ? `${lotUnits(ask)} for a copper` : `${+ask.toFixed(2)} copper each`);
