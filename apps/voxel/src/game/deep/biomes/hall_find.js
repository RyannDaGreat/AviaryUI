/**
 * Finding the sarcophagus of the Column Hall from a plinth (hall_watch.js): the sarcophagus is a row of three cells (the sealed one, or with its middle cell opened), found by looking round the
 * plinth, sorted by x then z. The first cell of the row is its canonical cell (it names the sarcophagus and seeds its glyph order: hall_geom.js `glyphOrders`), the second is the one that opens.
 */
import {ID} from "../../blocks.js";

/** How far from a plinth the sarcophagus is looked for: blocks across (the plinths stand 11 from it), and up and down. */
const FIND = {across: 24, up: 8};
/** The neighbours of a cell on its level. */
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Query (reads `world`). The sarcophagus nearest a cell, or null: its row of cells (sorted by x then z), the canonical cell, the middle cell and a key.
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world @param {{x: number, y: number, z: number}} near
 * @returns {{cells: number[][], cell: number[], middle: number[], key: string}|null}
 * @example // a row of three sealed cells at x 10..12, z 4, y 7: sarcophagusKeyOf(world, {x: 0, y: 7, z: 4}).key // "10,7,4"
 */
export function sarcophagusKeyOf(world, near) {
  const ours = id => id === ID.sarcophagus_sealed || id === ID.sarcophagus;
  for (let dy = -FIND.up; dy <= FIND.up; dy++) {
    const y = near.y + dy;
    for (let dz = -FIND.across; dz <= FIND.across; dz++) for (let dx = -FIND.across; dx <= FIND.across; dx++) {
      if (!ours(world.getBlock(near.x + dx, y, near.z + dz))) continue;
      const cells = rowOf(world, [near.x + dx, y, near.z + dz], ours).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
      return {cells, cell: cells[0], middle: cells[Math.floor(cells.length / 2)], key: cells[0].join()};
    }
  }
  return null;
}

/** Query. The connected cells (four sides, one level) of a sarcophagus block that `ours` says are its own. */
function rowOf(world, start, ours) {
  const seen = new Set([start.join()]), todo = [start], cells = [];
  while (todo.length) {
    const c = todo.pop();
    cells.push(c);
    for (const [dx, dz] of SIDES) { const n = [c[0] + dx, c[1], c[2] + dz]; if (!seen.has(n.join()) && ours(world.getBlock(...n))) { seen.add(n.join()); todo.push(n); } }
  }
  return cells;
}
