/**
 * The lightning rods and the things that answer them, in the loaded world: a list of the blocks with a `stormMark` ("rod" for the Lightning Rod,
 * "orb" for the Storm Orb, "table" for the Patched Table) in the loaded columns (a scan when a column is ready, block changes after that, columns
 * dropped when they unload), like the flags list. The weather asks it which rods stand near a point (`near`) and which rod to aim a strike at
 * (`within`); the storm works (works.js) ask for the marks near a struck rod. Nothing runs per frame here and nothing is saved: the marks are blocks,
 * so a saved world finds them again by the scan.
 */
import {blocks} from "../blocks.js";
import {REACH} from "./targeting.js";
import {CS} from "../constants.js";

/** Pure function. The mark of a block definition: "rod" for a Lightning Rod, else its `stormMark`, else null. @example markOf({lightningRod: true}) // "rod" */
export const markOf = d => d?.lightningRod ? "rod" : d?.stormMark ?? null;

/** Query (memoised once every block is defined). The mark of each block id, or null. */
let markTable = null;
const marks = () => markTable ??= blocks.map(markOf);
/** Query (memoised). 1 for the block ids that carry a mark, for `forEachWhere`. */
let flagTable = null;
const flags = () => flagTable ??= Uint8Array.from(marks(), m => m ? 1 : 0);

/** Pure function. Map key of a column. @example colKey(-1, 2) // "-1,2" */
const colKey = (cx, cz) => `${cx},${cz}`;

export class Rods {
  /**
   * Command. Starts listening to a world.
   *
   * @param {object} world - the game's world (on(), column events)
   */
  constructor(world) {
    /** @type {Map<string, Map<string, {x: number, y: number, z: number, mark: string}>>} column key -> "x,y,z" -> marked block */
    this.cols = new Map();
    world.on("ready", col => this.scan(col));
    world.on("unload", col => this.cols.delete(colKey(col.cx, col.cz)));
    world.on("block", (x, y, z, oldId, newId) => this.onBlock(x, y, z, oldId, newId));
  }

  /** Command. Records every marked block of a column that just became ready. */
  scan(col) {
    const x0 = col.cx * CS, z0 = col.cz * CS, table = marks(), found = new Map();
    col.forEachWhere(flags(), (id, lx, y, lz) => found.set(`${x0 + lx},${y},${z0 + lz}`, {x: x0 + lx, y, z: z0 + lz, mark: table[id]}));
    if (found.size) this.cols.set(colKey(col.cx, col.cz), found); else this.cols.delete(colKey(col.cx, col.cz));
  }

  /** Command. A block changed: a marked block that appears is recorded, one that is gone is dropped. */
  onBlock(x, y, z, oldId, newId) {
    const table = marks();
    if (!table[oldId] && !table[newId]) return;
    const key = colKey(x >> 4, z >> 4), at = `${x},${y},${z}`;
    if (table[newId]) {
      if (!this.cols.has(key)) this.cols.set(key, new Map());
      this.cols.get(key).set(at, {x, y, z, mark: table[newId]});
    } else this.cols.get(key)?.delete(at);
  }

  /** Query. How many rods are known in the loaded columns. */
  get count() { let n = 0; for (const m of this.cols.values()) for (const r of m.values()) if (r.mark === "rod") n++; return n; }

  /**
   * Query. The marked blocks of one kind within a radius of a point (horizontal distance, blocks).
   *
   * @param {string} mark - "rod", "orb" or "table"
   * @param {number} x @param {number} z
   * @param {number} [radius] - default REACH
   * @returns {Array<{x: number, y: number, z: number, mark: string}>}
   */
  nearMarks(mark, x, z, radius = REACH) {
    const out = [], cx0 = Math.floor((x - radius) / CS), cx1 = Math.floor((x + radius) / CS), cz0 = Math.floor((z - radius) / CS), cz1 = Math.floor((z + radius) / CS);
    for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
      const m = this.cols.get(colKey(cx, cz));
      if (m) for (const r of m.values()) if (r.mark === mark && Math.hypot(r.x + 0.5 - x, r.z + 0.5 - z) <= radius) out.push(r);
    }
    return out;
  }

  /** Query. The rods within a radius of a point (default REACH). */
  near(x, z, radius = REACH) { return this.nearMarks("rod", x, z, radius); }

  /** Query. Every known rod within a radius of a point (a storm picks among the rods near the player: it looks at every loaded column). */
  within(x, z, radius) {
    const out = [];
    for (const m of this.cols.values()) for (const r of m.values()) if (r.mark === "rod" && Math.hypot(r.x + 0.5 - x, r.z + 0.5 - z) <= radius) out.push(r);
    return out;
  }

  /** Command. Forgets every mark (a new world). */
  clear() { this.cols.clear(); }
}
