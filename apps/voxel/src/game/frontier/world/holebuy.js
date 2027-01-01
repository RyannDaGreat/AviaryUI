/**
 * The ruling on the purchase of the block for a hole (switch mendUpkeep, far; default off): a person of the household buys the block FIRST only when a seller lists it at or below what it is worth to him, else he makes it by hand.
 * Glossary: v = what buying the block saves him, in coin = (hours to make it by hand - hours of the walk and the deal of the trip) x his pay a work hour; bid = the most he pays a unit = min(v, his coin - the food reserve of his household);
 * food reserve = the coin that buys the household's meals for FOOD_RESERVE_DAYS days at the cheapest meal on a stall; H = the tag every hole line carries, with v and its parts in words.
 * Every number here is invented, not approved by the owner.
 */

/** Meals a person eats a day, for the food reserve. Not approved by the owner. */
export const MEALS_A_DAY = 3;
/** Days of meals the household's coin must still cover after a purchase. Not approved by the owner. */
export const FOOD_RESERVE_DAYS = 1;
/** Seconds of the deal at a stall (asking, paying, taking the goods). Not approved by the owner. */
export const DEAL_SECONDS = 10;

/**
 * Pure function. Game seconds to hours.
 * @param {number} seconds @param {number} daySeconds game seconds in a sim day (720) @param {number} [hoursInDay] 24
 * @returns {number}
 * @example hoursOf(30, 720) // 1 (a sim hour is 30 game seconds)
 * @example hoursOf(8, 720) // 0.2667
 */
export const hoursOf = (seconds, daySeconds, hoursInDay = 24) => seconds / (daySeconds / hoursInDay);

/**
 * Pure function. v: what buying saves him, in coin. Zero or less means he makes the block by hand.
 * @param {number} handHours hours to make the block by hand @param {number} tripHours hours of the walk and the deal @param {number} hourPay his realized pay a work hour (coin)
 * @returns {number}
 * @example holeValue(0.5, 0.1, 2) // 0.8 (0.4 hours saved at 2 coin an hour)
 * @example holeValue(0.1, 0.3, 2) // -0.4 (the trip costs more hours than the hand work: by hand)
 * @example holeValue(0.5, 0.1, 0) // 0 (no pay known: nothing is saved)
 */
export const holeValue = (handHours, tripHours, hourPay) => (handHours - tripHours) * Math.max(0, hourPay);

/**
 * Pure function. The most he pays for the whole purchase: v, and no more than the coin he has above the food reserve of his household. Never below 0.
 * @param {number} v @param {number} coin @param {number} reserve
 * @returns {number}
 * @example holeBid(0.8, 5, 1) // 0.8
 * @example holeBid(3, 2, 1.5) // 0.5 (the reserve caps it)
 * @example holeBid(3, 1, 1.5) // 0 (he spends nothing into the food reserve)
 */
export const holeBid = (v, coin, reserve) => Math.max(0, Math.min(v, coin - reserve));

/**
 * Pure function. The coin that buys a household's meals for the reserve days at the cheapest meal.
 * @param {number} members people in the household @param {number} mealPrice coin of the cheapest meal on a stall (0 when none is sold)
 * @returns {number}
 * @example foodReserve(4, 0.5) // 6 (4 people x 3 meals x 0.5 coin, one day)
 * @example foodReserve(2, 0) // 0
 */
export const foodReserve = (members, mealPrice) => members * MEALS_A_DAY * FOOD_RESERVE_DAYS * mealPrice;

/**
 * Pure function. Which offer he buys at: the cheapest whose ask is at or below its own bid (the bid depends on the trip to that seller), or null when none is.
 * @param {{ask: number, bid: number, id?: number}[]} offers per unit
 * @returns {object|null}
 * @example buyOffer([{ask: 3, bid: 2}, {ask: 1, bid: 2}, {ask: 2.5, bid: 4}]) // {ask: 1, bid: 2}
 * @example buyOffer([{ask: 3, bid: 2}]) // null
 * @example buyOffer([{ask: 1, bid: 0}]) // null (a bid of 0 buys nothing)
 */
export const buyOffer = offers => offers.filter(o => o.bid > 0 && o.ask <= o.bid).sort((a, b) => a.ask - b.ask)[0] ?? null;

/**
 * Pure function. The H tag of a hole line in words: what he wants and what he would pay, with v and its parts.
 * @param {{key: string, handHours: number|null, tripHours: number|null, hourPay: number, v: number|null, coin: number, reserve: number, bid: number, ask: number|null, buy: boolean}} l
 * @returns {string}
 * @example holeWords({key: "stone", handHours: 0.5, tripHours: 0.1, hourPay: 2, v: 0.8, coin: 5, reserve: 1, bid: 0.8, ask: 0.6, buy: true})
 * // "H wants stone, would pay up to 0.8: v 0.8 = (0.5 h by hand - 0.1 h trip) x 2 coin/h, coin 5 - food reserve 1; seller asks 0.6: buys first"
 * @example holeWords({key: "stone", handHours: 0.1, tripHours: 0.3, hourPay: 2, v: -0.4, coin: 5, reserve: 1, bid: 0, ask: 0.6, buy: false})
 * // "H wants stone, would pay up to 0: v -0.4 = (0.1 h by hand - 0.3 h trip) x 2 coin/h, coin 5 - food reserve 1; seller asks 0.6: makes it by hand"
 */
export function holeWords(l) {
  const r = x => +x.toFixed(2), why = l.v === null ? "no way to make it by hand, v unknown" : `v ${r(l.v)} = (${r(l.handHours)} h by hand - ${r(l.tripHours)} h trip) x ${r(l.hourPay)} coin/h`;
  return `H wants ${l.key}, would pay up to ${r(l.bid)}: ${why}, coin ${r(l.coin)} - food reserve ${r(l.reserve)}; ${l.ask === null ? "no seller lists it" : `seller asks ${r(l.ask)}`}: ${l.buy ? "buys first" : l.handHours === null ? "cannot buy" : "makes it by hand"}`;
}
