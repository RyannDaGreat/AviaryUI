/**
 * Firework shells as plain data. A shell is a burst of sparks; each spark flies on a closed-form path (drag and gravity), so its place at any
 * time is a formula of its age and nothing is simulated (the graphics card evaluates it, see sparkfield.js). All functions here are pure.
 *
 * A spark: {dir: [x, y, z] unit vector, speed, life, drag, gravity, color: [r, g, b], color2: [r, g, b]|null, change: seconds of age where color
 * becomes color2, flicker: 0|1 (crackle: glitters out), size}. Colours are screen values 0..1.
 */
import {rng} from "../../noise.js";

/** The kinds of shell, in the order a show draws them from. */
export const SHELL_KINDS = ["peony", "willow", "crackle", "ring", "change", "chrysanthemum"];

/** Palettes of a show: lists of [r, g, b]. Every shell takes one or two colours from the palette of its show. */
export const PALETTES = {
  gold: [[1, 0.8, 0.35], [1, 0.62, 0.2], [1, 0.95, 0.7]],
  jewel: [[1, 0.25, 0.3], [0.3, 0.85, 0.45], [0.35, 0.55, 1], [1, 0.85, 0.3], [0.9, 0.4, 1]],
  frost: [[0.7, 0.9, 1], [0.45, 0.65, 1], [1, 1, 1]],
  rose: [[1, 0.45, 0.65], [1, 0.8, 0.85], [1, 0.55, 0.3]],
};

/** Blocks per second the sparks leave a shell at, by kind (willow is slow and long). */
const BURST_SPEED = {peony: 26, willow: 18, crackle: 24, ring: 24, change: 25, chrysanthemum: 28};
/** Drag (per second) and gravity (blocks per second squared) of the sparks of each kind. */
const DRAG = {peony: 1.5, willow: 0.9, crackle: 1.6, ring: 1.5, change: 1.5, chrysanthemum: 1.2};
const GRAVITY = {peony: 7, willow: 13, crackle: 8, ring: 7, change: 7, chrysanthemum: 9};
/** Sparks per shell of each kind (a burst is a ball of points; the count is what the buffer of the spark field has to hold). */
export const SPARK_COUNT = {peony: 150, willow: 120, crackle: 110, ring: 72, change: 150, chrysanthemum: 170};
/** Life of a spark in seconds, base and spread. */
const LIFE = {peony: [1.9, 0.5], willow: [3.6, 0.7], crackle: [2.2, 0.6], ring: [1.9, 0.4], change: [2.3, 0.5], chrysanthemum: [2.4, 0.6]};
/** The size of a spark in blocks (as drawn at one block's distance). */
const SIZE = 1.2;
/** Seconds a shell climbs before it bursts, and how high above the launch the burst is (base and spread, blocks). */
export const RISE = {time: [1.5, 0.5], height: [46, 22]};
/** Where in its life a "change" spark swaps to its second colour. */
const CHANGE_AT = 0.42;

/** Pure function. The cross product of two vectors. @example cross([1, 0, 0], [0, 1, 0]) // [0, 0, 1] */
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Pure function. A point on the unit sphere by two numbers in [0, 1) (evenly spread by area).
 *
 * @example sphereDir(0.5, 0)[1] // 1 (the pole)
 * @example Math.hypot(...sphereDir(0.3, 0.7)).toFixed(3) // "1.000"
 */
export function sphereDir(a, b) {
  const y = 1 - 2 * b, r = Math.sqrt(Math.max(0, 1 - y * y)), t = a * 2 * Math.PI;
  return [Math.cos(t) * r, y, Math.sin(t) * r];
}

/**
 * Pure function. The sparks of one shell, deterministic from its seed.
 *
 * @param {string} kind - one of SHELL_KINDS
 * @param {number} seed - uint32
 * @param {number[][]} colours - one or two [r, g, b]; a second colour is used by "change" (and as a second ring)
 * @returns {Array<{dir: number[], speed: number, life: number, drag: number, gravity: number, color: number[], color2: number[]|null, change: number, flicker: number, size: number}>}
 *
 * @example sparksOf("peony", 5, [[1, 0, 0]]).length // 150
 * @example Math.abs(sparksOf("ring", 5, [[1, 0, 0]]).reduce((sum, s) => sum + s.dir[0], 0)) < 1e-9 // true (a ring is symmetric about its middle)
 * @example sparksOf("change", 5, [[1, 0, 0], [0, 0, 1]])[0].color2 // [0, 0, 1]
 */
export function sparksOf(kind, seed, colours) {
  if (!SPARK_COUNT[kind]) throw new Error(`firework: unknown shell kind "${kind}"`);
  const r = rng(seed), n = SPARK_COUNT[kind], [lifeBase, lifeSpread] = LIFE[kind], out = [];
  const [c1, c2 = c1] = colours;
  // a ring is a circle in a plane with a random normal `axis`: e1 and e2 span the plane
  const axis = norm([r() * 2 - 1, r() * 0.6 + 0.4, r() * 2 - 1]), e1 = norm(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(axis, e1);
  for (let i = 0; i < n; i++) {
    let dir = sphereDir(r(), r());
    if (kind === "ring") { const a = (i / n) * 2 * Math.PI; dir = e1.map((c, k) => c * Math.cos(a) + e2[k] * Math.sin(a)); }
    const speed = BURST_SPEED[kind] * (kind === "chrysanthemum" ? 0.75 + r() * 0.5 : 0.88 + r() * 0.24);
    out.push({
      dir, speed, life: lifeBase + (r() - 0.5) * lifeSpread, drag: DRAG[kind], gravity: GRAVITY[kind],
      color: kind === "peony" && i % 3 === 0 ? c2 : c1, color2: kind === "change" ? c2 : null, change: kind === "change" ? CHANGE_AT : 0,
      flicker: kind === "crackle" ? 1 : 0, size: SIZE * (kind === "willow" ? 0.8 : 1),
    });
  }
  return out;
}

/** Pure function. A vector scaled to length one. @example norm([3, 0, 4]) // [0.6, 0, 0.8] */
export const norm = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };

/**
 * Pure function. Where a spark is at an age (the closed form of flight with drag k and gravity g).
 *
 * @param {number[]} origin - [x, y, z] of the burst
 * @param {number[]} velocity - [x, y, z] initial velocity, blocks per second
 * @param {number} drag - per second
 * @param {number} gravity - blocks per second squared, downward
 * @param {number} age - seconds
 * @returns {number[]}
 *
 * @example sparkAt([0, 10, 0], [10, 0, 0], 1, 0, 1000)[0] // 10 (drag stops it: the limit is v / k)
 * @example sparkAt([0, 10, 0], [0, 0, 0], 1, 10, 0)[1] // 10
 * @example sparkAt([0, 10, 0], [0, 0, 0], 1, 10, 1000)[1] // -9980 (falls at the terminal speed g / k = 10 blocks per second after a second of speeding up)
 */
export function sparkAt(origin, velocity, drag, gravity, age) {
  const k = drag, e = 1 - Math.exp(-k * age);
  return [origin[0] + velocity[0] * e / k, origin[1] + velocity[1] * e / k - (gravity / k) * (age - e / k), origin[2] + velocity[2] * e / k];
}
