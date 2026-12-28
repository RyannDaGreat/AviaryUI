/**
 * The Waterworks demo stage: a grass slab in the sky with a tall three block wide waterfall into a pool, a river with rocks that flows to a
 * deep pond with vents (bubble columns), a campfire, torches and a lava pool, and a few oak trees. Built as an edits map that the world applies
 * to its columns when it generates them, so the demo needs no structure code. Shows every water and air effect of effects/ in one place.
 */
import {ID} from "../blocks.js";
import {CS, colIndex} from "../constants.js";
import {columnKey} from "../world.js";
import {buildTree} from "../trees.js";
import {rng} from "../noise.js";

/** World position of the stage corner (x, z; the terrain under and around it stays below y 75, so no hill pokes into the slab), the height of the grass surface (y of the first air cell above the grass), and the size of the slab (x, z). */
export const STAGE = {x: -32, z: 16, y: 90, width: 64, depth: 56};
/** Slab thickness in blocks below the surface (the pond is carved into it). */
const SLAB = 10;
/** Where the visitor starts, relative to the stage corner (x, y above grass, z), and the view toward the fall (yaw, pitch). */
export const STAGE_START = {x: 18.5, y: 0, z: 8.5, yaw: 1.435, pitch: 0.3}; // east of the fall, 11 blocks away on open grass with a clear line (the river walls south of it, x 10-35, z 17-23, hid the fall from every start south of them)
/** Fall: cliff height, width (blocks along z), the reservoir above it, the pool. */
const CLIFF_HEIGHT = 14, FALL_Z = [6, 8];
/** River: from the pool to the pond, along x, z range; water level at the start (it falls by one every RIVER_STEP blocks); rocks (x, z). */
const RIVER_X = [18, 45], RIVER_Z = [3, 7], RIVER_STEP = 3.5;
const ROCKS = [[24, 5], [30, 4], [30, 6], [37, 5], [41, 3], [41, 7]];
/** Pond: x and z range and depth, the vents on its floor (x, z), and the seed of the trees. */
const POND_X = [46, 58], POND_Z = [0, 12], POND_DEPTH = 8, VENTS = [[52, 6], [53, 6], [50, 8]];
/** Slope river (z range, first x, steps of RUN_WIDTH, the drop per step is one block, the highest water y) and the lava flow (same shape). */
const SLOPE_Z = [18, 22], SLOPE_X = 10, SLOPE_STEPS = 6, SLOPE_TOP = 5, WATER_RUN = [7, 6, 5, 4], WATER_LEDGE = 3;
const LAVA_Z = [18, 22], LAVA_X = 38, LAVA_STEPS = 4, LAVA_TOP = 3, LAVA_RUN = [7, 5, 3], LAVA_LEDGE = 1;
/** Cave hall: outer corner and size (x, z), height of the floor ceiling, the door (z range on the west wall), the skylight (x, z) and its size and the wet ceiling pool (x, z range). */
const HALL = {x: 40, z: 40, w: 23, d: 16, roof: 9}, HALL_DOOR_Z = [46, 48], SKYLIGHT = [54, 46], SKYLIGHT_SIZE = 3, POOL_ABOVE = {x: [44, 50], z: [44, 50]};
const TREES = [[8, 34], [14, 40], [22, 36], [28, 44], [34, 38], [44, 30], [52, 36], [58, 28]], TREE_SEED = 7;

/**
 * Command. A liquid that runs down a stepped hillside the way the simulation settles it: each step is a flat run (a falling cell, then
 * levels that thin out), at its end a ledge cell and under it the next run's falling cell. Walls hold the liquid in; `floor` is the bed.
 *
 * @param {(x: number, y: number, z: number, id: number) => void} set - stage cell setter
 * @param {{kind: string, z: number[], x0: number, steps: number, top: number, run: number[], ledge: number, floor: number}} o -
 *   `run` the levels of one flat run (the first is the falling level; the very first run starts with a source), `ledge` the overflow level at its end
 * @example stairs(set, {kind: "water", z: [18, 22], x0: 10, steps: 6, top: 5, run: [7, 6, 5, 4], ledge: 3, floor: ID.stone})
 */
function stairs(set, {kind, z, x0, steps, top, run, ledge, floor}) {
  const width = run.length;
  for (let s = 0; s < steps; s++) {
    const y = top - s;
    for (let j = 0; j < width; j++) {
      const x = x0 + s * width + j;
      for (let zz = z[0]; zz <= z[1]; zz++) {
        for (let yy = -1; yy < y; yy++) set(x, yy, zz, floor);
        set(x, y, zz, ID[`${kind}_${s === 0 && j === 0 ? 8 : run[j]}`]);
        if (j === 0 && s > 0) set(x, y + 1, zz, ID[`${kind}_${ledge}`]);
      }
      for (const zw of [z[0] - 1, z[1] + 1]) for (let yy = -1; yy <= (j === 0 && s > 0 ? y + 1 : y); yy++) set(x, yy, zw, floor); // low walls: the liquid shows, the ledge cell is held
    }
  }
}

/**
 * Command. The cave hall: a stone hall with a door in its west wall, a skylight, a pond on its roof (a wet ceiling that drips), glowing
 * mushrooms, crystals and a small lava pool. Everything the cave ambience reacts to.
 *
 * @param {(x: number, y: number, z: number, id: number) => void} set - stage cell setter
 * @param {(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: number) => void} box
 */
function caveHall(set, box) {
  const {x, z, w, d, roof} = HALL, x1 = x + w - 1, z1 = z + d - 1;
  box(x, -1, z, x1, roof + 1, z1, ID.stone);
  box(x + 1, 0, z + 1, x1 - 1, roof - 1, z1 - 1, 0);
  box(x, 0, HALL_DOOR_Z[0], x, 2, HALL_DOOR_Z[1], 0);
  box(SKYLIGHT[0], roof, SKYLIGHT[1], SKYLIGHT[0] + SKYLIGHT_SIZE - 1, roof + 1, SKYLIGHT[1] + SKYLIGHT_SIZE - 1, 0);
  // the roof pond: a rim one block high around source water, on the roof slab
  const [px, pz] = [POOL_ABOVE.x, POOL_ABOVE.z];
  box(px[0] - 1, roof + 2, pz[0] - 1, px[1] + 1, roof + 2, pz[1] + 1, ID.stone);
  box(px[0], roof + 2, pz[0], px[1], roof + 2, pz[1], ID.water_8);
  // mushrooms and spore grass on the floor, west half
  for (const [gx, gz] of [[45, 52], [46, 52], [44, 51], [47, 53], [49, 51], [52, 52], [45, 43], [47, 42], [43, 44]]) set(gx, 0, gz, ID.glowcap);
  for (const [gx, gz] of [[46, 51], [48, 52], [51, 53], [44, 43], [46, 42]]) set(gx, 0, gz, ID.sporegrass);
  for (const [gx, gz] of [[50, 52], [43, 52]]) set(gx, 0, gz, ID.lumbell);
  // crystals on the east end
  for (const [gx, gz, id] of [[61, 42, "crystal_amber"], [61, 43, "crystal_amber"], [60, 42, "spike_amber"], [61, 52, "crystal_teal"], [61, 53, "crystal_teal"], [60, 53, "spike_teal"], [59, 44, "spike_rose"], [61, 48, "crystal_rose"], [60, 51, "spike_teal"]]) {
    set(gx, 0, gz, ID[id]); if (id.startsWith("crystal_")) set(gx, 1, gz, ID[id]);
  }
  // a lava pool in the north-east corner
  box(56, -1, 51, 58, -1, 53, ID.lava_8);
}

/**
 * Pure function. The blocks of the stage as an edits map for `Game.start` (`spec.edits`).
 *
 * @returns {Map<number, Map<number, number>>} column key -> (cell index in the column -> block id)
 * @example waterworksEdits().size // 20 columns (the slab covers 4 x 4 columns and more)
 */
export function waterworksEdits() {
  const edits = new Map();
  /** Sets one cell by stage coordinates (x, z from the stage corner, y from the grass surface: -1 is the grass block). */
  const set = (x, y, z, id) => {
    const wx = STAGE.x + x, wz = STAGE.z + z, wy = STAGE.y + y;
    const key = columnKey(Math.floor(wx / CS), Math.floor(wz / CS));
    if (!edits.has(key)) edits.set(key, new Map());
    edits.get(key).set(colIndex(((wx % CS) + CS) % CS, wy, ((wz % CS) + CS) % CS), id);
  };
  const box = (x0, y0, z0, x1, y1, z1, id) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) set(x, y, z, id); };

  // the slab: stone, dirt, a grass top
  box(0, -SLAB, 0, STAGE.width - 1, -3, STAGE.depth - 1, ID.stone);
  box(0, -2, 0, STAGE.width - 1, -2, STAGE.depth - 1, ID.dirt);
  box(0, -1, 0, STAGE.width - 1, -1, STAGE.depth - 1, ID.grass);
  // the cliff, a reservoir on top with a rim, the three wide fall (a ledge cell and the falling column), the pool it lands in
  box(0, 0, 0, 6, CLIFF_HEIGHT - 1, 14, ID.stone);
  box(1, CLIFF_HEIGHT, FALL_Z[0] - 1, 6, CLIFF_HEIGHT, FALL_Z[1] + 1, ID.stone);
  box(2, CLIFF_HEIGHT, FALL_Z[0], 6, CLIFF_HEIGHT, FALL_Z[1], ID.water_8);
  box(7, CLIFF_HEIGHT, FALL_Z[0], 7, CLIFF_HEIGHT, FALL_Z[1], ID.water_7);
  box(7, 0, FALL_Z[0], 7, CLIFF_HEIGHT - 1, FALL_Z[1], ID.water_7);
  box(7, -3, 0, 17, -1, 14, ID.water_8);
  box(7, -4, 0, 17, -4, 14, ID.gravel);
  // the river: a gravel bed, water levels that fall downstream, rocks that stand in it
  box(RIVER_X[0], -2, RIVER_Z[0], RIVER_X[1], -2, RIVER_Z[1], ID.gravel);
  for (let x = RIVER_X[0]; x <= RIVER_X[1]; x++) for (let z = RIVER_Z[0]; z <= RIVER_Z[1]; z++) set(x, -1, z, ID[`water_${Math.max(1, 7 - Math.floor((x - RIVER_X[0]) / RIVER_STEP))}`]);
  for (const [x, z] of ROCKS) { set(x, -1, z, ID.stone); set(x, 0, z, ID.stone); }
  // the pond with a gravel floor and vents of magma rock
  box(POND_X[0], -POND_DEPTH - 1, POND_Z[0], POND_X[1], -POND_DEPTH - 1, POND_Z[1], ID.gravel);
  box(POND_X[0], -POND_DEPTH, POND_Z[0], POND_X[1], -1, POND_Z[1], ID.water_8);
  for (const [x, z] of VENTS) set(x, -POND_DEPTH - 1, z, ID.magmarock);
  // a campfire and two torches on the bank, a lava pool in a stone ring
  set(24, 0, 12, ID.campfire); set(26, 0, 12, ID.torch); set(22, 0, 12, ID.torch);
  box(30, -1, 11, 34, 0, 15, ID.stone); box(31, -1, 12, 33, -1, 14, ID.lava_8); box(31, 0, 12, 33, 0, 14, 0);
  // a river down a stepped hillside and a lava flow down a smaller one, then the cave hall
  stairs(set, {kind: "water", z: SLOPE_Z, x0: SLOPE_X, steps: SLOPE_STEPS, top: SLOPE_TOP, run: WATER_RUN, ledge: WATER_LEDGE, floor: ID.stone});
  stairs(set, {kind: "lava", z: LAVA_Z, x0: LAVA_X, steps: LAVA_STEPS, top: LAVA_TOP, run: LAVA_RUN, ledge: LAVA_LEDGE, floor: ID.basalt});
  caveHall(set, box);
  // oaks for leaves to fall from
  const random = rng(TREE_SEED);
  for (const [x, z] of TREES) for (const [dx, dy, dz, id] of buildTree("oak", random, {tint: random(), autumn: 0, open: false})) set(x + dx, dy, z + dz, id);
  return edits;
}
