/**
 * Terrain probes for placing vignettes: pure questions about the ground ("is this a flat dry meadow?", "does the ground fall away to the
 * west here?", "is there open water ahead?"). They read the terrain through a `Survey`: the ground heights of a cell on a lattice, taken
 * once and shared by every scene type that tries the cell, with `gen.surfaceY` behind it for any other point. A survey is a pure function of
 * (seed, cell), so a vignette can be planned in a worker or on the main thread and both reach the same answer.
 */
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {STEP} from "../structures/kit.js";
import {hash3} from "../noise.js";

/** Blocks above the sea a standing spot needs, so a shore is not a meadow. */
export const DRY_MARGIN = 2;
/** Spacing of the survey lattice in blocks. Probe distances that are multiples of it (4, 8, 12 ...) hit the cache. */
export const LATTICE = 4;
/** Biomes with a green grass top, where a meadow scene looks right. */
export const GRASS_BIOMES = [BIOME.FLATS, BIOME.WOODS, BIOME.BLOOM, BIOME.WEALD, BIOME.DELL, BIOME.GLADE, BIOME.SAVANNA, BIOME.TAIGA, BIOME.NEEDLE];

/** Pure function. Samples of a centre plus one ring of eight points. @example ringPoints(0, 0, 4).length // 9 */
export const ringPoints = (x, z, r) => [[x, z], ...Array.from({length: 8}, (_, i) => [Math.round(x + Math.cos(i * Math.PI / 4) * r), Math.round(z + Math.sin(i * Math.PI / 4) * r)])];

/** Pure function. The upper median of a list. @example medianOf([5, 1, 9]) // 5 */
export const medianOf = ys => [...ys].sort((a, b) => a - b)[Math.floor(ys.length / 2)];

/** Pure function. The spread of a list of heights. @example spreadOf([3, 9, 5]) // 6 */
export const spreadOf = ys => Math.max(...ys) - Math.min(...ys);

/**
 * A survey of one cell: ground heights on a lattice inside `bounds`, computed on first use.
 */
export class Survey {
  /**
   * @param {object} gen - terrain generator
   * @param {number[]} bounds - [x0, z0, x1, z1] inclusive; lattice points start at x0, z0
   */
  constructor(gen, bounds) {
    this.gen = gen; this.bounds = bounds;
    this.nx = Math.floor((bounds[2] - bounds[0]) / LATTICE) + 1; this.nz = Math.floor((bounds[3] - bounds[1]) / LATTICE) + 1;
    this.cache = new Int16Array(this.nx * this.nz).fill(-1);
  }

  /** Query. Ground height (y of the top terrain block) at a column: from the lattice cache when the point is on it. */
  y(x, z) {
    const i = (x - this.bounds[0]) / LATTICE, j = (z - this.bounds[1]) / LATTICE;
    if (Number.isInteger(i) && Number.isInteger(j) && i >= 0 && j >= 0 && i < this.nx && j < this.nz) {
      const k = j * this.nx + i;
      if (this.cache[k] < 0) this.cache[k] = this.gen.surfaceY(x, z);
      return this.cache[k];
    }
    return this.gen.surfaceY(x, z);
  }

  /** Query. Whether a column is open dry land: not sea, not a canyon, not a floating island, at least DRY_MARGIN above the sea. */
  dry(x, z) {
    const p = this.gen.profile(x, z);
    return p.biome !== BIOME.BAY && p.canF === 0 && !p.isl && !p.lm && this.y(x, z) >= SEA + DRY_MARGIN; // p.lm: inside a landmark
  }

  /**
   * Query. The lattice points in a shuffled order that depends only on `rnd` (so the same cell always tries sites in the same order).
   *
   * @param {() => number} rnd
   * @returns {Array<[number, number]>} [x, z] pairs
   */
  points(rnd) {
    const out = [];
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) out.push([this.bounds[0] + i * LATTICE, this.bounds[1] + j * LATTICE]);
    for (let k = out.length - 1; k > 0; k--) { const m = Math.floor(rnd() * (k + 1)); [out[k], out[m]] = [out[m], out[k]]; }
    return out;
  }

  /**
   * Query. First site `accept(x, z)` returns, scanning the lattice in shuffled order; null when none does. A view of the survey (`Object.create(sv)`
   * with a `reject(x, z)` function, see plan.js) skips the sites that function refuses, so a site is found among the CLEAR places, not found and
   * then refused.
   */
  find(rnd, accept) {
    for (const [x, z] of this.points(rnd)) { const hit = accept(x, z); if (hit && !this.reject?.(hit.x ?? x, hit.z ?? z)) return hit; }
    return null;
  }
}

/** Query (cached per generator and cell). The survey of a cell's bounds. */
const surveys = new WeakMap();
export function surveyOf(gen, bounds) {
  if (!surveys.has(gen)) surveys.set(gen, new Map());
  const memo = surveys.get(gen), key = bounds.join(",");
  if (!memo.has(key)) { if (memo.size > 400) memo.clear(); memo.set(key, new Survey(gen, bounds)); }
  return memo.get(key);
}

/**
 * Query. A dry, flat pad: ground heights on a centre plus a ring, or null when any point is wet, in a canyon, or the spread is too big.
 *
 * @param {Survey} sv @param {number} x @param {number} z - middle
 * @param {number} r - ring radius in blocks
 * @param {number} maxSpread - the most the heights may differ
 * @returns {{L: number, spread: number}|null} L is the median ground height
 */
export function flatPad(sv, x, z, r, maxSpread) {
  const ys = [];
  for (const [px, pz] of ringPoints(x, z, r)) {
    if (!sv.dry(px, pz)) return null;
    ys.push(sv.y(px, pz));
  }
  const spread = spreadOf(ys);
  return spread > maxSpread ? null : {L: medianOf(ys), spread};
}

/** Query. Whether the biome at a column is in a list. */
export const biomeIn = (sv, x, z, list) => list.includes(sv.gen.profile(x, z).biome);

/**
 * Query. Walks from (x, z) along a facing and finds where the ground falls away: the first step whose ground is at least `drop` lower than
 * the start. Returns how many steps that is, so the cliff edge is the cell just before it.
 *
 * @param {Survey} sv @param {number} x @param {number} z - start (a standing spot)
 * @param {number} facing - 0 n, 1 e, 2 s, 3 w
 * @param {number} reach - the most steps to walk
 * @param {number} drop - how much lower the ground must be
 * @returns {{steps: number, depth: number}|null}
 */
export function edgeAhead(sv, x, z, facing, reach, drop) {
  const h0 = sv.y(x, z), [dx, dz] = STEP[facing];
  for (let k = 1; k <= reach; k++) {
    const h = sv.y(x + dx * k, z + dz * k);
    if (h <= h0 - drop) return {steps: k, depth: h0 - h};
    if (h > h0 + 1) return null;
  }
  return null;
}

/**
 * Query. Whether the view along a facing is open: the ground at each distance stays lower than the standing height minus `clear` (or is sea).
 *
 * @param {Survey} sv @param {number} x @param {number} z @param {number} L - standing ground height
 * @param {number} facing @param {number[]} distances - blocks ahead to test @param {number} clear - how far below L the ground must be
 */
export function openView(sv, x, z, L, facing, distances, clear) {
  const [dx, dz] = STEP[facing];
  return distances.every(d => sv.y(x + dx * d, z + dz * d) <= L - clear);
}

/**
 * Query. Open water ahead: the first step along a facing where the ground is under the sea, provided water goes on for `run` more blocks.
 *
 * @param {Survey} sv @param {number} x @param {number} z - a shore spot
 * @param {number} facing @param {number} reach - the most steps to the water's edge @param {number} run - blocks of water needed beyond the edge
 * @returns {number|null} steps to the first water cell, or null
 */
export function waterAhead(sv, x, z, facing, reach, run) {
  const [dx, dz] = STEP[facing];
  for (let k = 1; k <= reach; k++) {
    if (sv.y(x + dx * k, z + dz * k) >= SEA) continue;
    for (let j = 2; j <= run; j += 2) if (sv.y(x + dx * (k + j), z + dz * (k + j)) >= SEA) return null;
    return k;
  }
  return null;
}

/**
 * Query. A hill top: the ground at the centre is at least `rise` above every point of a ring, and flat within 3 blocks (up to `spread`).
 *
 * @param {Survey} sv @param {number} x @param {number} z
 * @param {number} ringR - radius of the ring to compare with
 * @param {number} rise - how much higher the top must be than the ring's highest point (negative allows a plateau)
 * @param {number} [spread] - the most the ground within 3 blocks may differ
 * @returns {{L: number}|null}
 */
export function hillTop(sv, x, z, ringR, rise, spread = 2) {
  const ring = ringPoints(x, z, ringR).slice(1).map(([px, pz]) => sv.y(px, pz)), h = sv.y(x, z);
  if (h - Math.max(...ring) < rise) return null;
  const pad = flatPad(sv, x, z, 3, spread);
  return pad ? {L: pad.L} : null;
}

/**
 * Query. The facings from which a visitor can stand `distance` blocks in front of a scene and still be on its level: the ground there is no more than
 * `below` under the pad and no more than `above` over it (a scene seen from the foot of a cliff, or from a drop, cannot be arrived at).
 *
 * @param {Survey} sv @param {number} x @param {number} z - the scene's middle @param {number} L - its ground height
 * @param {number} distance - how far the view spot is from the middle (blocks)
 * @param {number} [below] @param {number} [above]
 * @returns {number[]} facings, in order 0..3
 */
export function levelFacings(sv, x, z, L, distance, below = 3, above = 1) {
  return [0, 1, 2, 3].filter(f => {
    const [dx, dz] = STEP[f], y = sv.y(x + dx * distance, z + dz * distance);
    return y >= L - below && y <= L + above;
  });
}

/** Biomes of snow and ice, for winter scenes. */
export const SNOW_BIOMES = [BIOME.FROST, BIOME.PEAKS];

/**
 * Query. A site on open dry ground: a pad of radius `r` flat within `spread`, in one of `biomes`, scanning the survey in a shuffled order.
 *
 * @param {Survey} sv @param {() => number} rnd
 * @param {object} o
 * @param {number} o.r - pad radius @param {number} [o.spread] - the most the ground may differ
 * @param {number[]} [o.biomes] - allowed biomes (default: green meadows and woods)
 * @param {number|(() => number)} [o.rot] - facing, or a function that picks one (default: random)
 * @param {(x: number, z: number, L: number) => boolean} [o.test] - an extra test on the pad
 * @returns {{x: number, z: number, L: number, rot: number}|null}
 */
export function groundSite(sv, rnd, {r, spread = 2, biomes = GRASS_BIOMES, rot = () => Math.floor(rnd() * 4), test = () => true}) {
  return sv.find(rnd, (x, z) => {
    if (!biomeIn(sv, x, z, biomes)) return null;
    const pad = flatPad(sv, x, z, r, spread);
    if (!pad || !test(x, z, pad.L)) return null;
    return {x, z, L: pad.L, rot: typeof rot === "function" ? rot() : rot};
  });
}

/** Pure function. A deterministic random in [0, 1) from a seed and two integers. @example hashRand(1, 2, 3) < 1 // true */
export const hashRand = (seed, a, b) => hash3(seed, a, b, 8300) / 4294967296;
