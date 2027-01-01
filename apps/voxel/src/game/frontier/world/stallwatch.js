/**
 * What a keeper has seen at a stall: the pay test of standing (main's ruling 12-30, not approved by the owner). A keeper does not value his goods at the town's price (that is an upper bound no buyer ever pays: a farmer with 7543 grain stood
 * all night); he values the NEXT HOUR at the stall = the sales he expects in it x what a sale brings him. The expected sales are a rate learned from what HE (his household: a keeper before him counts) saw in that part of the day: a Gamma
 * posterior, rate = (k0 + sales seen) / (t0 + hours stood). The parts of the day are parts of the daylight (not clock numbers). No "hours without a sale" number is anywhere: a keeper with no buyers sees his rate fall by himself.
 *
 * Glossary: memory = {part: {sales, hours, coin}} of one household at stalls (sales counted, game hours stood, coin those sales brought); part = 0 morning, 1 midday, 2 afternoon, 3 evening (quarters of the lit day, evening also after sunset);
 * prior = what a keeper with no memory believes: PRIOR_SALES sales in PRIOR_HOURS hours, each worth one unit at the town's price (invented, not approved by the owner).
 */

/** The prior of a keeper with no memory: one sale in one hour (invented, not approved by the owner). */
export const PRIOR_SALES = 1, PRIOR_HOURS = 1;
/** The parts of the lit day (morning, midday, afternoon, evening). */
export const PARTS = 4;
/** Hours in a game day: the share of the day a market leg takes times this is the hours the leg lasts (the day is 24 game hours: day/tasks.js time of day 0 to 1). */
export const HOURS_PER_DAY = 24;

/**
 * Pure function. The part of the day by the light: the lit day (sunrise 0 to sunset) cut in PARTS equal parts; the dark after sunset counts as the evening.
 * @param {number} share - the share of the day, 0 sunrise to 1 next sunrise @param {number} sunset - the share at which the sun sets (day/tasks.js SUNSET)
 * @returns {number} 0 morning .. 3 evening
 * @example partOfDay(0.05, 0.5) // 0
 * @example partOfDay(0.3, 0.5) // 2
 * @example partOfDay(0.8, 0.5) // 3 (after sunset)
 */
export const partOfDay = (share, sunset) => Math.min(PARTS - 1, Math.floor(PARTS * Math.max(0, share) / sunset));

/**
 * Pure function. The sales per hour a keeper expects in a part of the day: (prior sales + sales seen) / (prior hours + hours stood).
 * @param {{sales: number, hours: number}|undefined} seen - what the household saw in that part (undefined: nothing yet)
 * @returns {number}
 * @example expectedRate(undefined) // 1 (the prior: one sale an hour)
 * @example expectedRate({sales: 0, hours: 3}) // 0.25 (three hours and nobody came)
 * @example expectedRate({sales: 4, hours: 3}) // 1.25
 */
export const expectedRate = seen => (PRIOR_SALES + (seen?.sales ?? 0)) / (PRIOR_HOURS + (seen?.hours ?? 0));

/**
 * Pure function. The coin one sale brings: the mean of the prior (one unit at the town's price) and the sales seen.
 * @param {{sales: number, coin: number}|undefined} seen @param {number} unitPrice - the town's price of the good, coin a unit
 * @returns {number}
 * @example saleCoin(undefined, 2) // 2
 * @example saleCoin({sales: 3, coin: 12}, 2) // 3.5 ((2 + 12) / 4)
 */
export const saleCoin = (seen, unitPrice) => (unitPrice + (seen?.coin ?? 0)) / (1 + (seen?.sales ?? 0));

/**
 * Pure function. The coin a keeper expects from the stall in one hour of a part of the day, never more than the goods he holds are worth at the town's price.
 * @param {{sales: number, hours: number, coin: number}|undefined} seen @param {number} unitPrice @param {number} units - units left to sell
 * @returns {number}
 * @example hourValue(undefined, 2, 100) // 2 (one sale an hour at the price)
 * @example hourValue({sales: 0, hours: 3, coin: 0}, 2, 7543) // 0.5 (7543 grain and nobody came for three hours)
 * @example hourValue(undefined, 2, 0.5) // 1 (only a quarter unit's worth left: the goods cap it)
 */
export const hourValue = (seen, unitPrice, units) => Math.min(expectedRate(seen) * saleCoin(seen, unitPrice), units * unitPrice);

/**
 * Pure function. The memory after a stretch at a stall: hours stood and sales made are added to the part of the day. Returns a new memory.
 * @param {Object<number, {sales: number, hours: number, coin: number}>} memory @param {number} part @param {number} hours @param {number} sales @param {number} coin
 * @returns {Object<number, {sales: number, hours: number, coin: number}>}
 * @example noted({}, 1, 0.5, 1, 3) // {1: {sales: 1, hours: 0.5, coin: 3}}
 * @example noted({1: {sales: 1, hours: 0.5, coin: 3}}, 1, 1, 0, 0) // {1: {sales: 1, hours: 1.5, coin: 3}}
 */
export const noted = (memory, part, hours, sales, coin) => ({...memory, [part]: {sales: (memory[part]?.sales ?? 0) + sales, hours: (memory[part]?.hours ?? 0) + hours, coin: (memory[part]?.coin ?? 0) + coin}});
