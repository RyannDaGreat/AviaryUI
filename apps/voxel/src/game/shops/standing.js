/**
 * Town standing (review289 idea 3): how a settlement thinks of the player. Every settlement keeps its own number of points. Trading at its counters,
 * doing the jobs of its notice board and giving to its treasury earn points; hurting its people loses them. The points make a level, and the level moves
 * the prices of every shop of the town and, from Trusted, opens the shopkeepers' back rooms (rare goods, one of each a week).
 *
 * Plain numbers only: the runtime (shops/civic.js) owns the state and shops/runtime.js reads the factors when it builds a trade window.
 *
 * Price rule: a level's `ask` multiplies what a shop asks and its `pay` multiplies what a shop pays, on top of the stock mood (shops/value.js). The best level
 * asks 0.9 and pays 1.1, so ask >= value * 1.3 * 0.85 * 0.9 = 0.99 * value stays above pay <= value * 0.5 * 1.3 * 1.1 = 0.72 * value: the margin of
 * value.js survives every level.
 */

/** Levels from the lowest: name, the points it starts at, the price factors, and how many back-room goods each shop shows. */
export const LEVELS = [
  {name: "Unwelcome", from: -Infinity, ask: 1.1, pay: 0.9, backRoom: 0},
  {name: "Stranger", from: 0, ask: 1, pay: 1, backRoom: 0},
  {name: "Regular", from: 15, ask: 0.97, pay: 1.03, backRoom: 0},
  {name: "Trusted", from: 45, ask: 0.94, pay: 1.06, backRoom: 1},
  {name: "Friend of the Town", from: 110, ask: 0.9, pay: 1.1, backRoom: 2},
];

/** Points a trade earns grow with the square root of the coins in it (a big purchase counts for more, but not in proportion). */
const TRADE_POINTS_ROOT = 0.5;
/** A job from the notice board counts this many times a trade of the same coins; a gift to the treasury counts this share of a coin; a murdered villager costs this many points. */
export const QUEST_WEIGHT = 3, GIFT_WEIGHT = 0.5, MURDER_PENALTY = 30;
/** Hundredths: points are kept to two decimals. */
const CENT = 100;

/** Rare goods a back room sells: gear nothing in the world crafts from raw things, and the finds of the vaults. Every key is an item with a price (tests/civic.mjs checks). */
export const BACK_ROOM_GOODS = [
  "speed_boots", "jump_boots", "water_walking_boots", "ice_skates", "rocket_boots", "climbing_claws", "magic_mirror", "glimmer_wand", "reel_hook", "zip_handle",
  "old_compass", "lumen_pearl", "salt_idol", "moth_brooch", "glass_acorn", "brass_whistle", "tide_coin", "prism_eye", "heart_prism", "spore_heart",
];
/** A back room asks this much more than the shelf price (the keeper kept it back for people they know). */
export const BACK_ROOM_MARKUP = 1.5;
/** Days in the week the back rooms restock on. */
export const WEEK_DAYS = 7;

/**
 * Pure function. A 32-bit FNV-1a hash of a string, for choices that must be the same every time for the same text (what a board posts on a day).
 *
 * @param {string} text
 * @returns {number} 0 .. 2^32 - 1
 * @example hashString("town:0,0|3|fetch") === hashString("town:0,0|3|fetch") // true
 * @example hashString("a") !== hashString("b") // true
 */
export function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/**
 * Pure function. The level a number of points makes.
 *
 * @param {number} points
 * @returns {{name: string, from: number, ask: number, pay: number, backRoom: number}}
 * @example levelOf(0).name // "Stranger"
 * @example levelOf(50).name // "Trusted"
 * @example levelOf(-4).name // "Unwelcome"
 */
export const levelOf = points => LEVELS.findLast(l => points >= l.from);

/**
 * Pure function. Where a number of points stands: its level, the next level, and the points still missing for it (null at the top).
 *
 * @param {number} points
 * @returns {{level: object, next: object|null, toNext: number|null}}
 * @example progressOf(20) // {level: Regular, next: Trusted, toNext: 25}
 * @example progressOf(500).next // null
 */
export function progressOf(points) {
  const level = levelOf(points), next = LEVELS[LEVELS.indexOf(level) + 1] ?? null;
  return {level, next, toNext: next ? Math.ceil(next.from - points) : null};
}

/**
 * Pure function. The price factors of a number of points.
 *
 * @param {number} points
 * @returns {{ask: number, pay: number}}
 * @example priceFactors(0) // {ask: 1, pay: 1}
 * @example priceFactors(120) // {ask: 0.9, pay: 1.1}
 */
export const priceFactors = points => { const {ask, pay} = levelOf(points); return {ask, pay}; };

/**
 * Pure function. Points a trade of some coins earns.
 *
 * @param {number} coins
 * @returns {number}
 * @example tradePoints(4) // 2
 * @example tradePoints(0) // 0
 */
export const tradePoints = coins => Math.round(Math.max(0, coins) ** TRADE_POINTS_ROOT * CENT) / CENT;

/**
 * Pure function. The back-room goods of one shop kind in one settlement in one week: `count` different goods of BACK_ROOM_GOODS, the same every time for the
 * same arguments, different from shop to shop and from week to week.
 *
 * @param {string} townId @param {string} kindKey @param {number} week @param {number} count
 * @returns {string[]} item keys
 * @example backRoomGoods("town:0,0", "bakery", 0, 2).length // 2
 * @example new Set(backRoomGoods("town:0,0", "bakery", 3, 2)).size // 2
 * @example backRoomGoods("town:0,0", "bakery", 0, 0) // []
 */
export function backRoomGoods(townId, kindKey, week, count) {
  const out = [];
  for (let i = 0; out.length < count; i++) {
    const item = BACK_ROOM_GOODS[hashString(`${townId}|${kindKey}|${week}|${i}`) % BACK_ROOM_GOODS.length];
    if (!out.includes(item)) out.push(item);
  }
  return out;
}

/** Pure function. The week number of a game day. @example weekOf(15) // 2 */
export const weekOf = day => Math.floor(day / WEEK_DAYS);
