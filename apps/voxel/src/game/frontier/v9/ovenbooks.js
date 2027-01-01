// oven_books (bread2, switch ovenRent, NOT approved by the owner): a read-only query for the near oven-rent toll. It gives the town's prices of wood and wheat and the baker's pay an hour from the sim's BOOKS, each with its basis,
// so the near side can work the toll out at run time (homekiln.js ovenToll) and never from a coded number.
import {ID, G, J, Q} from "./data.js";
import {realPrice} from "./realpay.js";
import {dayValue, mealFloor} from "./hire.js";

const REAL_WINDOW_DAYS = 5; // the jobPay moving average's length (sim.js REAL_WINDOW = round(1 / EMA), EMA 0.2): the realPay window, used only when realPay is on

/**
 * Pure function. What one unit of good g has really fetched in town t: with realPay on, the window's average (realpay.js); with it off, the average over every trade so far (the market books t.mk.value coin over t.mk.units centi-units).
 * Null when nothing of it has ever been sold (no realized price: the caller says so and uses the listed one).
 * @param {object} t town @param {number} g good index @returns {{price: number, basis: string}|null}
 * @example realized({mk: {units: [200], value: [6]}, price: [9]}, 0) // {price: 3, basis: "realized: 6 coin for 2 units sold so far"}
 * @example realized({mk: {units: [0], value: [0]}, price: [9]}, 0) // null
 */
export function realized(t, g) {
  if (ID.v9.realPay) { const p = realPrice(t, g, REAL_WINDOW_DAYS); return p > 0 ? {price: p, basis: "realized (realPay window)"} : null; }
  const units = t.mk.units[g] / Q;
  return units > 0 ? {price: t.mk.value[g] / units, basis: `realized: ${+t.mk.value[g].toFixed(2)} coin for ${+units.toFixed(2)} units sold so far`} : null;
}

/**
 * Pure function. What an hour of the baker's time is worth: his dayValue (hire.js: his pay belief for his job, never below a day's meals, never negative) over the hours of a work day. Not approved by the owner: the baker's time priced at dayValue (theory T37-13).
 * @param {{job: number, bp: number[]}} n the baker @param {{price: number[]}} t his town @param {number} hoursPerDay
 * @returns {{payHour: number, dayValue: number, payBasis: string}}
 * @example ovenHour({job: J.baker, bp: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}, {price: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2]}, 8).payHour >= 0 // true (a baker whose pay belief is below a day's meals is worth the meals)
 */
export function ovenHour(n, t, hoursPerDay) {
  const belief = n.job === J.idle ? 0 : n.bp[n.job], floor = mealFloor(t), value = dayValue(n, t);
  return {payHour: value / hoursPerDay, dayValue: value, payBasis: `dayValue of the baker ${+value.toFixed(2)} coin a day = the larger of his pay belief ${+belief.toFixed(2)} and a day's meals ${+floor.toFixed(2)}, over ${hoursPerDay} h`};
}

/**
 * Query. The books of the town of a baker for the oven toll: realized and listed price of wood, wheat (grain) and bread, and the baker's hour at his dayValue with its basis (ovenHour). cmd.baker is the person whose oven it is (his time is what the toll pays for).
 * @param {object} w the sim world @param {{baker: number}} cmd
 * @returns {{town: number, wood: object, grain: object, bread: object, payHour: number, dayValue: number, payBasis: string}} wood, grain and bread: {listed, real: {price, basis}|null}
 * @example ovenBooks(w, {kind: "oven_books", baker: 7}) // {town: 0, wood: {listed: 2, real: null}, grain: {listed: 1.1, real: {price: 1, basis: "realized: ..."}}, bread: {...}, payHour: 1.1, dayValue: 8.8, payBasis: "dayValue of the baker ..."}
 */
export function ovenBooks(w, cmd) {
  const n = w.npcs[cmd.baker];
  if (!n?.alive || n.town < 0) throw new Error("frontier v9 ovenbooks: the baker is not alive in a town " + JSON.stringify(cmd));
  const t = w.towns[n.town], of = g => ({listed: t.price[g], real: realized(t, g)});
  return {town: n.town, wood: of(G.wood), grain: of(G.grain), bread: of(G.bread), ...ovenHour(n, t, ID.paths.workHoursPerDay)};
}
