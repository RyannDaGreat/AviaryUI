/**
 * Sweeping an assembly against the world: whether its blocks at a pose overlap terrain blocks or the blocks of another swept assembly.
 * Assembly.step calls it after every move (see `Assembly.settle`): a move that would overlap is cut back to the part that is free (slide), or undone (stop),
 * so a sky island drifting into a mountain stops at the slope instead of passing through it.
 *
 * Only the shell is tested: the blocks with a side open to air or a see-through block. A block of the world cannot reach an inner block without crossing the
 * shell first, as long as one step moves less than a block (islands move about 0.1 block per step; the airship at most half a block).
 * A cell is tested as the world box that holds its turned collision box, so a turned assembly keeps up to (sqrt 2 - 1) / 2 blocks more distance at 45 degrees.
 * Columns that are not loaded count as empty (an island far from the player would otherwise stop at the edge of the loaded world).
 */
import {blocks, collisionBoxes, SOLID} from "../blocks.js";
import {shapeBoxesIn} from "../shapes/runtime.js";

/** Depth (blocks) two boxes must overlap by on every axis before it is a hit: faces that touch, a turned block's bounding box and the bob of a resting assembly are not hits. */
export const TOUCH = 0.05;
/** The six neighbours of a cell. */
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const unions = new Map();

/**
 * Query (reads the block table; cached). The box around every collision box of a block id, in 16ths of the cell, or null for a block nothing collides with.
 *
 * @param {number} id
 * @returns {number[]|null} [x0, y0, z0, x1, y1, z1]
 *
 * @example solidBox(ID.stone) // [0, 0, 0, 16, 16, 16]
 * @example solidBox(ID.air) // null
 */
export function solidBox(id) {
  if (unions.has(id)) return unions.get(id);
  const list = id > 0 ? collisionBoxes(id) : null;
  const box = list?.length ? list.reduce((u, b) => [Math.min(u[0], b[0]), Math.min(u[1], b[1]), Math.min(u[2], b[2]), Math.max(u[3], b[3]), Math.max(u[4], b[4]), Math.max(u[5], b[5])], [16, 16, 16, 0, 0, 0]) : null;
  unions.set(id, box);
  return box;
}

/**
 * Query (reads the grid). The shell of a grid: every block with a collision box that has a neighbour that is not a solid block, as [lx, ly, lz, id] fours.
 *
 * @param {import("./grid.js").VoxelGrid} grid
 * @returns {Int32Array}
 *
 * @example shellCells(gridOf3x3x3Stone).length / 4 // 26: every block but the middle one
 */
export function shellCells(grid) {
  const out = [];
  grid.forEach((x, y, z, id) => {
    if (!solidBox(id)) return;
    if (SIDES.every(([dx, dy, dz]) => SOLID[grid.get(x + dx, y + dy, z + dz)])) return;
    out.push(x, y, z, id);
  });
  return Int32Array.from(out);
}

/**
 * Pure function. World half extents of a local box with half sizes h turned by the row-major matrix m: the box that holds it.
 *
 * @param {number[]} m - 9 numbers
 * @param {number[]} h - [hx, hy, hz]
 * @returns {number[]}
 *
 * @example turnedHalf([1, 0, 0, 0, 1, 0, 0, 0, 1], [0.5, 0.5, 0.5]) // [0.5, 0.5, 0.5]
 * @example turnedHalf([0.6, 0, 0.8, 0, 1, 0, -0.8, 0, 0.6], [0.5, 0.5, 0.5]).map(v => +v.toFixed(2)) // [0.7, 0.5, 0.7]
 */
export function turnedHalf(m, h) {
  return [0, 1, 2].map(r => Math.abs(m[r * 3]) * h[0] + Math.abs(m[r * 3 + 1]) * h[1] + Math.abs(m[r * 3 + 2]) * h[2]);
}

/** Query (fills the cache). turnedHalf of a solid box (16ths) under matrix m, kept in `cache` (one map per sweep: every cell of a kind shares it). */
function halfOf(cache, m, s) {
  let e = cache.get(s);
  if (!e) { e = turnedHalf(m, [(s[3] - s[0]) / 32, (s[4] - s[1]) / 32, (s[5] - s[2]) / 32]); cache.set(s, e); }
  return e;
}

/**
 * Pure function. Whether two boxes [x0, y0, z0, x1, y1, z1] overlap by more than TOUCH on every axis.
 *
 * @example deepHit([0, 0, 0, 1, 1, 1], [0.9, 0, 0, 2, 1, 1]) // true
 * @example deepHit([0, 0, 0, 1, 1, 1], [0.97, 0, 0, 2, 1, 1]) // false: 0.03 is a touch
 */
export function deepHit(a, b) {
  return a[3] - TOUCH > b[0] && a[0] + TOUCH < b[3] && a[4] - TOUCH > b[1] && a[1] + TOUCH < b[4] && a[5] - TOUCH > b[2] && a[2] + TOUCH < b[5];
}

/**
 * Query. World box [x0, y0, z0, x1, y1, z1] that holds an assembly at its current pose (from the grid's bounding box), or null for an empty grid.
 *
 * @param {{grid: object, toWorld: (l: number[]) => number[]}} asm
 * @returns {number[]|null}
 */
export function worldBounds(asm) {
  const b = asm.grid.box;
  if (!b) return null;
  const out = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 8; i++) {
    const w = asm.toWorld([i & 1 ? b.x1 + 1 : b.x0, i & 2 ? b.y1 + 1 : b.y0, i & 4 ? b.z1 + 1 : b.z0]);
    for (let k = 0; k < 3; k++) { out[k] = Math.min(out[k], w[k]); out[k + 3] = Math.max(out[k + 3], w[k]); }
  }
  return out;
}

/**
 * Query. Whether a loaded column under a world box holds any block as high as the box's bottom (the cheap test before the cell by cell one).
 * Uses `world.column(cx, cz)` and its `top` (highest block of the column).
 *
 * @param {object} world
 * @param {number[]} box - [x0, y0, z0, x1, y1, z1]
 * @returns {boolean}
 */
export function terrainReaches(world, box) {
  for (let cx = Math.floor(box[0]) >> 4; cx <= Math.floor(box[3]) >> 4; cx++)
    for (let cz = Math.floor(box[2]) >> 4; cz <= Math.floor(box[5]) >> 4; cz++) {
      const col = world.column(cx, cz);
      if (col?.ready && col.top >= Math.floor(box[1])) return true;
    }
  return false;
}

/**
 * Query. Counts the shell cells of an assembly (at its current pose) that overlap a terrain block, up to `limit`.
 *
 * @param {object} asm - Assembly (pos, m, shell)
 * @param {object} world - getBlock(x, y, z); -1 (not loaded) counts as empty
 * @param {number} [limit] - stop counting here (1: just whether it hits)
 * @returns {number}
 */
export function terrainHits(asm, world, limit = 1) {
  const cells = asm.shellCells(), m = asm.m, p = asm.pos, box = [0, 0, 0, 0, 0, 0], wb = [0, 0, 0, 0, 0, 0], halves = new Map();
  let hits = 0;
  for (let i = 0; i < cells.length; i += 4) {
    const s = solidBox(cells[i + 3]);
    const cx = cells[i] + (s[0] + s[3]) / 32, cy = cells[i + 1] + (s[1] + s[4]) / 32, cz = cells[i + 2] + (s[2] + s[5]) / 32;
    const e = halfOf(halves, m, s);
    const wx = p[0] + m[0] * cx + m[1] * cy + m[2] * cz, wy = p[1] + m[3] * cx + m[4] * cy + m[5] * cz, wz = p[2] + m[6] * cx + m[7] * cy + m[8] * cz;
    box[0] = wx - e[0]; box[1] = wy - e[1]; box[2] = wz - e[2]; box[3] = wx + e[0]; box[4] = wy + e[1]; box[5] = wz + e[2];
    if (cellHitsWorld(world, box, wb) && ++hits >= limit) return hits;
  }
  return hits;
}

/** Query. Whether a world box overlaps (deeper than TOUCH) a collision box of the terrain blocks around it. `wb` is scratch. */
function cellHitsWorld(world, box, wb) {
  let top = -Infinity; // highest block of the loaded columns under the box: a box above it hits nothing (most of an island's shell is)
  for (let cx = Math.floor(box[0] + TOUCH) >> 4; cx <= Math.floor(box[3] - TOUCH) >> 4; cx++)
    for (let cz = Math.floor(box[2] + TOUCH) >> 4; cz <= Math.floor(box[5] - TOUCH) >> 4; cz++) { const col = world.column(cx, cz); if (col?.ready) top = Math.max(top, col.top); }
  if (box[1] + TOUCH >= top + 1) return false;
  for (let y = Math.floor(box[1] + TOUCH); y <= Math.floor(box[4] - TOUCH); y++)
    for (let z = Math.floor(box[2] + TOUCH); z <= Math.floor(box[5] - TOUCH); z++)
      for (let x = Math.floor(box[0] + TOUCH); x <= Math.floor(box[3] - TOUCH); x++) {
        const id = world.getBlock(x, y, z);
        if (id <= 0) continue;
        const d = blocks[id], list = d.dyn ? shapeBoxesIn(d, world, x, y, z).collide : collisionBoxes(id);
        if (!list) continue;
        for (const b of list) {
          wb[0] = x + b[0] / 16; wb[1] = y + b[1] / 16; wb[2] = z + b[2] / 16; wb[3] = x + b[3] / 16; wb[4] = y + b[4] / 16; wb[5] = z + b[5] / 16;
          if (deepHit(box, wb)) return true;
        }
      }
  return false;
}

/**
 * Query. Counts the shell cells of assembly `a` (at its current pose) that overlap a block of assembly `b`, up to `limit`. Tested in b's frame.
 *
 * @param {object} a @param {object} b - Assemblies
 * @param {number} [limit]
 * @returns {number}
 */
export function assemblyHits(a, b, limit = 1) {
  const reach = a.sphereRadius + b.sphereRadius, c = a.sphereCentre, d = b.sphereCentre;
  if ((c[0] - d[0]) ** 2 + (c[1] - d[1]) ** 2 + (c[2] - d[2]) ** 2 > reach * reach || !b.grid.box) return 0;
  // r = b^T a (a's local frame into b's), t = b^T (a.pos - b.pos)
  const ma = a.m, mb = b.m, r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = mb[i] * ma[j] + mb[3 + i] * ma[3 + j] + mb[6 + i] * ma[6 + j];
  const t = b.toLocal(a.pos), cells = a.shellCells(), gb = b.grid.box, box = [0, 0, 0, 0, 0, 0], cb = [0, 0, 0, 0, 0, 0], halves = new Map();
  let hits = 0;
  for (let i = 0; i < cells.length; i += 4) {
    const s = solidBox(cells[i + 3]);
    const cx = cells[i] + (s[0] + s[3]) / 32, cy = cells[i + 1] + (s[1] + s[4]) / 32, cz = cells[i + 2] + (s[2] + s[5]) / 32;
    const e = halfOf(halves, r, s);
    const lx = t[0] + r[0] * cx + r[1] * cy + r[2] * cz, ly = t[1] + r[3] * cx + r[4] * cy + r[5] * cz, lz = t[2] + r[6] * cx + r[7] * cy + r[8] * cz;
    box[0] = lx - e[0]; box[1] = ly - e[1]; box[2] = lz - e[2]; box[3] = lx + e[0]; box[4] = ly + e[1]; box[5] = lz + e[2];
    if (box[3] < gb.x0 || box[0] > gb.x1 + 1 || box[4] < gb.y0 || box[1] > gb.y1 + 1 || box[5] < gb.z0 || box[2] > gb.z1 + 1) continue;
    let hit = false;
    for (let y = Math.floor(box[1] + TOUCH); y <= Math.floor(box[4] - TOUCH) && !hit; y++)
      for (let z = Math.floor(box[2] + TOUCH); z <= Math.floor(box[5] - TOUCH) && !hit; z++)
        for (let x = Math.floor(box[0] + TOUCH); x <= Math.floor(box[3] - TOUCH) && !hit; x++) {
          const u = solidBox(b.grid.get(x, y, z));
          if (!u) continue;
          cb[0] = x + u[0] / 16; cb[1] = y + u[1] / 16; cb[2] = z + u[2] / 16; cb[3] = x + u[3] / 16; cb[4] = y + u[4] / 16; cb[5] = z + u[5] / 16;
          hit = deepHit(box, cb);
        }
    if (hit && ++hits >= limit) return hits;
  }
  return hits;
}

/**
 * Query. Counts the overlaps of an assembly at its current pose with the terrain and with other swept assemblies, up to `limit`.
 * The terrain is tested cell by cell only when a loaded column under the assembly reaches its bottom.
 *
 * @param {object} asm
 * @param {object} world
 * @param {Iterable<object>} others - other assemblies (those with `sweep` set and not `asm` count)
 * @param {number} [limit]
 * @returns {number}
 */
export function overlapCount(asm, world, others, limit = 1) {
  let hits = 0;
  const bounds = worldBounds(asm);
  if (!bounds) return 0;
  if (terrainReaches(world, bounds)) hits += terrainHits(asm, world, limit);
  for (const o of others) {
    if (hits >= limit) break;
    if (o !== asm && o.sweep && !o.dead) hits += assemblyHits(asm, o, limit - hits);
  }
  return hits;
}
