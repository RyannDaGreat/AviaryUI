/**
 * Rope bridges. A bridge is a straight plank deck along x or z with rope rails, posts, a gate at each end, a slight sag in the
 * middle and (sometimes) a broken stretch. The natural search finds the narrowest canyon crossing in a cell from the seed alone.
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {hash3, rng, lerp} from "../noise.js";
import {stairId, randInt} from "./kit.js";

/** A canyon cell counts as a gap when the canyon floor is at least this far below the rim. */
const GAP_DEPTH = 6;
/** Narrowest and widest gap a natural bridge spans, in blocks. */
const GAP_MIN = 5, GAP_MAX = 44;
/** Candidate crossing lines tried per cell, and the stride of the quick canyon probe. */
const LINES = 16, PROBE_STRIDE = 12;
/** The deck starts and ends this many blocks onto land beyond the canyon edge. */
const LAND = 2;
/** Posts stand every this many deck cells. */
const POST_EVERY = 4;
/** Ends of a bridge may differ at most this much in height. */
const MAX_END_DROP = 5;
/** Gates at the ends are this tall (posts), lanterns sit on top. */
const GATE_HEIGHT = 4;
/** Margin kept inside the cell when scanning, so the bridge never leaves it. */
const CELL_MARGIN = 10;
/** The deck may reach this far outside the scanned range (still inside the cell margin). */
const LAND_SLACK = 6;
/** Chance a bridge has a broken stretch, and its length range. */
const BROKEN_CHANCE = 0.3, BROKEN_MIN = 1, BROKEN_MAX = 3;
const SALT = 7200;

/**
 * Pure function. The deck heights along a bridge: a straight line between the end heights, a sag in the middle, then limited to
 * a slope of one block per cell (the lower envelope, so the deck only ever dips).
 *
 * @param {number} hA - ground y at the start
 * @param {number} hB - ground y at the end
 * @param {number} n - number of deck cells
 * @param {number} sag - blocks the middle drops
 * @returns {number[]} y of the deck cell at each position
 *
 * @example deckHeights(60, 60, 9, 2) // [60, 59, 58, 58, 58, 58, 58, 59, 60]
 * @example deckHeights(60, 64, 5, 0) // [60, 61, 62, 63, 64]
 */
export function deckHeights(hA, hB, n, sag) {
  const h = Array.from({length: n}, (_, i) => {
    const t = n === 1 ? 0 : i / (n - 1);
    return Math.round(lerp(hA, hB, t)) - Math.round(sag * 4 * t * (1 - t));
  });
  h[0] = hA; h[n - 1] = hB;
  for (let i = 1; i < n; i++) h[i] = Math.min(h[i], h[i - 1] + 1);
  for (let i = n - 2; i >= 0; i--) h[i] = Math.min(h[i], h[i + 1] + 1);
  return h;
}

/**
 * Query. Whether (x, z) is the deep part of a canyon.
 *
 * @param {object} gen
 * @param {number} x
 * @param {number} z
 */
const isGap = (gen, x, z) => { const p = gen.profile(x, z); return p.canF > 0 && p.h - p.canFloor >= GAP_DEPTH; };

/**
 * Query. Plans a bridge: pure in the spec; reads ground heights from the generator.
 *
 * @param {object} gen
 * @param {{axis: number, c: number, a: number, b: number, width: number, broken: ?{at: number, len: number}, sag: number}} spec
 *   axis 0 runs along x (lateral coordinate is z), axis 1 along z; c lateral centre; a..b inclusive deck cells; width 2 or 3
 * @returns {{rect: number[], parts: object[], kind: string, spec: object}}
 */
export function planBridge(gen, spec) {
  const {axis, c, a, b, width, broken, sag, hA, hB} = spec;
  const n = b - a + 1, heights = deckHeights(hA, hB, n, sag);
  const lo = width === 3 ? -1 : 0, hi = width === 3 ? 1 : 1;  // deck lateral range; rails sit at lo - 1 and hi + 1
  const at = (i, l) => axis === 0 ? [a + i, c + l] : [c + l, a + i];
  const rect = axis === 0 ? [a - 1, c + lo - 2, b + 1, c + hi + 2] : [c + lo - 2, a - 1, c + hi + 2, b + 1];
  const isBroken = i => broken && i >= broken.at && i < broken.at + broken.len;
  const toward = axis === 0 ? [1, 3] : [2, 0];        // facing along the deck forward, backward
  const draw = bd => {
    for (let i = 0; i < n; i++) {
      const y = heights[i];
      const prev = i > 0 ? heights[i - 1] : y, next = i < n - 1 ? heights[i + 1] : y;
      for (let l = lo; l <= hi; l++) {
        const [x, z] = at(i, l);
        if (!bd.inside(x, z)) continue;
        bd.fill(x, y + 1, z, x, y + GATE_HEIGHT + 1, z, 0, id => id !== 0);
        if (isBroken(i)) continue;
        // a step up between cells becomes a stair on the higher cell, climbing away from the lower one
        if (y > prev) bd.set(x, y, z, stairId("oak_planks", toward[0]));
        else if (y > next) bd.set(x, y, z, stairId("oak_planks", toward[1]));
        else bd.set(x, y, z, ID.bridge_plank);
      }
      for (const l of [lo - 1, hi + 1]) {
        const [x, z] = at(i, l);
        if (!bd.inside(x, z)) continue;
        bd.fill(x, y + 1, z, x, y + GATE_HEIGHT + 1, z, 0, id => id !== 0);
        const post = i % POST_EVERY === 0 || i === n - 1;
        if (post) bd.fill(x, y - 1, z, x, y + 2, z, ID.oak_log);
        else if (!isBroken(i)) bd.set(x, y + 1, z, ID.rope_rail);
      }
    }
    // gates: tall posts and a lintel at the first and last deck cell with a full cell of rail
    for (const i of [0, n - 1]) {
      const y = heights[i];
      for (const l of [lo - 1, hi + 1]) {
        const [x, z] = at(i, l);
        bd.fill(x, y + 1, z, x, y + GATE_HEIGHT, z, ID.oak_log);
        bd.set(x, y + GATE_HEIGHT + 1, z, ID.lantern);
      }
      for (let l = lo - 1; l <= hi + 1; l++) { const [x, z] = at(i, l); bd.set(x, y + GATE_HEIGHT, z, ID.oak_planks); }
    }
  };
  return {kind: "bridge", rect, spec, heights, parts: [{rect, draw}]};
}

/**
 * Query. Finds the narrowest canyon crossing inside a cell, or null when there is none.
 *
 * @param {object} gen
 * @param {number} ix - cell x
 * @param {number} iz - cell z
 * @param {number} cell - cell size in blocks
 * @returns {object|null} bridge spec for planBridge
 */
export function findCrossing(gen, ix, iz, cell) {
  const x0 = ix * cell, z0 = iz * cell;
  // quick reject: no deep canyon cell on a coarse lattice
  let canyon = false;
  for (let z = z0; z < z0 + cell && !canyon; z += PROBE_STRIDE) for (let x = x0; x < x0 + cell; x += PROBE_STRIDE) if (isGap(gen, x, z)) { canyon = true; break; }
  if (!canyon) return null;
  const rnd = rng(hash3(gen.seed, ix, iz, SALT));
  let best = null;
  for (let k = 0; k < LINES; k++) {
    const axis = k % 2, c = (axis === 0 ? z0 : x0) + CELL_MARGIN + Math.floor(rnd() * (cell - 2 * CELL_MARGIN));
    const s0 = (axis === 0 ? x0 : z0) + CELL_MARGIN, s1 = (axis === 0 ? x0 : z0) + cell - CELL_MARGIN;
    const cellAt = s => axis === 0 ? [s, c] : [c, s];
    // first gap run that fits
    let s = s0;
    while (s < s1) {
      if (!isGap(gen, ...cellAt(s))) { s++; continue; }
      const start = s;
      while (s < s1 && isGap(gen, ...cellAt(s))) s++;
      const len = s - start;
      if (s >= s1 || start <= s0 || len < GAP_MIN || len > GAP_MAX) continue;
      if (best && len >= best.gap) continue;
      const a = start - 1 - LAND, b = s + LAND;
      if (a < s0 - LAND_SLACK || b > s1 + LAND_SLACK) continue;
      const hA = gen.surfaceY(...cellAt(a)), hB = gen.surfaceY(...cellAt(b));
      if (hA < SEA + 1 || hB < SEA + 1 || Math.abs(hA - hB) > MAX_END_DROP) continue;
      best = {axis, c, a, b, hA, hB, gap: len};
    }
  }
  if (!best) return null;
  const r2 = rng(hash3(gen.seed, ix, iz, SALT + 1));
  const n = best.b - best.a + 1;
  best.width = r2() < 0.7 ? 3 : 2;
  best.sag = best.gap >= 8 ? randInt(r2(), 1, 2) + (best.gap > 24 ? 1 : 0) : 0;
  best.broken = r2() < BROKEN_CHANCE ? {at: Math.floor(n / 3) + Math.floor(r2() * (n / 3)), len: randInt(r2(), BROKEN_MIN, BROKEN_MAX)} : null;
  return best;
}
