// Block-built boats without a browser (assembly/hull.js, assembly/boat.js): what floats and how deep, launching a hull from a Ship Helm, rowing, the shore, saving, setting it down.
// Run: node tests/hulls.mjs
import assert from "node:assert/strict";
import * as THREE from "three";
import {ID, blocks} from "../src/game/blocks.js";
import {weightOf, fillOf, isHullBlock, measureHull, displacement, restingBase, heaveStep} from "../src/game/assembly/hull.js";
import {launchBoat, planLaunch, restoreBoat, moorBoat, rowPower, oarlocks, groundContacts, BOAT_KIND} from "../src/game/assembly/boat.js";
import {Assembly} from "../src/game/assembly/assembly.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const DT = 1 / 20;

/** A lake: water up to the top cell WATER_TOP in a square, stone ground below and a stone shore outside. Static blocks go in `placed`. */
const WATER_TOP = 59, LAKE = 20;
function scene() {
  const placed = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const inLake = (x, z) => Math.abs(x) <= LAKE && Math.abs(z) <= LAKE;
  const getBlock = (x, y, z) => {
    if (placed.has(key(x, y, z))) return placed.get(key(x, y, z));
    if (y < 50) return ID.stone;
    if (!inLake(x, z)) return y <= 60 ? ID.stone : 0;
    return y <= WATER_TOP ? ID.water_8 : 0;
  };
  const world = {getBlock, setBlock: (x, y, z, id) => placed.set(key(x, y, z), id), column: () => ({ready: true, top: 60}), minY: 0};
  const sounds = [], said = [];
  const g = {sound: (...a) => sounds.push(a[0]), say: text => said.push(text), fx: {water: {splash() {}}, ripples: {ring() {}}}};
  const manager = {world, g, renderer: {opaqueMaterial: new THREE.MeshBasicMaterial()}, list: [], helm: null,
    add(asm) { asm.manager = manager; manager.list.push(asm); return asm; }, remove(asm) { manager.list.splice(manager.list.indexOf(asm), 1); }};
  return {world, manager, g, sounds, said};
}
/** A plank raft w x d on the water with its deck at the surface, a Ship Helm in the middle. */
function raft(world, w = 5, d = 7, x0 = -2, z0 = -3, y = WATER_TOP, id = ID.oak_planks) {
  for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) world.setBlock(x0 + x, y, z0 + z, id);
  world.setBlock(x0 + (w >> 1), y + 1, z0 + (d >> 1), ID.ship_helm);
  return [x0 + (w >> 1), y + 1, z0 + (d >> 1)];
}
const run = (asm, seconds, dt = DT) => { for (let t = 0; t < seconds; t += dt) asm.step(dt); };
const helmKeys = (asm, keys) => { asm.controller.keys = keys; };

test("weights: wood floats, stone and metal sink, a slab is half a block, a fence post is thin", () => {
  assert.equal(weightOf(blocks[ID.oak_planks]), 0.4);
  assert.ok(weightOf(blocks[ID.stone]) > 2);
  assert.ok(weightOf(blocks[ID.pine_planks_slab]) < weightOf(blocks[ID.pine_planks]));
  assert.ok(fillOf(blocks[ID.fence]) < 0.5, `fence fill ${fillOf(blocks[ID.fence])}`);
  assert.equal(fillOf({boxes: [[0, 0, 0, 16, 8, 16]]}), 0.5);
});

test("what is a hull block: built blocks yes, raw ground and water no, waterlogged twins count as their dry block", () => {
  for (const k of ["oak_planks", "oak_log", "stone_brick", "fluff_white", "fence", "glass", "ship_helm"]) assert.ok(isHullBlock(blocks[ID[k]]), k);
  for (const k of ["stone", "dirt", "grass", "sand", "ice", "water_8", "gravel"]) assert.ok(!isHullBlock(blocks[ID[k]]), k);
  assert.ok(blocks[ID.fence].wetId !== undefined && blocks[blocks[ID.fence].wetId].dryId === ID.fence);
});

test("displacement and resting height: a plank sits 0.4 deep, stone sinks, a hollow stone box floats", () => {
  const one = [{bottom: 0, top: 0}];
  assert.deepEqual(displacement(one, 10, [10.5]), {volume: 0.5, plane: 1});
  assert.deepEqual(displacement(one, 8, [10.5]), {volume: 1, plane: 0});
  assert.deepEqual(displacement(one, 12, [10.5]), {volume: 0, plane: 0});
  assert.ok(Math.abs(restingBase(one, 0.4, [10]) - 9.6) < 1e-6);
  assert.equal(restingBase(one, 2.5, [10]), null);
  // a stone box 5 x 5 x 3 with a floor, walls and no roof: weight 2.5 * (25 + 36), span 3 per column over a 25 column footprint: displaced 75 at best, weight 152: sinks
  const cells = [];
  for (let x = 0; x < 5; x++) for (let z = 0; z < 5; z++) for (let y = 0; y < 3; y++) if (y === 0 || x === 0 || z === 0 || x === 4 || z === 4) cells.push([x, y, z, ID.stone]);
  const hull = measureHull(fn => cells.forEach(c => fn(...c)), id => weightOf(blocks[id]));
  assert.equal(restingBase(hull.columns, hull.mass, hull.columns.map(() => 10)), null);
  // the same box in a light block (density 0.4): floats, and the floor sits under the water by weight / area
  const light = measureHull(fn => cells.forEach(c => fn(...c)), () => 0.4);
  const base = restingBase(light.columns, light.mass, light.columns.map(() => 10));
  assert.ok(base !== null && base < 10 && base > 10 - 3, `base ${base}`);
  assert.ok(Math.abs(displacement(light.columns, base, light.columns.map(() => 10)).volume - light.mass) < 1e-4, "displaces exactly its weight");
});

test("heave: a raft dropped from 2 blocks settles at its resting height without lasting bob", () => {
  const cols = [];
  for (let x = 0; x < 5; x++) for (let z = 0; z < 7; z++) cols.push({x, z, bottom: 0, top: 0});
  const surface = cols.map(() => 60), mass = cols.length * 0.4, rest = restingBase(cols, mass, surface);
  let s = {y: 62, vy: 0}, lowest = Infinity, late = 0;
  for (let t = 0; t < 8; t += 1 / 60) {
    s = heaveStep(s, displacement(cols, s.y, surface), mass, 1 / 60);
    lowest = Math.min(lowest, s.y);
    if (t > 5) late = Math.max(late, Math.abs(s.y - rest));
  }
  assert.ok(late < 0.01, `still ${late} off after 5 s`);
  assert.ok(lowest > rest - 1.5, `plunged to ${lowest} for a rest at ${rest}`);
});

test("rowPower and oarlocks", () => {
  assert.equal(rowPower(1, 10), 1);
  assert.equal(rowPower(4, 40), 1);
  assert.deepEqual(oarlocks(x => x >= -2 && x <= 2, 0), {left: -2, right: 3});
  assert.deepEqual(oarlocks(x => x === 0, 0), {left: 0, right: 1});
});

test("launch refusals: no water around, hull above the water, too heavy, raw ground is not hull", () => {
  let {world} = scene();
  let helm = raft(world, 3, 3, 30, 30, 61); // beside the lake, on the shore
  assert.match(planLaunch(world, helm).problem, /no water/);
  ({world} = scene());
  helm = raft(world, 3, 3, -1, -1, WATER_TOP + 2); // a floating slab two blocks above the water
  assert.match(planLaunch(world, helm).problem, /above the water|no water/);
  ({world} = scene());
  helm = raft(world, 4, 4, -2, -2, WATER_TOP, ID.stone_brick); // stone brick: 2.5 each, one layer
  assert.match(planLaunch(world, helm).problem, /too heavy/);
  ({world} = scene());
  helm = raft(world, 4, 4, -2, -2, WATER_TOP);
  const plan = planLaunch(world, helm);
  assert.ok(!plan.problem, plan.problem);
  assert.equal(plan.cells.length, 17, "16 planks and the helm; the lake water and the stone ground are not taken");
  assert.ok(Math.abs(plan.level - (WATER_TOP + 0.9)) < 1e-6, `level ${plan.level}`);
});

test("a hull joined to the ground or to a pier is refused, with a gap of water it is fine", () => {
  assert.deepEqual(groundContacts([{x: 0, y: 5, z: 0}], (x, y) => y === 4 ? ID.stone : 0), {count: 1, first: [0, 4, 0]});
  assert.deepEqual(groundContacts([{x: 0, y: 5, z: 0}], () => 0), {count: 0, first: null});
  let {world} = scene();
  let helm = raft(world, 4, 4, 14, 0, WATER_TOP); // a raft in the water, then a plank pier from its east edge to the stone bank
  for (let x = 18; x <= LAKE + 1; x++) world.setBlock(x, WATER_TOP, 1, ID.oak_planks);
  assert.match(planLaunch(world, helm).problem, /touches the ground/, "the pier joins the hull to the shore");
  ({world} = scene());
  helm = raft(world, 4, 4, 14, 0, WATER_TOP);
  assert.ok(!planLaunch(world, helm).problem, "the same raft with no pier");
  ({world} = scene());
  helm = raft(world, 4, 4, -2, -2, WATER_TOP); world.setBlock(2, WATER_TOP, -1, ID.stone); // a rock against the side
  assert.match(planLaunch(world, helm).problem, /touches the ground/, "a rock touching the hull");
});

test("launch: the hull is lifted, water fills where it stood, the boat floats at its resting height", () => {
  const {world, manager, said} = scene();
  const helm = raft(world);
  assert.ok(launchBoat(manager, {x: helm[0], y: helm[1], z: helm[2], id: ID.ship_helm}), said.join());
  const asm = manager.list[0];
  assert.equal(asm.kind, BOAT_KIND);
  assert.equal(world.getBlock(-2, WATER_TOP, -3), ID.water_8, "the water is back where the hull stood");
  assert.equal(world.getBlock(0, WATER_TOP + 1, 0), 0, "the helm cell is air again");
  run(asm, 10);
  const c = asm.controller, rest = restingBase(c.hull.columns, c.hull.mass, c.hull.columns.map(() => WATER_TOP + 0.9));
  assert.ok(Math.abs(asm.pos[1] - rest) < 0.02, `y ${asm.pos[1]} rest ${rest}`);
  assert.ok(Math.abs(asm.vel[1]) < 0.05, "no bob left");
  assert.equal(c.benches.length, 1);
  assert.equal(c.pivots.length, 2, "one pair of oars");
});

test("rowing: W moves the bow's way, the boat glides and stops, A and D turn, the oars move", () => {
  const {world, manager} = scene();
  const helm = raft(world);
  launchBoat(manager, {x: helm[0], y: helm[1], z: helm[2], id: ID.ship_helm});
  const asm = manager.list[0], z0 = asm.pos[2];
  run(asm, 3);
  helmKeys(asm, {forward: 1, turn: 0});
  run(asm, 4);
  assert.ok(asm.pos[2] < z0 - 3, `rowed north ${z0 - asm.pos[2]}`);
  assert.ok(asm.controller.pivots.some(p => Math.abs(p.rotation.y) > 0.1), "the oars sweep");
  helmKeys(asm, {forward: 0, turn: 0});
  run(asm, 12);
  assert.ok(Math.hypot(...asm.speed) < 0.2, `coasted to rest, speed ${Math.hypot(...asm.speed)}`);
  const yaw0 = asm.yaw;
  helmKeys(asm, {forward: 0, turn: -1}); run(asm, 3);
  assert.ok(asm.yaw > yaw0 + 0.1, "A turns left (positive yaw)");
});

test("the shore stops it and it stays upright and afloat", () => {
  const {world, manager} = scene();
  const helm = raft(world, 3, 3, -1, -1);
  launchBoat(manager, {x: helm[0], y: helm[1], z: helm[2], id: ID.ship_helm});
  const asm = manager.list[0];
  run(asm, 2);
  helmKeys(asm, {forward: 1, turn: 0});
  run(asm, 20);
  assert.ok(asm.pos[2] > -LAKE - 3, `stopped at the north shore, z ${asm.pos[2]}`);
  assert.ok(asm.pos[2] < -LAKE + 3, `reached the shore, z ${asm.pos[2]}`);
  assert.ok(asm.pos[1] > WATER_TOP - 1 && asm.pos[1] < WATER_TOP + 1, `still afloat, y ${asm.pos[1]}`);
});

test("more benches, more power; a heavier hull rows slower", () => {
  const light = scene(), heavy = scene();
  const h1 = raft(light.world, 3, 3, -1, -1);
  for (let y = 1; y <= 4; y++) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if (x === -1 || x === 1 || z === -1 || z === 1) heavy.world.setBlock(x, WATER_TOP + y, z, ID.oak_log);
  const h2 = raft(heavy.world, 3, 3, -1, -1);
  launchBoat(light.manager, {x: h1[0], y: h1[1], z: h1[2], id: ID.ship_helm});
  launchBoat(heavy.manager, {x: h2[0], y: h2[1], z: h2[2], id: ID.ship_helm});
  const a = light.manager.list[0], b = heavy.manager.list[0];
  assert.ok(b.controller.hull.mass > a.controller.hull.mass * 2);
  const rowed = asm => { run(asm, 2); const z = asm.pos[2]; helmKeys(asm, {forward: 1, turn: 0}); run(asm, 3); return z - asm.pos[2]; };
  const near = rowed(a), far = rowed(b);
  assert.ok(near > far * 1.5, `light rowed ${near}, heavy ${far}`);
});

test("save and restore: the same blocks, pose and controller state", () => {
  const {world, manager} = scene();
  const helm = raft(world);
  launchBoat(manager, {x: helm[0], y: helm[1], z: helm[2], id: ID.ship_helm});
  const asm = manager.list[0];
  run(asm, 2); helmKeys(asm, {forward: 1, turn: 0}); run(asm, 2);
  const json = JSON.parse(JSON.stringify(asm.toJSON()));
  const other = scene();
  const back = restoreBoat(json, other.manager);
  assert.equal(back.grid.count, asm.grid.count);
  assert.deepEqual(back.pos, asm.pos);
  assert.ok(Math.abs(back.controller.vz - asm.controller.vz) < 1e-9);
  assert.equal(back.kind, BOAT_KIND);
});

test("moor: sneak and right click on a still boat sets the hull down as blocks", () => {
  const {world, manager, said} = scene();
  const helm = raft(world);
  launchBoat(manager, {x: helm[0], y: helm[1], z: helm[2], id: ID.ship_helm});
  const asm = manager.list[0];
  run(asm, 8);
  moorBoat(manager, asm);
  assert.equal(manager.list.length, 0, said.join());
  const planks = [];
  for (let y = WATER_TOP - 1; y <= WATER_TOP + 2; y++) for (let x = -4; x <= 4; x++) for (let z = -5; z <= 5; z++) if (world.getBlock(x, y, z) === ID.oak_planks) planks.push([x, y, z]);
  assert.equal(planks.length, 35, "all 35 planks are back");
  assert.ok(Array.from({length: 4}, (_, y) => world.getBlock(0, WATER_TOP + y, 0)).includes(ID.ship_helm));
});

test("cost: a 100 column hull steps in well under a millisecond", () => {
  const {world, manager} = scene();
  const helm = raft(world, 10, 10, -5, -5);
  launchBoat(manager, {x: helm[0], y: helm[1], z: helm[2], id: ID.ship_helm});
  const asm = manager.list[0];
  run(asm, 3);
  helmKeys(asm, {forward: 1, turn: 1});
  const steps = 400, t0 = performance.now();
  for (let i = 0; i < steps; i++) { asm.step(DT); if (asm.pos[2] < -LAKE + 6) asm.setPose([0, asm.pos[1], 5]); }
  const ms = (performance.now() - t0) / steps;
  console.log(`   ${ms.toFixed(3)} ms per step, ${asm.controller.hull.columns.length} columns`);
  assert.ok(ms < 1, `${ms} ms per step`);
});

console.log(`\n${passed} passed`);
