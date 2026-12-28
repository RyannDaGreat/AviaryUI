/*
  Seeded randomness for the games, so a board, a deal or a slope can be rebuilt from its seed (tests, replays).
*/

/**
 * Pure function. A seeded random generator (mulberry32). Each call of the returned function advances its own state
 * and gives a number in [0, 1).
 *
 * Examples:
 *   seededRandom(7)() === seededRandom(7)() // true
 *   seededRandom(7)() < 1 // true
 */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Near-pure function (advances the generator). A whole number in [0, n).
 *
 * Examples:
 *   randomInt(seededRandom(1), 10) // randomInt(seededRandom(1), 10)
 *   randomInt(() => 0.99, 6) // 5
 */
export function randomInt(random, n) {
  return Math.floor(random() * n);
}

/**
 * Near-pure function (advances the generator). A shuffled copy of an array (Fisher-Yates).
 *
 * Examples:
 *   shuffled([1, 2, 3, 4], seededRandom(3)).sort() // [1, 2, 3, 4]
 *   shuffled([1, 2, 3], () => 0) // [2, 3, 1]
 */
export function shuffled(array, random) {
  const out = [...array];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(random, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Pure function. A stable pseudo-random number in [0, 1) for integer coordinates and a seed (for scenery that must
 * look the same every time the view passes over it).
 *
 * Examples:
 *   hash2(3, 4, 1) === hash2(3, 4, 1) // true
 *   hash2(3, 4, 1) === hash2(4, 3, 1) // false
 */
export function hash2(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Query. A fresh seed from the clock and Math.random (for a new game). */
export function freshSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0;
}
