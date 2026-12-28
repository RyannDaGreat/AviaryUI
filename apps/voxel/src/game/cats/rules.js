/**
 * The rules of the cats that need nothing else (a leaf module: animals.js reads them while it loads): what a cat eats, its names, kittens, gifts, sleep.
 */

/** Items that tame a cat and heal a hurt friend: every fish of gaps/fishing/items.js. */
export const FISH_KEYS = new Set(["raw_fish", "raw_salmon", "cooked_fish", "cooked_salmon"]);

/**
 * Pure function. Whether an item key is a fish (what a cat eats).
 *
 * @param {string|null|undefined} key - item key
 * @returns {boolean}
 * @example isFishFood("raw_salmon") // true
 * @example isFishFood("chop") // false
 * @example isFishFood(undefined) // false
 */
export const isFishFood = key => !!key && FISH_KEYS.has(key);

/** Names given to a friend cat, in order of what is not taken yet. */
export const CAT_NAMES = ["Mittens", "Pumpkin", "Soot", "Noodle", "Biscuit", "Pebble", "Marmalade", "Whisker", "Sable", "Truffle", "Clementine", "Moth"];

/** A cat is a kitten with this chance when it is born into the world, and grows up after this many seconds of life. */
export const KITTEN_CHANCE = 0.2, KITTEN_SECONDS = 600;

/**
 * Near-pure function (random). The variant of a new house cat: its coat and whether it is a kitten.
 *
 * @param {string[]} coats - coat keys to pick from
 * @param {{look?: string, young?: boolean}} [wanted] - fixed values (a saved friend)
 * @param {() => number} [rand] - uniform [0, 1)
 * @returns {{look: string, young: boolean}}
 * @example catVariant(["tabby", "black"], {look: "black", young: true}) // {look: "black", young: true}
 * @example catVariant(["tabby", "black"], {}, () => 0) // {look: "tabby", young: true}
 * @example catVariant(["tabby", "black"], {}, () => 0.99) // {look: "black", young: false}
 */
export function catVariant(coats, wanted = {}, rand = Math.random) {
  if (wanted.look !== undefined && !coats.includes(wanted.look)) throw new Error(`cats: no coat "${wanted.look}"`);
  return {look: wanted.look ?? coats[Math.floor(rand() * coats.length)], young: wanted.young ?? rand() < KITTEN_CHANCE};
}

/** Sleep: after you stood still this long (s) a cat within SLEEP_RANGE blocks curls up. */
export const SLEEPY_AFTER = 12, SLEEP_RANGE = 12;

/** What a cat may bring, as [item key, how many, weight]. */
export const GIFTS = [["feather", 1, 3], ["string", 1, 2], ["fiber", 2, 2], ["raw_fish", 1, 2], ["tuft", 2, 2], ["bone", 1, 1], ["gnome_coin", 1, 1], ["glow_dust", 1, 1]];

/**
 * Pure function. The gift a roll of 0..1 picks from GIFTS (weighted).
 *
 * @param {number} roll - uniform [0, 1)
 * @returns {{key: string, n: number}}
 * @example giftFor(0) // {key: "feather", n: 1}
 * @example giftFor(0.99) // {key: "glow_dust", n: 1}
 */
export function giftFor(roll) {
  let t = roll * GIFTS.reduce((s, g) => s + g[2], 0);
  for (const [key, n, weight] of GIFTS) if ((t -= weight) < 0) return {key, n};
  const [key, n] = GIFTS[GIFTS.length - 1];
  return {key, n};
}

/**
 * Pure function. Whether a cat should be asleep: you have stood still long enough, it is close, and it is not scared or told to sit.
 *
 * @param {{stillFor: number, dist: number, sit: boolean, scared: boolean}} s
 * @returns {boolean}
 * @example wantsSleep({stillFor: 20, dist: 3, sit: false, scared: false}) // true
 * @example wantsSleep({stillFor: 3, dist: 3, sit: false, scared: false}) // false (you only just stopped)
 * @example wantsSleep({stillFor: 20, dist: 30, sit: false, scared: false}) // false (too far to settle by you)
 */
export const wantsSleep = ({stillFor, dist, sit, scared}) => stillFor > SLEEPY_AFTER && dist < SLEEP_RANGE && !sit && !scared;
