// Plants that stand in water hold water (no air pocket around coral, kelp or crystals): the mesher draws the water surface over a plant in the top
// water cell, and no wall of water round a plant deep in the sea.
// Run: node tests/water_plants.mjs     Exit code 1 when a check fails.
import {meshColumn} from "../src/game/mesher.js";
import {ID, blocks} from "../src/game/blocks.js";
import {RW} from "../src/game/light.js";
import {CS, LEGACY_H as H} from "../src/game/constants.js";

const FLOOR = 20, DEPTH = 4, TOP = FLOOR + DEPTH, SPOT = [CS + 5, CS + 5], POOL = 12;
const idx = (x, y, z) => (y * RW + z) * RW + x;
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/**
 * Query. Meshes a pool (stone floor, still water FLOOR + 1 to TOP, air above) with `id` in the cell at height `y` over SPOT, and returns every
 * water quad as its four corners [x, y, z] (column-local x and z).
 * @param {number} id @param {number} y
 * @returns {number[][][]}
 */
function waterQuads(id, y) {
  const r = new Uint16Array(RW * RW * H);
  for (let x = CS; x < CS + POOL; x++) for (let z = CS; z < CS + POOL; z++) { r[idx(x, FLOOR, z)] = ID.stone; for (let yy = FLOOR + 1; yy <= TOP; yy++) r[idx(x, yy, z)] = ID.water_8; }
  r[idx(SPOT[0], y, SPOT[1])] = id;
  const sections = meshColumn(r, new Uint8Array(RW * RW * H).fill(15), new Uint8Array(RW * RW * H), {y0: 0, syLo: 0, syHi: 1, floorY: 0});
  const quads = [];
  for (const mesh of sections.map(s => s.bl).filter(Boolean)) for (let v = 0; v < mesh.pos.length / 3; v += 4) quads.push([0, 1, 2, 3].map(k => [mesh.pos[(v + k) * 3], mesh.pos[(v + k) * 3 + 1], mesh.pos[(v + k) * 3 + 2]]));
  return quads;
}
const [LX, LZ] = SPOT.map(v => v - CS), EPS = 1e-3;
/** Whether a corner lies inside the cell's footprint (column-local x and z). */
const inFootprint = p => p[0] >= LX - EPS && p[0] <= LX + 1 + EPS && p[2] >= LZ - EPS && p[2] <= LZ + 1 + EPS;
/** Water surface quads whose four corners lie over the cell, near the top of the pool. */
const surfaceOver = quads => quads.filter(q => q.every(inFootprint) && q.every(p => p[1] > TOP + 0.5)).length;
/** Water side quads that stand on one of the four faces of the cell at height y: a wall of water round an air pocket. */
const wallsAround = (quads, y) => quads.filter(q => q.every(inFootprint) && q.every(p => p[1] >= y - EPS && p[1] <= y + 1 + EPS) && ([LX, LX + 1].some(x => q.every(p => Math.abs(p[0] - x) < EPS)) || [LZ, LZ + 1].some(z => q.every(p => Math.abs(p[2] - z) < EPS)))).length;

check("sanity: a plain water cell has its surface", surfaceOver(waterQuads(ID.water_8, TOP)) === 1);
const PLANTS = ["seaweed", "kelp", "coral_fan_pink", "coral_fan_blue", "coral_fan_orange"];
if (ID["xtal_teal_bud~wet"] !== undefined) PLANTS.push("xtal_teal_bud~wet");
for (const key of PLANTS) {
  check(`${key} in the top water cell: the water surface is drawn over it`, surfaceOver(waterQuads(ID[key], TOP)) === 1);
  check(`${key} deep in the sea: no wall of water round it`, wallsAround(waterQuads(ID[key], FLOOR + 2), FLOOR + 2) === 0);
}
check("contrast: a crystal bud that does not hold water has walls of water round it", wallsAround(waterQuads(ID.xtal_teal_bud, FLOOR + 2), FLOOR + 2) >= 4, String(wallsAround(waterQuads(ID.xtal_teal_bud, FLOOR + 2), FLOOR + 2)));
check("the generated lake and deep beds use the waterlogged crystal bud", ID["xtal_teal_bud~wet"] !== undefined && blocks[ID["xtal_teal_bud~wet"]].liquid === "water" && blocks[ID.xtal_teal_bud].wetId === ID["xtal_teal_bud~wet"]);
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
