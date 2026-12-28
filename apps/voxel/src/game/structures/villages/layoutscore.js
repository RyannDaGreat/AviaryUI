/**
 * Layout variety scores of a village plan: numbers that say how neat and tidy (or how organic) a village is, from the plan's layout alone
 * (houses with a position, facing, size, height, wall and roof) and its street cells. Used by tests/village_organic.mjs to compare the organic
 * planner with the row layout it replaced. Nothing here draws or reads the terrain.
 */
import {localRect, rectsOverlap, growRect} from "../kit.js";
import {meanRun} from "./growth.js";

/** Width (cells) of a distance bin when looking for rings of houses at one distance from the centre, and the number of fullest bins that count as "the rings". */
const RING_BIN = 3, RING_BINS = 2;
/** Two houses count as neighbours in a cluster when the gap between their bodies is at most this many cells. */
const CLUSTER_GAP = 2;

/**
 * Pure function. Shannon entropy in bits of a list of labels.
 *
 * @example entropy(["a", "a", "b", "b"]) // 1
 * @example entropy(["a", "a", "a"]) // 0
 */
export function entropy(labels) {
  const counts = new Map();
  for (const l of labels) counts.set(l, (counts.get(l) ?? 0) + 1);
  return [...counts.values()].reduce((s, n) => s - (n / labels.length) * Math.log2(n / labels.length), 0);
}

/**
 * Pure function. Coefficient of variation (standard deviation over mean) of numbers; 0 for fewer than two numbers or a zero mean.
 *
 * @example cv([2, 4, 4, 4, 5, 5, 7, 9]) // 0.4
 * @example cv([5, 5, 5]) // 0
 */
export function cv(xs) {
  const mean = xs.reduce((s, x) => s + x, 0) / (xs.length || 1);
  if (xs.length < 2 || !mean) return 0;
  return Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length) / mean;
}

/**
 * Pure function. The variety scores of a village layout.
 *
 * @param {object[]} layout - houses: {ox, oz, rot, hw, d, height, wall, roof}
 * @param {number[][]} streets - street cells [[x, z], ...] (outside the square)
 * @param {number[]} centre - [x, z] of the middle of the village (the square)
 * @returns {{houses: number, footprintCV: number, heightCV: number, orientation: number, spacingCV: number, ringShare: number, runLength: number, materials: number, clustered: number}}
 *   footprintCV, heightCV: spread of house area and wall height (more = more varied); orientation: entropy in bits of the facings (max 2);
 *   spacingCV: spread of the distance from each house to its nearest neighbour (low = evenly spaced); ringShare: share of houses in the fullest
 *   distance bins from the centre (high = houses on rings); runLength: mean length of straight street runs (high = straight, gridlike); materials:
 *   entropy in bits of wall and roof pairs; clustered: share of houses with another house within CLUSTER_GAP cells (attached or huddled); attached: share of houses
 *   whose body touches another body (a shared wall, no gap)
 *
 * @example layoutScore([{ox: 0, oz: 0, rot: 0, hw: 1, d: 3, height: 4, wall: "a", roof: "x"}, {ox: 10, oz: 0, rot: 2, hw: 2, d: 5, height: 8, wall: "b", roof: "y"}], [[0, 5], [1, 5]], [5, 5]).orientation // 1
 */
export function layoutScore(layout, streets, centre) {
  const bodies = layout.map(h => localRect(h.ox, h.oz, h.rot, -h.hw, 0, h.hw, h.d - 1));
  const nearest = layout.map((h, i) => Math.min(...layout.filter((_, j) => j !== i).map(o => Math.hypot(o.ox - h.ox, o.oz - h.oz))));
  const bins = new Map();
  for (const h of layout) { const b = Math.floor(Math.hypot(h.ox - centre[0], h.oz - centre[1]) / RING_BIN); bins.set(b, (bins.get(b) ?? 0) + 1); }
  const fullest = [...bins.values()].sort((a, b) => b - a).slice(0, RING_BINS).reduce((s, n) => s + n, 0);
  const attached = bodies.filter((r, i) => bodies.some((o, j) => j !== i && rectsOverlap(growRect(r, 1), o))).length;
  const clustered = bodies.filter((r, i) => bodies.some((o, j) => j !== i && rectsOverlap(growRect(r, CLUSTER_GAP), o))).length;
  return {
    houses: layout.length,
    footprintCV: cv(layout.map(h => (2 * h.hw + 1) * h.d)),
    heightCV: cv(layout.map(h => h.height)),
    orientation: entropy(layout.map(h => h.rot)),
    spacingCV: cv(nearest),
    ringShare: layout.length ? fullest / layout.length : 0,
    runLength: meanRun(streets),
    materials: entropy(layout.map(h => `${h.wall}|${h.roof}`)),
    clustered: layout.length ? clustered / layout.length : 0,
    attached: layout.length ? attached / layout.length : 0,
  };
}
