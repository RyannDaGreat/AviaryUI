/**
 * The little economy of the village: workers bring goods to a shopkeeper's stall (the stock goes up), villagers buy from the stall (it goes
 * down, the shopkeeper's till goes up), and the player trades with the stall too. Pure logic on plain objects; the runtime (occupations/runtime.js)
 * moves the gnomes and draws the goods. Prices are in brass coins, the existing coin item (`gnome_coin`).
 *
 * A stall's stock is kept for the session (it is not saved): a reload shows the stalls restocked by the day's work again.
 */
import {GOODS, OCCUPATIONS} from "./table.js";

/** The coin item every price is paid in. */
export const COIN = "gnome_coin";
/** Goods the stall display draws at most (more would be hidden anyway behind each other; the stock itself has no limit). */
export const DISPLAY_MAX = 6;
/** A stall pays the player for a good only while it holds fewer than this many of it (it does not need more). */
export const WANTS_BELOW = 4;

/**
 * Pure function. A new stall record: stock by good, the shopkeeper's takings, and how many it has sold.
 *
 * @param {string} key - the shopkeeper's spawn key (stable between sessions)
 * @returns {{key: string, stock: Record<string, number>, till: number, sold: number}}
 *
 * @example newStall("gnome:3,64,9").sold // 0
 */
export const newStall = key => ({key, stock: {}, till: 0, sold: 0});

/**
 * Command. A worker hands goods to the stall: the stock goes up.
 *
 * @param {{stock: Record<string, number>}} stall
 * @param {string} good - GOODS key
 * @param {number} n
 * @example const s = newStall("a"); deliver(s, "bread", 3); s.stock.bread // 3
 */
export function deliver(stall, good, n) {
  if (!GOODS[good]) throw new Error(`economy: no good "${good}"`);
  stall.stock[good] = (stall.stock[good] ?? 0) + n;
}

/**
 * Command. Takes goods off the stall for a buyer who pays the price into the till. Returns how many it could give (0 when the stall has none).
 *
 * @param {{stock: Record<string, number>, till: number, sold: number}} stall
 * @param {string} good @param {number} [n]
 * @returns {number}
 * @example const s = newStall("a"); deliver(s, "bread", 1); sell(s, "bread") // 1
 * @example sell(newStall("a"), "bread") // 0 (nothing on the stall)
 */
export function sell(stall, good, n = 1) {
  const got = Math.min(n, stall.stock[good] ?? 0);
  stall.stock[good] = (stall.stock[good] ?? 0) - got;
  stall.till += got * GOODS[good].price; stall.sold += got;
  return got;
}

/**
 * Pure function. How many goods are on a stall in all.
 * @example totalStock({stock: {bread: 2, book: 1}}) // 3
 */
export const totalStock = stall => Object.values(stall.stock).reduce((a, b) => a + b, 0);

/**
 * Pure function. The stall a gnome at (x, z) walks to: the nearest within `range` blocks that has something to sell. Null when none.
 *
 * @param {Array<{stall: object, x: number, z: number}>} stalls - stalls with the shopkeeper's place
 * @param {number} x @param {number} z @param {number} range
 * @returns {{stall: object, x: number, z: number}|null}
 *
 * @example const a = {stall: {stock: {bread: 1}}, x: 10, z: 0}, b = {stall: {stock: {}}, x: 2, z: 0};
 * nearestStall([a, b], 0, 0, 48) === a // true (b is nearer but has nothing)
 * @example nearestStall([], 0, 0, 48) // null
 */
export function nearestStall(stalls, x, z, range) {
  let best = null, bestD = range;
  for (const s of stalls) {
    if (!totalStock(s.stall)) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d <= bestD) { best = s; bestD = d; }
  }
  return best;
}

/**
 * Pure function. The good a villager buys: the one the stall has most of (ties go to the first in GOODS order).
 *
 * @param {{stock: Record<string, number>}} stall
 * @returns {string|null}
 *
 * @example whatToBuy({stock: {book: 1, bread: 3}}) // "bread"
 * @example whatToBuy({stock: {}}) // null
 */
export function whatToBuy(stall) {
  let best = null, n = 0;
  for (const good of Object.keys(GOODS)) if ((stall.stock[good] ?? 0) > n) { best = good; n = stall.stock[good]; }
  return best;
}

/**
 * Pure function. The offers a stall makes the player, in the form of trades.js offers ({give, get}) plus `stall` {key, good, dir} that
 * the runtime reads when the trade is done: `dir` "sell" (the stall sells: stock goes down) or "buy" (the stall buys: stock goes up).
 * Goods without a pack form (a book) have no offer; they are read instead (readables).
 *
 * @param {{key: string, stock: Record<string, number>}} stall
 * @param {(key: string) => boolean} hasItem - whether an item key exists (the pack side of a good)
 * @returns {Array<{give: [string, number], get: [string, number], stall: {key: string, good: string, dir: string}, left?: number}>}
 *
 * @example const o = stallOffers({key: "a", stock: {bread: 2}}, () => true); o[0].give // ["gnome_coin", 1]
 * @example stallOffers({key: "a", stock: {bread: 2}}, () => true).map(o => o.stall.dir) // ["sell", "buy"] (it sells bread, and buys more: only 2 on the stall)
 * @example stallOffers({key: "a", stock: {book: 2}}, () => true).length // 0 (books are read, not carried off)
 */
export function stallOffers(stall, hasItem) {
  const out = [];
  for (const [good, g] of Object.entries(GOODS)) {
    if (!g.item || !hasItem(g.item)) continue;
    const n = stall.stock[good] ?? 0;
    if (n > 0) out.push({give: [COIN, g.price], get: [g.item, 1], stall: {key: stall.key, good, dir: "sell"}, left: n});
    if (n < WANTS_BELOW) out.push({give: [g.item, 1], get: [COIN, g.price], stall: {key: stall.key, good, dir: "buy"}});
  }
  return out;
}

/**
 * Pure function. The stock in words: "3 loaves of bread, 1 book", or "nothing on the stall".
 *
 * @param {{stock: Record<string, number>}} stall
 * @returns {string}
 *
 * @example stockLine({stock: {bread: 3, book: 1}}) // "1 book, 3 loaves of bread"
 * @example stockLine({stock: {}}) // "nothing on the stall"
 */
export function stockLine(stall) {
  const parts = Object.entries(GOODS).filter(([k]) => (stall.stock[k] ?? 0) > 0).map(([k, g]) => `${stall.stock[k]} ${stall.stock[k] === 1 ? g.name : g.plural}`);
  return parts.length ? parts.join(", ") : "nothing on the stall";
}

/**
 * Pure function. The goods a display draws, in a fixed order: each good as many times as the stock says, up to DISPLAY_MAX in all.
 *
 * @param {Record<string, number>} stock
 * @param {number} [max]
 * @returns {string[]}
 *
 * @example displayList({bread: 2, book: 1}) // ["book", "bread", "bread"]
 * @example displayList({bread: 20}).length // 6
 */
export function displayList(stock, max = DISPLAY_MAX) {
  const out = [];
  for (const good of Object.keys(GOODS)) for (let i = 0; i < (stock[good] ?? 0) && out.length < max; i++) out.push(good);
  return out;
}

/**
 * Pure function. What a worker's pay is worth for the card: the occupation's good and its price.
 * @param {string} occId @returns {string}
 * @example makesLine("baker") // "Makes: loaf of bread, 1 coin each"
 */
export function makesLine(occId) {
  const g = GOODS[OCCUPATIONS[occId]?.good];
  return g ? `Makes: ${g.name}, ${g.price} coin${g.price === 1 ? "" : "s"} each` : "";
}
