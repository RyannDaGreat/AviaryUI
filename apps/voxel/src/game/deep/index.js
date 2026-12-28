/**
 * The deep band: the world under y = 0, down to the bedrock floor of the underworld at MIN_Y, in layers (layers.js) that change character
 * from province to province (provinces.js). The owner: "go down way further like Terraria to hell; layers."
 *
 * INTERFACE (the engine calls only these; keep their signatures):
 * - `createDeep(seed, gen)` is called once per terrain by terrain.js. `seed` is the integer world seed, `gen` the surface
 *   generator's query API (`profile(x, z)`, `surfaceY(x, z)`, `biomeAt(x, z)`).
 * - `deep.generate(cx, cz, y0, y1, out)` fills the blocks of column (cx, cz) for y0 <= y < y1 (both multiples of CS, y1 <= 0)
 *   into `out`, a zeroed Uint16Array of CS * CS * (y1 - y0) ids with index ((y - y0) * CS + z) * CS + x. Returns
 *   `{spawns}` (creature spawn records like the surface generator's, may be empty). The engine asks for slabs of DEEP_SLAB
 *   blocks, but the result must not depend on the slab bounds: a feature that crosses a bound is drawn in both slabs,
 *   each writing only its own part.
 * - `deep.carveClassic(out, cx, cz, colH)` runs at the end of surface generation on the flat surface column (`out`, index
 *   colIndex(x, y, z), y 0 .. colH - 1) and may carve openings that lead down into the deep band.
 *
 * HOW: a slab is generated inside a window DEEP_PAD blocks taller on both sides: shape (shape.js: air, water, lava, kinds of rock, all pure
 * functions of position), paint (paint.js: block ids from the layer palettes), decorations (decorate.js: crystals, fungus, drips, mine timber),
 * and only the slab's rows are copied out. Decorations are shorter than DEEP_PAD, so every one that reaches the slab is grown in the window.
 *
 * HOOKS for structures that want to sit in a layer (the Undermere cavern city, a full-depth descent of the test facility): `layerAt(seed, x, y, z)`
 * names the layer of a cell, `layerBounds(seed, x, z)` gives the wobbly boundaries at a column, and `deep.generate` output can be edited after it
 * runs (as the surface band's structures do) as long as the edit is a pure function of position (see the file header of decorate.js).
 */
import {CS, MIN_Y, DEEP_SLAB, colIndex} from "../constants.js";
import {blocks, ID} from "../blocks.js";
import {makeNoise} from "../noise.js";
import {LAYERS} from "./layers.js";
import {columnContext, layerOf, boundaryY, CAVE_LAYERS, SIDE} from "./column.js";
import {classify} from "./shape.js";
import {paint} from "./paint.js";
import {decorate} from "./decorate.js";
import {shaftsNear, shaftCell, SHAFT_AIR, SHAFT_RAMP, RISE_MAX} from "./shafts.js";

/** Blocks of window over and under a slab. Technical reason for the number: the tallest decoration (a giant fungus, about 27 blocks) and the longest
 * look for room (decorate.js SCAN_MAX) must fit inside it, and a window of DEEP_SLAB + 2 * DEEP_PAD = 128 rows is the height the shared crystal and
 * formation growers accept (they bound their writes by the 2.1 column height H). */
export const DEEP_PAD = 32;
/** Noise fields of the deep (each seeded separately by name). */
const NOISE_NAMES = ["cav", "det", "tun1", "tun2", "bound", "open", "band", "agate", "uw_roof", "uw_drip", "uw_isl", "uw_bed", "uw_hole"];
/** Column contexts kept (memory only: a context is computed again on demand). */
const CONTEXT_CACHE = 96;
/** A shaft cell that meets water this many blocks above y 0 is closed again by this many blocks of rock, so water never hangs over the shaft. */
const PLUG = 2;
/** A shaft opens only into a cave with at least this many blocks of ground over it (an air cell higher up is the open sky, not a cave). */
const MIN_ROOF = 4;

/**
 * Pure function. Whether any biome span of a column (biomes/field.js biomeColumn) reaches the heights wy0 .. wy1 - 1.
 *
 * @example spansReach({count: 1, lo: Int16Array.from([-60]), hi: Int16Array.from([-40])}, -50, -30) // true
 * @example spansReach({count: 1, lo: Int16Array.from([-60]), hi: Int16Array.from([-40])}, -30, 0) // false
 */
export function spansReach(col, wy0, wy1) {
  for (let i = 0; i < col.count; i++) if (col.lo[i] < wy1 && col.hi[i] >= wy0) return true;
  return false;
}

/** Pure function of the seed (memoized). The noise fields of the deep for a seed. */
const noiseFor = (() => {
  const memo = new Map();
  return seed => {
    if (!memo.has(seed)) memo.set(seed, Object.fromEntries(NOISE_NAMES.map(k => [k, makeNoise(seed, `deep_${k}`)])));
    return memo.get(seed);
  };
})();

/**
 * Query. The deep generator of a world.
 *
 * @param {number} seed - integer world seed
 * @param {object} gen - surface generator queries (not needed by the deep layers so far)
 * @returns {{generate: Function, carveClassic: Function, layerAt: Function}}
 */
export function createDeep(seed, gen) {
  const D = {seed, era: gen.era, N: noiseFor(seed)}, contexts = new Map();
  /** Query (cached). The column context of (cx, cz). */
  const contextFor = (cx, cz) => {
    const key = `${cx},${cz}`;
    let ctx = contexts.get(key);
    if (!ctx) {
      if (contexts.size >= CONTEXT_CACHE) contexts.clear();
      ctx = columnContext(D, cx, cz);
      contexts.set(key, ctx);
    }
    return ctx;
  };

  /** Command. One slab of at most DEEP_SLAB rows into `out` at row offset `row0`. */
  function slab(cx, cz, y0, y1, out, row0, spawns) {
    const wy0 = Math.max(MIN_Y, y0 - DEEP_PAD), wy1 = Math.min(0, y1 + DEEP_PAD), ctx = contextFor(cx, cz);
    const bio = spansReach(ctx.bio, wy0, wy1) ? new Uint8Array(SIDE * SIDE * (wy1 - wy0)) : null; // biome codes per cell, only where a biome reaches the window
    const mask = classify(D, ctx, wy0, wy1, bio), w = paint(D, ctx, mask, wy0, wy1, bio);
    decorate(D, ctx, mask, w, wy0, wy1, bio, spawns);
    out.set(w.subarray(colIndex(0, y0 - wy0, 0), colIndex(0, y1 - wy0, 0)), row0 * CS * CS);
  }

  return {
    generate(cx, cz, y0, y1, out) {
      if (y0 % CS || y1 % CS || y1 > 0 || y0 < MIN_Y || y1 <= y0) throw new Error(`deep.generate: bad range ${y0}..${y1} (multiples of ${CS}, ${MIN_Y} <= y0 < y1 <= 0)`);
      if (out.length !== CS * CS * (y1 - y0)) throw new Error(`deep.generate: out holds ${out.length} cells, the range needs ${CS * CS * (y1 - y0)}`);
      const found = new Map(); // by place: the same record can come from two slabs whose windows overlap
      for (let a = y0; a < y1; a += DEEP_SLAB) {
        const spawns = [];
        slab(cx, cz, a, Math.min(y1, a + DEEP_SLAB), out, a - y0, spawns);
        for (const r of spawns) found.set(`${r.kind}:${r.x},${r.y},${r.z}`, r);
      }
      return {spawns: [...found.values()]};
    },
    carveClassic(out, cx, cz, colH) { carveShafts(seed, out, cx, cz, colH); },
    layerAt: (x, y, z) => layerAt(seed, x, y, z),
  };
}

/**
 * Query. The layer that holds the cell (x, y, z), or null above the deep band (y >= 0).
 *
 * @param {number} seed @param {number} x @param {number} y @param {number} z
 * @returns {object|null} a row of LAYERS
 */
export function layerAt(seed, x, y, z) {
  return y >= 0 ? null : LAYERS[layerOf(noiseFor(seed), x, y, z)];
}

/**
 * Query. The boundaries of the layers at a column: the bottom y of each layer (the last one is MIN_Y).
 *
 * @param {number} seed @param {number} x @param {number} z
 * @returns {number[]}
 */
export function layerBounds(seed, x, z) {
  const N = noiseFor(seed);
  return [...Array.from({length: CAVE_LAYERS}, (_, l) => boundaryY(N, l, x, z)), MIN_Y];
}

/**
 * Command. Carves the surface part of the shafts into a surface column: in every cell of a shaft's footprint, from y 0 up through rock (and through
 * a lava pool, whose cells beside the hole cool to basalt) until the cell opens into a cave. A cell that meets water first is closed again by PLUG
 * blocks of rock; one that finds no cave within RISE_MAX blocks is left as it was (the shaft ends under a roof of rock there).
 *
 * @param {number} seed @param {Uint16Array} out - the surface column, index colIndex(x, y, z) @param {number} cx @param {number} cz @param {number} colH
 */
function carveShafts(seed, out, cx, cz, colH) {
  const x0 = cx * CS, z0 = cz * CS, shafts = shaftsNear(seed, x0, z0, x0 + CS - 1, z0 + CS - 1);
  if (!shafts.length) return;
  const top = Math.min(colH - 1, RISE_MAX), carved = [];
  const kindAt = (wx, y, wz) => { let best = 0; for (const s of shafts) best = Math.max(best, shaftCell(s, wx, y, wz) === SHAFT_AIR ? 2 : shaftCell(s, wx, y, wz) === SHAFT_RAMP ? 1 : 0); return best; };
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = x0 + x, wz = z0 + z;
    if (kindAt(wx, -1, wz) !== 2) continue; // the shaft does not open up here
    let ground = colH - 1;
    while (ground > 0 && !(blocks[out[colIndex(x, ground, z)]].solid && !blocks[out[colIndex(x, ground, z)]].liquid)) ground--;
    const mine = [], roofTop = Math.min(top, ground - MIN_ROOF);
    let done = false;
    for (let y = 0; y <= roofTop && !done; y++) {
      const kind = kindAt(wx, y, wz), i = colIndex(x, y, z), d = blocks[out[i]];
      if (kind === 0) break;
      if (kind === 1 && d.solid && !d.liquid) continue; // the ramp stays rock
      if (d.liquid === "water") { mine.slice(-PLUG).forEach(([j]) => { out[j] = ID.deepstone; }); mine.length = Math.max(0, mine.length - PLUG); done = true; break; }
      if (d.liquid === "lava") { mine.push([i, out[i]]); out[i] = 0; continue; }
      if (!d.solid) { done = true; break; } // opened into a cave (under at least MIN_ROOF blocks of ground: never into the open sky)
      mine.push([i, out[i]]); out[i] = 0;
    }
    if (!done) { for (const [j, id] of mine) out[j] = id; continue; }
    for (const [j] of mine) carved.push(j);
  }
  for (const j of carved) {
    const x = j % CS, z = Math.floor(j / CS) % CS, y = Math.floor(j / (CS * CS));
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      if (nx < 0 || nx >= CS || nz < 0 || nz >= CS || ny >= colH) continue;
      const n = colIndex(nx, ny, nz);
      if (blocks[out[n]].liquid === "lava") out[n] = ID.basalt;
    }
  }
}
