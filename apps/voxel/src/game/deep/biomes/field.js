/**
 * The 3D biome field of the deep (agents/plans/underground_biomes.md, "Placement"): where each underground biome is, as a pure function of the
 * seed and the position. The owner: "these are not just simply elevation levels. They're maybe confined to certain elevation levels, but it's
 * not like everywhere in the whole world is gonna be mushrooms when you go to a certain elevation level ... they have X and Y variability too."
 *
 * HOW: biomes are blobs. Every placement group (a cell size, a depth band, a list of biomes with weights and a weight of "none") lays a grid of
 * square cells of `cell` blocks over x and z; each cell holds at most one blob at a jittered middle, drawn by the cell's hash. A blob is a lens:
 * a disc of radius `r` (its edge bent by a slow warp noise, so no circles show) whose thickness is greatest in the middle (`half` blocks over
 * and under its middle height `y`, times `up` and `down`) and thins to nothing at the rim; it is cut to its biome's `clip` heights (a biome
 * never leaves its depth range). Big groups (cells of hundreds of blocks) make biomes you travel through; small groups (cells of about a
 * hundred) make pockets you stumble on. Groups listed first win where blobs overlap, so pockets sit inside the big biomes. A biome may also be
 * the core of another: a second lens at the middle of the other's lens (a share of its radius, its own heights), found wherever the other is.
 *
 * COST: a chunk column builds its spans once (`biomeColumn`, cached with the column context of deep/column.js): two noise reads per cell
 * of the column for the warp, and a few multiplies per nearby blob. A block then finds its biome with `spanAt`, a scan of the one to three
 * spans of its cell. `biomePoint` answers one point (spawns, fog, sound, the inspect lines) without a column.
 */
import {hash3, rand01, makeNoise} from "../../noise.js";
import {CS} from "../../constants.js";

/** Most blocks the warp moves a point (x and z each), and the warp noise's scale (blocks). */
export const WARP = 36, WARP_SCALE = 170;
/** How far a blob's middle may move from its cell's middle (share of the cell). */
const JITTER = 0.3;
/** Technical limit: a blob is looked for only in the 3 x 3 cells round the middle of a chunk column (CS plus a ring of one block), so its radius
 * plus the warp plus half that width must stay under (1.5 - JITTER) cells. */
const REACH_CELLS = 1.5 - JITTER, COLUMN_HALF = CS / 2 + 1;
/** Hash salt of the biome cells (any constant that differs from the other salts of the deep). */
const SALT = 8821;
/** Rolls drawn from one cell's hash, in order; a core takes the next two (y, half) after these, in the order of its parent's cores. */
const ROLL = {pick: 0, x: 1, z: 2, r: 3, y: 4, half: 5, core: 6};

/**
 * Pure function. Checks a placement table and returns it with each group's rows and total weight; throws with the reason when a row is wrong.
 *
 * A row is a biome: `{code, id?, place}`. `place` is either a group row (group, weight, radius, half, y, clip, up?, down?) or a core row: a second
 * lens forced at the middle of another biome's lens, wherever that lens is (core: the other biome's `id`, scale: its radius as a share of the
 * other's, half, y, clip, up?, down?). A core is listed before the biome it sits in, so it wins inside it; it needs no weight and no radius.
 *
 * @param {{id: string, cell: number, none: number}[]} groups - placement groups in priority order (first wins)
 * @param {{code: number, id?: string, place: object}[]} rows - one per biome
 * @returns {{id: string, cell: number, none: number, total: number, rows: object[], cores: object, index: number}[]} `cores`: biome code to its core rows
 * @example placementGroups([{id: "g", cell: 100, none: 1}], [{code: 1, place: {group: "g", weight: 1, radius: [20, 30], half: [10, 20], y: [-50, -60], clip: [-10, -100]}}])[0].total // 2
 * @example placementGroups([{id: "g", cell: 100, none: 1}], [{code: 1, id: "a", place: {group: "g", weight: 1, radius: [20, 30], half: [10, 20], y: [-50, -60], clip: [-10, -100]}}, {code: 2, place: {core: "a", scale: 0.4, half: [5, 5], y: [-60, -60], clip: [-20, -90]}}])[0].cores[1].length // 1
 * @example placementGroups([{id: "g", cell: 100, none: 1}], [{code: 1, place: {group: "g", weight: 1, radius: [20, 200], half: [10, 20], y: [-50, -60], clip: [-10, -100]}}]) // throws: radius 200 reaches past the 3 x 3 cells
 */
export function placementGroups(groups, rows) {
  const heights = p => p.y[0] >= p.y[1] && p.clip[0] > p.clip[1], isCore = r => r.place.core !== undefined;
  const lost = rows.filter(r => !isCore(r) && !groups.some(g => g.id === r.place.group));
  if (lost.length) throw new Error(`deep/biomes/field.js: biome ${lost[0].code} names the group ${lost[0].place.group}, which does not exist (and is not a core)`);
  const cores = rows.filter(isCore), parents = new Map(rows.filter(r => !isCore(r)).map(r => [r.id, r]));
  for (const c of cores) {
    const p = c.place, why = [];
    if (!parents.has(p.core)) why.push(`core of ${p.core}, which is not a biome with a group`);
    if (!(p.scale > 0 && p.scale <= 1)) why.push("scale must be over 0 and at most 1 (a core lies inside its parent)");
    if (!heights(p)) why.push("heights run top to bottom");
    if (why.length) throw new Error(`deep/biomes/field.js: biome ${c.code}: ${why.join("; ")}`);
  }
  return groups.map((g, index) => {
    const mine = rows.filter(r => r.place.group === g.id);
    for (const r of mine) {
      const p = r.place, why = [];
      if (p.radius[1] + WARP + COLUMN_HALF > REACH_CELLS * g.cell) why.push(`radius ${p.radius[1]} reaches past the 3 x 3 cells of group ${g.id}`);
      if (!heights(p)) why.push("heights run top to bottom");
      if (!(p.weight > 0)) why.push("weight must be over 0");
      if (why.length) throw new Error(`deep/biomes/field.js: biome ${r.code}: ${why.join("; ")}`);
    }
    if (!(g.none > 0)) throw new Error(`deep/biomes/field.js: group ${g.id} needs a weight of none over 0, or one biome fills its whole band`);
    return {...g, index, rows: mine, cores: Object.fromEntries(mine.map(r => [r.code, cores.filter(c => c.place.core === r.id)])), total: g.none + mine.reduce((s, r) => s + r.place.weight, 0)};
  });
}

/**
 * Pure function. The blob of one cell of a group, or null when the cell drew none.
 *
 * @param {number} seed @param {object} g - a placementGroups row @param {number} ix @param {number} iz - cell coordinates
 * @returns {{code: number, x: number, z: number, r: number, y: number, top: number, bottom: number, half: number, up: number, down: number}|null}
 * @example blobOf(1, {index: 0, cell: 100, none: 0.0001, total: 1.0001, rows: [{code: 3, place: {weight: 1, radius: [20, 20], half: [8, 8], y: [-50, -50], clip: [-10, -90]}}]}, 0, 0).code // 3
 */
export function blobOf(seed, g, ix, iz) {
  const h = hash3(seed + SALT, ix, g.index, iz), roll = k => rand01(hash3(h, k, 0, 0));
  let t = roll(ROLL.pick) * g.total - g.none;
  if (t < 0) return null;
  let row = g.rows[g.rows.length - 1];
  for (const r of g.rows) { t -= r.place.weight; if (t < 0) { row = r; break; } }
  const p = row.place, lerp = (a, k) => a[0] + (a[1] - a[0]) * roll(k);
  return {
    code: row.code, x: (ix + 0.5 + (roll(ROLL.x) - 0.5) * 2 * JITTER) * g.cell, z: (iz + 0.5 + (roll(ROLL.z) - 0.5) * 2 * JITTER) * g.cell,
    r: lerp(p.radius, ROLL.r), y: lerp(p.y, ROLL.y), half: lerp(p.half, ROLL.half), top: p.clip[0], bottom: p.clip[1], up: p.up ?? 1, down: p.down ?? 1, first: p.first ?? false, h,
  };
}

/**
 * Pure function. The core lenses of a blob (placementGroups: core rows), in the order of the group's rows: each sits at the blob's middle with
 * its parent's radius times its scale, and draws its own height and thickness from the parent cell's hash.
 *
 * @param {object} g - a placementGroups row @param {object} b - blobOf(...)
 * @returns {object[]} blobs, same form as blobOf's
 * @example coreBlobs({cores: {1: [{code: 2, place: {scale: 0.5, half: [4, 4], y: [-70, -70], clip: [-20, -90]}}]}}, {code: 1, x: 10, z: 20, r: 40, h: 5}).map(c => [c.code, c.x, c.z, c.r]) // [[2, 10, 20, 20]]
 * @example coreBlobs({cores: {}}, {code: 1, x: 10, z: 20, r: 40, h: 5}) // []
 */
export function coreBlobs(g, b) {
  return (g.cores?.[b.code] ?? []).map((row, j) => {
    const p = row.place, lerp = (a, k) => a[0] + (a[1] - a[0]) * rand01(hash3(b.h, k, 0, 0));
    return {code: row.code, x: b.x, z: b.z, r: b.r * p.scale, y: lerp(p.y, ROLL.core + 2 * j), half: lerp(p.half, ROLL.core + 2 * j + 1), top: p.clip[0], bottom: p.clip[1], up: p.up ?? 1, down: p.down ?? 1, h: b.h};
  });
}

/**
 * Pure function. The blobs of every group whose disc (with the warp) may reach the rectangle x0..x1, z0..z1, groups in priority order (a blob's cores just before it).
 *
 * @param {number} seed @param {object[]} groups - placementGroups(...)
 * @returns {object[]} blobs (blobOf)
 */
export function blobsNear(seed, groups, x0, z0, x1, z1) {
  const out = [];
  for (const g of groups) {
    const ix = Math.floor((x0 + x1) / 2 / g.cell), iz = Math.floor((z0 + z1) / 2 / g.cell);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const b = blobOf(seed, g, ix + dx, iz + dz);
      if (!b) continue;
      for (const c of [...coreBlobs(g, b), b]) { // cores first: they win inside their parent
        const m = c.r + WARP;
        if (c.x + m >= x0 && c.x - m <= x1 && c.z + m >= z0 && c.z - m <= z1) out.push(c);
      }
    }
  }
  return [...out.filter(b => b.first), ...out.filter(b => !b.first)]; // a row marked `first` (place.first) wins over every other where lenses meet: a set piece needs its whole shape
}

/**
 * Pure function. The vertical span a blob covers at a warped point, or null outside its disc: [lo, hi] (inclusive heights) and the distance
 * from the point to the disc's rim (blocks, for blending at the edge).
 *
 * @param {object} b - blobOf(...) @param {number} wx @param {number} wz - the warped point
 * @returns {{lo: number, hi: number, rim: number, r: number, mid: number}|null}
 * @example spanOf({x: 0, z: 0, r: 10, y: -50, half: 6, up: 1, down: 1, top: -10, bottom: -90}, 0, 0) // {lo: -56, hi: -44, rim: 10, r: 10, mid: -50}
 * @example spanOf({x: 0, z: 0, r: 10, y: -50, half: 6, up: 1, down: 1, top: -10, bottom: -90}, 11, 0) // null
 */
export function spanOf(b, wx, wz) {
  const d = Math.hypot(wx - b.x, wz - b.z) / b.r;
  if (d >= 1) return null;
  const s = Math.sqrt(1 - d * d), lo = Math.max(b.bottom, Math.round(b.y - b.half * b.down * s)), hi = Math.min(b.top, Math.round(b.y + b.half * b.up * s));
  return hi < lo ? null : {lo, hi, rim: (1 - d) * b.r, r: b.r, mid: Math.round(b.y)}; // `r` with `rim` gives the share of the way from the middle: d = 1 - rim / r (a biome's `uw` reads it)
}

/**
 * Query (reads the warp noise). The biome spans of every cell of a square of cells (a chunk column plus its ring), in CSR form: the spans of
 * cell k are entries start[k] .. start[k + 1] - 1, in priority order.
 *
 * @param {number} seed @param {{a: Function, b: Function}} warp - two 2D noises @param {object[]} groups - placementGroups(...)
 * @param {number} x0 @param {number} z0 - world position of cell 0 @param {number} side - cells per row (the square is side x side)
 * @returns {{start: Int32Array, code: Uint8Array, lo: Int16Array, hi: Int16Array, rim: Float32Array, mid: Int16Array, cx: Float32Array, cz: Float32Array, ox: Float32Array, oz: Float32Array, blob: object[], count: number}}
 *   `cx`, `cz`: the middle of the span's blob (warped space, as in blobOf: a set piece at a lens's middle starts from it, see warpedOrigin)
 *   `ox`, `oz`: the cell's own offset from that middle (warped space, blocks): a biome lays a landmark at a fixed place in its lens (Rime Hollows' lake and mammoth)
 *   `blob`: the blobOf record of each span (its radius `r` and hash `h` too: the Ossuary plan lays out its halls from them)
 */
export function biomeColumn(seed, warp, groups, x0, z0, side) {
  const blobs = blobsNear(seed, groups, x0, z0, x0 + side - 1, z0 + side - 1), area = side * side, start = new Int32Array(area + 1);
  const code = [], lo = [], hi = [], rim = [], mid = [], cx = [], cz = [], ox = [], oz = [], blob = [];
  for (let z = 0; z < side; z++) for (let x = 0; x < side; x++) {
    const k = z * side + x;
    start[k] = code.length;
    if (!blobs.length) continue;
    const [wx, wz] = warped(warp, x0 + x, z0 + z);
    for (const b of blobs) {
      const s = spanOf(b, wx, wz);
      if (s) { code.push(b.code); lo.push(s.lo); hi.push(s.hi); rim.push(s.rim); mid.push(s.mid); cx.push(b.x); cz.push(b.z); ox.push(wx - b.x); oz.push(wz - b.z); blob.push(b); }
    }
  }
  start[area] = code.length;
  return {start, code: Uint8Array.from(code), lo: Int16Array.from(lo), hi: Int16Array.from(hi), rim: Float32Array.from(rim), mid: Int16Array.from(mid), cx: Float32Array.from(cx), cz: Float32Array.from(cz), ox: Float32Array.from(ox), oz: Float32Array.from(oz), blob, count: code.length};
}

/** Pure function of the noise. The warped position of a point. @example warped({a: () => 0, b: () => 0}, 5, 7) // [5, 7] */
export const warped = (warp, x, z) => [x + WARP * warp.a(x / WARP_SCALE, z / WARP_SCALE), z + WARP * warp.b(x / WARP_SCALE, z / WARP_SCALE)];

/**
 * Pure function of the noise. The real position whose warped position is (x, z): where a blob's middle truly lies in the world (blobOf gives it in warped space). Fixed-point steps of
 * p = target - (warped(p) - p); the warp bends slowly (at most WARP over WARP_SCALE blocks), so a few steps settle to well under a block.
 *
 * @param {{a: Function, b: Function}} warp @param {number} x @param {number} z
 * @returns {number[]} [x, z]
 * @example warpedOrigin({a: () => 0, b: () => 0}, 5, 7) // [5, 7]
 */
export function warpedOrigin(warp, x, z) {
  let px = x, pz = z;
  for (let i = 0; i < ORIGIN_STEPS; i++) { const [wx, wz] = warped(warp, px, pz); px += ORIGIN_DAMPING * (x - wx); pz += ORIGIN_DAMPING * (z - wz); }
  return [px, pz];
}
/** Steps of warpedOrigin and the share of the error each takes: the warp's slope reaches about 0.7, and a full step then overshoots and rings (measured), so a step is 1 / (1 + slope). */
const ORIGIN_STEPS = 10, ORIGIN_DAMPING = 0.6;

/** Pure function of the seed (memoized). The warp noise of the biome field: two 2D noises, the `warp` of biomeColumn and biomePoint. */
export const warpFor = (() => {
  const memo = new Map();
  return seed => {
    if (!memo.has(seed)) { const a = makeNoise(seed, "deep_bio_warp_a"), b = makeNoise(seed, "deep_bio_warp_b"); memo.set(seed, {a: a.n2, b: b.n2}); }
    return memo.get(seed);
  };
})();

/**
 * Pure function. The index of the span of cell k that holds height y (the first in priority order), or -1.
 *
 * @param {object} col - biomeColumn(...) @param {number} k @param {number} y
 * @returns {number}
 * @example spanAt({start: Int32Array.from([0, 1]), lo: Int16Array.from([-60]), hi: Int16Array.from([-40])}, 0, -50) // 0
 * @example spanAt({start: Int32Array.from([0, 1]), lo: Int16Array.from([-60]), hi: Int16Array.from([-40])}, 0, -30) // -1
 */
export function spanAt(col, k, y) {
  for (let i = col.start[k], e = col.start[k + 1]; i < e; i++) if (y >= col.lo[i] && y <= col.hi[i]) return i;
  return -1;
}

/**
 * Command (calls fn). Calls fn(k, i) for every cell k of a biomeColumn that lies under a span i of the biome `code`: the loop a plan uses to fill its
 * per-column arrays only where its biome is.
 *
 * @param {object} col - biomeColumn(...) @param {number} code @param {(k: number, i: number) => void} fn
 * @example const seen = []; eachSpan({start: Int32Array.from([0, 1, 1]), code: Uint8Array.from([4])}, 4, (k, i) => seen.push([k, i])); seen // [[0, 0]]
 */
export function eachSpan(col, code, fn) {
  for (let k = 0, n = col.start.length - 1; k < n; k++) for (let i = col.start[k]; i < col.start[k + 1]; i++) if (col.code[i] === code) fn(k, i);
}

/**
 * Pure function. How fully a point belongs to its span (0 at the edge, 1 from `edge` blocks inside it, measured to the rim and to the span's
 * top and bottom): the weight for blending a biome's numbers with the layer's.
 *
 * @param {object} col @param {number} i - span index @param {number} y @param {number} edge - blocks of blend
 * @returns {number} 0..1
 * @example spanWeight({lo: Int16Array.from([-60]), hi: Int16Array.from([-40]), rim: Float32Array.from([30])}, 0, -50, 8) // 1
 * @example spanWeight({lo: Int16Array.from([-60]), hi: Int16Array.from([-40]), rim: Float32Array.from([30])}, 0, -42, 8) // 0.25
 */
export function spanWeight(col, i, y, edge) {
  return Math.max(0, Math.min(1, Math.min(col.rim[i], y - col.lo[i], col.hi[i] - y) / edge));
}

/**
 * Pure function. How fully a point belongs to the span biomePoint gave for it (0 at the edge, 1 from `edge` blocks inside, measured to the rim and
 * to the span's top and bottom): spanWeight for one point.
 *
 * @param {{lo: number, hi: number, rim: number}} hit - biomePoint(...) @param {number} y @param {number} edge - blocks of blend
 * @returns {number} 0..1
 * @example pointWeight({lo: -60, hi: -40, rim: 30}, -50, 8) // 1
 * @example pointWeight({lo: -60, hi: -40, rim: 30}, -42, 8) // 0.25
 */
export const pointWeight = (hit, y, edge) => Math.max(0, Math.min(1, Math.min(hit.rim, y - hit.lo, hit.hi - y) / edge));

/**
 * Pure function of the noise. The biome at one point: its code, the span and the rim distance, or null (the layer's own character).
 *
 * @param {number} seed @param {object} warp @param {object[]} groups @param {number} x @param {number} y @param {number} z
 * @returns {{code: number, lo: number, hi: number, rim: number}|null}
 */
export function biomePoint(seed, warp, groups, x, y, z) {
  const [wx, wz] = warped(warp, x, z);
  for (const b of blobsNear(seed, groups, x, z, x, z)) {
    const s = spanOf(b, wx, wz);
    if (s && y >= s.lo && y <= s.hi) return {code: b.code, ...s};
  }
  return null;
}
