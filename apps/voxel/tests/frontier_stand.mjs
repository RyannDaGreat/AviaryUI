// Where a body stands to use a thing (world/stand.js) and the plan spots of life.js placeAt: none lies inside a block or over deep water.
// Run: node tests/frontier_stand.mjs [--sim v9] [--town 4]   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {standNear, levelsAt, swimsAt, STAND_RADIUS} from "../src/game/frontier/world/stand.js";
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";


const arg = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : process.argv[i + 1]; };
const FLOOR = 40, SAMPLES_PER_DAY = 96, PILLAR_HEIGHT = 3, SOLID = 1;
const flat = (x, y, z) => (y < FLOOR ? SOLID : 0);
const withPillar = (px, pz) => ({getBlock: (x, y, z) => (y < FLOOR || (x === px && z === pz && y < FLOOR + PILLAR_HEIGHT) ? SOLID : 0)});
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok  ", name); };

test("a spot on flat ground is its own stand", () => {
  assert.deepEqual(standNear({getBlock: flat}, 3.2, 3.7, FLOOR), {x: 3.2, z: 3.7, y: FLOOR, moved: false});
});
test("a spot inside a pillar is the nearest cell beside it, at the cell's centre", () => {
  const s = standNear(withPillar(3, 3), 3.5, 3.5, FLOOR);
  assert.equal(s.moved, true); assert.equal(Math.hypot(s.x - 3.5, s.z - 3.5), 1); assert.equal(s.y, FLOOR);
});
test("a spot nearer one side takes that side", () => {
  const s = standNear(withPillar(3, 3), 3.9, 3.5, FLOOR);
  assert.deepEqual([s.x, s.z], [4.5, 3.5]);
});
test("a spot deeper in a wall than the reach has no stand (null)", () => {
  const n = 2 * Math.ceil(STAND_RADIUS) + 3, wall = {getBlock: (x, y, z) => (y < FLOOR || (Math.abs(x) <= n && Math.abs(z) <= n && y < FLOOR + PILLAR_HEIGHT) ? SOLID : 0)};
  assert.equal(standNear(wall, 0.5, 0.5, FLOOR), null);
});

const simId = arg("sim", "v9"), townId = Number(arg("town", 4));
test(`every plan spot of a day of town ${townId} of sim ${simId} can be stood at`, () => {
  const head = makeHeadTown({simId, townId, work: true}), {av, world} = head, bad = [];
  let spots = 0;
  for (const e of head.entries) for (let i = 0; i < SAMPLES_PER_DAY; i++) {
    head.rt.clock = 1 + i / SAMPLES_PER_DAY;
    const w = av.placeAt(e, head.rt.timeOfDay());
    if (w.hidden || w.parent || w.climb || (w.lift ?? 0) > 0) continue;
    spots++;
    const x = Math.floor(w.x), z = Math.floor(w.z), floorY = av.standY(e, w.x, w.z), swims = swimsAt(world, x, z, floorY); // a spot in a lake with no shore within reach is swum to (bodies swim by the player's rule); stand.js tells the town of it
    if (!swims && !levelsAt(world, x, z, floorY, av.openDoors).length) bad.push(`${e.person.name} ${w.doing} ${w.x.toFixed(1)},${w.z.toFixed(1)}`);
  }
  assert.ok(spots > 100, `only ${spots} spots seen`);
  assert.deepEqual(bad, []);
});
console.log(`${passed} passed`);
