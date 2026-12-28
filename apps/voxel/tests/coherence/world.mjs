// Coherence checker, part 1: the generated world as the checks read it, and the lookup tables of block kinds.
// The world is the game's own generator (terrain.generateColumn / generateDeep), the same one the world workers run.
import {GenWorld} from "../../src/game/genworld.js";
import {createTerrain} from "../../src/game/terrain.js";
import {universeExtras} from "../../src/game/universe/index.js";
import {blocks, ID} from "../../src/game/blocks.js";
import {multiblockInfo} from "../../src/game/multiblock/define.js";
import {CS} from "../../src/game/constants.js";

/** A generated world that also keeps the creature spawns and structure props of every column it generates. Command (fills caches). */
export class CohWorld extends GenWorld {
  /**
   * @param {string} seed @param {object[]} [extras] - structure requests; default: the fixed sites of the universe (only the universe seed has any)
   * @param {number} [era] - world era (src/game/world/era.js); default: the environment variable COH_ERA (so `COH_ERA=2 node tests/coherence.mjs` checks a world of era 2, whose worker threads inherit it), else 1
   */
  constructor(seed, extras = universeExtras(seed), era = Number(process.env.COH_ERA ?? 1)) {
    super(createTerrain(seed, era), extras);
    this.seed = seed;
    /** @type {Map<string, object[]>} "cx,cz" -> spawn records ({kind, x, y, z, ...}; kind "@prop" is a prop) */
    this.spawns = new Map();
  }

  /** Command (generates once, caches). Same as GenWorld.surface and keeps the column's spawns. */
  surface(cx, cz) {
    const key = `${cx},${cz}`;
    if (!this.columns.has(key)) {
      const col = this.terrain.generateColumn(cx, cz, this.extras);
      this.columns.set(key, col.blocks); this.spawns.set(key, col.spawns ?? []);
    }
    return this.columns.get(key);
  }

  /** Query. The spawn records of a surface column. */
  spawnsOf(cx, cz) { this.surface(cx, cz); return this.spawns.get(`${cx},${cz}`); }

  /** Query. Whether a column is solid ground at its top: the highest cell (y >= 0) that is neither air nor a plant, tree part or other soft thing; -1 for none. */
  groundTop(x, z) {
    for (let y = this.topY(x, z); y >= 0; y--) if (!SOFT[this.getBlock(x, y, z)]) return y;
    return -1;
  }
}

/** Per block id: 1 for air and everything that is not ground (plants, trees, leaves, non-solid pieces), so "ground" scans skip it. */
export const SOFT = new Uint8Array(blocks.length);
SOFT[0] = 1;
for (const d of blocks) if (d.cat === "wood" || d.cat === "plants" || d.leaf || d.soft || !d.solid) SOFT[d.id] = 1;

/** Flag bits of a block id: what a block is, for the scans. */
export const F = {RAIL: 1, CART: 2, ATTACHED: 4, MB: 8, CONTAINER: 16, DOOR: 32, TORCH: 64, LADDER: 128};
/** Per block id: its flag bits. */
export const FLAGS = new Uint8Array(blocks.length);
for (const d of blocks) {
  let f = 0;
  if (d.rail && !d.rail.virtual) f |= F.RAIL;
  if (d.id === ID.mine_cart) f |= F.CART | F.RAIL;
  if (d.attached) f |= F.ATTACHED;
  if (d.container) f |= F.CONTAINER;
  if (d.key.startsWith("torch_") || d.key.startsWith("frost_torch_")) f |= F.TORCH;
  if (d.key.startsWith("ladder_")) f |= F.LADDER;
  const mb = multiblockInfo(d.id);
  if (mb) { f |= F.MB; if (/^(door|gate|garage|portcullis|shutter)/.test(mb.kind)) f |= F.DOOR; }
  FLAGS[d.id] = f;
}

/** Pure function. The column coordinates [cx, cz] covered by a world rectangle [x0, z0, x1, z1]. @example columnsOfRect([0, 0, 17, 5]).length // 2 */
export function columnsOfRect(r) {
  const out = [];
  for (let cz = r[1] >> 4; cz <= r[3] >> 4; cz++) for (let cx = r[0] >> 4; cx <= r[2] >> 4; cx++) out.push([cx, cz]);
  return out;
}

export {CS, ID, blocks};
