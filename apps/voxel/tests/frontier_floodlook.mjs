// The woodcutter's look reaches the same tree and stand as one ladder of searches per tree side (body25), for far fewer cells: ONE flood of the cells his body reaches answers every tree side (bodies.js probeReach).
// F1 behind a long wall: pickTree's tree and stand equal the answer of canWalkTo for every side (the reference run), and the look reads under COST_FRACTION of the reference's cells.
// F2 a second look from another cell of the same region, and a repeat look, read under REPEAT_FRACTION of the first look's cells (the finished flood is shared).
// F3 reach is not symmetric: a body in a pit he dropped into is not told a way out exists because another body's flood reached the tree (his flood is asked, or a search).
// Run: node tests/frontier_floodlook.mjs   env: TOWN=4 SEED=1
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {markNearWork, markNearEat} from "../src/game/frontier/match/nearwork.js";
import {nextTree} from "../src/game/frontier/world/tradeerrands.js";
import {blocks} from "../src/game/blocks.js";

const TOWN = Number(process.env.TOWN ?? 4), SEED = Number(process.env.SEED ?? 1), SETUP_DAYS = 0.2, MARK_EVERY_TICKS = 50, WALL_HEIGHT_BLOCKS = 40, RINGED = 8, RING_RADIUS = 5,COST_FRACTION = 0.5, REPEAT_FRACTION = 0.1, PIT_DEPTH = 3, FLOOR_SCAN = 8, COLUMNS_AWAY = 3,INSIDE_STEPS = 2,SIDE_STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];
let seed = SEED; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const head = await makeNearTown({townId: TOWN, farming: true, errands: ["woodcutter"]}), {rt} = head;
let ticks = 0;
await runNearDays(head, SETUP_DAYS, {marks: true, onTick: async h => { if (ticks++ % MARK_EVERY_TICKS === 0) { await markNearWork(h, ["woodcutter"]); await markNearEat(h, h.entries.filter(e => e.mob).map(e => e.person.id)); } }});
const trades = rt.actors.trades, world = rt.g.world, realGet = world.getBlock.bind(world), bodies = rt.avatars.bodies;
const woodcutter = head.entries.find(x => x.person.job === "woodcutter" && x.mob && trades.states.get(x.person.id));
assert.ok(woodcutter, `town ${TOWN} has a woodcutter with a body`);
const grove = rt.ground.groves.find(g => g.town === woodcutter.town.id), get = (x, y, z) => world.getBlock(x, y, z), b = woodcutter.mob.body, s = trades.states.get(woodcutter.person.id);
if (s.errand) { trades.work.cancel(s.errand); trades.finish(woodcutter, s, null, "the test starts a new look"); }
const fresh = () => { trades.claimed.clear(); trades.failedAt.clear(); trades.unreachable.clear(); };
fresh(); trades.floods.length = 0;
const stone = blocks.findIndex(x => x?.name === "Stone Bricks"), home = {x: b.x, y: b.y, z: b.z};
const ringed = [], taken = new Set(); // the RINGED nearest trees each get a closed wall round them: no way reaches them from outside
for (let i = 0; i < RINGED; i++) {
  const found = nextTree(grove.trees, get, trades.rules, [b.x, b.z], taken, t => trades.keyOf(woodcutter.town.id, t)) ?? trades.farTree(woodcutter, grove, get, taken);
  assert.ok(found, "the grove has trees to wall in");
  taken.add(trades.keyOf(woodcutter.town.id, found.tree)); ringed.push(found.tree);
}
const inWall = (x, y, z) => y >= Math.floor(home.y) - 2 && y < Math.floor(home.y) + WALL_HEIGHT_BLOCKS && ringed.some(t => Math.max(Math.abs(Math.floor(x) - t.x), Math.abs(Math.floor(z) - t.z)) === RING_RADIUS);
let pit = null; // the cell of the pit of F3, once dug
world.getBlock = (x, y, z) => pit && x === pit.x && z === pit.z && y >= pit.y - PIT_DEPTH && y < pit.y ? 0 : (inWall(x, y, z) ? stone : realGet(x, y, z));
const look = () => { fresh(); const before = trades.probes.cells; const r = trades.pickTree(woodcutter, grove, get); return {r, cells: trades.probes.cells - before}; };
const same = (a, c) => a.r?.tree.p === c.r?.tree.p && JSON.stringify(a.r?.stand) === JSON.stringify(c.r?.stand);
try {
  const flood = bodies.probeReach;
  trades.floods.length = 0;
  bodies.probeReach = function* (from, spot, meter) { return this.canWalkTo(from, spot); }; // the reference: one ladder of searches per side, as master's pickTree
  const ref = look();
  bodies.probeReach = flood; trades.floods.length = 0;
  const first = look();
  console.log(`F1 reference ${ref.cells} cells, flood ${first.cells} cells; tree ${ref.r?.tree.p} / ${first.r?.tree.p}`);
  assert.ok(same(ref, first), "F1 the flood look chose another tree or stand than the ladder of searches");
  assert.ok(first.cells < ref.cells * COST_FRACTION, `F1 the flood look read ${first.cells} cells, the reference ${ref.cells}: not under ${COST_FRACTION}`);
  const repeat = (() => { const before = trades.probes.cells; fresh(); const r = trades.pickTree(woodcutter, grove, get); return {r, cells: trades.probes.cells - before}; })(); // the floods stay: only the tree memo is cleared
  console.log(`F2 repeat look ${repeat.cells} cells (first ${first.cells})`);
  assert.ok(same(first, repeat) && repeat.cells <= first.cells * REPEAT_FRACTION, `F2 the repeat look read ${repeat.cells} cells, the first ${first.cells}`);
  const step = SIDE_STEPS.find(([dx, dz]) => { const x = Math.floor(b.x) + dx, z = Math.floor(b.z) + dz; return get(x, Math.floor(b.y) - 1, z) > 0 && get(x, Math.floor(b.y), z) === 0 && get(x, Math.floor(b.y) + 1, z) === 0; });
  assert.ok(step, "the woodcutter has a free cell beside him");
  const where = {x: b.x, z: b.z}; b.x += step[0]; b.z += step[1];
  const other = (() => { const before = trades.probes.cells; fresh(); const r = trades.pickTree(woodcutter, grove, get); return {r, cells: trades.probes.cells - before}; })();
  console.log(`F2 look from the next cell ${other.cells} cells`);
  assert.ok(other.cells <= first.cells * REPEAT_FRACTION || other.r?.tree.p === first.r?.tree.p, `F2 the look from a cell of the same region read ${other.cells} cells (first ${first.cells})`);
  b.x = where.x; b.z = where.z;
  // F3: a pit beside him; a body at its bottom must not get the answer the body above got
  const px = Math.floor(b.x) + step[0] * 2, pz = Math.floor(b.z) + step[1] * 2;
  pit = {x: px, y: Math.floor(b.y), z: pz};
  const spot = first.r.stand.spot, bottom = {x: px + 0.5, y: Math.floor(b.y) - PIT_DEPTH, z: pz + 0.5}, above = {x: b.x, y: b.y, z: b.z};
  const run = (from, meter, to = spot) => { const g = bodies.probeReach(from, to, meter); let r = g.next(); while (!r.done) { meter.left = Infinity; r = g.next(); } return r.value; };
  const meter = () => ({left: Infinity, floods: trades.floods});
  const high = run(above, meter()), low = run(bottom, meter()), truth = bodies.canWalkTo(bottom, spot);
  console.log(`F3 above: ${high.reached}; pit bottom: ${low.reached} (canWalkTo ${truth.reached})`);
  assert.equal(low.reached, truth.reached, "F3 the body in the pit got another answer than canWalkTo");
  // F4: the woodcutter's finished flood missed a walled-in tree. A body standing INSIDE that wall is outside the flood and can reach the tree: another body's flood must not skip it
  pit = null;
  const ring = ringed[0], floorAt = (x, z) => { for (let y = Math.floor(b.y) - FLOOR_SCAN; y < Math.floor(b.y) + FLOOR_SCAN; y++) if (get(x, y - 1, z) > 0 && get(x, y, z) === 0 && get(x, y + 1, z) === 0) return y; return null; };
  const insideX = ring.x + INSIDE_STEPS, insideY = floorAt(insideX, ring.z), spotY = floorAt(insideX + 1, ring.z);
  assert.ok(insideY !== null && spotY !== null, "F4 the ground inside the wall can be stood on");
  const walledSpot = {x: insideX + 1.5, y: spotY, z: ring.z + 0.5}, inside = {x: insideX + 0.5, y: insideY, z: ring.z + 0.5};
  assert.ok(trades.floods.some(f => f.search.reached(Math.floor(b.x), Math.floor(b.z), b.y) && !f.search.reached(Math.floor(walledSpot.x), Math.floor(walledSpot.z), walledSpot.y)), "F4 a finished flood of the woodcutter's cell exists and missed the walled-in spot");
  const inTruth = bodies.canWalkTo(inside, walledSpot), outTruth = bodies.canWalkTo(above, walledSpot), shared = run(inside, meter(), walledSpot);
  console.log(`F4 walled spot: canWalkTo from inside ${inTruth.reached}, from the woodcutter ${outTruth.reached}; probeReach from inside ${shared.reached} (floods kept ${trades.floods.length})`);
  assert.ok(inTruth.reached && !outTruth.reached, "F4 setup: the inside body reaches the spot, the woodcutter does not");
  assert.equal(shared.reached, inTruth.reached, "F4 the body outside the flood was told 'unreachable' by a flood he is not in");
  // F5: a block changed through world.setBlock (the "block" event) where a finished flood read drops that flood; a patch of world.getBlock sends no event, so a test that patches it must clear trades.floods itself
  assert.ok(trades.floods.length > 0, "F5 a finished flood is kept before the change");
  world.setBlock(Math.floor(b.x) + step[0], Math.floor(b.y), Math.floor(b.z) + step[1], stone);
  assert.equal(trades.floods.length, 0, "F5 the flood that read the changed place is dropped");
  console.log("F5 setBlock beside the woodcutter dropped the finished flood");
  // F6: a column that LOADS after a flood ran. The flood read it as not loaded (getBlock -1: no ground), so what it called unreachable may not be. world.js sends "ready" for a loaded column, no "block" events
  const colX = (Math.floor(b.x) >> 4) + COLUMNS_AWAY, colZ = Math.floor(b.z) >> 4, unloadedPatch = world.getBlock;
  world.getBlock = (x, y, z) => (x >> 4) === colX && (z >> 4) === colZ ? -1 : unloadedPatch(x, y, z);
  trades.floods.length = 0; look();
  console.log(`F6 floods kept by a look with column ${colX},${colZ} unloaded: ${trades.floods.length}, of them met unloaded land: ${trades.floods.filter(f => f.search.unloaded).length}`);
  assert.ok(trades.floods.some(f => f.search.unloaded), "F6 the look kept a flood that met the unloaded column");
  world.getBlock = unloadedPatch;
  trades.columnLoaded({cx: colX, cz: colZ}); // the column loads (the real world calls it from its "ready" and "deep" events; this headless world never sends them, headtown.js)
  assert.equal(trades.floods.filter(f => f.search.unloaded).length, 0, "F6 a flood that met unloaded land is dropped when a column of its window loads");
} finally { world.getBlock = realGet; }
console.log("ok   F1 same tree and stand for fewer cells; F2 repeat looks are nearly free; F3 asymmetric reach");
process.exit(0);
