/**
 * A world of generated blocks read on demand, with no workers, light or meshes: surface columns and deep slabs straight from a
 * terrain generator. The Places arrival search (arrival.js) and the node checkers (tests/lite_world.mjs) read the world through it.
 */
import {ID} from "./blocks.js";
import {CS, MAX_Y, DEEP_SLAB, flatHeight} from "./constants.js";

export class GenWorld {
  /**
   * @param {object} terrain - a generator from createTerrain (an Age generator has no deep band: its floor is y = 0)
   * @param {Array<object>} [extras] - structure requests
   */
  constructor(terrain, extras = []) {
    this.terrain = terrain; this.extras = extras;
    this.minY = terrain.minY ?? 0;
    this.columns = new Map(); this.slabs = new Map();
  }

  /** Query. Every column is ready (generated on demand). */
  column() { return {ready: true}; }

  /** Query (generates once, caches). The flat surface column (index colIndex from y = 0). */
  surface(cx, cz) {
    const key = `${cx},${cz}`;
    if (!this.columns.has(key)) this.columns.set(key, this.terrain.generateColumn(cx, cz, this.extras).blocks);
    return this.columns.get(key);
  }

  /** Query (generates once, caches). The deep slab holding world y (y < 0) of a column, and its first y. */
  slab(cx, cz, y) {
    const y0 = this.minY + Math.floor((y - this.minY) / DEEP_SLAB) * DEEP_SLAB, key = `${cx},${cz},${y0}`;
    if (!this.slabs.has(key)) this.slabs.set(key, this.terrain.generateDeep(cx, cz, y0, y0 + DEEP_SLAB, this.extras).blocks);
    return {cells: this.slabs.get(key), y0};
  }

  /** Query. The block id at a cell: bedrock under the world floor, air above the generated land. */
  getBlock(x, y, z) {
    if (y < this.minY) return ID.bedrock;
    if (y >= MAX_Y) return 0;
    const cx = x >> 4, cz = z >> 4;
    if (y < 0) { const {cells, y0} = this.slab(cx, cz, y); return cells[((y - y0) * CS + (z & 15)) * CS + (x & 15)]; }
    const col = this.surface(cx, cz);
    return y < flatHeight(col) ? col[(y * CS + (z & 15)) * CS + (x & 15)] : 0;
  }

  /** Query. Highest non-air cell of the surface band of a column (-1 when it is all air). */
  topY(x, z) {
    for (let y = flatHeight(this.surface(x >> 4, z >> 4)) - 1; y >= 0; y--) if (this.getBlock(x, y, z) !== 0) return y;
    return -1;
  }
}
