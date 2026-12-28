/**
 * Lava-side mite hives. Works from the column's own blocks: it finds a cave floor close to lava, replaces the floor with a
 * cluster of hive blocks ringed by slagrock. Only this column is touched, so there is nothing to agree on across columns.
 */
import {ID, blocks} from "../blocks.js";
import {rand01} from "../noise.js";
import {CS} from "../constants.js";

/** Chance a column rolls a hive. Only about a third of rolled columns have a cave floor beside lava, so about one column in 18 ends up with a cluster. */
const HIVE_CHANCE = 1 / 6;
/** Cave floors are searched between these y values (lava lies at y <= about 12, ember caves just above). */
const HIVE_Y_MIN = 5, HIVE_Y_MAX = 22;
/** A floor cell counts as lava-side when lava lies within this many blocks sideways. */
const LAVA_REACH = 5;
/** Lava must lie within this many blocks below, or one above, the floor. */
const LAVA_BELOW = 4;
const SALT = 8801;
/** Chance each extra cell of the cluster is a hive rather than slagrock. */
const EXTRA_HIVE_CHANCE = 0.3;

/** Pure function. True when the block id is a lava liquid. @example isLava(0) // false */
const isLava = id => id > 0 && blocks[id].liquid === "lava";
/** Pure function. True when the block id is a full solid cube. @example isSolidRock(0) // false */
const isSolidRock = id => id > 0 && blocks[id].solid && blocks[id].shape === "cube";

/**
 * Query. Whether the column whose west-north corner is (x0, z0) rolled a hive (one column in 6).
 *
 * @param {object} gen
 * @param {number} x0
 * @param {number} z0
 * @example hiveRoll(gen, 0, 0) // true or false, the same every time for a seed
 */
export const hiveRoll = (gen, x0, z0) => rand01(gen.hashAt(x0, 0, z0, SALT)) < HIVE_CHANCE;

/**
 * Command. Maybe places one hive cluster on a cave floor beside lava in this column.
 *
 * @param {object} b - column builder
 */
export function drawHives(b) {
  const gen = b.ctx.gen;
  if (!hiveRoll(gen, b.x0, b.z0)) return;
  // lava extent per (x, z) between the search heights
  const lavaTop = new Int16Array(CS * CS).fill(-1), lavaBot = new Int16Array(CS * CS).fill(999);
  let any = false;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) for (let y = HIVE_Y_MIN - LAVA_BELOW; y <= HIVE_Y_MAX; y++) {
    if (isLava(b.get(b.x0 + x, y, b.z0 + z))) { any = true; lavaTop[z * CS + x] = y; lavaBot[z * CS + x] = Math.min(lavaBot[z * CS + x], y); }
  }
  if (!any) return;
  const near = (x, y, z) => {
    for (let dz = -LAVA_REACH; dz <= LAVA_REACH; dz++) for (let dx = -LAVA_REACH; dx <= LAVA_REACH; dx++) {
      const lx = x - b.x0 + dx, lz = z - b.z0 + dz;
      if (lx < 0 || lx >= CS || lz < 0 || lz >= CS) continue;
      if (lavaBot[lz * CS + lx] <= y + 1 && lavaTop[lz * CS + lx] >= y - LAVA_BELOW) return true;
    }
    return false;
  };
  // floor cells start from a hashed cell so different columns pick different spots
  const start = gen.hashAt(b.x0, 1, b.z0, SALT) % (CS * CS);
  for (let i = 0; i < CS * CS; i++) {
    const k = (start + i * 37) % (CS * CS), x = b.x0 + (k % CS), z = b.z0 + Math.floor(k / CS);
    for (let y = HIVE_Y_MIN; y <= HIVE_Y_MAX; y++) {
      if (b.get(x, y, z) !== 0 || !isSolidRock(b.get(x, y - 1, z)) || !near(x, y, z)) continue;
      growCluster(b, gen, x, y, z);
      return;
    }
  }
}

/** Command. Hive at the floor under (x, y, z) and a ring of slagrock and a few more hives around it. */
function growCluster(b, gen, x, y, z) {
  b.set(x, y - 1, z, ID.hive);
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    if ((dx === 0 && dz === 0) || dx * dx + dz * dz > 5) continue;
    const nx = x + dx, nz = z + dz;
    for (let ny = y - 2; ny <= y + 1; ny++) {
      const here = b.get(nx, ny, nz), above = b.get(nx, ny + 1, nz);
      const floor = above === 0 && isSolidRock(here), wall = isSolidRock(here) && above !== 0 && ny >= y;
      if (!floor && !wall) continue;
      b.set(nx, ny, nz, floor && rand01(gen.hashAt(nx, ny, nz, SALT + 1)) < EXTRA_HIVE_CHANCE ? ID.hive : ID.slagrock);
    }
  }
}
