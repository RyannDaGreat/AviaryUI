/**
 * Who is near (living-world plan A1, agents/plans/alive.md): a grid of CELL-block cells holding every creature, rebuilt once per creature
 * step (mobs.js `update`), so "which creatures are near this spot" costs O(nearby things) instead of a scan of every creature. Nothing is
 * built per query: the cell lists are reused from step to step and the queries take a test function the caller keeps.
 */

/** Cell size in blocks. Queries of radius r visit (2 * ceil(r / CELL) + 1)^2 cells. */
export const CELL = 8;
/** Multiplier that joins a cell's (x, z) into one Map key: cx * KEY + cz is unique while |cz| < KEY / 2 (cells reach about +-40 000). */
const KEY = 1 << 20;
/** Empty cells are dropped from the map when there are this many times more cells than filled ones (after travel the old cells stay empty). */
const PRUNE_RATIO = 4;

/**
 * Pure function. The cell key of a position.
 * @param {number} x @param {number} z
 * @returns {number}
 * @example cellKey(0, 0) // 0
 * @example cellKey(9, -1) // 1048575 (cell (1, -1))
 */
export const cellKey = (x, z) => Math.floor(x / CELL) * KEY + Math.floor(z / CELL);

export class NearGrid {
  constructor() {
    this.cells = new Map(); // key -> things in that cell (arrays reused)
    this.filled = []; // the arrays filled in the last rebuild
  }

  /**
   * Command. Puts every thing with a `body` {x, z} into its cell (forgets the last step's placement).
   * @param {Array<{body: {x: number, z: number}, removed?: boolean}>} things
   */
  rebuild(things) {
    for (const a of this.filled) a.length = 0;
    this.filled.length = 0;
    for (const t of things) {
      if (t.removed) continue;
      const k = cellKey(t.body.x, t.body.z);
      let a = this.cells.get(k);
      if (!a) { a = []; this.cells.set(k, a); }
      if (!a.length) this.filled.push(a);
      a.push(t);
    }
    if (this.cells.size > PRUNE_RATIO * this.filled.length + 64) for (const [k, a] of this.cells) if (!a.length) this.cells.delete(k);
  }

  /**
   * Query. The nearest thing within r (horizontal) of (x, z) that passes `test`, skipping `self`; null when none.
   * @param {number} x @param {number} z @param {number} r
   * @param {(t: object) => boolean} test - keep it in a constant: a closure made per call allocates
   * @param {object} [self]
   * @returns {object|null}
   */
  nearest(x, z, r, test, self) {
    let best = null, bestD2 = r * r;
    const c0x = Math.floor((x - r) / CELL), c1x = Math.floor((x + r) / CELL), c0z = Math.floor((z - r) / CELL), c1z = Math.floor((z + r) / CELL);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      const a = this.cells.get(cx * KEY + cz);
      if (!a) continue;
      for (const t of a) {
        if (t === self || t.removed) continue;
        const dx = t.body.x - x, dz = t.body.z - z, d2 = dx * dx + dz * dz;
        if (d2 <= bestD2 && test(t)) { best = t; bestD2 = d2; }
      }
    }
    return best;
  }

  /**
   * Command (fills `out`). Appends every thing within r (horizontal, by its live body position) of (x, z) to `out`, skipping `self`: the neighbours of a
   * walker (alive/crowd.js). The caller clears `out` and keeps it between calls, so nothing is built here.
   * @param {number} x @param {number} z @param {number} r @param {object[]} out @param {object} [self]
   * @returns {object[]} out
   */
  gather(x, z, r, out, self) {
    const r2 = r * r, c0x = Math.floor((x - r) / CELL), c1x = Math.floor((x + r) / CELL), c0z = Math.floor((z - r) / CELL), c1z = Math.floor((z + r) / CELL);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      const a = this.cells.get(cx * KEY + cz);
      if (!a) continue;
      for (const t of a) {
        if (t === self || t.removed) continue;
        const dx = t.body.x - x, dz = t.body.z - z;
        if (dx * dx + dz * dz <= r2) out.push(t);
      }
    }
    return out;
  }

  /**
   * Query. How many things within r of (x, z) pass `test` (skipping `self`).
   * @param {number} x @param {number} z @param {number} r @param {(t: object) => boolean} test @param {object} [self]
   * @returns {number}
   */
  count(x, z, r, test, self) {
    let n = 0;
    const r2 = r * r, c0x = Math.floor((x - r) / CELL), c1x = Math.floor((x + r) / CELL), c0z = Math.floor((z - r) / CELL), c1z = Math.floor((z + r) / CELL);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      const a = this.cells.get(cx * KEY + cz);
      if (!a) continue;
      for (const t of a) {
        if (t === self || t.removed) continue;
        const dx = t.body.x - x, dz = t.body.z - z;
        if (dx * dx + dz * dz <= r2 && test(t)) n++;
      }
    }
    return n;
  }
}
