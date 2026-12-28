/**
 * Scrawls on the walls near the ways between the Backrooms levels: tally marks close to an exit and faint arrows on the walls leading up to it,
 * the way someone who had found the exit would leave a trail for the next person. No arrow says "exit": they are small, they are on the wall
 * at hand height, and a player who never looks for them never sees one. This file only decides WHERE a mark goes (pure, over a solidity
 * query); chalk.js draws them. A mark is always on a wall face that borders a cell the player can stand in and walk to from the exit.
 */
import {hash3, rand01} from "../../noise.js";

/** The four horizontal facings (0 north -z, 1 east +x, 2 south +z, 3 west -x) as [dx, dz]. */
export const FACING = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** Distance bands from the exit (blocks, horizontal): tally marks in the first, arrows in the others. */
export const BANDS = [{from: 2, to: 6, glyph: "tally"}, {from: 6, to: 11, glyph: "arrow"}, {from: 11, to: 16, glyph: "arrow"}];
/** Blocks the walk from the exit spreads before it stops (the last band's end), and the cells it may visit (a hard cap for cost: a wide hall is 30 x 30). */
export const REACH = 16, MAX_CELLS = 1500;
/** An arrow needs the exit this far along the wall (blocks) to point sideways; nearer than this the wall faces the exit and an arrow would mislead. */
const ARROW_MIN_SIDE = 1.5;
/** A mark is drawn this many blocks above the floor under the standing cell (about a hand's height above the carpet's lip). */
export const MARK_HEIGHT = 1;
/** Salt of the mark choice, so it does not repeat the hashes other systems take of the same cells. */
const SALT = 0x6d61726b;

/**
 * Pure function. Whether a cell can be stood in: free feet and head, solid floor.
 *
 * @param {(x: number, y: number, z: number) => boolean|null} solid - true solid, false free, null when the cell is not loaded
 * @returns {boolean|null} null when any needed cell is not loaded
 * @example standable((x, y) => y < 5, 0, 5, 0) // true (floor at 4, feet at 5, head at 6)
 */
export function standable(solid, x, y, z) {
  const floor = solid(x, y - 1, z), feet = solid(x, y, z), head = solid(x, y + 1, z);
  if (floor === null || feet === null || head === null) return null;
  return floor && !feet && !head;
}

/**
 * Query (reads blocks through `solid`). The wall marks round an exit.
 *
 * The walk spreads over standable cells from the exit's own cell, a step up or down allowed, at most REACH blocks away. Each wall face beside a
 * reached cell is a candidate; per distance band the candidate with the lowest hash is chosen (so the choice is stable and spread out). Arrows
 * point along the wall toward the exit and are left out where the wall faces it.
 *
 * @param {{key: string, x: number, y: number, z: number, seed: number}} exit - key, the cell a player stands in at the exit (feet), the world seed
 * @param {(x: number, y: number, z: number) => boolean|null} solid
 * @returns {{x: number, y: number, z: number, facing: number, glyph: string, side: number}[]|null} wall cell, the facing of the open side, glyph, side (-1 or 1: which way along the wall's tangent an arrow points); null when part of the area is not loaded yet
 * @example planMarks({key: "a", x: 0, y: 1, z: 0, seed: 1}, (x, y, z) => y < 1 || Math.abs(x) > 8 || Math.abs(z) > 3).length // 2 (an 17 x 7 hall: one tally mark and one arrow reachable)
 */
export function planMarks(exit, solid) {
  const seen = new Map(), queue = [[exit.x, exit.y, exit.z]], cands = [];
  const keyOf = (x, y, z) => `${x},${y},${z}`;
  seen.set(keyOf(exit.x, exit.y, exit.z), true);
  for (let head = 0; head < queue.length && seen.size < MAX_CELLS; head++) {
    const [x, y, z] = queue[head];
    for (let f = 0; f < 4; f++) {
      const [dx, dz] = FACING[f], nx = x + dx, nz = z + dz;
      const wall = solid(nx, y + MARK_HEIGHT, nz), open = solid(x, y + MARK_HEIGHT, z);
      if (wall === null || open === null) return null;
      if (wall && !open) cands.push({x: nx, y: y + MARK_HEIGHT, z: nz, facing: (f + 2) & 3, from: [x, z]}); // the wall's open side faces back toward the cell
      for (const ny of [y, y + 1, y - 1]) {
        if (Math.hypot(nx - exit.x, nz - exit.z) > REACH || seen.has(keyOf(nx, ny, nz))) continue;
        const ok = standable(solid, nx, ny, nz);
        if (ok === null) return null;
        if (ok) { seen.set(keyOf(nx, ny, nz), true); queue.push([nx, ny, nz]); break; }
      }
    }
  }
  const out = [];
  for (const band of BANDS) {
    let best = null, bestH = Infinity;
    for (const c of cands) {
      const d = Math.hypot(c.x - exit.x, c.z - exit.z);
      if (d < band.from || d >= band.to) continue;
      const [nx, nz] = FACING[c.facing], tangent = [-nz, nx], side = (exit.x - c.x) * tangent[0] + (exit.z - c.z) * tangent[1];
      if (band.glyph === "arrow" && Math.abs(side) < ARROW_MIN_SIDE) continue;
      const h = rand01(hash3(exit.seed ^ SALT, c.x, c.y, c.z));
      if (h < bestH) { bestH = h; best = {x: c.x, y: c.y, z: c.z, facing: c.facing, glyph: band.glyph, side: side < 0 ? -1 : 1}; }
    }
    if (best) out.push(best);
  }
  return out;
}
