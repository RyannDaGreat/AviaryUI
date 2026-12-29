/** A small stable hash of integers, shared by the schedule, the kids' games and the weather rule (no module of the world draws random numbers: the same inputs always give the same day). */

/** Pure function. A small stable hash of integers to 0..1. @example hash01(7, 3) === hash01(7, 3) // true */
export function hash01(a, b = 0) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
