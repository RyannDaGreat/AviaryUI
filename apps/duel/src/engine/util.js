/**
 * Small pure helpers shared by the whole engine: seeded random numbers kept inside the game state,
 * deep clone (frozen data is shared, not copied), freezing, and a few array helpers.
 */

const MULBERRY_STEP = 0x6d2b79f5;
const UINT32 = 4294967296;
const CACHE_PREFIX = 95;

/**
 * Near-pure function (advances the RNG stored in `state.rng`). Returns a float in [0, 1).
 * Mulberry32: the whole random state is one uint32, so a game is replayable from its seed and choice list.
 *
 * @param {{rng: number}} state - any object holding an `rng` uint32
 * @returns {number}
 * @example const s = {rng: 1}; rand(s) // 0.627...
 */
export function rand(state) {
  state.rng = (state.rng + MULBERRY_STEP) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / UINT32;
}

/**
 * Near-pure function (advances the RNG). Returns an integer in [0, n).
 *
 * @param {{rng: number}} state
 * @param {number} n - exclusive upper bound, at least 1
 * @returns {number}
 * @example randInt({rng: 7}, 6) // an integer 0..5
 */
export function randInt(state, n) {
  return Math.floor(rand(state) * n);
}

/**
 * Command. Fisher-Yates shuffle of `arr` in place using the state's RNG.
 *
 * @param {{rng: number}} state
 * @param {any[]} arr - mutated
 * @returns {any[]} the same array
 * @example shuffle({rng: 3}, [1, 2, 3, 4]) // some permutation of 1..4
 */
export function shuffle(state, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(state, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Pure function. Deep clone of JSON-like data. Frozen objects are immutable card data and are shared, not
 * copied. Keys that start with _ are caches and are dropped.
 *
 * @param {any} v
 * @returns {any}
 * @example clone({a: [1, {b: 2}], _cache: 9}) // {a: [1, {b: 2}]}
 */
export function clone(v) {
  if (v === null || typeof v !== 'object' || Object.isFrozen(v)) return v;
  if (Array.isArray(v)) {
    const out = new Array(v.length);
    for (let i = 0; i < v.length; i++) out[i] = clone(v[i]);
    return out;
  }
  const out = {};
  for (const k in v) {
    if (k.charCodeAt(0) === CACHE_PREFIX) continue;
    out[k] = clone(v[k]);
  }
  return out;
}

/**
 * Command. Freezes `v` and everything inside it, so `clone` can share it between game states.
 *
 * @param {any} v - mutated (frozen)
 * @returns {any} the same value
 * @example Object.isFrozen(deepFreeze({a: [1]}).a) // true
 */
export function deepFreeze(v) {
  if (v === null || typeof v !== 'object' || Object.isFrozen(v)) return v;
  Object.freeze(v);
  for (const k of Object.keys(v)) deepFreeze(v[k]);
  return v;
}

/**
 * Pure function. Wraps one value or null into an array.
 *
 * @example arr(3) // [3]; arr([1, 2]) // [1, 2]; arr(undefined) // []
 */
export function arr(v) {
  return v === undefined || v === null ? [] : Array.isArray(v) ? v : [v];
}

/**
 * Command. Removes the first occurrence of `x` from `a` in place. Returns whether it was found.
 *
 * @example const a = [1, 2, 3]; removeFrom(a, 2); // a is [1, 3]
 */
export function removeFrom(a, x) {
  const i = a.indexOf(x);
  if (i < 0) return false;
  a.splice(i, 1);
  return true;
}

/**
 * Pure function. 32-bit string hash (FNV-1a).
 *
 * @example hashString('abc') // 440920331
 */
export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Pure function. Counts values: `[a, b, a]` becomes `{a: 2, b: 1}`.
 *
 * @example tally(['x', 'y', 'x']) // {x: 2, y: 1}
 */
export function tally(list) {
  const out = {};
  for (const k of list) out[k] = (out[k] || 0) + 1;
  return out;
}
