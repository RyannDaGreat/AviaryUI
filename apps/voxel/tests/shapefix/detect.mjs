// shapefix295 detectors: where a block that the shape waves turned from a cube into a joined block or a box model is used in a way that breaks.
// Pure functions over a cell lookup; the audit (agents/.scratchpad/shapefix295/audit.mjs) and the guard test (tests/shapefix295.mjs) both use them.
import {blocks} from "../../src/game/blocks.js";
import {convertedKeys} from "../../src/game/shapes/fixtures.js";

/** Voxels (16ths) per cell edge. */
const CELL = 16;
/** A model is thin when it fills at most this share of its cell (posts, lanterns, bells, plants); the legs of a stool fill about 5 percent. */
export const THIN_FILL = 0.3;
/** A light block is a lamp of the shape waves when its light level is at least this (a torch is 14, a dim panel 7). */
const LIGHT_MIN = 7;
/** A mass has at least this many cells (a pair or a trio of lamps is a deliberate cluster, not a glob). */
export const MASS_MIN_CELLS = 4;
/** A mass fills at least this share of its bounding box (a loose scatter is not a mass). */
const MASS_FILL = 0.4;

/** Pure function. Fraction of the cell (0..1) and of the 16 x 16 floor (0..1) that a box list covers. @example fillOf([[0, 0, 0, 16, 16, 16]]) // {fill: 1, foot: 1} */
export function fillOf(boxes) {
  const vox = new Uint8Array(CELL ** 3), floor = new Uint8Array(CELL * CELL);
  for (const [x0, y0, z0, x1, y1, z1] of boxes) for (let y = Math.max(0, Math.floor(y0)); y < Math.min(CELL, Math.ceil(y1)); y++) for (let z = Math.max(0, Math.floor(z0)); z < Math.min(CELL, Math.ceil(z1)); z++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(CELL, Math.ceil(x1)); x++) { vox[(y * CELL + z) * CELL + x] = 1; floor[z * CELL + x] = 1; }
  const sum = a => a.reduce((s, v) => s + v, 0);
  return {fill: sum(vox) / CELL ** 3, foot: sum(floor) / CELL ** 2};
}

/** Per block id: traits of a converted block (everything else is absent). Built once. */
export const TRAITS = new Map();
for (const key of convertedKeys()) {
  const d = blocks.find(b => b.key === key);
  const {fill, foot} = fillOf(d.boxes ?? []);
  TRAITS.set(d.id, {key, id: d.id, fill, foot, thin: fill <= THIN_FILL, light: (d.light ?? 0) >= LIGHT_MIN, joined: !!d.joined, group: d.joined?.group, style: d.joined?.style});
}

/**
 * Pure function. 6-connected components of cells of a set.
 *
 * @param {Map<string, {x: number, y: number, z: number}>} cells - "x,y,z" to cell
 * @returns {Array<Array<{x: number, y: number, z: number}>>}
 * @example components(new Map([["0,0,0", {x: 0, y: 0, z: 0}], ["1,0,0", {x: 1, y: 0, z: 0}], ["5,0,0", {x: 5, y: 0, z: 0}]])).map(c => c.length) // [2, 1]
 */
export function components(cells) {
  const seen = new Set(), out = [];
  for (const [k, c] of cells) {
    if (seen.has(k)) continue;
    const comp = [], stack = [c]; seen.add(k);
    while (stack.length) {
      const p = stack.pop(); comp.push(p);
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const nk = `${p.x + dx},${p.y + dy},${p.z + dz}`;
        if (cells.has(nk) && !seen.has(nk)) { seen.add(nk); stack.push(cells.get(nk)); }
      }
    }
    out.push(comp);
  }
  return out;
}

/**
 * Pure function. Pattern (a) and (d): masses of lights and masses of other thin converted blocks. A mass is a connected group of at least MASS_MIN_CELLS cells of
 * the thin converted blocks, at least two of its bounding box sides longer than 1, and filling at least MASS_FILL of the box. Light blocks: "glob" (lanterns,
 * lamps that were a cube mass of light), others: "fill" (pots, barrels, bells used as a solid).
 *
 * @param {Array<{x: number, y: number, z: number, id: number}>} placed - converted cells of one structure
 * @returns {Array<{pattern: "glob"|"fill", key: string, cells: number, box: number[], at: number[]}>}
 */
export function masses(placed) {
  const byKey = new Map();
  for (const c of placed) {
    const t = TRAITS.get(c.id);
    if (!t.thin || t.joined && t.style === "column") continue; // columns are the legs and pillars: patterns of their own
    if (!byKey.has(t.key)) byKey.set(t.key, new Map());
    byKey.get(t.key).set(`${c.x},${c.y},${c.z}`, c);
  }
  const out = [];
  for (const [key, cells] of byKey) for (const comp of components(cells)) {
    if (comp.length < MASS_MIN_CELLS) continue;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const c of comp) for (const [i, v] of [[0, c.x], [1, c.y], [2, c.z]]) { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); }
    const box = [0, 1, 2].map(i => hi[i] - lo[i] + 1);
    if (box.filter(s => s > 1).length < 2 || comp.length / (box[0] * box[1] * box[2]) < MASS_FILL) continue;
    out.push({pattern: TRAITS.get(comp[0].id).light ? "glob" : "fill", key, cells: comp.length, box, at: lo});
  }
  return out;
}

/** Pure function. Whether a block id is a solid thing that can be a top (seat, tabletop, shelf, roof) over legs: any block that is not air and not a converted thin post. @example isTop(0, id => id) // false */
const isTop = (id, thinPostIds) => id !== 0 && !thinPostIds.has(id);

/**
 * Query. Pattern (b): isolated leg columns. A leg is a vertical run of cells of one thin converted block (not lamps: those hang or stand on their own) that has
 * a top (a non-air, non-leg block) directly over its upper end and something under its foot, and that has no neighbour of its own kind sideways. A structure has
 * a leg problem when at least two such runs hold up the same top within LEG_REACH cells of each other: that is a table, chair, bench or bed on separate pillars.
 *
 * @param {Array<{x: number, y: number, z: number, id: number}>} placed
 * @param {(x: number, y: number, z: number) => number} get - block id at a cell
 * @returns {Array<{key: string, legs: number, runLength: number, at: number[]}>}
 */
export function legColumns(placed, get) {
  const legIds = new Set([...TRAITS.values()].filter(t => t.thin && !t.light).map(t => t.id));
  const cells = new Map(placed.filter(c => legIds.has(c.id)).map(c => [`${c.x},${c.y},${c.z}`, c]));
  const runs = [];
  for (const c of cells.values()) {
    if (cells.has(`${c.x},${c.y - 1},${c.z}`)) continue; // not the bottom of its run
    let y = c.y; while (cells.has(`${c.x},${y + 1},${c.z}`) && cells.get(`${c.x},${y + 1},${c.z}`).id === c.id) y++;
    const sideways = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => { for (let yy = c.y; yy <= y; yy++) if (cells.has(`${c.x + dx},${yy},${c.z + dz}`)) return true; return false; });
    if (sideways || !isTop(get(c.x, y + 1, c.z), legIds) || get(c.x, c.y - 1, c.z) === 0) continue;
    runs.push({key: TRAITS.get(c.id).key, x: c.x, z: c.z, y0: c.y, y1: y, top: `${c.x},${y + 1},${c.z}`});
  }
  const out = [];
  for (const r of runs) {
    const mates = runs.filter(o => o !== r && o.key === r.key && Math.abs(o.x - r.x) <= LEG_REACH && Math.abs(o.z - r.z) <= LEG_REACH && o.y1 === r.y1);
    if (mates.length >= 1 && !out.some(o => o.at[0] === r.x && o.at[2] === r.z)) out.push({key: r.key, legs: mates.length + 1, runLength: r.y1 - r.y0 + 1, at: [r.x, r.y0, r.z]});
  }
  return out;
}
/** Cells in x and z within which legs under one top belong together (a long table is 3 cells; a bench 4). */
export const LEG_REACH = 4;
