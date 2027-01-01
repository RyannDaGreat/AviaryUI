/**
 * The page's own light for a headless block world. The page lights a chunk in a mesh job (worker.js runJob: computeLight over the 3 x 3 columns round the centre one, a margin of one section above and
 * below the job's sections, `skyIn` from the columns' sky tops) and World.finishMesh stores the centre column's result per section in `col.light`; World.getLight (world.js) reads it back, and answers
 * the "unlit" rule (sky 15 over the column's opaque top, 0 under, no block light) for a section no job has lit. This file runs the SAME functions in node: light.js computeLight, mesher.js packCentreLight,
 * column.js Column (sectionize, skyAbove, updateSkyAt, flat) over the columns of the head town's block world, and reads the result with getLight's own decoding.
 * Differences from the page (all deliberate): a section is lit the first time something asks for its light (the page lights it when a worker is free, nearest the player first), and an edit that changes light
 * re-lights the columns within LIGHT_REMESH_REACH at the next read (the page keeps the old light until the new job returns). Lamps that are not blocks (World.lampsIn: fairy lights) and `skyFloor` (assemblies) do not exist in a head town.
 */
import {Column, SLAB, sectionize} from "../../column.js";
import {computeLight, RW, RSY} from "../../light.js";
import {packCentreLight} from "../../mesher.js";
import {CS, MAX_Y, SY_MIN, sectionOf} from "../../constants.js";
import {ID, LIGHT_BLOCK, LIGHT_RGB} from "../../blocks.js";

/** Most sections in one mesh job: world.js MESH_RUN. */
const MESH_RUN = 8;
/** Blocks round a light-changing edit whose columns are lit again: world.js LIGHT_REMESH_REACH. */
const LIGHT_REMESH_REACH = 14;
/** Brightest light level (sky and block): the sky above the world's top. */
const MAX_LIGHT = 15;
/** The highest section of the world: no job lights a section at or over MAX_Y. */
const topSection = sectionOf(MAX_Y - 1);

/**
 * Pure function. The columns (column coordinates) within `reach` blocks of a block position, a square.
 * @param {number} x @param {number} z - block position @param {number} reach - blocks
 * @returns {Array<[number, number]>} [cx, cz] pairs
 * @example columnsNear(0, 0, 14) // [[-1, -1], [0, -1], [-1, 0], [0, 0]]  (the block is at the corner of its column)
 * @example columnsNear(8, 8, 1) // [[0, 0]]
 */
export function columnsNear(x, z, reach) {
  const out = [];
  for (let cz = (z - reach) >> 4; cz <= (z + reach) >> 4; cz++) for (let cx = (x - reach) >> 4; cx <= (x + reach) >> 4; cx++) out.push([cx, cz]);
  return out;
}

/**
 * Pure function. The highest layer of a region that holds a non-air block in any of its columns (worker.js assemble's `top`), -1 when all are air.
 * @param {Uint16Array[]} cols - flat columns of h layers (index (y * CS + z) * CS + x) @returns {number}
 * @example topLayerOf([new Uint16Array(4096 * 2)], 2) // -1
 * @example topLayerOf([Uint16Array.from({length: 4096 * 3}, (_, i) => (i === 4096 * 2 + 7 ? 5 : 0))], 3) // 2
 */
export function topLayerOf(cols, h) {
  let top = -1;
  for (const col of cols) for (let i = col.length - 1; i >= 0 && Math.floor(i / (CS * CS)) > top; i--) if (col[i] !== 0) { top = Math.floor(i / (CS * CS)); break; }
  return top;
}

/**
 * Pure function. Decodes a lit cell the way World.getLight does: sky in the top 4 bits, block light r, g, b in 4 bits each.
 * @param {number} v - sky << 12 | r << 8 | g << 4 | b @returns {{sky: number, block: number, r: number, g: number, b: number}}
 * @example decodeLight(0xf3a0) // {sky: 15, block: 10, r: 3, g: 10, b: 0}
 */
export function decodeLight(v) {
  const r = (v >> 8) & 15, g = (v >> 4) & 15, b = v & 15;
  return {sky: v >> 12, block: Math.max(r, g, b), r, g, b};
}

/**
 * Pure function. Edits ("x,y,z" -> block id) grouped by the column they lie in: "cx,cz" -> [[x, y, z, id], ...].
 * @param {Iterable<[string, number]>} edits
 * @returns {Map<string, number[][]>}
 * @example [...editsByColumn([["17,5,-1", 3], ["18,6,-2", 4], ["0,1,0", 9]])] // [["1,-1", [[17, 5, -1, 3], [18, 6, -2, 4]]], ["0,0", [[0, 1, 0, 9]]]]
 */
export function editsByColumn(edits) {
  const out = new Map();
  for (const [at, id] of edits) {
    const [x, y, z] = at.split(",").map(Number), k = (x >> 4) + "," + (z >> 4);
    if (!out.has(k)) out.set(k, []);
    out.get(k).push([x, y, z, id]);
  }
  return out;
}

/**
 * Command (reads and writes a cache of Columns; runs computeLight). The page's light over a block world made of generated columns and an edit overlay.
 * @param {{columnOf: (cx: number, cz: number) => {blocks: Uint16Array}, on: Function}} world - headtown.js makeBlockWorld: `columnOf` the generated column (flat blocks from y 0), `on("block", fn)` the changes
 * @returns {{getLight: (x: number, y: number, z: number) => {sky: number, block: number, r: number, g: number, b: number}, stats: {jobs: number, ms: number, columns: number}}}
 */
export function makeRealLight(world) {
  const columns = new Map(), stats = {jobs: 0, ms: 0, columns: 0};
  const key = (cx, cz) => cx + "," + cz;
  const early = editsByColumn(world.edits); // the edits made before this light was installed, by column; every later edit reaches `column` through the "block" event below (it makes its column then), so a new column replays only its own early edits, not the whole overlay (a pit's thousands of edits made each new column scan them all: 90 percent of an unlimited match run)

  /** Command. The column (cx, cz) as the page holds it: sections, sky tops, every section from the ground to the one over its top waiting for light (`dirty`). */
  const column = (cx, cz) => {
    let col = columns.get(key(cx, cz));
    if (col) return col;
    col = new Column(cx, cz);
    col.putSections(sectionize(world.columnOf(cx, cz).blocks, 0));
    for (const [x, y, z, id] of early.get(key(cx, cz)) ?? []) col.set(x & 15, y, z & 15, id); // the edits made before this light was installed
    early.delete(key(cx, cz));
    col.ready = true; col.deep.fill(SLAB.READY); // the headless world has no deep band: y < 0 is bedrock (flatOf)
    col.computeSkyTops();
    for (let sy = 0; sy <= Math.min(topSection, sectionOf(col.top) + 1); sy++) col.dirty.add(sy); // the section over the top is air that touches blocks: the page lights it too (world.js settledSection)
    columns.set(key(cx, cz), col);
    stats.columns++;
    return col;
  };

  /** Query. A flat copy of a column's blocks y0 <= y < y1; the layers under the ground are bedrock (headtown.js getBlock). */
  const flatOf = (col, y0, y1) => {
    const out = col.flat(y0, y1);
    for (let y = y0; y < Math.min(0, y1); y += CS) out.fill(ID.bedrock, (y - y0) * CS * CS, (y - y0 + CS) * CS * CS);
    return out;
  };

  /** Command. One mesh job of the page (world.js sendMesh + worker.js runJob + finishMesh) for sections lo..hi of a column, run here and now. Mutates the column's `light` and `dirty`. */
  const lightRun = (col, lo, hi) => {
    const t0 = performance.now(), y0 = (lo - 1) * CS, y1 = (hi + 2) * CS, h = y1 - y0, cols = [], skyIn = new Uint8Array(RW * RW);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const n = column(col.cx + dx, col.cz + dz);
      cols.push(flatOf(n, y0, y1));
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) skyIn[((dz + 1) * CS + z) * RW + (dx + 1) * CS + x] = n.skyAbove(x, y1 - 1, z);
    }
    const region = new Uint16Array(RSY * h);
    for (let dz = 0; dz < 3; dz++) for (let dx = 0; dx < 3; dx++) for (let y = 0; y < h; y++) for (let z = 0; z < CS; z++) {
      const src = (y * CS + z) * CS;
      region.set(cols[dz * 3 + dx].subarray(src, src + CS), (y * RW + dz * CS + z) * RW + dx * CS);
    }
    const {sky, blk} = computeLight(region, h, skyIn, topLayerOf(cols, h), null), area = CS * CS * CS, light = packCentreLight(sky, blk, y0, lo, hi);
    for (let sy = lo; sy <= hi; sy++) { col.light[sy - SY_MIN] = light.slice((sy - lo) * area, (sy - lo + 1) * area); col.dirty.delete(sy); }
    stats.jobs++; stats.ms += performance.now() - t0;
  };

  /** Command. Lights the run of dirty sections that holds `sy`: the page cuts a column's dirty sections, in order, into runs of at most MESH_RUN (world.js sectionRuns), here counted from the start of the unbroken stretch of dirty sections. */
  const lightSection = (col, sy) => {
    let start = sy, end = sy;
    while (col.dirty.has(start - 1)) start--;
    while (col.dirty.has(end + 1)) end++;
    const lo = start + MESH_RUN * Math.floor((sy - start) / MESH_RUN);
    lightRun(col, lo, Math.min(end, lo + MESH_RUN - 1));
  };

  // every edit reaches the Column (so its blocks stay the world's blocks); one that changes light re-lights the columns within reach (world.js setBlock: markAround with LIGHT_REMESH_REACH) at the next read
  world.on("block", (x, y, z, old, id) => {
    const col = column(x >> 4, z >> 4);
    col.set(x & 15, y, z & 15, id);
    if (LIGHT_BLOCK[old] === LIGHT_BLOCK[id] && LIGHT_RGB[old] === LIGHT_RGB[id]) return;
    col.updateSkyAt(x & 15, y, z & 15);
    for (const [cx, cz] of columnsNear(x, z, LIGHT_REMESH_REACH)) { const n = column(cx, cz); for (let sy = 0; sy <= Math.min(topSection, Math.max(sectionOf(n.top), sectionOf(y)) + 1); sy++) n.dirty.add(sy); }
  });

  /** Query. Whether a section is held back on purpose (`world.lightHold(cx, sy, cz)`, set by a test): it is never lit, as a page section no mesh job has reached; its getLight is the unlit rule and isLit is false. */
  const held = (cx, sy, cz) => !!world.lightHold?.(cx, sy, cz);

  /** Query. World.isLit: false for a section held back (see `held`); every other section is lit on first read here. */
  const isLit = (x, y, z) => y >= MAX_Y || y < 0 || !held(x >> 4, sectionOf(y), z >> 4);

  const getLight = (x, y, z) => {
    if (y >= MAX_Y) return {sky: MAX_LIGHT, block: 0, r: 0, g: 0, b: 0};
    if (y < 0) return {sky: 0, block: 0, r: 0, g: 0, b: 0};
    const col = column(x >> 4, z >> 4), sy = sectionOf(y);
    if (col.dirty.has(sy) && !held(x >> 4, sy, z >> 4)) lightSection(col, sy);
    const l = col.light[sy - SY_MIN];
    if (l) return decodeLight(l[((y & 15) * CS + (z & 15)) * CS + (x & 15)]);
    return {sky: y > col.opaqueTop[(z & 15) * CS + (x & 15)] ? MAX_LIGHT : 0, block: 0, r: 0, g: 0, b: 0}; // a section no job lights: World.getLight's unlit rule
  };
  return {getLight, isLit, stats};
}
