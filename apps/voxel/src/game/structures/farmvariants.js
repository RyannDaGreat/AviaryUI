/**
 * Variants of the countryside plots (variety295). Before this every camp, orchard, barnyard and windmill of a world was the same picture (a camp had 10 looks in 176, the others one).
 * A recipe is rolled ONCE when the plot is planned, from the plot's seed, and rides on the plan (`plan.recipe`): the drawing in farms.js and camps.js reads it, so a recipe is also what
 * tests and the variety measurement (tests/variety295.mjs) compare. Every variant stays inside the footprint its type always had (farms.js PLATEAU), so plans, claims and neighbours do not move.
 * All functions here are pure.
 */
import {rng} from "../noise.js";

/** Pure function. A random integer in lo..hi (inclusive) from a random float. @example randIn(0.99, 2, 4) // 4 */
const randIn = (x, lo, hi) => lo + Math.floor(x * (hi - lo + 1));
/** Pure function. One element of a list from a random float. @example choice(0.5, ["a", "b"]) // "b" */
const choice = (x, list) => list[Math.floor(x * list.length)];

/** Wool colours of tents and awnings (blocks.js COLORS without gray and black: a dark tent looks like a hole). */
export const TENT_WOOLS = ["white", "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"];
/** How a tent's two colours alternate: stripes along the tent, a checker, or one colour with the other for the trim. */
export const TENT_PATTERNS = ["stripes", "checker", "solid"];
/** Tent shapes: a ridge tent (A-frame), a four-sided pyramid, a lean-to open on its low side. */
export const TENT_SHAPES = ["aframe", "pyramid", "lean"];
/** Ways to sit round a camp fire. */
export const SEATINGS = ["logs", "stones", "benches", "none"];
/** The small things a camp can hold besides tents and fire (two or three are drawn). */
export const CAMP_EXTRAS = ["woodpile", "drying", "supplies", "tripod", "bedroll", "hay"];
/** Traders that set up at a camp (shop kinds, shops/kinds.js): the sort of goods a traveller sells on the road. */
export const CAMP_TRADERS = ["maps", "grocer", "provisions", "smith", "outfitter", "potion", "pets", "lamps", "greengrocer", "fishmonger"];
/** Animals that may lie by the fire (spawn kinds): a dog, a cat, or nothing. */
export const CAMP_ANIMALS = ["dog", "dog", "cat", null];

/**
 * Pure function. The recipe of a camp: one or two tents (shape, size, two colours, pattern), the way people sit at the fire, two or three small extras, a trader and an animal.
 *
 * @param {number} seed - the plot's seed
 * @returns {{tents: Array<{slot: number, shape: string, len: number, a: string, c: string, pattern: string}>, seating: string, extras: string[], trader: string, animal: (string|null)}}
 *   `slot`: 0 = the tent beside the fire's west side, 1 = the tent north-west of it (local frame of the camp)
 * @example campRecipe(123).tents.length // 1
 * @example campRecipe(123).trader // "grocer"
 * @example campRecipe(123).extras // ["woodpile", "drying"]
 */
export function campRecipe(seed) {
  const r = rng(seed ^ 0x3c3c), tents = [];
  const tent = slot => {
    const a = choice(r(), TENT_WOOLS), others = TENT_WOOLS.filter(w => w !== a), c = choice(r(), others);
    return {slot, shape: choice(r(), TENT_SHAPES), len: randIn(r(), 3, 5), a, c, pattern: choice(r(), TENT_PATTERNS)};
  };
  tents.push(tent(0));
  if (r() < 0.45) tents.push(tent(1));
  const seating = choice(r(), SEATINGS), pool = [...CAMP_EXTRAS], extras = [];
  for (let i = randIn(r(), 2, 3); i > 0; i--) extras.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return {tents, seating, extras, trader: choice(r(), CAMP_TRADERS), animal: choice(r(), CAMP_ANIMALS)};
}

/** Tree kinds (nature/trees.js) an orchard may be planted with, as the lists an orchard draws from: apples, cherries, a mixed one, birch and cherry. */
export const ORCHARD_STOCKS = [["orchard"], ["blossom"], ["orchard", "blossom"], ["cloud", "blossom"]];
/** What stands by an orchard's gate: a hay stack, a crate and barrel, flowers, nothing but the path. */
export const ORCHARD_GATES = ["hay", "crates", "flowers", "bare"];

/**
 * Pure function. The recipe of an orchard (the fence is a square 21 wide, the plot's footprint): how many trees on a side, how far apart, which kinds, a crooked or even grid, a
 * gravel path down the middle or not, what stands at the gate, how thick the grass grows.
 *
 * @param {number} seed - the plot's seed
 * @returns {{n: number, spacing: number, stock: string[], jitter: boolean, path: boolean, gate: string, grass: number, half: number}} n x n trees `spacing` apart inside a square of half width `half`
 * @example orchardRecipe(9).n // 2
 */
export function orchardRecipe(seed) {
  const r = rng(seed ^ 0x0c0c), n = randIn(r(), 2, 4), half = randIn(r(), 7, 10);
  return {n, spacing: Math.floor((2 * half - 3) / n), stock: choice(r(), ORCHARD_STOCKS), jitter: r() < 0.5, path: r() < 0.4, gate: choice(r(), ORCHARD_GATES), grass: 0.1 + 0.2 * r(), half};
}

/** Animals of a barnyard's big pen and of its small pen (spawn kinds): the flock, with a different mix per farm. */
export const PEN_FLOCKS = [["sheep", "sheep", "sheep", "goat"], ["goat", "goat", "sheep"], ["sheep", "sheep", "sheep", "sheep", "sheep"], ["horse", "sheep", "sheep"], ["goat", "goat", "goat", "goat"], ["sheep", "goat", "sheep", "goat", "sheep"]];
/** What the small pen holds. */
export const SMALL_PENS = [["horse"], ["horse", "horse"], ["goat", "goat"], ["sheep", "sheep"], ["dog"]];

/**
 * Pure function. The recipe of a barnyard: barn size, house size, the flock in the big pen and the animals in the small pen, whether the barn stands left or right of the well.
 *
 * @param {number} seed - the plot's seed
 * @returns {{barnHw: number, barnD: number, barnSide: number, houseHw: number, houseD: number, flock: string[], small: string[]}} barnSide: +1 barn on +u, -1 on -u
 * @example barnyardRecipe(4).barnSide // -1
 */
export function barnyardRecipe(seed) {
  const r = rng(seed ^ 0x0b0b);
  return {barnHw: randIn(r(), 3, 4), barnD: randIn(r(), 8, 10), barnSide: r() < 0.5 ? 1 : -1, houseHw: randIn(r(), 1, 2), houseD: randIn(r(), 5, 6), flock: choice(r(), PEN_FLOCKS), small: choice(r(), SMALL_PENS)};
}

/**
 * Pure function. The recipe of a windmill: tower radius, height, where the tower steps in, how long the sails are (the lowest blade tip stays above the door), and an index for the wall choice (the drawing maps it into the place's look; the cap is the look's roof).
 *
 * @param {number} seed - the plot's seed
 * @returns {{R: number, H: number, step: number, sail: number, wall: number}} R: half width of the lower tower (the plot's plateau is 9 wide, so 3 or 4 with the doorstep fits); H: wall height
 * @example windmillRecipe(2).H >= 7 // true
 */
export function windmillRecipe(seed) {
  const r = rng(seed ^ 0x0a0a), H = randIn(r(), 8, 13);
  return {R: randIn(r(), 3, 4), H, step: Math.max(4, Math.floor(H / 2)), sail: randIn(r(), 4, Math.min(6, H - 4)), wall: Math.floor(r() * 1e6)};
}
