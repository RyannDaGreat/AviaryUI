/**
 * The rules of Amateria's three machines and the tower's switchboard, as pure functions: the generator, the runtime and the node tests
 * share them, so the same numbers decide what the player sees and what a test proves solvable.
 *
 * Weighbridge: a beam on a pivot; the orb sits one arm to the left, a pan with three slots hangs `hook` arms to the right.
 * Chime Run: five hoops on the orb's track; each hoop is tuned low, middle or high and has to match the phrase the music drum plays.
 * Tumble Board: three rows of flippers (1, 2 and 3 of them); each sends the orb left or right and then turns the other way; three orbs
 * are dropped one after the other and have to land in the bins the plaque names, in that order.
 * Switchboard: three dials, one for each fork of the ride, set to left, straight or right.
 */
import {hash3, rand01} from "../../noise.js";

/** The weight of what a pan slot holds: empty, wood, bronze, lead. */
export const SLOT_WEIGHTS = [0, 1, 3, 9];
/** Names of the slot contents, for plates and messages. */
export const SLOT_NAMES = ["empty", "wood", "bronze", "lead"];
/** The orb's weight in the Weighbridge: one lead, one bronze and two wood. */
export const ORB_WEIGHT = SLOT_WEIGHTS[3] + SLOT_WEIGHTS[2] + 2 * SLOT_WEIGHTS[1];
/** Pan slots, and the notches the pan's hook has (the pan hangs `hook` arms from the pivot; the orb's cradle is one arm on the other side). */
export const PAN_SLOTS = 3, HOOKS = 3;

/**
 * Pure function. Which way the Weighbridge's beam tips.
 *
 * @param {number} hook - 1..HOOKS
 * @param {number[]} slots - what each pan slot holds (indexes into SLOT_WEIGHTS)
 * @returns {-1|0|1} -1 the orb's side is heavier (it goes down), 0 level, 1 the pan's side is heavier
 * @example beamTilt(2, [2, 2, 1]) // 0 (7 times 2 arms equals 14 times 1 arm)
 * @example beamTilt(1, [1, 0, 0]) // -1
 * @example beamTilt(3, [3, 0, 0]) // 1
 */
export function beamTilt(hook, slots) {
  const pan = slots.reduce((sum, s) => sum + SLOT_WEIGHTS[s], 0) * hook;
  return Math.sign(pan - ORB_WEIGHT);
}

/**
 * Pure function. Every setting that levels the beam, as {hook, slots} with slots sorted high to low.
 *
 * @returns {{hook: number, slots: number[]}[]}
 * @example weighSolutions() // [{hook: 2, slots: [2, 2, 1]}]
 */
export function weighSolutions() {
  const out = [], n = SLOT_WEIGHTS.length;
  for (let hook = 1; hook <= HOOKS; hook++) for (let a = n - 1; a >= 0; a--) for (let b = a; b >= 0; b--) for (let c = b; c >= 0; c--) if (beamTilt(hook, [a, b, c]) === 0) out.push({hook, slots: [a, b, c]});
  return out;
}

/** The three pitches of a Chime Run hoop as multiples of the bell's pitch (low, middle, high), and how many hoops there are. */
export const CHIME_PITCHES = [0.667, 1, 1.5], HOOP_COUNT = 5;

/**
 * Pure function. A stable roll in 0..1 for a seed, a purpose and an index.
 * @example roll(1, 2, 3) === roll(1, 2, 3) // true
 */
const roll = (seed, purpose, i) => rand01(hash3(seed, purpose, i, 0x9e37));

/**
 * Pure function. The phrase the music drum plays for a seed: HOOP_COUNT pitches (0 low, 1 middle, 2 high), at least two different ones and not a plain scale up or down.
 *
 * @param {number} seed
 * @returns {number[]}
 * @example chimePhrase(7).length // 5
 */
export function chimePhrase(seed) {
  for (let attempt = 0; ; attempt++) {
    const phrase = Array.from({length: HOOP_COUNT}, (_, i) => Math.floor(roll(seed + attempt, 1, i) * 3));
    const steps = phrase.slice(1).map((v, i) => Math.sign(v - phrase[i]));
    if (new Set(phrase).size >= 2 && !steps.every(s => s >= 0) && !steps.every(s => s <= 0)) return phrase;
  }
}

/**
 * Pure function. How far an orb gets through the hoops.
 *
 * @param {number[]} phrase - what the drum plays @param {number[]} tuning - what each hoop is set to
 * @returns {{passed: number, ok: boolean}} `passed` hoops took the orb; `ok` when all of them did
 * @example chimeRun([0, 2, 1, 1, 2], [0, 2, 0, 1, 2]) // {passed: 2, ok: false}
 */
export function chimeRun(phrase, tuning) {
  const wrong = phrase.findIndex((p, i) => tuning[i] !== p);
  return wrong < 0 ? {passed: phrase.length, ok: true} : {passed: wrong, ok: false};
}

/** Tumble Board: rows of flippers (row r has r + 1), the number of orbs dropped, the number of flippers and of bins. */
export const TUMBLE_ROWS = 3, TUMBLE_ORBS = 3, FLIPPERS = 6, BINS = TUMBLE_ROWS + 1;

/** Pure function. The index of the flipper at a row and column. @example flipperIndex(2, 1) // 4 */
export const flipperIndex = (row, col) => row * (row + 1) / 2 + col;

/**
 * Pure function. Drops the orbs one after the other through the flippers. Each flipper sends an orb right (true) or left (false), then turns round.
 *
 * @param {boolean[]} flips - the starting direction of each flipper (FLIPPERS of them, true is right)
 * @param {number} [orbs]
 * @returns {{bins: number[], paths: number[][][], flips: boolean[]}} the bin each orb lands in; for each orb the [row, col] cells it crossed; the flippers' final state
 * @example tumbleRun([false, false, false, false, false, false], 2).bins // [0, 1]
 * @example tumbleRun([true, true, true, true, true, true], 1).bins // [3]
 */
export function tumbleRun(flips, orbs = TUMBLE_ORBS) {
  const f = [...flips], bins = [], paths = [];
  for (let o = 0; o < orbs; o++) {
    let col = 0;
    const path = [];
    for (let row = 0; row < TUMBLE_ROWS; row++) {
      const i = flipperIndex(row, col);
      path.push([row, col]);
      col += f[i] ? 1 : 0;
      f[i] = !f[i];
    }
    bins.push(col); paths.push(path);
  }
  return {bins, paths, flips: f};
}

/**
 * Pure function. Every starting set of flippers (as a list of 6 booleans) that sends the orbs to the target bins.
 *
 * @param {number[]} target - the bin of each orb
 * @returns {boolean[][]}
 * @example tumbleSolutions([0, 1, 1]).length > 0 // true
 */
export function tumbleSolutions(target) {
  const out = [];
  for (let m = 0; m < 1 << FLIPPERS; m++) {
    const flips = Array.from({length: FLIPPERS}, (_, i) => !!(m >> i & 1));
    if (tumbleRun(flips, target.length).bins.every((b, i) => b === target[i])) out.push(flips);
  }
  return out;
}

/**
 * Pure function. The target bins for a seed: a sequence some set of flippers reaches, using at least two different bins and not the same
 * as what the flippers do when they are all set the same way (so the first guess is wrong).
 *
 * @param {number} seed
 * @returns {number[]}
 * @example tumbleTarget(3).length // 3
 */
export function tumbleTarget(seed) {
  const allLeft = tumbleRun(Array(FLIPPERS).fill(false)).bins.join(), allRight = tumbleRun(Array(FLIPPERS).fill(true)).bins.join();
  for (let attempt = 0; ; attempt++) {
    const target = Array.from({length: TUMBLE_ORBS}, (_, i) => Math.floor(roll(seed + attempt, 2, i) * BINS));
    if (new Set(target).size < 2 || target.join() === allLeft || target.join() === allRight) continue;
    if (tumbleSolutions(target).length > 0) return target;
  }
}

/**
 * Pure function. The true branch at each of the three forks of the ride for a seed (0 left, 1 straight, 2 right): what the machines' glyphs show.
 *
 * @param {number} seed
 * @returns {number[]}
 * @example chooseRoute(5).length // 3
 */
export const chooseRoute = seed => [0, 1, 2].map(i => Math.floor(roll(seed, 3, i) * 3));

/**
 * Pure function. Every seeded value of the Age in one place.
 *
 * @param {number} seed - the world's integer seed
 * @returns {{route: number[], phrase: number[], target: number[]}}
 */
export const puzzleSeeds = seed => ({route: chooseRoute(seed), phrase: chimePhrase(seed), target: tumbleTarget(seed)});
