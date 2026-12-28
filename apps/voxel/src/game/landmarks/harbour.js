/**
 * The rainy harbour city: a bay with a stone quay, and a hillside of terraced city blocks rising from it. Between two block rows a steep
 * stair street climbs one terrace. The ground is a clean function of the local coordinate u (inland), so the plan can build streets and
 * lots on exact heights. Rain is the weather of the whole site (`rain` is 1 inside and ramps to 0 at the footprint edge).
 *
 * Local frame of the site: u runs from the sea inland, w runs along the shore. See toWorld in sites.js.
 */
import {SEA} from "../constants.js";
import {fbm2, smoothstep, lerp} from "../noise.js";
import {noiseFor} from "./common.js";
import {toLocal} from "./sites.js";

/** Ground height of the quay and of the first terrace (top block y). Water reaches SEA, so the quay stands one block above it. */
export const QUAY_Y = SEA + 1;
/** The waterline: the quay edge at this u. The first block row starts at ROW0. */
export const SHORE_U = -80, ROW0 = -74;
/** City block rows: depth of a block, width of the stair street after it, and rise per row (the street has exactly RISE steps, one per cell). */
export const BLOCK_DEPTH = 20, STREET_WIDTH = 4, RISE = 4;
export const PERIOD = BLOCK_DEPTH + STREET_WIDTH, ROWS = 8;
/** Lots along the shore: width of a block along w and of the avenue after it. The city spans CITY_HALF_W either side of w = 0. */
export const LOT_WIDTH = 20, AVENUE_WIDTH = 4, LOT_PERIOD = LOT_WIDTH + AVENUE_WIDTH, COLUMNS = 10;
export const CITY_HALF_W = LOT_PERIOD * COLUMNS / 2;
/** Where the shore bends seaward on both sides (the headlands) and how far. */
const HEADLAND_FROM = 140, HEADLAND_TO = 200, HEADLAND_REACH = 70;
/** Depth of the sea floor below the water line at the quay and the deepest it gets. */
const SEABED_AT_QUAY = 3, SEABED_DEEPEST = 9, SEABED_SLOPE = 0.12;
/** The hill behind the city: ground height at its crest. */
export const CREST_Y = QUAY_Y + RISE * ROWS;

/** Pure function. The u at which row k starts. @example rowStart(0) // -74 */
export const rowStart = k => ROW0 + PERIOD * k;
/** Pure function. The block ground height of row k (top block y). @example rowY(0) // 33 */
export const rowY = k => QUAY_Y + RISE * k;

/**
 * Pure function. The city ground at local u: what lies there and the exact height of the top block.
 *
 * @param {number} u
 * @returns {{kind: "sea"|"quay"|"lot"|"stairs"|"crest", y: number, row: number, step: number}} step is 0..STREET_WIDTH-1 along a stair street
 *
 * @example cityAt(-100).kind // "sea"
 * @example cityAt(-76) // {kind: "quay", y: 33, row: -1, step: 0}
 * @example cityAt(rowStart(2) + 3) // {kind: "lot", y: 41, row: 2, step: 0}
 * @example cityAt(rowStart(2) + BLOCK_DEPTH + 1) // {kind: "stairs", y: 42, row: 2, step: 1}
 */
export function cityAt(u) {
  if (u < SHORE_U) return {kind: "sea", y: QUAY_Y - SEABED_AT_QUAY, row: -1, step: 0};
  if (u < ROW0) return {kind: "quay", y: QUAY_Y, row: -1, step: 0};
  const k = Math.floor((u - ROW0) / PERIOD);
  if (k >= ROWS) return {kind: "crest", y: CREST_Y, row: ROWS, step: 0};
  const s = u - rowStart(k);
  if (s < BLOCK_DEPTH) return {kind: "lot", y: rowY(k), row: k, step: 0};
  const step = s - BLOCK_DEPTH;
  return {kind: "stairs", y: rowY(k) + step + 1, row: k, step};
}

/**
 * Query. The terrain of a harbour site at a world point.
 *
 * @param {object} site
 * @param {number} seed
 * @param {number} x @param {number} z
 * @param {number} hNat - natural height
 * @returns {{h: number, amp: number, strata: boolean, noTrees: boolean, rain: number, u: number, w: number, wild: number}} wild is 0 inside the city and 1 on the free hills
 */
export function shapeHarbour(site, seed, x, z, hNat) {
  const N = noiseFor(seed, "harbour"), [u, w] = toLocal(site, x, z), aw = Math.abs(w), d = Math.hypot(u, w);
  const weight = smoothstep(site.radius - 4, site.radius - 50, d);
  if (weight <= 0) return {h: hNat, amp: 0.25, strata: false, noTrees: false, rain: 0, u, w, wild: 1};
  const wild = smoothstep(CITY_HALF_W + 4, CITY_HALF_W + 36, aw);
  const shoreU = SHORE_U - HEADLAND_REACH * smoothstep(HEADLAND_FROM, HEADLAND_TO, aw) + 4 * N.n2(w / 30, 3);
  let hs;
  if (u < shoreU) hs = QUAY_Y - SEABED_AT_QUAY - Math.min(SEABED_DEEPEST - SEABED_AT_QUAY, (shoreU - u) * SEABED_SLOPE);
  else {
    const city = cityAt(Math.max(u, SHORE_U)).y, slope = QUAY_Y + RISE * Math.max(0, (u - ROW0) / PERIOD);
    const hill = Math.min(CREST_Y, slope) + 3.5 * fbm2(N.n2, x / 60, z / 60, 2);
    hs = lerp(city, hill, wild);
  }
  const h = lerp(hNat, hs + 0.5, weight);
  return {h, amp: 0.1, strata: false, noTrees: true, rain: weight, u, w, wild};
}
