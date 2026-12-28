// Lamp posts never stand on a tree. For a sample of seeds, the real generator draws the lamp posts of towns, villages and cities (blocks), and the road
// lamps between towns are placed at run time from the road lines (finds/people.js: they stand on the ground the world reports under them). Both are
// scanned: the number of lamps whose support is leaves or a log must be 0. The old rule for road lamps (the highest block of the column, `world.topY`, which
// is the crown of a tree) is counted too, to show the scan can find the fault.
// Run: node apps/voxel/tests/lamp_support.mjs [seeds]   Exit code 1 when a check fails.
import {blocks, ID} from "../src/game/blocks.js";
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {GenWorld} from "../src/game/genworld.js";
import {CS} from "../src/game/constants.js";
import {groundTopY} from "../src/game/footing.js";
import {roadLampSpots} from "../src/game/finds/motion.js";
import {LAMP_SPACING, LAMP_SIDE} from "../src/game/finds/people.js";

const SEEDS = process.argv[2] ? process.argv[2].split(",") : ["penguin", "meadow", "fjord"];
/** Plan cells scanned around the origin, per kind of settlement and for roads. */
const SETTLEMENT_RADIUS = 3, ROAD_RADIUS = 5;
const SETTLEMENTS = ["village", "town", "city"];
const LAMP_BLOCKS = new Set([ID.lamp_post, ID.lamp_post_low]);
/** Pure function. Whether a block is foliage or a trunk (a lamp must not stand on it). @example isTree(ID.oak_leaves) // true */
const isTree = id => blocks[id].leaf || /_log$/.test(blocks[id].key);

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* lamp post blocks of settlements, from the generated columns */
let blockLamps = 0, blockBad = 0;
const examples = [];
for (const seed of SEEDS) {
  const gen = createTerrain(seed), cols = new Map();
  const col = (cx, cz) => { const k = `${cx},${cz}`; if (!cols.has(k)) cols.set(k, gen.generateColumn(cx, cz, [])); return cols.get(k).blocks; };
  const at = (x, y, z) => { const c = col(Math.floor(x / CS), Math.floor(z / CS)); return y < 0 || y >= c.length / (CS * CS) ? 0 : c[(y * CS + (((z % CS) + CS) % CS)) * CS + (((x % CS) + CS) % CS)]; };
  for (const kind of SETTLEMENTS) for (let iz = -SETTLEMENT_RADIUS; iz <= SETTLEMENT_RADIUS; iz++) for (let ix = -SETTLEMENT_RADIUS; ix <= SETTLEMENT_RADIUS; ix++) {
    const plan = planAt(gen, kind, ix, iz);
    if (!plan) continue;
    const [x0, z0, x1, z1] = plan.rect;
    for (let cz = Math.floor(z0 / CS); cz <= Math.floor(z1 / CS); cz++) for (let cx = Math.floor(x0 / CS); cx <= Math.floor(x1 / CS); cx++) {
      const blk = col(cx, cz), H = blk.length / (CS * CS);
      for (let y = 1; y < H; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const id = blk[(y * CS + z) * CS + x];
        if (!LAMP_BLOCKS.has(id) || blk[((y - 1) * CS + z) * CS + x] === id) continue; // only the bottom cell of a pole
        const below = at(cx * CS + x, y - 1, cz * CS + z);
        blockLamps++;
        if (isTree(below)) { blockBad++; if (examples.length < 6) examples.push(`${seed} ${kind} ${cx * CS + x},${y},${cz * CS + z} on ${blocks[below].key}`); }
      }
    }
  }
}
for (const e of examples) console.log("  on a tree:", e);
check("some lamp post blocks were scanned", blockLamps > 0, `${blockLamps} in ${SEEDS.length} seeds`);
check("no lamp post block stands on leaves or a log", blockBad === 0, `${blockBad} of ${blockLamps}`);

/* road lamps, placed at run time on the ground under the road */
let roadLamps = 0, onCrown = 0, supportedByTree = 0;
for (const seed of SEEDS) {
  const gen = createTerrain(seed), world = new GenWorld(gen);
  for (let iz = -ROAD_RADIUS; iz <= ROAD_RADIUS; iz++) for (let ix = -ROAD_RADIUS; ix <= ROAD_RADIUS; ix++) {
    for (const line of planAt(gen, "road", ix, iz)?.lines ?? []) for (const lamp of roadLampSpots(line, LAMP_SPACING, LAMP_SIDE)) {
      const x = Math.floor(lamp.x), z = Math.floor(lamp.z), top = world.topY(x, z), ground = groundTopY(world, x, z);
      roadLamps++;
      if (isTree(world.getBlock(x, top, z))) onCrown++; // where the lamp stood before: on top of the highest block
      if (ground >= 0 && isTree(world.getBlock(x, ground, z))) supportedByTree++;
    }
  }
}
check("some road lamps were scanned", roadLamps > 0, `${roadLamps} in ${SEEDS.length} seeds`);
console.log(`  the old rule (highest block) would put ${onCrown} of ${roadLamps} road lamps on leaves or a log`);
check("no road lamp stands on leaves or a log", supportedByTree === 0, `${supportedByTree} of ${roadLamps}`);

console.log(failed ? `${failed} checks FAILED` : "all lamp support checks passed");
process.exit(failed ? 1 : 0);
