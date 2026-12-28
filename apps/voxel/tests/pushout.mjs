// Push-out and rider continuity without a browser (physics 2.3.3): a body that something moved into leaves by the short way, never more than MAX_PUSH blocks;
// moveAxis never snaps a body across a box it already overlaps; a rider whose chain snaps or whose assembly is removed keeps its place.
// Run: node tests/pushout.mjs
import assert from "node:assert/strict";
import {moveBody, depenetrate, pushDistance, MAX_PUSH, deepOverlap, exitAlong} from "../src/game/physics.js";
import {carryBody, trackBody} from "../src/game/assembly/mover.js";
import {TetherSet} from "../src/game/skyisland/chains.js";
import {Assembly, gridFromBlocks} from "../src/game/assembly/assembly.js";
import {ID} from "../src/game/blocks.js";
import {PLAYER} from "../src/game/player.js";

const FLOOR = 40; // stone fills y < FLOOR
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** A world: stone below FLOOR, extra cells {"x,y,z": id}, and extra moving boxes [x0, y0, z0, x1, y1, z1] (a door leaf) through animBoxes. */
const world = (extra = {}, boxes = []) => ({
  getBlock: (x, y, z) => extra[`${x},${y},${z}`] ?? (y < FLOOR ? ID.stone : 0),
  animBoxes: (lo, hi, out) => { for (const b of boxes) if (b[3] > lo[0] && b[0] < hi[0] && b[4] > lo[1] && b[1] < hi[1] && b[5] > lo[2] && b[2] < hi[2]) out.push(b); },
});
const body = (x, y, z) => ({x, y, z, w: PLAYER.width, h: PLAYER.height, vx: 0, vy: 0, vz: 0, onGround: false});
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** A column of stone cells {"x,y,z": id} from y0 to y1 at (x, z). */
const pillar = (x, z, y0, y1) => Object.fromEntries(Array.from({length: y1 - y0 + 1}, (_, i) => [`${x},${y0 + i},${z}`, ID.stone]));

test("helpers: deepOverlap ignores a resting contact, exitAlong measures the way out", () => {
  assert.equal(deepOverlap(body(0.5, FLOOR + 1e-4, 0.5), [0, FLOOR - 1, 0, 1, FLOOR, 1]), false);
  assert.equal(deepOverlap(body(0.5, FLOOR - 0.25, 0.5), [0, FLOOR - 1, 0, 1, FLOOR, 1]), true);
  assert.ok(Math.abs(exitAlong(body(0.5, FLOOR - 0.25, 0.5), [0, FLOOR - 1, 0, 1, FLOOR, 1], [0, 1, 0]) - 0.25) < 1e-9);
});

test("a body sunk a quarter block into the floor is pushed up a quarter block", () => {
  const b = body(0.5, FLOOR - 0.25, 0.5), w = world();
  const push = depenetrate(w, b);
  assert.ok(push && Math.abs(push[1] - 0.25) < 1e-3 && push[0] === 0 && push[2] === 0, `push ${push}`);
  assert.equal(depenetrate(w, b), null, "out after one push");
});

test("a door leaf that swings 0.1 into a body pushes it 0.1 the way the leaf moves, not across the leaf", () => {
  // leaf: a 3/16 thick plank along z, 2 tall, its east face 0.1 into the body's west side
  const b = body(5.5, FLOOR, 0.5), half = PLAYER.width / 2, face = 5.5 - half + 0.1;
  const leaf = [face - 3 / 16, FLOOR, -0.5, face, FLOOR + 2, 1.5];
  const before = {...b};
  depenetrate(world({}, [leaf]), b);
  assert.ok(Math.abs(b.x - before.x - 0.1) < 1e-3 && b.y === before.y && b.z === before.z, `moved to ${b.x}, ${b.y}, ${b.z}`);
});

test("old bug: a body inside a leaf moving with gravity is no longer lifted onto the leaf's top (moveAxis passes boxes it already overlaps)", () => {
  // the leaf overlaps the body deep (no short way out is shorter than across), the body falls a little: it must not end on top of the 2-block leaf
  const b = body(5.5, FLOOR, 0.5), leaf = [5.3, FLOOR, -0.5, 5.7, FLOOR + 2, 1.5];
  const w = world({}, [leaf]), before = {...b};
  moveBody(w, b, 0, -0.05, 0, {step: 0.6});
  assert.ok(dist(b, before) <= MAX_PUSH + 1e-6, `moved ${dist(b, before).toFixed(3)} blocks`);
  assert.ok(b.y < FLOOR + 1, `lifted to y ${b.y}`);
});

test("a body buried in rock deeper than MAX_PUSH stays put (no rescue across the world) and can walk", () => {
  const b = body(0.5, FLOOR - 6, 0.5), w = world(), before = {...b};
  assert.equal(pushDistance(w, b, [0, 1, 0]), Infinity);
  assert.equal(depenetrate(w, b), null);
  for (let i = 0; i < 20; i++) moveBody(w, b, 0.05, -0.05, 0, {step: 0.6});
  assert.ok(dist(b, before) < 1.5, `moved ${dist(b, before).toFixed(3)} blocks in 20 small steps`);
});

test("old bug: a body in a stack of blocks no longer climbs the stack in one move", () => {
  // a stone pillar 6 tall grows around the body's cell (as an island moving into the player would): one move may push at most MAX_PUSH
  const b = body(10.5, FLOOR, 10.5), w = world(pillar(10, 10, FLOOR, FLOOR + 5)), before = {...b};
  moveBody(w, b, 0, -0.05, 0, {step: 0.6});
  assert.ok(dist(b, before) <= MAX_PUSH + 1e-6, `moved ${dist(b, before).toFixed(3)} blocks`);
  assert.ok(b.y < FLOOR + 3, `y ${b.y}`);
});

test("walking into a wall still stops at the wall, and a step up still works", () => {
  const w = world({...pillar(3, 0, FLOOR, FLOOR + 3), [`1,${FLOOR},5`]: ID.stone_brick_slab});
  const a = body(1.5, FLOOR, 0.5);
  for (let i = 0; i < 20; i++) moveBody(w, a, 0.1, -0.05, 0, {step: 0.6});
  assert.ok(Math.abs(a.x - (3 - PLAYER.width / 2)) < 1e-3, `stopped at ${a.x}`);
  const s = body(1.5, FLOOR, 3.5);
  s.onGround = true;
  for (let i = 0; i < 20; i++) moveBody(w, s, 0, -0.05, 0.1, {step: 0.6});
  assert.ok(s.y > FLOOR + 0.49 && s.z > 5, `stepped onto the slab: y ${s.y}, z ${s.z}`);
});

test("a snapped chain: resolve gives null and the rider keeps its place (was a jump to 0, 0, 0)", () => {
  const set = Object.create(TetherSet.prototype);
  set.chains = [{alive: true, count: 3, lp: Float64Array.from([100, 70, 100, 102, 69, 100, 104, 68, 100]), prev: new Float64Array(9), dt: 0.05}];
  set.frame = 0; set.time = 0; set.dead = false;
  const h = set.attach([102, 69.3, 100]);
  assert.deepEqual(h && [h.c, h.i], [0, 1]);
  const b = body(102, 69.3, 100);
  b.ride = {mover: set, handle: h, world: [b.x, b.y, b.z], frame: 0, until: 1};
  set.chains[0].alive = false; set.frame = 1; // the chain snaps; the next frame the body is carried
  carryBody(b);
  assert.equal(b.ride, null);
  assert.deepEqual([b.x, b.y, b.z], [102, 69.3, 100]);
  assert.equal(set.attach([0, 0, 0]), null, "no link near: no handle");
});

test("a rider of a removed assembly keeps its world position", () => {
  const cells = [];
  for (let x = 0; x < 5; x++) for (let z = 0; z < 5; z++) cells.push([x, 0, z, ID.oak_planks]);
  const asm = new Assembly({grid: gridFromBlocks(cells, [0, 0, 0]), pos: [200, 60, 200], kind: "test"});
  const movers = new Set([asm]), w = {getBlock: () => 0, moverBoxes: (lo, hi, out) => { for (const m of movers) m.boxes(lo, hi, out); }};
  w.movers = {carry: carryBody, track: x => trackBody(x, movers), ride: () => false};
  const b = body(202.5, 61.001, 202.5);
  for (let i = 0; i < 5; i++) { asm.step(0.05); moveBody(w, b, 0, -0.05, 0, {}); }
  assert.ok(b.ride?.mover === asm, "rides the deck");
  asm.setMotion({vel: [3, 0, 0]}); asm.step(0.05); moveBody(w, b, 0, -0.05, 0, {});
  const before = {...b};
  asm.dead = true; movers.delete(asm); asm.step(0.05);
  moveBody(w, b, 0, 0, 0, {});
  assert.ok(dist(b, before) < 1e-9, `moved ${dist(b, before)}`);
});

console.log(`${passed} push-out tests passed`);
