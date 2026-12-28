/**
 * Where the visiting ships come from and why. Every place of the belt has what it sends (goods, with the item a player can buy from the crew
 * when the game has one), what it wants back from the Lantern Lands, and the reasons a ship flies there. A visit is a pure function of the
 * world seed, the pad and the number of the landing, so a world needs no saved state for it and the crew that steps out is the same after a reload.
 * Plain words only: the lines it builds are what the inspect cards of the ship and the astronauts say.
 */
import {hash3, rand01, seedToInt} from "../../noise.js";

/** The four reasons for a trip, in the words of the card. */
export const REASONS = ["trade", "mining", "research", "tourism"];

/**
 * The places ships come from. `word`: how a sentence names it. `goods`: what it sends (`item` is the key of the item a buyer gets, null when the
 * game has no such item yet; `price` brass coins for one lot of `lot` items; `colour` of the crate). `sample`: what a research trip carries.
 * `wants`: what a ship takes from the Lantern Lands to it, and `buys`: what its crew pays brass coins for before leaving for it (`n` of the item for `coins`). `reasons`: why ships fly from it.
 */
export const PLACES = {
  moon: {id: "moon", word: "the Moon", reasons: ["trade", "mining", "research", "tourism"], sample: "dust and glass samples", wants: "bread and lamps", buys: [{item: "bread", n: 2, coins: 3}, {item: "torch", n: 4, coins: 2}],
    goods: [{name: "moon cheese", item: "moon_cheese", lot: 1, price: 3, colour: "#f2c94c"}, {name: "moon rock", item: "regolith", lot: 8, price: 2, colour: "#a8a8a2"}]},
  garden: {id: "garden", word: "the Garden Cube", reasons: ["trade", "tourism"], sample: "soil and seed samples", wants: "iron tools and rope", buys: [{item: "iron_lump", n: 2, coins: 4}, {item: "rope", n: 3, coins: 2}],
    goods: [{name: "seeds", item: "seedling", lot: 6, price: 2, colour: "#6fae48"}, {name: "fruit", item: "starfruit", lot: 4, price: 3, colour: "#ffd24a"}]},
  tide: {id: "tide", word: "the Tide Cube", reasons: ["trade", "tourism"], sample: "water and reef samples", wants: "glass and lamp oil", buys: [{item: "glass", n: 3, coins: 3}, {item: "torch", n: 4, coins: 2}],
    goods: [{name: "salt", item: "salt", lot: 8, price: 1, colour: "#e8e8ea"}, {name: "pearls", item: "tide_pearl", lot: 1, price: 4, colour: "#f2ece0"}, {name: "fish", item: null, lot: 0, price: 0, colour: "#5aa0c8"}]},
  ember: {id: "ember", word: "the Ember Cube", reasons: ["mining", "research"], sample: "hot rock samples", wants: "water barrels and bread", buys: [{item: "bread", n: 2, coins: 3}],
    goods: [{name: "ember ore", item: "ember_ore", lot: 3, price: 3, colour: "#ff7a2a"}, {name: "glass", item: "glass", lot: 6, price: 2, colour: "#9fd8e8"}]},
  frost: {id: "frost", word: "the Frost Cube", reasons: ["trade", "mining", "research"], sample: "ice cores", wants: "lamp oil and warm hats", buys: [{item: "torch", n: 4, coins: 2}, {item: "berries", n: 6, coins: 2}],
    goods: [{name: "ice", item: "ice", lot: 6, price: 1, colour: "#cfe6f0"}, {name: "furs", item: "hide", lot: 3, price: 2, colour: "#8a6a4a"}]},
  station: {id: "station", word: "the Orbital Station", reasons: ["trade", "research"], sample: "instrument logs", wants: "fresh bread and letters", buys: [{item: "bread", n: 2, coins: 3}],
    goods: [{name: "spare parts", item: "iron_lump", lot: 3, price: 2, colour: "#9aa4b4"}, {name: "the station news sheet", item: null, lot: 0, price: 0, colour: "#e8e0c0"}]},
};
/** The place ids in a fixed order (hashes pick from it). */
export const PLACE_IDS = Object.keys(PLACES);

/** First names of the astronauts. Short, plain, not taken from anyone. */
export const NAMES = ["Pip", "Nell", "Odo", "Tilly", "Bram", "Wren", "Fenn", "Maple", "Orrin", "Dot", "Hobb", "Juno", "Perrin", "Sage", "Tobin", "Ada"];
/** Astronauts on a pad's roster: a visit picks its crew from them, so one gnome comes back often enough to be seen rising through the ranks. */
export const ROSTER_SIZE = 4;
/** A crew has this many astronauts, at least and at most. */
export const CREW_SIZE = [2, 3];
/** Roles by reason, in the order the crew steps out. Errands for each are in errands.js. */
export const ROLES = {trade: ["hauler", "trader", "hauler"], mining: ["hauler", "foreman", "hauler"], research: ["surveyor", "sampler", "sampler"], tourism: ["sightseer", "guide", "sightseer"]};

/** Salts of the hashes, one per decision, so the choices are not tied to each other. */
const SALT = {roster: 1, from: 2, to: 3, reason: 4, goods: 5, size: 6, crew: 7, passenger: 8};

/**
 * Pure function. The astronauts of a pad: ROSTER_SIZE distinct names.
 *
 * @param {number|string} seed - the world seed
 * @param {string} padKey - names the pad, e.g. "-112,-11"
 * @returns {string[]}
 * @example rosterOf("home", "0,0").length // 4
 * @example new Set(rosterOf("home", "0,0")).size // 4
 */
export function rosterOf(seed, padKey) {
  const s = seedToInt(`${seed}|${padKey}`), names = [];
  for (let i = 0; names.length < ROSTER_SIZE; i++) {
    const name = NAMES[hash3(s, i, 0, SALT.roster) % NAMES.length];
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

/**
 * Pure function. The `index`-th pick of a list by hash, never one already taken.
 * @param {string[]} list @param {number} h - a hash @param {string[]} taken
 * @returns {string}
 * @example pickOther(["a", "b", "c"], 4, ["b"]) // "c"
 */
export function pickOther(list, h, taken) {
  const free = list.filter(x => !taken.includes(x));
  return free[h % free.length];
}

/**
 * Pure function. Plan of the n-th landing at a pad: where the ship came from and goes next, why, what it carries, who steps out.
 *
 * @param {number|string} seed - the world seed
 * @param {string} padKey - names the pad
 * @param {number} n - landing number (0, 1, 2 ...)
 * @returns {{n: number, from: object, to: object, reason: string, goods: object[], crew: string[], roles: string[], passenger: boolean}}
 *
 * @example visitPlan("home", "0,0", 0).from.id // "tide" (landing 0 of this pad)
 * @example visitPlan("home", "0,0", 3).crew.length // 2
 * @example visitPlan("home", "0,0", 1).roles.length === visitPlan("home", "0,0", 1).crew.length // true
 * @example visitPlan("home", "0,0", 5).to.id !== visitPlan("home", "0,0", 5).from.id // true
 */
export function visitPlan(seed, padKey, n) {
  const s = seedToInt(`${seed}|${padKey}`), h = salt => hash3(s, n, 0, SALT[salt]);
  const from = PLACES[PLACE_IDS[h("from") % PLACE_IDS.length]];
  const to = PLACES[pickOther(PLACE_IDS, h("to"), [from.id])];
  const reason = from.reasons[h("reason") % from.reasons.length];
  const goods = reason === "research" ? [] : [...from.goods].sort((a, b) => hash3(s, n, a.name.length, SALT.goods) - hash3(s, n, b.name.length, SALT.goods)).slice(0, 2);
  const size = CREW_SIZE[0] + (h("size") % (CREW_SIZE[1] - CREW_SIZE[0] + 1)), roster = rosterOf(seed, padKey), crew = [];
  for (let i = 0; i < size; i++) crew.push(pickOther(roster, hash3(s, n, i, SALT.crew), crew));
  return {n, from, to, reason, goods, crew, roles: ROLES[reason].slice(0, size), passenger: rand01(h("passenger")) < PASSENGER_SHARE && reason !== "mining"};
}
/** Share of landings that take a townsperson aboard as a passenger (the trip home is on the next landing). */
const PASSENGER_SHARE = 0.4;

/**
 * Pure function. A list in words: "a", "a and b", "a, b and c".
 * @param {string[]} items
 * @returns {string}
 * @example listWords(["moon cheese", "moon rock"]) // "moon cheese and moon rock"
 * @example listWords(["a", "b", "c"]) // "a, b and c"
 */
export const listWords = items => items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** Pure function. A sentence starts with a capital letter. @example upFirst("the Moon") // "The Moon" */
export const upFirst = text => text[0].toUpperCase() + text.slice(1);

/**
 * Pure function. What the ship is doing here, in one plain line (the first line of its card and of its crew's).
 *
 * @param {{from: object, reason: string, goods: object[]}} plan
 * @returns {string}
 * @example haulLine(visitPlan("home", "0,0", 0)).length > 20 // true
 * @example haulLine({from: PLACES.moon, reason: "trade", goods: [PLACES.moon.goods[0]]}) // "Hauling moon cheese from the Moon to the market"
 * @example haulLine({from: PLACES.ember, reason: "mining", goods: PLACES.ember.goods}) // "Bringing ember ore and glass down from the Ember Cube"
 * @example haulLine({from: PLACES.frost, reason: "research", goods: []}) // "Carrying ice cores from the Frost Cube to the lab"
 * @example haulLine({from: PLACES.tide, reason: "tourism", goods: []}) // "Showing sightseers from the Tide Cube the Lantern Lands"
 */
export function haulLine({from, reason, goods}) {
  const what = listWords(goods.map(g => g.name));
  if (reason === "trade") return `Hauling ${what} from ${from.word} to the market`;
  if (reason === "mining") return `Bringing ${what} down from ${from.word}`;
  if (reason === "research") return `Carrying ${from.sample} from ${from.word} to the lab`;
  return `Showing sightseers from ${from.word} the Lantern Lands`;
}

/**
 * Pure function. Where the ship goes after this pad and what it takes.
 * @param {{to: object}} plan
 * @returns {string}
 * @example nextLine({to: PLACES.garden}) // "Next stop: the Garden Cube, with iron tools and rope"
 */
export const nextLine = ({to}) => `Next stop: ${to.word}, with ${to.wants}`;
