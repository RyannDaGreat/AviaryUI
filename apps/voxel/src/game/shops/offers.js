/**
 * Offers of a shop from the one price table (shops/value.js). An offer is the trade dialog's `{give: [key, n], get: [key, n]}`; coins are
 * `gnome_coin`. Every price here is computed, never typed, so the same item costs the same in every shop.
 */
import {valueOf, askFor, payFor, packFor} from "./value.js";
import {LINK_BOOKS, LINK_PER_DAY} from "./kinds.js";

/** The coin item every price is paid in. */
export const COIN = "gnome_coin";

/**
 * Query. The offer that sells n of an item to the player.
 *
 * @param {string} item @param {number} n @param {number} [mood] - price mood (value.js `mood`), 1 = neutral
 * @returns {{give: [string, number], get: [string, number]}}
 *
 * @example sellOffer("torch", 12) // {give: ["gnome_coin", 1], get: ["torch", 12]}
 */
export const sellOffer = (item, n, mood = 1) => ({give: [COIN, askFor(valueOf(item), n, mood)], get: [item, n]});

/**
 * Query. The offer that buys items from the player: a pack of the item for coins. The pack is the smallest one worth a coin; an item worth
 * more than a coin each pays its whole worth for one.
 *
 * @example buyOffer("copper_lump") // {give: ["copper_lump", 4], get: ["gnome_coin", 1]}
 * @example buyOffer("sunstone") // {give: ["sunstone", 1], get: ["gnome_coin", 1]}
 */
export function buyOffer(item, mood = 1) {
  const v = valueOf(item), n = packFor(v, 1, mood);
  return {give: [item, n], get: [COIN, payFor(v, n, mood)]};
}

/**
 * Pure function. The linking books on the shelf on a day: LINK_PER_DAY different ones, stepping through the list by day (each destination
 * comes round, and no two shelves look alike on adjacent days).
 *
 * @param {number} day - whole days since the world began
 * @returns {string[]} item keys `book_<age>`
 *
 * @example linkShelf(0) // ["book_home", "book_kettle", "book_bough", "book_noonwatch", "book_gloam"]
 * @example linkShelf(1)[0] // "book_moor"
 * @example new Set(linkShelf(7)).size // 5
 */
export function linkShelf(day) {
  const start = (day * LINK_PER_DAY) % LINK_BOOKS.length;
  return Array.from({length: LINK_PER_DAY}, (_, i) => `book_${LINK_BOOKS[(start + i) % LINK_BOOKS.length]}`);
}

/**
 * Query. The offers a shop kind makes on a day at neutral prices: what it sells, then what it buys (its own stock and the fair set).
 *
 * @param {object} kind - a KINDS row
 * @param {number} [day] - for shops whose stock rotates
 * @returns {{sells: object[], buys: object[]}}
 *
 * @example offersOfKind(KIND.bakery).sells[0].get[0] // "trail_loaf"
 * @example offersOfKind(KIND.linking, 0).sells.filter(o => o.get[0].startsWith("book_")).length // 5
 */
export function offersOfKind(kind, day = 0) {
  const sells = kind.sells.map(([item, n]) => sellOffer(item, n));
  const shelf = kind.rotate ? linkShelf(day).map(item => sellOffer(item, 1)) : [];
  const buys = [...new Set([...kind.sells.map(s => s[0]), ...kind.buys])].map(item => buyOffer(item));
  return {sells: [...shelf, ...sells], buys};
}

/**
 * Query. Re-prices a hand-written offer list (the special shops: the cartographer, the bank, the caravan, the Nookery, the gunsmith, the night
 * stalls) from the table: every offer with coins on one side keeps its item and pack size and takes the table's price. Offers that sell get the
 * ask; offers that buy get as many items as it takes to be worth the coins they offered.
 *
 * @param {Array<{give: [string, number], get: [string, number]}>} offers
 * @returns {Array<{give: [string, number], get: [string, number]}>}
 *
 * @example reprice([{give: ["gnome_coin", 99], get: ["torch", 8]}])[0].give[1] // 1
 */
export function reprice(offers) {
  return offers.map(o => {
    if (o.give[0] === COIN) return sellOffer(o.get[0], o.get[1]);
    if (o.get[0] === COIN) { const v = valueOf(o.give[0]), n = packFor(v, o.get[1]); return {give: [o.give[0], n], get: [COIN, payFor(v, n)]}; }
    return o;
  });
}
