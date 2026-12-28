/**
 * A registry of the placed blocks of one sort (blade pivots, grinders, relic cases): found when a column loads (`col.forEachWhere` over a
 * per-block table, as the light net does) and on block changes, forgotten when their column unloads. Subclasses say what a record holds
 * (`make`) and what to tear down when it goes (`release`). A far record costs one Map entry.
 */
import {blocks} from "../../blocks.js";

export class Placed {
  /**
   * @param {object} game
   * @param {(def: object) => boolean} sort - whether a block definition is of this registry's sort
   */
  constructor(game, sort) {
    this.g = game;
    this.items = new Map(); // "x,y,z" -> record
    this.table = blocks.map(b => (sort(b) ? 1 : 0));
  }

  /** Query. Whether a block id is of this sort. */
  has(id) { return id > 0 && this.table[id] === 1; }

  /** Command. Registers the blocks of this sort among a column's cells in [lo, hi]. */
  scanColumn(col, lo, hi) {
    const x0 = col.cx * 16, z0 = col.cz * 16;
    col.forEachWhere(this.table, (id, lx, y, lz) => this.add(x0 + lx, y, z0 + lz, id), lo, hi);
  }

  /** Command. A block of this sort appeared. */
  add(x, y, z, id) {
    const k = `${x},${y},${z}`;
    if (!this.items.has(k)) this.items.set(k, this.make(x, y, z, id));
  }

  /** Command. A block went away: broken (true) when the world changed it, not when its column unloaded. */
  remove(k, broken = false) {
    const r = this.items.get(k);
    if (!r) return;
    this.release(r, broken);
    this.items.delete(k);
  }

  /** Command. Forgets the blocks of an unloaded column. */
  dropColumn(col) { for (const [k, r] of this.items) if (r.x >> 4 === col.cx && r.z >> 4 === col.cz) this.remove(k); }

  /** Command. Forgets every block (a world stops). */
  clear() { for (const k of [...this.items.keys()]) this.remove(k); }

  /** Pure function (override). The record of a newly found block. */
  make(x, y, z, id) { return {x, y, z, id}; }

  /** Command (override). Tears down what a record built (an assembly, a mesh). */
  release(r, broken) {}
}
