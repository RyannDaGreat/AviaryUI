// realPay (econ28A, switch ID.v9.realPay, default 0, theory34 row T34-6; not approved by the owner): a pay number counts REALIZED prices (coin / units actually traded in the jobPay window,
// never a listed ask or a believed price; a good with no trade in the window is worth 0 beyond own use) and a maker's own pay is MATCHED: units sold x coin + units kept x realized price - the input cost OF THOSE UNITS.
// Inputs wait as work in progress until the units they made come; unsold units carry their input cost as stock, marked each day to min(cost, realized value); the markdown counts in pay. Every helper is here; sim.js and economy.js each call them once.
import {Q} from "./data.js";

/**
 * Command. Moves town t's realized-price window one day: the day's coin and units traded (the rise of the cumulative market books mk.value / mk.units since the last call) join a moving average with weight `ema`; `day` is stamped on goods that traded.
 * Mutates t.real (made on first use).
 * @param {object} t town (t.mk.units, t.mk.value in coin / centi-units, one entry per good) @param {number} day sim day @param {number} ema the jobPay moving-average weight
 * @example const t = {mk: {units: [200], value: [6]}}; updateReal(t, 3, 0.2); t.real.c[0] // 1.2 (coin a day, averaged), t.real.last[0] // 3
 */
export function updateReal(t, day, ema) {
  const r = t.real ??= {day: 0, seenU: t.mk.units.map(() => 0), seenC: t.mk.units.map(() => 0), u: t.mk.units.map(() => 0), c: t.mk.units.map(() => 0), last: t.mk.units.map(() => -1)};
  t.mk.units.forEach((cum, g) => {
    const dU = cum - r.seenU[g], dC = t.mk.value[g] - r.seenC[g];
    r.u[g] += ema * (dU - r.u[g]); r.c[g] += ema * (dC - r.c[g]); r.seenU[g] = cum; r.seenC[g] = t.mk.value[g];
    if (dU > 0) r.last[g] = day;
  });
  r.day = day;
}

/**
 * Query. What one unit of good g really fetched in town t: coin / units over the window (the average of the days that traded); 0 when nothing traded in the last `window` days. Never a listed ask.
 * @param {number} window days of the window (jobPay's moving average: round(1 / ema))
 * @example const t = {real: {day: 4, u: [200], c: [6], last: [3]}}; realPrice(t, 0, 5) // 3 (6 coin for 2 units, u in centi-units)
 * @example const t = {real: {day: 9, u: [200], c: [6], last: [3]}}; realPrice(t, 0, 5) // 0 (no trade for 6 days)
 */
export function realPrice(t, g, window) {
  const r = t.real;
  return r && r.last[g] >= 0 && r.day - r.last[g] < window && r.u[g] > 0 ? r.c[g] / (r.u[g] / Q) : 0;
}

/**
 * Query (realPayOwn, econ33 A2, not approved by the owner). The price a maker's household's own use of good g is valued at, and where that price comes from (printed, never silent): "realized" = what the good fetched in town t in the window (realPrice);
 * "stale" = no deal in the window, so the average price of the LAST window in which it traded (the ratio of the two moving averages, which keeps its meaning as both decay), with the days since that deal; "none" = it never traded in town t: price 0 (own use then books no gain, as realPay does).
 * @param {number} window days of the window (jobPay's moving average: round(1 / ema))
 * @example const t = {real: {day: 4, u: [200], c: [6], last: [3]}}; ownUsePrice(t, 0, 5) // {price: 3, basis: "realized", age: 1}
 * @example const t = {real: {day: 9, u: [100], c: [3], last: [3]}}; ownUsePrice(t, 0, 5) // {price: 3, basis: "stale", age: 6}
 * @example ownUsePrice({}, 0, 5) // {price: 0, basis: "none", age: null}
 */
export function ownUsePrice(t, g, window) {
  const r = t.real, fresh = realPrice(t, g, window);
  if (fresh > 0) return {price: fresh, basis: "realized", age: r.day - r.last[g]};
  if (r && r.last[g] >= 0 && r.u[g] > 0) return {price: r.c[g] / (r.u[g] / Q), basis: "stale", age: r.day - r.last[g]};
  return {price: 0, basis: "none", age: null};
}

/** Pure function. A maker's books for one good: units held for sale (centi), their input cost (coin), work in progress (coin spent, no unit made yet), markdown now carried (coin). @example newBook() // {u: 0, cost: 0, wip: 0, w: 0} */
export const newBook = () => ({u: 0, cost: 0, wip: 0, w: 0});

/**
 * Command. Takes `units` centi-units out of the book at their carrying value (input cost less the markdown they carry); returns that value (coin). Mutates the book.
 * @example const b = {u: 400, cost: 8, wip: 0, w: 2}; takeOut(b, 100) // 1.5 (a quarter of 8 less a quarter of 2); b // {u: 300, cost: 6, wip: 0, w: 1.5}
 */
export function takeOut(b, units) {
  const f = b.u > 0 ? Math.min(units, b.u) / b.u : 0, value = f * (b.cost - b.w);
  b.u -= f * b.u; b.cost -= f * b.cost; b.w -= f * b.w;
  return value;
}

/**
 * Command. A maker's working day on the books: today's inputs wait as work in progress, the units made (q centi) take the progress they used into stock (a seasonal maker, a farmer: only as much as the units cost by his own unit cost, so a spring's seed waits for the harvest;
 * another maker: all of it), the units his household kept or struck into coin (`own`) leave stock at their carrying value. Returns the day's pay of the work itself: own units at the realized price (no trade in the window: at their cost, no gain), less what those units carried.
 * Mutates the book.
 * @param {object} b book @param {number} inputs coin of inputs used today @param {number} q centi-units made @param {number} own centi-units kept by the household or struck
 * @param {number} price realized price of the good (0: none) @param {boolean} seasonal true for a farmer @param {number|null} unitCost the maker's unit cost of the good (null: none yet)
 * @example const b = newBook(); bookMake(b, 5, 0, 0, 0, true, null) // 0 (a farmer's seed day: no loss, b.wip 5)
 * @example const b = newBook(); bookMake(b, 10, 500, 100, 3, false, null) // 1 (1 unit kept at 3 less 2 of its cost; b.u 400, b.cost 8)
 */
export function bookMake(b, inputs, q, own, price, seasonal, unitCost) {
  b.wip += inputs;
  if (q <= 0) return 0;
  const used = seasonal && unitCost !== null ? Math.min(b.wip, q / Q * unitCost) : b.wip;
  b.wip -= used; b.cost += used; b.u += q;
  const carried = takeOut(b, own), worth = price > 0 ? own / Q * price : carried;
  return worth - carried;
}

/**
 * Command. The books at the day's end: the units sold today (centi) leave stock at their carrying value (their coin is already in the maker's income), the stock is marked to min(cost, realized value) and the change of markdown is the day's pay (negative when it grows).
 * Returns that pay adjustment. Mutates the book.
 * @example const b = {u: 1000, cost: 10, wip: 0, w: 0}; settleBook(b, 0, 0) // -10 (nothing sold, no trade: the whole heap is marked to 0)
 * @example const b = {u: 1000, cost: 10, wip: 0, w: 0}; settleBook(b, 500, 3) // -5 (half sold at their cost of 5 with 5 coin of income to match; the rest holds at min(5, 15) = 5)
 * @example const b = {u: 1000, cost: 10, wip: 0, w: 10}; settleBook(b, 0, 3) // 0 (price came back: the markdown stays until the units sell)
 */
export function settleBook(b, sold, price) {
  const out = takeOut(b, sold);
  const w = b.u > 0 ? Math.max(b.w, b.cost - Math.min(b.cost, price * b.u / Q)) : 0, change = w - b.w; // marked DOWN only: a price that comes back is no pay until the units sell (a reversal booked 400 coin in a day on a heap)
  b.w = w;
  return -out - change;
}

/**
 * Command. Notes that seller n sold `units` centi of good g on `day` (read by settleDay the same day). Mutates n.sold.
 * @example const n = {}; noteSold(n, 5, 2, 150); noteSold(n, 5, 2, 50); n.sold // {day: 5, u: {2: 200}}
 */
export function noteSold(n, day, g, units) {
  if (n.sold?.day !== day) n.sold = {day, u: {}};
  n.sold.u[g] = (n.sold.u[g] ?? 0) + units;
}

/**
 * Command. The day's close of a maker's books (settleBook for every good he keeps books of): the pay adjustment from units sold and the markdown. Mutates n.books.
 * @param {number} window days of the realized-price window
 */
export function settleDay(n, t, day, window) {
  let adj = 0;
  for (const g in n.books ?? {}) adj += settleBook(n.books[g], n.sold?.day === day ? n.sold.u[g] ?? 0 : 0, realPrice(t, +g, window));
  return adj;
}
