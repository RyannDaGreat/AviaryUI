/**
 * Pure helpers of the trade window (Trade.svelte): which tab an offer belongs to, which side of it is the good and which is the money,
 * the search, and how many times the player can repeat it. An offer is `{give: [key, n], get: [key, n], tag?, left?, blocked?, done?}`:
 * give = what the player pays, get = what the player receives.
 */

/** Item keys that are money in a trade window: brass coins, and the Armory's supply credits. */
export const CURRENCIES = ["gnome_coin", "supply_credit"];

/** The tabs of the window, in order, with the label of each. */
export const TABS = [["buy", "Buy"], ["sell", "Sell"], ["other", "Other"]];

const isMoney = key => CURRENCIES.includes(key);

/**
 * Pure function. Which tab an offer belongs to: "buy" (the player pays money for goods), "sell" (the player hands over goods for money) or
 * "other" (a swap of goods for goods, or a task that costs nothing: the cave folk's jobs and escorts).
 *
 * @param {{give: [string, number], get: [string, number]}} o
 * @returns {"buy"|"sell"|"other"}
 *
 * @example kindOf({give: ["gnome_coin", 3], get: ["torch", 8]}) // "buy"
 * @example kindOf({give: ["copper_lump", 3], get: ["gnome_coin", 2]}) // "sell"
 * @example kindOf({give: ["gnome_coin", 0], get: ["gnome_coin", 5], tag: "Nest job"}) // "other"
 * @example kindOf({give: ["pebble", 4], get: ["torch", 1]}) // "other"
 */
export function kindOf(o) {
  const [giveKey, giveN] = o.give, [getKey] = o.get;
  if (isMoney(giveKey) && giveN > 0 && !isMoney(getKey)) return "buy";
  if (isMoney(getKey) && !isMoney(giveKey) && giveN > 0) return "sell";
  return "other";
}

/**
 * Pure function. The side of an offer the tile shows as its picture: the goods. The goods of a buy are what you get, of a sell what you
 * give; of a swap what you get; of a task (money for nothing) the money.
 *
 * @example goodOf({give: ["gnome_coin", 3], get: ["torch", 8]}) // ["torch", 8]
 * @example goodOf({give: ["copper_lump", 3], get: ["gnome_coin", 2]}) // ["copper_lump", 3]
 */
export const goodOf = o => (kindOf(o) === "sell" ? o.give : o.get);

/**
 * Pure function. The money side of an offer, as `{key, n, sign}`: `sign` is "" when the player pays it and "+" when the player is paid;
 * null when no money moves (a swap).
 *
 * @example moneyOf({give: ["gnome_coin", 3], get: ["torch", 8]}) // {key: "gnome_coin", n: 3, sign: ""}
 * @example moneyOf({give: ["copper_lump", 3], get: ["gnome_coin", 2]}) // {key: "gnome_coin", n: 2, sign: "+"}
 * @example moneyOf({give: ["pebble", 4], get: ["torch", 1]}) // null
 */
export function moneyOf(o) {
  const kind = kindOf(o);
  if (kind === "buy") return {key: o.give[0], n: o.give[1], sign: ""};
  if (kind === "sell") return {key: o.get[0], n: o.get[1], sign: "+"};
  if (isMoney(o.get[0]) && o.get[1] > 0) return {key: o.get[0], n: o.get[1], sign: "+"};
  return null;
}

/**
 * Pure function. What a tile and the detail call an offer: the name of its good, or the tag of a task (a job pays coins for nothing, so "Brass Coin" would say nothing).
 *
 * @param {object} o @param {(key: string) => string} nameOf - item key to display name
 * @example labelOf({give: ["gnome_coin", 3], get: ["torch", 8]}, k => k) // "torch"
 * @example labelOf({give: ["gnome_coin", 0], get: ["gnome_coin", 5], tag: "Nest job"}, k => k) // "Nest job"
 * @example labelOf({give: ["copper_lump", 3], get: ["gnome_coin", 2], tag: "Request"}, k => k) // "copper_lump"
 */
export const labelOf = (o, nameOf) => (kindOf(o) === "other" && o.tag && CURRENCIES.includes(goodOf(o)[0]) ? o.tag : nameOf(goodOf(o)[0]));

/**
 * Pure function. Whether an offer fits a search: every word of the query is part of the name of what it gives or gets, or of its tag.
 *
 * @param {object} o @param {string} query @param {(key: string) => string} nameOf - item key to display name
 * @example matches({give: ["gnome_coin", 3], get: ["torch", 8]}, "tor", k => ({gnome_coin: "Brass Coin", torch: "Torch"})[k]) // true
 * @example matches({give: ["gnome_coin", 3], get: ["torch", 8]}, "bread", k => ({gnome_coin: "Brass Coin", torch: "Torch"})[k]) // false
 * @example matches({give: ["gnome_coin", 3], get: ["torch", 8]}, "  ", k => k) // true
 */
export function matches(o, query, nameOf) {
  const text = [nameOf(o.give[0]), nameOf(o.get[0]), o.tag ?? ""].join(" ").toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(w => text.includes(w));
}

/**
 * Pure function. How many times the player can pay an offer with what they hold (the pack may still be full or the shelf empty: the window
 * stops at the first refusal). A price of nothing is done once.
 *
 * @param {{give: [string, number]}} o @param {number} have - how many of the paid item the player holds
 * @example affordable({give: ["gnome_coin", 3]}, 10) // 3
 * @example affordable({give: ["gnome_coin", 3]}, 2) // 0
 * @example affordable({give: ["gnome_coin", 0]}, 0) // 1
 */
export const affordable = (o, have) => (o.give[1] > 0 ? Math.floor(have / o.give[1]) : 1);

/**
 * Pure function. The tabs that have at least one offer, as [kind, label, count] in the window's order.
 *
 * @example tabsOf([{give: ["gnome_coin", 3], get: ["torch", 8]}, {give: ["coal", 4], get: ["gnome_coin", 1]}]) // [["buy", "Buy", 1], ["sell", "Sell", 1]]
 */
export const tabsOf = offers => TABS.map(([kind, label]) => [kind, label, offers.filter(o => kindOf(o) === kind).length]).filter(t => t[2] > 0);

/**
 * Pure function. The next index of a keyboard move in a wrapped grid of tiles, given each tile's top edge: left/right step by one, up/down go
 * to the tile in the row above or below nearest in the same column. Returns the same index at an edge.
 *
 * @param {number[]} tops - the top coordinate of each tile, in order @param {number[]} lefts - the left coordinate of each tile
 * @param {number} at - current index @param {"ArrowLeft"|"ArrowRight"|"ArrowUp"|"ArrowDown"|"Home"|"End"} key
 * @example gridMove([0, 0, 0, 10, 10], [0, 5, 10, 0, 5], 1, "ArrowDown") // 4
 * @example gridMove([0, 0, 0, 10, 10], [0, 5, 10, 0, 5], 2, "ArrowDown") // 4
 * @example gridMove([0, 0, 0, 10, 10], [0, 5, 10, 0, 5], 0, "ArrowUp") // 0
 * @example gridMove([0, 0, 0, 10, 10], [0, 5, 10, 0, 5], 4, "ArrowRight") // 4
 */
export function gridMove(tops, lefts, at, key) {
  const last = tops.length - 1;
  if (key === "Home") return 0;
  if (key === "End") return last;
  if (key === "ArrowLeft") return Math.max(0, at - 1);
  if (key === "ArrowRight") return Math.min(last, at + 1);
  const rows = [...new Set(tops)].sort((a, b) => a - b), row = rows.indexOf(tops[at]) + (key === "ArrowDown" ? 1 : -1);
  if (row < 0 || row >= rows.length) return at;
  const inRow = tops.map((t, i) => i).filter(i => tops[i] === rows[row]);
  return inRow.reduce((best, i) => (Math.abs(lefts[i] - lefts[at]) < Math.abs(lefts[best] - lefts[at]) ? i : best));
}
