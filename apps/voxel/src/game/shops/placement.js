/**
 * Which shops a settlement has (owner msg 278: "a hamlet has 1-2 kinds, a town 6-10, a city all kinds"; owner msg 342: "not every city needs all the shops, which is
 * why they trade": a hamlet has few or no shops, a market town some, no village has everything, and goods the settlement does not make come by trade). Pure:
 * the same plan always gives the same shops. A settlement's `tier` is 1 hamlet, 2 town, 3 large town, 4 city; a kind is allowed in a settlement when its own
 * `tier` is not above it, and its culture (CULTURES) takes more kinds away and puts its trades first. The settlement keeps a `Picker`: every time a building
 * needs a shop it hands out the next kind, in the shuffled order, once each.
 */
import {KINDS} from "./kinds.js";

/** Number of kinds a settlement of each tier has: [fewest, most] (a city has all of them). A hamlet may have none: its people buy in the next town. */
export const KIND_COUNT = {1: [0, 2], 2: [4, 8], 3: [8, 12]};

/**
 * What a settlement does for a living decides which shops it has (econ295_A section 9: a culture subtracts; it adds no rules). `core`: kinds its trade needs,
 * handed out first. `skip`: kinds it never has, so those goods must come from somewhere else.
 */
export const CULTURES = {
  market: {core: ["bakery", "tavern", "grocer", "smith", "clinic", "maps"], skip: []},
  farming: {core: ["grocer", "bakery", "butcher", "greengrocer", "garden", "tavern"], skip: ["weaponsmith", "armourer", "gadgets", "potion", "bookshop", "boatshop", "tailor", "maps"]},
  harbour: {core: ["fishmonger", "boatshop", "provisions", "tavern", "lamps", "clinic"], skip: ["garden", "greengrocer", "candy", "weaponsmith", "armourer", "toys", "butcher"]},
  mining: {core: ["smith", "lamps", "provisions", "tavern", "armourer"], skip: ["toys", "candy", "garden", "greengrocer", "fishmonger", "boatshop", "pets", "tailor", "bookshop"]},
};

/**
 * Pure function. The culture of a settlement from the land round it: a share of the sampled ground under water, and how much the ground rises and falls.
 * Near the sea: harbour. Hilly: mining. Otherwise flat land farms; a town (tier 2 and up) on flat land is a farming town or, one time in three, a market town.
 *
 * @param {number} wetShare - share (0..1) of ground samples round the settlement that are at or under sea level
 * @param {number} relief - highest minus lowest sample (blocks)
 * @param {number} tier - 1 hamlet, 2 town, 3 large town
 * @param {number} roll - a number in [0, 1) from the settlement's seed
 * @returns {string} a key of CULTURES
 *
 * @example cultureOf(0.4, 3, 2, 0.5) // "harbour"
 * @example cultureOf(0, 20, 2, 0.5) // "mining"
 * @example cultureOf(0, 2, 1, 0.5) // "farming"
 * @example cultureOf(0, 2, 2, 0.1) // "market"
 */
export const cultureOf = (wetShare, relief, tier, roll) => wetShare >= HARBOUR_WET ? "harbour" : relief >= MINING_RELIEF ? "mining" : tier >= 2 && roll < MARKET_SHARE ? "market" : "farming";
/** A settlement is a harbour when this share of the ground round it is wet; it is a mining place when the ground varies by this many blocks; this share of towns on flat land are market towns. */
const HARBOUR_WET = 0.2, MINING_RELIEF = 14, MARKET_SHARE = 0.34;

/**
 * Pure function. Fisher-Yates shuffle from a random function (a copy).
 *
 * @example shuffled([1, 2, 3], () => 0).join() // "2,3,1"
 */
export function shuffled(list, r) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * Near-pure function (advances the random stream). The kinds of a settlement of a tier and culture, as shop kind rows in the order the picker hands them out:
 * the culture's core trades first (as many as the count allows), then the other allowed kinds in shuffled order. A city has every kind whatever its culture.
 *
 * @param {number} tier - 1 hamlet, 2 town, 3 large town, 4 city
 * @param {() => number} r - random function (0..1)
 * @param {string} [culture] - a key of CULTURES
 * @returns {object[]} kind rows (shops/kinds.js)
 *
 * @example kindsFor(4, Math.random).length === KINDS.length // true (a city has every kind)
 * @example kindsFor(1, () => 0.99).length // 2 (a hamlet has up to two)
 * @example kindsFor(1, () => 0).length // 0 (and sometimes none)
 * @example kindsFor(2, () => 0.5, "harbour").map(k => k.key).includes("fishmonger") // true (the core trades come first)
 * @example kindsFor(3, () => 0.5, "mining").some(k => k.key === "toys") // false (a culture drops kinds: the toys come by trade)
 */
export function kindsFor(tier, r, culture = "market") {
  if (tier >= 4) return shuffled(KINDS.filter(k => k.tier <= tier), r);
  const {core, skip} = CULTURES[culture], allowed = KINDS.filter(k => k.tier <= tier && !skip.includes(k.key));
  const [lo, hi] = KIND_COUNT[tier], n = Math.min(allowed.length, lo + Math.floor(r() * (hi - lo + 1)));
  const first = shuffled(allowed.filter(k => core.includes(k.key)), r), rest = shuffled(allowed.filter(k => !core.includes(k.key)), r);
  return withAlways([...first, ...rest].slice(0, n), allowed);
}

/**
 * Pure function. Makes sure every `always` kind of the allowed kinds is in a settlement's kinds: one that is missing takes the place of the last kind that is
 * not `always`, at the middle of the list. It draws no random numbers, so the settlements that already had it are built as before.
 *
 * @param {object[]} picked @param {object[]} allowed
 * @returns {object[]} a new list of the same length
 * @example withAlways([{key: "a"}, {key: "b"}, {key: "c"}], [{key: "a"}, {key: "v", always: true}]).map(k => k.key).join() // "a,v,b"
 */
export function withAlways(picked, allowed) {
  const out = [...picked];
  for (const k of allowed.filter(a => a.always && !out.some(o => o.key === a.key))) {
    let last = out.length - 1;
    while (last > 0 && out[last].always) last--;
    out[last] = k;
    const mid = Math.floor(out.length / 2); [out[last], out[mid]] = [out[mid], out[last]];
  }
  return out;
}

/**
 * Near-pure function (the picker keeps its own place). A picker over a list of kinds: `next()` returns the kinds in turn, round and round. `budget`
 * counts the shop buildings the settlement may still put up (a hamlet has as many as it has kinds); the town planner spends it.
 *
 * @param {object[]} kinds @param {number} [budget]
 * @returns {{kinds: object[], budget: number, next: () => object}}
 *
 * @example const p = picker([{key: "a"}, {key: "b"}]); [p.next().key, p.next().key, p.next().key].join() // "a,b,a"
 * @example const p = picker([{key: "v", always: true}, {key: "b"}]); [p.next().key, p.next().key, p.next().key].join() // "v,b,b"
 */
export function picker(kinds, budget = Infinity) {
  let i = 0;
  const given = new Set(); // an `always` kind (the Vet) is handed out once: one to a settlement
  const next = () => {
    for (let tries = 0; tries < kinds.length; tries++) {
      const k = kinds[i++ % kinds.length];
      if (!k.always || !given.has(k)) { given.add(k); return k; }
    }
    return kinds[i++ % kinds.length]; // every kind is a used `always` one: go round again
  };
  return {kinds, budget, next};
}

/**
 * Pure function. The tier of a market town plan from its size K (blocks out from the middle: 1 hamlet, 2 town, 3 large town).
 * @example tierOfK(1) // 1
 */
export const tierOfK = K => Math.min(3, Math.max(1, K));

/**
 * Pure function. Which sides of blocks get a shop: the `count` sides with the lowest score, where score is the ring of the block (0 at the middle of the town) plus two
 * times a jitter in [0, 1) from `jitterOf`. Shops gather round the middle, where the main streets are, but a side holds at most one shop, so every shop has houses,
 * yards and the street between it and the next one, and the outer blocks get a few.
 *
 * @param {Array<{ring: number}>} sides - every side that may hold a shop
 * @param {number} count - how many shops
 * @param {(index: number) => number} jitterOf - a number in [0, 1) for a side
 * @returns {Set<number>} indices into `sides`
 *
 * @example [...chooseShopSides([{ring: 0}, {ring: 2}, {ring: 1}], 2, () => 0)].sort() // [0, 2]
 * @example chooseShopSides([{ring: 1}], 0, () => 0).size // 0
 */
export function chooseShopSides(sides, count, jitterOf) {
  const order = sides.map((s, i) => [s.ring + 2 * jitterOf(i), i]).sort((a, b) => a[0] - b[0]);
  return new Set(order.slice(0, count).map(([, i]) => i));
}

/** Shops in one block of shop rows of the city (two sides, three slots each: structures/city.js ROW_SLOTS). */
export const CITY_ROW_SHOPS = 6;

/**
 * Pure function. The shop kind of slot `i` of the `rowIdx`-th block of shop rows of a city: the blocks go along the whole list in turn, so a city
 * with enough blocks has every kind, and no two shops of a block are the same.
 *
 * @example cityRowKind(0, 0).key === KINDS[0].key // true
 * @example cityRowKind(1, 0).key === KINDS[CITY_ROW_SHOPS % KINDS.length].key // true
 */
export const cityRowKind = (rowIdx, i) => KINDS[(rowIdx * CITY_ROW_SHOPS + i) % KINDS.length];
