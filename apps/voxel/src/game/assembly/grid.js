/**
 * Voxel storage of one assembly: the blocks in local coordinates (integers around the assembly's pivot), kept as chunk columns in
 * exactly the layout the world uses (16 x 128 x 16 Uint16Array per column), so the world's mesher and light code work on it unchanged.
 * A local y is stored at `y + yOffset`; the offset is chosen when the grid is made so the lowest block sits at stored y >= 1
 * (the mesher draws no bottom face at stored y = 0).
 */
import {CS, LEGACY_H as H, colIndex} from "../constants.js"; // assemblies keep flat 2.1 columns (0..127)

/** Pure function. Key of a column of local coordinates; columns within +-512 of the pivot (8192 blocks). @example columnId(0, 0) // 524800 */
export const columnId = (cx, cz) => (cx + 512) * 1024 + (cz + 512);

/** Lowest stored y of an assembly's blocks (leaves a row below for the bottom faces). */
const BOTTOM_ROW = 1;

export class VoxelGrid {
  /** @param {number} [yOffset] - stored y of local y = 0 */
  constructor(yOffset = BOTTOM_ROW) {
    this.yOffset = yOffset;
    /** @type {Map<number, {cx: number, cz: number, blocks: Uint16Array, count: number}>} */
    this.cols = new Map();
    this.count = 0;
    /** Bounding box of every cell that was ever set to a block (local coordinates, inclusive); null while empty. Edits only grow it; `tightBounds()` measures it. */
    this.box = null;
  }

  /** Query. The column holding a local cell, or undefined. */
  columnAt(lx, lz) { return this.cols.get(columnId(lx >> 4, lz >> 4)); }

  /** Query. Block id at a local cell; 0 (air) outside the stored columns and outside the height range. */
  get(lx, ly, lz) {
    const y = ly + this.yOffset;
    if (y < 0 || y >= H) return 0;
    const col = this.cols.get(columnId(lx >> 4, lz >> 4));
    return col ? col.blocks[colIndex(lx & 15, y, lz & 15)] : 0;
  }

  /**
   * Command. Sets a local cell.
   * @returns {number} the previous id, or -1 when the cell is outside the height range (an assembly is 126 blocks tall at most)
   */
  set(lx, ly, lz, id) {
    const y = ly + this.yOffset;
    if (y < 0 || y >= H) return -1;
    const key = columnId(lx >> 4, lz >> 4);
    let col = this.cols.get(key);
    if (!col) {
      if (id === 0) return 0;
      col = {cx: lx >> 4, cz: lz >> 4, blocks: new Uint16Array(CS * H * CS), count: 0};
      this.cols.set(key, col);
    }
    const i = colIndex(lx & 15, y, lz & 15), old = col.blocks[i];
    if (old === id) return old;
    col.blocks[i] = id;
    if (old === 0) { col.count++; this.count++; } else if (id === 0) { col.count--; this.count--; }
    if (id !== 0) this.grow(lx, ly, lz);
    return old;
  }

  /** Command. Grows the bounding box to hold a cell. */
  grow(lx, ly, lz) {
    const b = this.box ??= {x0: lx, y0: ly, z0: lz, x1: lx, y1: ly, z1: lz};
    b.x0 = Math.min(b.x0, lx); b.y0 = Math.min(b.y0, ly); b.z0 = Math.min(b.z0, lz);
    b.x1 = Math.max(b.x1, lx); b.y1 = Math.max(b.y1, ly); b.z1 = Math.max(b.z1, lz);
  }

  /** Command. Calls fn(lx, ly, lz, id) for every non-air cell. */
  forEach(fn) {
    for (const col of this.cols.values()) {
      if (col.count === 0) continue;
      const b = col.blocks;
      for (let y = 0; y < H; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const id = b[colIndex(x, y, z)];
        if (id !== 0) fn(col.cx * CS + x, y - this.yOffset, col.cz * CS + z, id);
      }
    }
  }

  /** Query. Exact bounding box of the non-air cells (a scan), or null when empty. */
  tightBounds() {
    let box = null;
    this.forEach((x, y, z) => {
      if (!box) box = {x0: x, y0: y, z0: z, x1: x, y1: y, z1: z};
      else { box.x0 = Math.min(box.x0, x); box.y0 = Math.min(box.y0, y); box.z0 = Math.min(box.z0, z); box.x1 = Math.max(box.x1, x); box.y1 = Math.max(box.y1, y); box.z1 = Math.max(box.z1, z); }
    });
    return box;
  }

  /**
   * Query. The 3 x 3 columns around a column as fresh copies (row-major by z then x, the centre at index 4), the way the world worker's mesh job wants them.
   * Missing columns are null (empty: the worker fills them with air; an assembly alone has eight of them, and sending eight empty arrays cost 0.5 MiB a job).
   */
  neighbourhood(cx, cz) {
    const out = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const col = this.cols.get(columnId(cx + dx, cz + dz));
      out.push(col ? col.blocks.slice() : null);
    }
    return out;
  }

  /**
   * Pure function. Run-length encoding of a column: [id, run, id, run, ...] over the column's cells in storage order.
   *
   * @example VoxelGrid.rle(Uint16Array.from([0, 0, 5, 5, 5, 0])) // [0, 2, 5, 3, 0, 1]
   */
  static rle(cells) {
    const out = [];
    let i = 0;
    while (i < cells.length) {
      let j = i + 1;
      while (j < cells.length && cells[j] === cells[i]) j++;
      out.push(cells[i], j - i);
      i = j;
    }
    return out;
  }

  /**
   * Pure function. Inverse of `rle`.
   *
   * @example Array.from(VoxelGrid.unrle([0, 2, 5, 3, 0, 1], 6)) // [0, 0, 5, 5, 5, 0]
   */
  static unrle(runs, length) {
    const out = new Uint16Array(length);
    let at = 0;
    for (let i = 0; i < runs.length; i += 2) { out.fill(runs[i], at, at + runs[i + 1]); at += runs[i + 1]; }
    if (at !== length) throw new Error(`assembly grid: run-length data holds ${at} cells, expected ${length}`);
    return out;
  }

  /** Query. Plain data for a save file: the offset and every non-empty column run-length coded. */
  toJSON() {
    const cols = [];
    for (const col of this.cols.values()) if (col.count > 0) cols.push([col.cx, col.cz, VoxelGrid.rle(col.blocks)]);
    return {yOffset: this.yOffset, cols};
  }

  /** Command. Builds a grid from `toJSON` output. */
  static fromJSON(j) {
    const grid = new VoxelGrid(j.yOffset);
    for (const [cx, cz, runs] of j.cols) {
      const blocks = VoxelGrid.unrle(runs, CS * H * CS);
      let count = 0;
      for (let i = 0; i < blocks.length; i++) if (blocks[i] !== 0) count++;
      grid.cols.set(columnId(cx, cz), {cx, cz, blocks, count});
      grid.count += count;
    }
    grid.box = grid.tightBounds();
    return grid;
  }

  /**
   * Pure function. The stored-y offset for a set of cells: puts the lowest cell on stored y = 1.
   *
   * @param {number} lowestY - lowest local y of the cells
   * @example yOffsetFor(-12) // 13
   */
  static yOffsetFor(lowestY) { return BOTTOM_ROW - lowestY; }
}
