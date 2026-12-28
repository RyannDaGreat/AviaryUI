// Walk test of the Utility Halls: from the arrival corridor, a breadth-first walk over the generated blocks (steps up to one block, drops up to a few
// blocks, ladders, half-block steps) must reach every storey's floor, and the goals of the designed places (the well's sump landing, the top of the
// well, the grate floors, the electrical station's catwalks, the tunnels). Not the physics engine: a model of walking that is a little generous.
// Run: node tests/utility_walk.mjs     Exit code 1 when a goal is not reached.
import {createTerrain} from "../src/game/terrain.js";
import {blocks} from "../src/game/blocks.js";
import {CS, colIndex} from "../src/game/constants.js";
import {ARRIVAL_SPOT} from "../src/game/liminal/levels/utility/spots.js";
import {FLOORS, STOREY_COUNT, COLUMN_H, WELL, SUMP, LIFT_BAY, GRATE, GRATE_STOREYS, STATION} from "../src/game/liminal/levels/utility/terrain.js";

/** Pure function. Whether a cell lies in an inclusive rectangle. @example inside({x0: 0, z0: 0, x1: 2, z1: 2}, 1, 1) // true */
const inside = (r, x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

/** The walk stays inside this box (x0, z0, x1, z1): big enough for a ramp chain along a row and every designed place. */
const BOX = [-150, -200, 175, 180];
/** What the walk must reach, besides every storey: {name, at(x, z, s) -> bool} with s the standing height. */
const GOALS = [
  {name: "the top deck", at: (x, z, s) => s === FLOORS[STOREY_COUNT - 1] + 1},
  {name: "the well's sump landing", at: (x, z, s) => s === SUMP.landing + 1 && inside(WELL, x, z)},
  {name: "the freight lift's bay", at: (x, z, s) => s === SUMP.landing + 1 && inside({x0: LIFT_BAY.x0, z0: LIFT_BAY.z0, x1: LIFT_BAY.x1, z1: LIFT_BAY.z1}, x, z)},
  {name: "a grating floor of the grate region", at: (x, z, s) => s === FLOORS[GRATE_STOREYS[0] + 2] + 1 && inside(GRATE, x, z)},
  {name: "the well's top landing", at: (x, z, s) => s === FLOORS[STOREY_COUNT - 1] + 1 && inside(WELL, x, z)},
  {name: "the floor of the electrical station", at: (x, z, s) => s === FLOORS[3] + 1 && x > STATION.x0 + 3 && inside(STATION, x, z)}, // (the 3 blocks of brick wall are x0..x0+2)
  {name: "the catwalk over the station's pit", at: (x, z, s) => s === FLOORS[5] + 1 && x >= 140 && inside(STATION, x, z)},
  {name: "a catwalk of the station that crosses to its east door", at: (x, z, s) => s === FLOORS[8] + 1 && x >= STATION.x1 - 2 && inside(STATION, x, z)},
  {name: "the west end of the long pipe tunnel (inside the block)", at: (x, z, s) => s === 82 && x <= -96 && x >= -108 && z >= -128 && z <= -120},
  {name: "the deep bend of the south tunnel (inside the block)", at: (x, z, s) => s === 94 && z >= -175 && z <= -165 && x >= -53 && x <= -47},
];

const SEED = "penguin";
/** The most a walker steps up (a jump) and falls (blocks), and the body's height. */
const STEP_UP = 1.0, DROP = 3.5, BODY = 2;
/** Half-block resolution of the standing heights. */
const HALF = 2;

const terrain = createTerrain(`age:utility:${SEED}`), cols = new Map();
/** Query. The block id at a cell (0 outside the world). */
function blockAt(x, y, z) {
  if (y < 0 || y >= COLUMN_H) return 0;
  const cx = Math.floor(x / CS), cz = Math.floor(z / CS), k = cx * 100003 + cz;
  if (!cols.has(k)) cols.set(k, terrain.generateColumn(cx, cz).blocks);
  return cols.get(k)[colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)];
}
const isDoor = b => b.key.startsWith("door_");
/** Query. Whether a body can be in a cell: air, a plant, a ladder, a door, water. */
const passable = id => id === 0 || !blocks[id].solid || isDoor(blocks[id]);
/** Query. The heights (above the cell's bottom) a body can stand at on a block: a cube 1, a bottom slab 0.5, a stair 0.5 then 1. */
function tops(id) {
  const b = blocks[id];
  if (!b.solid || isDoor(b)) return [];
  if (b.shape === "stair") return [0.5, 1];
  if (b.boxes) { const top = Math.max(...b.boxes.map(box => box[4])) / 16; return [top]; }
  return [1];
}
const climbable = id => id > 0 && !!blocks[id].climb;

const surfaceCache = new Map();
/** Query. The heights a body can stand at in a column of cells (x, z), lowest first. */
function surfaces(x, z) {
  const key = x * 100003 + z;
  if (surfaceCache.has(key)) return surfaceCache.get(key);
  const out = [];
  for (let y = 1; y < COLUMN_H - BODY; y++) {
    const id = blockAt(x, y, z);
    if (id === 0) continue;
    for (const t of tops(id)) {
      const s = y + t, c0 = Math.ceil(s);
      if (passable(blockAt(x, c0, z)) && passable(blockAt(x, c0 + 1, z)) && !out.includes(s)) out.push(s);
    }
  }
  surfaceCache.set(key, out);
  return out;
}

const key = (x, z, s) => `${x},${z},${s * HALF}`;
const start = {x: Math.floor(ARRIVAL_SPOT.x), z: Math.floor(ARRIVAL_SPOT.z), s: ARRIVAL_SPOT.y};
const seen = new Map([[key(start.x, start.z, start.s), start]]), queue = [start];
const goals = GOALS.map(g => ({...g, hit: null})), floorsHit = new Set();
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
let n = 0;

/** Command. Adds a node to the queue the first time it is seen. */
function visit(x, z, s, from) {
  if (x < BOX[0] || x > BOX[2] || z < BOX[1] || z > BOX[3]) return;
  const k = key(x, z, s);
  if (seen.has(k)) return;
  const node = {x, z, s, from};
  seen.set(k, node); queue.push(node);
}

for (let head = 0; head < queue.length; head++) {
  const {x, z, s} = queue[head];
  n++;
  for (const g of goals) if (!g.hit && g.at(x, z, s)) g.hit = {x, z, s};
  for (let k = 0; k < STOREY_COUNT; k++) if (s === FLOORS[k] + 1) floorsHit.add(k);
  const here = Math.floor(s + 0.01);
  if (climbable(blockAt(x, here, z))) for (const d of [1, -1]) {
    const to = here + d, id = blockAt(x, to, z);
    if ((climbable(id) || passable(id)) && passable(blockAt(x, to + 1, z))) visit(x, z, to, queue[head]);
  }
  for (const [dx, dz] of DIRS) {
    const nx = x + dx, nz = z + dz;
    for (const s2 of surfaces(nx, nz)) if (s2 <= s + STEP_UP && s2 >= s - DROP) visit(nx, nz, s2, queue[head]);
    if (climbable(blockAt(nx, here, nz))) visit(nx, nz, here, queue[head]); // stepping onto a ladder
  }
}

let failed = 0;
console.log(`walked ${n} places from the arrival corridor`);
for (let k = 0; k < STOREY_COUNT; k++) if (!floorsHit.has(k)) { console.log("FAIL storey", k, `floor ${FLOORS[k] + 1} not reached`); failed++; }
if (!failed) console.log(`ok   all ${STOREY_COUNT} storeys' floors are reached`);
for (const g of goals) { console.log(g.hit ? "ok  " : "FAIL", g.name, g.hit ? `at ${g.hit.x},${g.hit.s},${g.hit.z}` : "not reached"); if (!g.hit) failed++; }
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
