// Running water carries a swimmer the way it carries a boat: the level steps of rapids and the lip of a ledge push a body along, still water does not.
// Run: node tests/current_swim.mjs
import assert from "node:assert/strict";
import {Player} from "../src/game/player.js";
import {surroundings} from "../src/game/physics.js";
import {currentAt, CURRENT_MAX} from "../src/game/boats/current.js";
import {ID} from "../src/game/blocks.js";

const DT = 1 / 60;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

const FLOOR = 40, DEPTH = 4;
/** A channel: stone below y 40, three water cells deep. `levelAt(x)` is the water level of the column, 0 for a stone bank. */
const channel = levelAt => ({getBlock: (x, y, z) => y < FLOOR ? ID.stone : y >= FLOOR + DEPTH ? 0 : levelAt(x, z) ? ID[`water_${levelAt(x, z)}`] : ID.stone, minY: -64});
const still = channel(() => 8);
const step = channel(x => x < 5 ? 8 : 5); // a drop of three levels at x 4 | 5
const keys = down => ({isDown: a => down.includes(a), wasPressed: () => false});

/** Command (new Player each call). A player put at `at` and run for `seconds` in `world`, with the keys held; returns the player. */
function run(world, at, seconds, down = []) {
  const p = new Player(), ctx = {glider: false, emit: () => {}};
  p.mode = "survival"; p.teleport(...at);
  for (let i = 0; i < Math.round(seconds / DT) + 1; i++) p.update(DT, world, keys(down), ctx);
  return p;
}

test("current at a ledge: air beside the water with nothing under it runs off at the full level", () => {
  const edge = (x, y, z) => y === 5 && x < 3 ? ID.water_6 : 0;
  const c = currentAt(edge, 2, 5, 3);
  assert.equal(c.x, CURRENT_MAX, "capped at the top speed");
  assert.equal(c.z, 0, "the two sides cancel");
  const shelf = (x, y, z) => y === 5 && x < 3 ? ID.water_6 : y === 4 ? ID.stone : 0;
  assert.deepEqual(currentAt(shelf, 2, 5, 3), {x: 0, z: 0}, "air over solid ground is a bank, not a ledge");
});

test("surroundings reports the stream under the chest only in running water", () => {
  const at = (world, x) => surroundings(world, {x, y: FLOOR + 0.1, z: 0.5, w: 0.6, h: 1.8, onGround: false}).stream;
  assert.equal(at(still, 4.5), null, "a pond is still");
  const s = at(step, 4.5);
  assert.ok(s && s[0] > 3 && s[1] === 0, `step: ${s}`);
  assert.equal(at(step, 9.5), null, "downstream of the step it is flat again");
});

test("treading water in a stream drifts with it; in still water it stays", () => {
  const pond = run(still, [4.5, FLOOR + 0.1, 0.5], 2);
  assert.ok(Math.abs(pond.body.vx) < 0.05, `pond vx ${pond.body.vx}`);
  const river = run(step, [4.5, FLOOR + 0.1, 0.5], 0.6);
  assert.ok(river.body.vx > 1.5, `river vx ${river.body.vx.toFixed(2)}`);
  assert.ok(river.body.x > 4.7, `river x ${river.body.x.toFixed(2)}`);
});

test("a fast swimmer (sprinting across the stream) is carried sideways too", () => {
  const along = run(channel(x => x < 5 ? 8 : 5), [4.5, FLOOR + 0.1, 0.5], 0.5, ["forward", "sprint"]);
  assert.ok(along.swimming, "fast swimming");
  assert.ok(along.body.vx > 1, `fast swimmer vx ${along.body.vx.toFixed(2)}`);
});

console.log(`all ${passed} passed`);
