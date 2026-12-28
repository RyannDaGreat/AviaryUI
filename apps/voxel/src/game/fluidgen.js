/**
 * Generated liquids that lie still. The world generator places water and lava by rules (the sea up to SEA under open sky, cave lakes
 * and lava up to levels that vary with noise, ponds, structures); the fluid sim (sim.js) only moves a liquid when something wakes it.
 * Where a rule puts a liquid beside air, the world shows a wall of water standing in a cave or water hanging in midair, and the first
 * block the player breaks near it starts a flood. This module holds the rules that keep generated liquids still (shared with
 * tests/fluid_gen.mjs, which scans generated land for leaks).
 */
import {ID, blocks} from "./blocks.js";
import {CS, colIndex} from "./constants.js";

/** What a cave-air cell holds at a height, from its column's two levels (see fillAt). */
export const FILL_NONE = 0, FILL_WATER = 1, FILL_LAVA = 2;

/**
 * Pure function. What fills a cave-air cell at height y: lava at and below the lava level, water above it up to the water level, else air.
 *
 * @param {number} lava - lava level (cells at y <= lava are lava)
 * @param {number} water - water level (cells at lava < y <= water are water)
 * @param {number} y
 * @returns {number} FILL_NONE, FILL_WATER or FILL_LAVA
 * @example fillAt(9, 20, 5) // FILL_LAVA
 * @example fillAt(9, 20, 15) // FILL_WATER
 * @example fillAt(9, 20, 21) // FILL_NONE
 * @example fillAt(9, 0, 15) // FILL_NONE (no lake here)
 */
export const fillAt = (lava, water, y) => y <= lava ? FILL_LAVA : y <= water ? FILL_WATER : FILL_NONE;

/**
 * Pure function. Whether liquid would run into a block: air, or a replaceable block that is not a liquid (a plant, a snow layer).
 * @example opensTo(0) // true
 * @example opensTo(ID.stone) // false
 * @example opensTo(ID.water_8) // false
 */
export const opensTo = id => id === 0 || (blocks[id].replaceable && blocks[id].liquid === null);

/** Neighbour steps around a cell: four sides, then below, then above (AROUND[4] is below). */
const AROUND = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0]];
const BELOW = 4;

/**
 * Pure function (reads through `idAt`). Why a liquid cell would not lie still, or null when it does. Water touching lava reacts (sim.js;
 * reported on the water side only). Any liquid over an opening falls. A source (level 8) beside an opening stands as a wall of liquid
 * against air; a flowing cell (falling water, the top of a waterfall) may have air beside it, since a stream does.
 *
 * @param {(x: number, y: number, z: number) => number} idAt - block id at a cell (-1: unknown, counts as closed)
 * @param {number} x @param {number} y @param {number} z - the cell
 * @returns {null|"touches lava"|"air below"|"air beside"}
 * @example leakOf(world.getBlock, 46, 18, -64) // "air beside" for a source at the edge of a cave ledge, null inside a lake
 */
export function leakOf(idAt, x, y, z) {
  const d = blocks[idAt(x, y, z)];
  if (!d || !d.liquid) return null;
  let beside = false;
  for (let k = 0; k < AROUND.length; k++) {
    const [dx, dy, dz] = AROUND[k], id = idAt(x + dx, y + dy, z + dz);
    if (id < 0) continue;
    if (d.liquid === "water" && blocks[id].liquid === "lava") return "touches lava";
    if (k === BELOW && opensTo(id)) return "air below";
    if (k < BELOW && d.level === 8 && opensTo(id)) beside = true;
  }
  return beside ? "air beside" : null;
}

/**
 * Command. Makes the liquids of a generated column lie still, cell by cell and only inside the column (a column cannot see its
 * neighbours; the level rules in terrain.js keep column edges consistent): water touching lava turns the lava to basalt (a source) or
 * rubble (flowing), as the sim would (sim.js); an opening under a liquid or beside a source is plugged with stone (basalt beside lava).
 * Plugs never leak, so one pass settles everything and costs one read per cell plus six per liquid cell.
 *
 * @param {Uint16Array} out - column blocks from y = 0, index colIndex(x, y, z)
 * @param {number} colH - column height in layers
 * @returns {number} cells changed
 * @example settleColumnLiquids(out, 128) // 0 for a column of plain land; 3 where a cave lake's edge met a hole in the floor
 */
export function settleColumnLiquids(out, colH) {
  let changed = 0;
  const at = (x, y, z) => x < 0 || x >= CS || z < 0 || z >= CS || y < 0 || y >= colH ? -1 : out[colIndex(x, y, z)];
  for (let y = 1; y < colH; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const id = out[colIndex(x, y, z)];
    if (id === 0 || !blocks[id].liquid || !leakOf(at, x, y, z)) continue;
    const d = blocks[id], plug = d.liquid === "lava" ? ID.basalt : ID.stone;
    for (let k = 0; k < AROUND.length; k++) {
      const [dx, dy, dz] = AROUND[k], nid = at(x + dx, y + dy, z + dz);
      if (nid < 0) continue;
      const i = colIndex(x + dx, y + dy, z + dz);
      if (d.liquid === "water" && blocks[nid].liquid === "lava") { out[i] = blocks[nid].level === 8 ? ID.basalt : ID.rubble; changed++; }
      else if ((k === BELOW || (k < BELOW && d.level === 8)) && opensTo(nid)) { out[i] = plug; changed++; }
    }
  }
  return changed;
}
