const FNV_OFFSET = 2166136261
const FNV_PRIME = 16777619
const UINT32_RANGE = 4294967296
const MULBERRY_STEP = 0x6d2b79f5

/**
 * Pure function. 32-bit FNV-1a hash of a string.
 *
 * @param {string} str
 * @returns {number} unsigned 32-bit integer
 *
 * @example hashString('abc') // 440920331 (stable across runs and machines)
 * @example hashString('abc') === hashString('abc') // true
 */
export function hashString(str) {
  let h = FNV_OFFSET
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, FNV_PRIME)
  }
  return h >>> 0
}

/**
 * Near-pure function (the returned object holds RNG state, advanced by each call). Seeded RNG (mulberry32).
 *
 * @param {number|string} seed - number, or a string that is hashed
 * @returns {{f:()=>number, range:(a:number,b:number)=>number, int:(a:number,b:number)=>number, pick:(arr:any[])=>any, chance:(p:number)=>boolean, sign:()=>number}}
 *   f() is in [0,1); range is [a,b); int is inclusive of a and b; sign is -1 or 1
 *
 * @example const r = makeRng('card-17'); r.int(1, 6) // same value every run for 'card-17'
 * @example makeRng(5).pick(['a','b','c']) // 'b' or whichever the seed gives, always the same
 */
export function makeRng(seed) {
  let s = (typeof seed === 'string' ? hashString(seed) : seed >>> 0) || 1
  const f = () => {
    s = (s + MULBERRY_STEP) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE
  }
  const range = (a, b) => a + f() * (b - a)
  return {
    f,
    range,
    int: (a, b) => Math.floor(range(a, b + 1)),
    pick: (arr) => arr[Math.floor(f() * arr.length)],
    chance: (p) => f() < p,
    sign: () => (f() < 0.5 ? -1 : 1),
  }
}
