// Beam lift and elevator drive have no stroke limit of their own, and a lift reads only a short window above its platform each tick. No browser.
// Run: node tests/lift_unit.mjs
import assert from "node:assert/strict";
import {LightNet} from "../src/game/light/net.js";
import {PARTS} from "../src/game/light/parts.js";
import {envelope, bridgeLength} from "../src/game/light/contraptions.js";
import {FIXED, LIFT_LOOKAHEAD, UP} from "../src/game/light/constants.js";
import {MAX_Y} from "../src/game/constants.js";
import {ID} from "../src/game/blocks.js";

const FLOOR = 40, POWERED = 100000, SECONDS = 60, TICK_HZ = 20;
const PREVIOUS_LIFT_STROKE = 12, PREVIOUS_ELEVATOR_STROKE = 8;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** A world: stone below FLOOR, air above, plus extra blocks {"x,y,z": id}; counts reads. */
const makeWorld = (extra = {}) => { const w = {reads: 0, getBlock(x, y, z) { w.reads++; return extra[`${x},${y},${z}`] ?? (y < FLOOR ? ID.stone : 0); }}; return w; };

/** Runs a powered lift for SECONDS; returns its height in blocks and the most block reads one tick took. */
function runLift(extra) {
  const world = makeWorld(extra), net = new LightNet(world), part = net.addPart("lift", 0, FLOOR, 0, 0);
  let worst = 0;
  for (let i = 0; i < SECONDS * TICK_HZ; i++) {
    const before = world.reads;
    PARTS.get("lift").tick(part, POWERED, net);
    worst = Math.max(worst, world.reads - before);
  }
  return {blocks: part.a / FIXED, worst};
}

test("a lift under open sky rises past the old 12 block stroke", () => {
  const {blocks} = runLift();
  assert.ok(blocks > PREVIOUS_LIFT_STROKE, `rose ${blocks}`);
});

test("a lift stops under a block, however high", () => {
  const CEILING = 30;  // a block 30 cells above the lift: 29 free cells
  const {blocks} = runLift({[`0,${FLOOR + CEILING},0`]: ID.stone});
  assert.equal(blocks, CEILING - 1);
});

test("a lift reads a short window per tick, not the column up to the world ceiling", () => {
  const {blocks, worst} = runLift();
  assert.ok(worst <= Math.ceil(blocks) + LIFT_LOOKAHEAD + 1, `${worst} reads in one tick at ${blocks} blocks`);
  assert.ok(worst < MAX_Y / 1000, `${worst} reads`);
});

test("an elevator may rise past the old 8 block stroke, up to the world ceiling", () => {
  const box = envelope({x: 0, y: FLOOR, z: 0, facing: UP});
  assert.ok(box.max > PREVIOUS_ELEVATOR_STROKE);
  assert.equal(box.max, MAX_Y - 1 - box.box.y1);
});

test("a drawbridge is as long as the unbroken line of blocks in front of the drive", () => {
  const LONG = 40, line = {};
  for (let i = 1; i <= LONG; i++) line[`${i},${FLOOR},0`] = ID.oak_planks;
  const world = makeWorld(line), EAST = 2, drive = {x: 0, y: FLOOR, z: 0, facing: EAST};
  assert.equal(bridgeLength(world, drive), LONG);
  assert.ok(LONG > 12, "longer than the old limit of 12");
  assert.equal(bridgeLength(makeWorld({...line, [`5,${FLOOR},0`]: 0}), drive), 4, "a gap ends it");
  assert.equal(bridgeLength(makeWorld(), drive), 0);
  assert.equal(envelope(drive, LONG).box.x1, LONG + 0, "the box reaches the far end");
});

console.log(`${passed} lift tests passed`);
