// General waterlogging: thin and shaped blocks (torches, lamps, ladders, signs, ropes, formation stone, carpets...) hold water like slabs and fences do.
// Registry (which blocks get a twin, which do not, no twin has an item), sim (a source fills a thin block; flowing water does not; a waterlogged block is a
// source and still needs its support), mesher (water fills the cell: no wall round a block deep in the sea, walls where the cell meets air).
// Run: node tests/waterlog_general.mjs     Exit code 1 when a check fails.
import {Sim} from "../src/game/sim.js";
import {meshColumn} from "../src/game/mesher.js";
import {ID, blocks} from "../src/game/blocks.js";
import {waterloggable} from "../src/game/shapes/define.js";
import {items} from "../src/game/items.js";
import {RW} from "../src/game/light.js";
import {CS, LEGACY_H as H} from "../src/game/constants.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const twinOf = key => blocks[ID[key]].wetId;

// ---------- registry ----------
const eligible = blocks.filter(waterloggable), twins = blocks.filter(d => d.wet && d.dryId !== undefined);
console.log(`      ${twins.length} waterlogged twins in all (${blocks.length} blocks); ${blocks.filter(d => d.wetId !== undefined).length} blocks hold water`);
check("every block the rule allows has a twin", blocks.every(d => d.wetId !== undefined || !waterloggable({...d, wetId: undefined, noWet: d.noWet})) || eligible.length === 0, `${eligible.length} still eligible after the pass`);
check("a twin is the same block with water in it", twins.every(t => { const d = blocks[t.dryId]; return t.liquid === "water" && t.level === 8 && t.shape === d.shape && JSON.stringify(t.boxes) === JSON.stringify(d.boxes) && t.solid === d.solid && d.wetId === t.id && t.noItem; }));
const itemOfTwin = items.filter(i => i && i.block !== undefined && blocks[i.block]?.wet);
check("no twin has an item of its own", itemOfTwin.length === 0, itemOfTwin.slice(0, 3).map(i => i.key).join(","));
for (const key of ["torch", "torch_n", "frost_torch_e", "lantern", "hang_lantern", "ladder_n", "sign_wall_n", "sign_post_s", "banner_wall_e", "item_frame_n", "rope", "chain", "web", "stalac_a", "stalag_a", "icicle_16_14", "carpet_white", "dg_vine_stair_n", "dg_vine_slab", "flare", "campfire", "fairy_warm"]) {
  if (ID[key] === undefined) { check(`${key} exists`, false); continue; }
  check(`${key} holds water`, twinOf(key) !== undefined && blocks[twinOf(key)].key === `${key}~wet`);
}
for (const key of ["oak_planks_slab", "oak_planks_stair_n", "fence", "pane_clear", "wall_stone", "xtal_teal_bud"]) if (ID[key] !== undefined) check(`${key} (older twin) still holds water`, twinOf(key) !== undefined);
for (const key of ["stone", "tallgrass", "flower_sunpoppy", "door_n", "door_open_n", "trapdoor_oak", "lab_button", "kelp", "seaweed", "lily_pad", "track_x", "water_8", "lava_8", "forge_plate_low", "forge_plate", "sig_lever", "chair_oak", "snow_layer_3"]) {
  if (ID[key] === undefined) continue;
  check(`${key} does not get a twin`, twinOf(key) === undefined);
}

// ---------- sim ----------
const RUN_SECONDS = 3, STEP = 1 / 20;
/** Command (allocates). A world of a stone floor at y 0 and air above, with the cells given as [x, y, z, id]. */
function tinyWorld(cells) {
  const map = new Map(cells.map(([x, y, z, id]) => [`${x},${y},${z}`, id]));
  return {
    getBlock: (x, y, z) => map.get(`${x},${y},${z}`) ?? (y <= 0 ? ID.stone : 0),
    setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); map.set(`${x},${y},${z}`, id); return old; },
  };
}
/** Command. Runs a scene (waking the given cells) and returns the world and the cells that broke. */
function run(cells, wake) {
  const world = tinyWorld(cells), broke = [];
  const sim = new Sim(world, {onBreak: (x, y, z, id) => broke.push([x, y, z, id]), sound: () => {}, landed: () => {}, quench: () => {}});
  for (const [x, y, z] of wake) sim.notify(x, y, z);
  for (let t = 0; t < RUN_SECONDS; t += STEP) sim.update(STEP);
  return {world, broke};
}
const name = id => blocks[id].key;
{
  const {world} = run([[0, 1, 0, ID.torch], [1, 1, 0, ID.water_8]], [[1, 1, 0]]);
  check("a water source beside a torch fills it", world.getBlock(0, 1, 0) === twinOf("torch"), name(world.getBlock(0, 1, 0)));
}
{
  const {world} = run([[0, 1, 0, ID.ladder_n], [0, 1, 1, ID.stone], [0, 2, 0, ID.water_8]], [[0, 2, 0]]);
  check("a water source above a ladder fills it", world.getBlock(0, 1, 0) === twinOf("ladder_n"), name(world.getBlock(0, 1, 0)));
}
{
  const {world} = run([[0, 1, 0, ID.torch], [1, 1, 0, ID.water_5]], [[1, 1, 0]]);
  check("flowing water does not fill a torch (it would make a source from a trickle)", world.getBlock(0, 1, 0) === ID.torch, name(world.getBlock(0, 1, 0)));
}
{
  const {world} = run([[0, 1, 0, ID.oak_planks_slab], [1, 1, 0, ID.water_8]], [[1, 1, 0]]);
  check("a solid slab beside a source stays dry (it holds water back)", world.getBlock(0, 1, 0) === ID.oak_planks_slab, name(world.getBlock(0, 1, 0)));
}
{
  const {world} = run([[0, 3, 0, ID.stone], [0, 2, 0, ID.hang_lantern], [0, 1, 0, ID.water_8]], [[0, 1, 0]]);
  check("water below does not climb into a hanging lantern", world.getBlock(0, 2, 0) === ID.hang_lantern, name(world.getBlock(0, 2, 0)));
}
{
  const {world} = run([[0, 1, 0, twinOf("torch")]], [[0, 1, 0]]);
  check("a waterlogged torch is a source: water spreads from it", [[1, 1, 0], [-1, 1, 0], [0, 1, 1], [0, 1, -1]].every(([x, y, z]) => name(world.getBlock(x, y, z)).startsWith("water")), [[1, 1, 0], [-1, 1, 0]].map(([x, y, z]) => name(world.getBlock(x, y, z))).join(","));
}
{
  const {world, broke} = run([[0, 1, 0, twinOf("torch")], [0, 0, 0, 0]], [[0, 1, 0]]);
  check("a waterlogged torch with its floor gone pops off and leaves water", name(world.getBlock(0, 1, 0)).startsWith("water") && broke.some(b => b[3] === twinOf("torch")), `${name(world.getBlock(0, 1, 0))}, broke ${broke.length}`);
}
{
  const {world} = run([[0, 1, 0, twinOf("torch")], [-1, 1, 0, ID.lava_8]], [[0, 1, 0]]);
  check("a waterlogged torch hardens lava beside it", world.getBlock(-1, 1, 0) === ID.cinder_glass, name(world.getBlock(-1, 1, 0)));
}
{
  const {world} = run([[0, 1, 0, ID.torch], [1, 1, 0, ID.lava_8]], [[1, 1, 0]]);
  check("a dry torch beside lava is left alone", world.getBlock(0, 1, 0) === ID.torch);
}
{ // the sim is cheap when nothing is waterlogged: jobs on a dry thin block read one field
  const cells = [], N = 400;
  for (let i = 0; i < N; i++) cells.push([i * 2, 1, 0, ID.torch]);
  const world = tinyWorld(cells), sim = new Sim(world, {onBreak: () => {}, sound: () => {}, landed: () => {}, quench: () => {}});
  const t0 = performance.now();
  for (let k = 0; k < 20; k++) { for (let i = 0; i < N; i++) sim.notify(i * 2, 1, 0); for (let t = 0; t < 1; t += STEP) sim.update(STEP); }
  console.log(`      ${((performance.now() - t0) / 20).toFixed(2)} ms to wake ${N} dry torches (and their neighbours) once`);
}

// ---------- mesher ----------
const FLOOR = 20, DEPTH = 4, TOP = FLOOR + DEPTH, SPOT = [CS + 5, CS + 5], POOL = 12;
const idx = (x, y, z) => (y * RW + z) * RW + x;
/** Query. Meshes a pool (stone floor, water FLOOR + 1 to TOP) with `id` at (x, y, z) in region cells, and returns every water quad as four [x, y, z] corners. */
function waterQuads(id, y, at = SPOT) {
  const r = new Uint16Array(RW * RW * H);
  for (let x = CS; x < CS + POOL; x++) for (let z = CS; z < CS + POOL; z++) { r[idx(x, FLOOR, z)] = ID.stone; for (let yy = FLOOR + 1; yy <= TOP; yy++) r[idx(x, yy, z)] = ID.water_8; }
  r[idx(at[0], y, at[1])] = id;
  const sections = meshColumn(r, new Uint8Array(RW * RW * H).fill(15), new Uint8Array(RW * RW * H), {y0: 0, syLo: 0, syHi: 1, floorY: 0});
  const quads = [];
  for (const mesh of sections.map(s => s.bl).filter(Boolean)) for (let v = 0; v < mesh.pos.length / 3; v += 4) quads.push([0, 1, 2, 3].map(k => [mesh.pos[(v + k) * 3], mesh.pos[(v + k) * 3 + 1], mesh.pos[(v + k) * 3 + 2]]));
  return quads;
}
const EPS = 1e-3;
/** Water side quads standing on a face of the cell at (lx, y, lz): the walls of water round it. */
const walls = (quads, lx, y, lz) => quads.filter(q => q.every(p => p[0] >= lx - EPS && p[0] <= lx + 1 + EPS && p[2] >= lz - EPS && p[2] <= lz + 1 + EPS && p[1] >= y - EPS && p[1] <= y + 1 + EPS)
  && ([lx, lx + 1].some(x => q.every(p => Math.abs(p[0] - x) < EPS)) || [lz, lz + 1].some(z => q.every(p => Math.abs(p[2] - z) < EPS)))).length;
const [LX, LZ] = SPOT.map(v => v - CS);
for (const key of ["torch", "lantern", "ladder_n", "sign_wall_n", "rope", "stalac_a"]) {
  check(`${key}~wet deep in the sea: no wall of water round it`, walls(waterQuads(twinOf(key), FLOOR + 2), LX, FLOOR + 2, LZ) === 0);
  check(`contrast: a dry ${key} has walls of water round it`, walls(waterQuads(ID[key], FLOOR + 2), LX, FLOOR + 2, LZ) >= 4);
}
{ // a waterlogged torch at the pool's edge: its side toward the open air gets a wall of water, its sides toward the pool get none
  const edge = [CS, CS + 5], quads = waterQuads(twinOf("torch"), FLOOR + 2, edge);
  check("a waterlogged torch on the pool's edge has a wall of water toward the air", walls(quads, 0, FLOOR + 2, 5) === 1, String(walls(quads, 0, FLOOR + 2, 5)));
  const drySide = waterQuads(ID.torch, FLOOR + 2, edge);
  check("contrast: a dry torch on the edge has a wall on each side that meets water", walls(drySide, 0, FLOOR + 2, 5) === 3, String(walls(drySide, 0, FLOOR + 2, 5)));
}
{ // the water surface over a waterlogged torch in the top water cell
  const quads = waterQuads(twinOf("torch"), TOP), surface = quads.filter(q => q.every(p => p[0] >= LX - EPS && p[0] <= LX + 1 + EPS && p[2] >= LZ - EPS && p[2] <= LZ + 1 + EPS && p[1] > TOP + 0.5)).length;
  check("the surface is drawn over a waterlogged torch in the top water cell", surface === 1, String(surface));
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
