// The hot-air balloon without a browser (assembly/balloon.js): heat and climb, the wind of each height, drifting, landing, placing it on the ground (and not where there is no room), saving, packing it up.
// Run: node tests/balloon.mjs
import assert from "node:assert/strict";
import {ID, SOLID} from "../src/game/blocks.js";
import {windAloft, stepHeat, climbTarget, balloonBlocks, buildBalloon, restoreBalloon, placeBalloon, BALLOON_KIND, BALLOON_ITEM, HELM_CELL} from "../src/game/assembly/balloon.js";
import {ITEM} from "../src/game/items.js";
import {recipes} from "../src/game/items.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const DT = 1 / 20, GROUND = 60;

/** Flat stone ground up to and including y = GROUND. A manager stand-in with the pieces the balloon touches; `things` are the drops and sounds it made. */
function scene(wind = {x: 1, z: 0, strength: 0}) {
  const placed = new Map(), things = {drops: [], said: [], sounds: [], flames: 0};
  const key = (x, y, z) => `${x},${y},${z}`;
  const world = {getBlock: (x, y, z) => placed.get(key(x, y, z)) ?? (y <= GROUND ? ID.stone : 0), column: () => ({ready: true, top: GROUND + 100}), terrain: {}}; // the top of a column is only an upper bound for the sweep
  const g = {world, weather: {wind}, assemblies: {helm: null}, finds: {people: {lightAt: () => 1}}, player: {yaw: 0, mode: "creative"}, inventory: {takeOne() {}, selected: 0},
    particles: {add() { things.flames++; }}, sound: n => things.sounds.push(n), say: t => things.said.push(t), drop: (...a) => things.drops.push(a)};
  const manager = {world, g, list: [], helm: null, add(asm) { asm.manager = manager; manager.list.push(asm); return asm; }, remove(asm) { asm.dead = true; manager.list.splice(manager.list.indexOf(asm), 1); }};
  return {world, manager, g, things, placed};
}
const run = (asm, seconds, hover = false) => { for (let t = 0; t < seconds; t += DT) { if (hover) asm.controller.heat = 0.5; asm.step(DT); } };

test("heat: the burner heats, the vent cools, the envelope leaks, and it stays between 0 and 1", () => {
  assert.ok(Math.abs(stepHeat(0.5, true, false, 1) - 0.77) < 1e-9);
  assert.ok(Math.abs(stepHeat(0.5, false, true, 1) - 0.07) < 1e-9);
  assert.ok(Math.abs(stepHeat(0.5, false, false, 10) - 0.2) < 1e-9);
  assert.equal(stepHeat(0.99, true, false, 5), 1);
  assert.equal(stepHeat(0.01, false, true, 5), 0);
  assert.equal(climbTarget(0.5), 0);
  assert.ok(climbTarget(0.9) > 0 && climbTarget(0.1) < 0);
});

test("wind: layer 0 follows the weather, higher layers turn and change speed, and it is smooth", () => {
  const base = {x: 1, z: 0, strength: 0.5};
  const low = windAloft(base, 5), mid = windAloft(base, 100), high = windAloft(base, 200);
  assert.ok(low[0] > 0 && Math.abs(Math.atan2(low[1], low[0])) < 0.2, "near the ground it goes with the weather wind");
  const angle = w => Math.atan2(w[1], w[0]);
  assert.ok(Math.abs(angle(mid) - angle(low)) > 0.2 || Math.abs(angle(high) - angle(low)) > 0.2, "higher layers turn");
  assert.ok(Math.hypot(...mid) !== Math.hypot(...high), "speeds differ");
  let worst = 0;
  for (let y = 0; y < 300; y += 0.5) { const a = windAloft(base, y), b = windAloft(base, y + 0.5); worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1])); }
  assert.ok(worst < 0.5, `wind changes by ${worst} per half block of height: no jumps`);
  const gale = Math.hypot(...windAloft({x: 1, z: 0, strength: 1}, 5)), calm = Math.hypot(...windAloft({x: 1, z: 0, strength: 0}, 5));
  assert.ok(gale > calm * 2, "a gale blows harder aloft");
});

test("the design: a plank floor, a helm in front, a burner lantern, a striped cloth shell, no block inside the basket", () => {
  const list = balloonBlocks(), at = (x, y, z) => list.find(b => b[0] === x && b[1] === y && b[2] === z)?.[3];
  assert.equal(at(...HELM_CELL), ID.ship_helm);
  assert.equal(at(0, 0, 0), ID.oak_planks);
  assert.equal(at(0, 4, 0), ID.lantern);
  assert.equal(at(0, 1, 1), undefined, "a gap at the back to step in");
  assert.equal(at(0, 1, 0), undefined, "room to stand");
  assert.ok(list.some(b => b[3] === ID.fluff_red) && list.some(b => b[3] === ID.fluff_white));
  assert.ok(list.length < 600, `${list.length} blocks`);
});

test("a recipe and an item exist", () => {
  assert.ok(ITEM[BALLOON_ITEM] !== undefined);
  assert.ok(recipes.some(r => r.out === BALLOON_ITEM), "craftable");
});

test("burning lifts it, venting sinks it, a balloon left alone settles", () => {
  const {manager} = scene();
  const asm = manager.add(buildBalloon({pos: [0, GROUND + 30, 0]}));
  asm.controller.heat = 0.5;
  asm.controller.keys.burn = true; run(asm, 5);
  assert.ok(asm.pos[1] > GROUND + 31, `climbed to ${asm.pos[1]}`);
  const peak = asm.pos[1];
  asm.controller.keys.burn = false; asm.controller.keys.vent = true; run(asm, 8);
  assert.ok(asm.pos[1] < peak, `vented down from ${peak} to ${asm.pos[1]}`);
  asm.controller.keys.vent = false; asm.controller.heat = 0.5; asm.controller.vy = 0;
  const before = asm.controller.heat; run(asm, 10);
  assert.ok(asm.controller.heat < before, "it cooled on its own, so it settles");
});

test("it drifts with the wind of its height and the layers send it different ways", () => {
  const a = scene(), b = scene();
  const low = a.manager.add(buildBalloon({pos: [0, GROUND + 6, 0]})), high = b.manager.add(buildBalloon({pos: [0, GROUND + 110, 0]}));
  for (const asm of [low, high]) asm.controller.heat = 0.5;
  run(low, 60, true); run(high, 60, true);
  const dl = [low.pos[0], low.pos[2]], dh = [high.pos[0], high.pos[2]];
  assert.ok(dl[0] > 30, `low drifted east ${dl}`);
  assert.ok(Math.hypot(dl[0] - dh[0], dl[1] - dh[1]) > 10, `the two heights drifted apart: low ${dl} high ${dh}`);
});

test("it lands on the ground and stays there: no wind drags it along the ground, burning lifts it off again", () => {
  const {manager, world} = scene({x: 1, z: 0, strength: 1});
  const asm = manager.add(buildBalloon({pos: [0, GROUND + 1.5, 0]}));
  asm.controller.heat = 0.1;
  run(asm, 8);
  assert.ok(Math.abs(asm.pos[1] - (GROUND + 1)) < 0.1, `rests on the ground, y ${asm.pos[1]}`);
  const x = asm.pos[0];
  run(asm, 10);
  assert.ok(Math.abs(asm.pos[0] - x) < 0.3, `did not slide on the ground: moved ${asm.pos[0] - x}`);
  asm.controller.heat = 0.9; asm.controller.keys.burn = true;
  run(asm, 6);
  assert.ok(asm.pos[1] > GROUND + 3, `lifted off, y ${asm.pos[1]}`);
  void world;
});

test("trees and hills stop it sideways", () => {
  const {manager, placed} = scene({x: 1, z: 0, strength: 1});
  for (let y = GROUND + 1; y < GROUND + 40; y++) for (let z = -8; z <= 8; z++) for (let x = 12; x <= 14; x++) placed.set(`${x},${y},${z}`, ID.stone);
  const asm = manager.add(buildBalloon({pos: [0, GROUND + 8, 0]}));
  asm.controller.heat = 0.5;
  run(asm, 30);
  assert.ok(asm.pos[0] < 12, `stopped by the wall, x ${asm.pos[0]}`);
});

test("it does not fall through ground that is not loaded", () => {
  const {manager, world} = scene();
  world.getBlock = (x, y) => y <= GROUND + 10 ? -1 : 0;
  const asm = manager.add(buildBalloon({pos: [0, GROUND + 8, 0]}));
  asm.controller.heat = 0;
  run(asm, 5);
  assert.equal(asm.pos[1], GROUND + 8);
});

test("placing: on flat ground yes, under a low roof no, on a wall no; the item is spent in survival", () => {
  let {manager, g, things} = scene();
  g.player.mode = "survival"; let spent = 0; g.inventory.takeOne = () => spent++;
  assert.ok(placeBalloon(manager, {x: 0, y: GROUND, z: 0, nx: 0, ny: 1, nz: 0, id: ID.stone}));
  assert.equal(manager.list.length, 1, things.said.join());
  assert.equal(manager.list[0].kind, BALLOON_KIND);
  assert.equal(spent, 1);
  ({manager, g, things} = scene());
  placeBalloon(manager, {x: 0, y: GROUND, z: 0, nx: 1, ny: 0, nz: 0, id: ID.stone});
  assert.equal(manager.list.length, 0); assert.match(things.said.join(), /flat ground/);
  ({manager, g, things} = scene());
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) g.world.getBlock = ((old) => (X, Y, Z) => Y === GROUND + 12 && Math.abs(X) <= 6 && Math.abs(Z) <= 6 ? ID.stone : old(X, Y, Z))(g.world.getBlock);
  placeBalloon(manager, {x: 0, y: GROUND, z: 0, nx: 0, ny: 1, nz: 0, id: ID.stone});
  assert.equal(manager.list.length, 0, "a roof at 12 blocks leaves no room"); assert.match(things.said.join(), /No room/);
});

test("save and restore: same pose and controller state, edits kept", () => {
  const {manager} = scene();
  const asm = manager.add(buildBalloon({pos: [5, GROUND + 20, 5]}));
  asm.controller.heat = 0.8; run(asm, 3);
  asm.setBlock(0, 1, 1, ID.crate);
  const json = JSON.parse(JSON.stringify(asm.toJSON()));
  assert.ok(json.regen && json.edits.length === 1, "regenerated from code: only the edit is saved");
  const other = scene();
  const back = restoreBalloon(json, other.manager);
  assert.deepEqual(back.pos, asm.pos);
  assert.ok(Math.abs(back.controller.heat - asm.controller.heat) < 1e-9);
  assert.equal(back.blockAt(0, 1, 1), ID.crate);
});

test("sneak and right click on the helm packs it up on the ground, and not in the air", () => {
  const {manager, things} = scene();
  const asm = manager.add(buildBalloon({pos: [0, GROUND + 15, 0]}));
  asm.controller.sneakUse(manager, asm);
  assert.equal(manager.list.length, 1); assert.match(things.said.join(), /Land/);
  asm.controller.heat = 0; run(asm, 20);
  asm.controller.sneakUse(manager, asm);
  assert.equal(manager.list.length, 0, things.said.join());
  assert.equal(things.drops[0][0], BALLOON_ITEM);
});

test("cost: a step of the whole balloon (shell sweep included)", () => {
  const {manager} = scene();
  const asm = manager.add(buildBalloon({pos: [0, GROUND + 50, 0]}));
  asm.controller.keys.burn = true;
  const steps = 300, t0 = performance.now();
  for (let i = 0; i < steps; i++) asm.step(DT);
  const ms = (performance.now() - t0) / steps;
  console.log(`   ${ms.toFixed(3)} ms per step, ${asm.grid.count} blocks`);
  assert.ok(ms < 2, `${ms} ms per step`);
});

console.log(`\n${passed} passed`);
void SOLID;
