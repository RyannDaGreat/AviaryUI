/**
 * Shared look-ups of the trap works: the trap record of a block id (blockdefs.js `trap`), solidity, the cells under a body's feet, and the
 * universal trigger rule (agents/plans/dungeons.md section 4): a trap fires from its own sense, from a trap plate in its line, or from a
 * neighbouring trigger (a plate, lever or plinth in one of its six neighbour cells).
 */
import {blocks} from "../../blocks.js";
import {FACINGS} from "../geometry.js";

/** How far (blocks) a dart wall or boulder gate looks along its line for a pressed plate. Covers the widest room (two cells, 23 blocks). */
export const LANE_RANGE = 24;
/** A dart wall or boulder gate watches plates this many rows under it (1 and 2: it sits at head or chest height over the plate). */
const LANE_ROWS = [1, 2];
const NEIGHBOURS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

let table = null;
/** Query (memoized). The trap record of a block id, or null. */
export const trapOf = id => { table ??= blocks.map(b => b.trap ?? null); return id > 0 ? table[id] : null; };

/** Query. Whether a cell is solid (unloaded cells count as solid, so nothing flies into the unknown). */
export const solidAt = (world, x, y, z) => { const id = world.getBlock(x, y, z); return id < 0 || (id > 0 && blocks[id].solid); };

/**
 * Pure function. The cells under the feet of a body standing on the ground: every (x, z) its footprint covers, one row under its feet.
 *
 * @param {{x: number, y: number, z: number, w: number}} b - body (bottom centre, width)
 * @returns {number[][]} [[x, y, z], ...]
 * @example cellsUnder({x: 0.5, y: 3, z: 0.5, w: 0.6}) // [[0, 2, 0]]
 * @example cellsUnder({x: 1, y: 3, z: 0.5, w: 0.6}).length // 2
 */
export function cellsUnder(b) {
  const h = b.w / 2, y = Math.floor(b.y - 0.05), out = [];
  for (let x = Math.floor(b.x - h); x <= Math.floor(b.x + h - 1e-6); x++) for (let z = Math.floor(b.z - h); z <= Math.floor(b.z + h - 1e-6); z++) out.push([x, y, z]);
  return out;
}

/**
 * Query. The trap cells a trigger at (x, y, z) sets off: line traps (dart walls, boulder gates) facing it within LANE_RANGE, one or two rows
 * over it, and any trap in its six neighbour cells (except other triggers).
 *
 * @returns {Array<[number, number, number, object]>} [x, y, z, trap record]
 */
export function triggered(world, x, y, z) {
  const out = [], seen = new Set();
  const add = (cx, cy, cz, t) => { const k = `${cx},${cy},${cz}`; if (!seen.has(k)) { seen.add(k); out.push([cx, cy, cz, t]); } };
  for (const [dx, dy, dz] of NEIGHBOURS) {
    const t = trapOf(world.getBlock(x + dx, y + dy, z + dz));
    if (t && t.type !== "plate" && t.type !== "lever" && t.type !== "plinth") add(x + dx, y + dy, z + dz, t);
  }
  for (let d = 0; d < 4; d++) {
    const [dx, dz] = FACINGS[d], back = (d + 2) & 3;
    for (const row of LANE_ROWS) for (let k = 1; k <= LANE_RANGE; k++) {
      const cx = x + dx * k, cy = y + row, cz = z + dz * k, id = world.getBlock(cx, cy, cz), t = trapOf(id);
      if (t && (t.type === "dart" || t.type === "boulder") && t.facing === back) { add(cx, cy, cz, t); break; }
      if (id < 0 || (id > 0 && blocks[id].solid)) break;
    }
  }
  return out;
}
