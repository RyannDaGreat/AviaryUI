/**
 * Occlusion: how a sound that does not have a clear line to the listener is changed. Sound through blocks loses level and highs by
 * the materials in the way (materials.js). Sound that can find a way around (a door, a window, a corner) takes that path instead:
 * it is longer (quieter) and bent (duller), and the quieter of the two options wins.
 *
 * The detour search is one bend: waypoints on a grid across the obstruction, each tested with two segment traces.
 *
 * Budget rails (living-world plan D1): a blocked sound can trace ~105 segments in the detour search, so many calling creatures behind a
 * wall would eat the frame. Results are cached per 2-block cell of the source (relative to the listener's cell) for CACHE_SECONDS, and the
 * detour search runs only when its expected cost still fits in this frame's `budgetMs`; otherwise a sound takes the straight line through the
 * wall, uncached, so the next frame can still find its way around (the first sound of a frame may always search, so a slow machine
 * still finds doors). `frameMs()` is the time the last frame spent here.
 */
import {segmentLoss} from "./rays.js";

/** Largest total loss in dB. Beyond it the sound is already inaudible next to the ambience; it also keeps the filter maths finite. */
const MAX_LOSS_DB = 42;
/** Muffling cutoff with nothing in the way, and the lowest cutoff muffling can reach (Hz). */
const OPEN_CUTOFF = 16000, MIN_CUTOFF = 220;
/** Detour waypoints sit on a grid across the obstruction: this many blocks to each side along the horizontal perpendicular, and these vertical offsets from its middle. */
const SIDE_REACH = 6;
const RISES = [-1, 0, 1, 2];
/** Bending loss of a detour: dB per radian of bend, and octaves of low-pass per radian (diffraction passes the lows and loses the highs). */
const BEND_DB_PER_RAD = 5, BEND_OCTAVES_PER_RAD = 1.1;
/** Extra dB a detour costs per 100% of path length it adds over the straight line. */
const DETOUR_DB_PER_STRETCH = 6;
/** Waypoints are not worth testing when the sound is closer than this (blocks): nothing fits between. */
const MIN_DETOUR_DISTANCE = 2;
/** Cache: cell size (blocks), how long a result holds (s: walls rarely change faster), and the bits per axis of a relative cell in the key. */
const CACHE_CELL = 2, CACHE_SECONDS = 0.5, KEY_BITS = 10, KEY_HALF = 1 << (KEY_BITS - 1);
/** Milliseconds of occlusion work per frame after which detour searches wait for the next frame (plan D1 ceiling). */
export const OCCLUSION_BUDGET_MS = 0.2;
/** A search starts only when its expected cost still fits: the expected cost follows measured searched calls with this weight per call. */
const COST_FOLLOW = 0.2;
const CLEAR = Object.freeze({gain: 1, cutoff: Infinity, blocked: 0, detour: false});

/**
 * Pure function. Level factor and low-pass cutoff for a loss in dB and muffling octaves.
 *
 * @param {number} loss - dB (positive)
 * @param {number} muffle - octaves
 * @returns {{gain: number, cutoff: number}} gain: linear factor; cutoff: Hz (Infinity when nothing is changed)
 * @example toFilter(0, 0) // {gain: 1, cutoff: Infinity}
 * @example toFilter(20, 2) // {gain: 0.1, cutoff: 4000}
 */
export function toFilter(loss, muffle) {
  if (loss <= 0 && muffle <= 0) return {gain: 1, cutoff: Infinity};
  return {gain: 10 ** (-Math.min(loss, MAX_LOSS_DB) / 20), cutoff: Math.max(MIN_CUTOFF, OPEN_CUTOFF / 2 ** muffle)};
}

/**
 * Query. Makes the occlusion function for a world.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {{solid: Uint8Array, loss: Float32Array, muffle: Float32Array}} tables
 * @param {{budgetMs?: number, clock?: () => number}} [opts] - budgetMs: detour work per frame (Infinity = no rail); clock: ms (performance.now)
 * @returns {{occlude: (sx: number, sy: number, sz: number, lx: number, ly: number, lz: number) => {gain: number, cutoff: number, blocked: number, detour: boolean}, rays: () => number, frame: () => void, frameMs: () => number}}
 *   occlude: sound at s heard at l -> {gain, cutoff (Infinity = no filter), blocked (blocks on the straight line), detour (a way around was used)} (cached results are shared: read only);
 *   rays: segments traced so far; frame: call once per frame (starts a new budget); frameMs: ms the last frame spent in occlude
 */
export function createOcclusion(getBlock, tables, {budgetMs = OCCLUSION_BUDGET_MS, clock = () => performance.now()} = {}) {
  const a = {loss: 0, muffle: 0, blocks: 0, mid: [0, 0, 0]}, b = {loss: 0, muffle: 0, blocks: 0, mid: [0, 0, 0]};
  let traced = 0, spent = 0, lastMs = 0, searchMs = 0, cacheAt = -Infinity, lcx = NaN, lcy = NaN, lcz = NaN; // lc*: the listener cell the cache is for
  const cache = new Map();
  const cell = v => Math.floor(v / CACHE_CELL);
  /** Query. Cache key of a source cell relative to the listener cell (NaN when too far apart to pack: not cached). */
  const keyOf = (sx, sy, sz, lx, ly, lz) => {
    const dx = cell(sx) - cell(lx) + KEY_HALF, dy = cell(sy) - cell(ly) + KEY_HALF, dz = cell(sz) - cell(lz) + KEY_HALF, top = 2 * KEY_HALF;
    return dx < 0 || dy < 0 || dz < 0 || dx >= top || dy >= top || dz >= top ? NaN : (dx * top + dy) * top + dz;
  };
  const trace = (out, ax, ay, az, bx, by, bz) => { traced++; return segmentLoss(getBlock, tables.solid, tables.loss, tables.muffle, ax, ay, az, bx, by, bz, out); };

  /** Query. Best one-bend detour as {loss, muffle} or null: waypoints on a grid across the obstruction (doors, windows and corners show up as clear ones). */
  function detour(sx, sy, sz, lx, ly, lz, direct, mid) {
    const dx = sx - lx, dz = sz - lz, flat = Math.hypot(dx, dz), px = flat > 1e-6 ? -dz / flat : 1, pz = flat > 1e-6 ? dx / flat : 0;
    let best = null, bestScore = Infinity;
    for (let side = -SIDE_REACH; side <= SIDE_REACH; side++) for (const rise of RISES) {
      const wx = mid[0] + px * side, wy = mid[1] + rise, wz = mid[2] + pz * side;
      if (tables.solid[getBlock(Math.floor(wx), Math.floor(wy), Math.floor(wz))] === 1) continue; // a waypoint inside a block is no waypoint
      trace(a, lx, ly, lz, wx, wy, wz);
      if (a.blocks > 0) continue;
      trace(b, wx, wy, wz, sx, sy, sz);
      if (b.blocks > 0) continue;
      const leg = Math.hypot(wx - lx, wy - ly, wz - lz), far = Math.hypot(sx - wx, sy - wy, sz - wz);
      const stretch = (leg + far) / direct - 1;
      const cosBend = ((wx - lx) * (sx - wx) + (wy - ly) * (sy - wy) + (wz - lz) * (sz - wz)) / (leg * far + 1e-9);
      const bend = Math.acos(Math.max(-1, Math.min(1, cosBend))); // radians the path turns at the waypoint; 0 when the two legs are in line
      const loss = DETOUR_DB_PER_STRETCH * Math.max(0, stretch) + BEND_DB_PER_RAD * bend, muffle = BEND_OCTAVES_PER_RAD * bend;
      if (loss < bestScore) { bestScore = loss; best = {loss, muffle}; }
    }
    return best;
  }

  /** Query. The occlusion of one sound, without the cache; `search` allows the detour search. */
  function measure(sx, sy, sz, lx, ly, lz, search) {
    trace(a, sx, sy, sz, lx, ly, lz);
    if (a.blocks === 0) return CLEAR;
    const direct = Math.hypot(sx - lx, sy - ly, sz - lz);
    const through = toFilter(a.loss, a.muffle), blocked = a.blocks, mid = [...a.mid];
    const around = search && direct > MIN_DETOUR_DISTANCE ? detour(sx, sy, sz, lx, ly, lz, direct, mid) : null;
    if (around) {
      const via = toFilter(around.loss, around.muffle);
      if (via.gain > through.gain) return {gain: via.gain, cutoff: via.cutoff, blocked, detour: true};
    }
    return {gain: through.gain, cutoff: through.cutoff, blocked, detour: false};
  }

  return {
    occlude(sx, sy, sz, lx, ly, lz) {
      const t0 = clock(), cx = cell(lx), cy = cell(ly), cz = cell(lz);
      if (t0 - cacheAt > CACHE_SECONDS * 1000 || cx !== lcx || cy !== lcy || cz !== lcz) { cache.clear(); cacheAt = t0; lcx = cx; lcy = cy; lcz = cz; }
      const key = keyOf(sx, sy, sz, lx, ly, lz), hit = cache.get(key);
      if (hit) return hit;
      const search = spent === 0 || spent + searchMs <= budgetMs, out = measure(sx, sy, sz, lx, ly, lz, search);
      if (search && !Number.isNaN(key)) cache.set(key, out); // a result found without the detour search is not kept: the next frame looks again
      const took = clock() - t0;
      spent += took;
      if (search && out.blocked) searchMs += (took - searchMs) * COST_FOLLOW; // what a blocked sound's search costs on this machine
      return out;
    },
    rays: () => traced,
    frame() { lastMs = spent; spent = 0; },
    frameMs: () => lastMs,
  };
}
