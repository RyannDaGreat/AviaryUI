// The City Aquarium (places295): the plan is pure and the drawing keeps its water in: every water cell is walled by glass, wall or more water at every row; the creatures start in
// water; the front door is open; the block south of the Great Lantern is the aquarium; the view is inside the door.
// Run: node tests/aquarium295.mjs
import assert from "node:assert/strict";
import {HALL, TANKS, inTank, glassCells, fishSpots, aquariumView, drawAquarium} from "../src/game/structures/aquarium.js";
import {makeFrame} from "../src/game/structures/kit.js";
import {blockKind} from "../src/game/structures/city.js";
import {ID} from "../src/game/blocks.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const L = 60, SEED = 12345, BX = 1000, BZ = 2000;

/** A builder that records what is written: a map of "x,y,z" -> id (fills respect `only`), and the spawn list. */
function recorder() {
  const cells = new Map(), spawns = [], key = (x, y, z) => `${x},${y},${z}`;
  const get = (x, y, z) => cells.get(key(x, y, z)) ?? 0;
  return {
    cells, spawns, get, era: 99,
    set: (x, y, z, id) => cells.set(key(x, y, z), id),
    fill: (x0, y0, z0, x1, y1, z1, id, only) => { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (!only || only(get(x, y, z))) cells.set(key(x, y, z), id); },
    spawn: (kind, x, y, z) => spawns.push({kind, x, y, z}),
  };
}
const drawn = (seed = SEED) => { const b = recorder(); drawAquarium(b, makeFrame(b, BX, BZ, 0), {L, seed}); return b; };

test("blockKind: the block south of the Great Lantern is the aquarium; the mall, market and corners are as before", () => {
  assert.equal(blockKind(0, 1, 5), "aquarium");
  assert.equal(blockKind(1, 0, 5), "mall"); assert.equal(blockKind(-1, 0, 5), "market"); assert.equal(blockKind(1, 1, 5), "tower"); assert.equal(blockKind(0, -1, 5), "tower");
});

test("plan: three tank arms, glass only outside the tank, the aisle is clear", () => {
  assert.equal(TANKS.length, 3);
  assert.ok(inTank(0, 5) && inTank(-6, 0) && inTank(6, 0) && !inTank(0, 0) && !inTank(0, -6));
  for (const [u, v] of glassCells()) assert.ok(!inTank(u, v), `glass in the water at ${u},${v}`);
  assert.ok(glassCells().some(([u, v]) => u === 0 && v === 3), "back window");
  assert.ok(glassCells().some(([u, v]) => u === -4 && v === 0) && glassCells().some(([u, v]) => u === 4 && v === 0), "side windows");
});

test("fishSpots: 18 creatures, all in water cells, 3 to 6 rows over the floor, the same for a seed and different for another", () => {
  const a = fishSpots(1), b = fishSpots(2);
  assert.equal(a.length, 18);
  for (const [kind, u, dy, v] of a) { assert.ok(["fish", "jellyfish", "squid"].includes(kind)); assert.ok(inTank(u, v), `${u},${v}`); assert.ok(dy >= 3 && dy <= 6, `dy ${dy}`); }
  assert.deepEqual(fishSpots(1), a); assert.notDeepEqual(b, a);
});

test("drawing: every water cell is bounded by water, glass or wall at every water row (no open edge)", () => {
  const b = drawn(), water = ID.water_8;
  let waterCells = 0;
  for (const [k, id] of b.cells) {
    if (id !== water) continue;
    waterCells++;
    const [x, y, z] = k.split(",").map(Number);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) assert.notEqual(b.get(x + dx, y, z + dz), 0, `an open edge beside water at ${x + dx},${y},${z + dz}`);
    assert.notEqual(b.get(x, L + HALL.roof, z), 0, `no roof over water at ${x},${z}`); // the one row of air over the water is under the roof
    assert.notEqual(b.get(x, y - 1, z), 0, `nothing under water at ${x},${y - 1},${z}`);
  }
  assert.ok(waterCells > 150, `water cells ${waterCells}`);
});

test("drawing: the front door is open, the aisle is clear, the glass stands in the windows, creatures start in water", () => {
  const b = drawn();
  for (const dy of [1, 2, 3]) for (const u of [-1, 0, 1]) assert.equal(b.get(BX + u, L + dy, BZ - HALL.half), 0, `the door at ${u},${dy}`);
  assert.equal(b.get(BX + 2, L + 1, BZ - HALL.half), ID.tile_blue, "a wall beside the door");
  for (let v = -6; v <= 2; v++) for (const u of [-3, 0, 3]) if (v !== 1 || u !== 0) { assert.equal(b.get(BX + u, L + 1, BZ + v), 0, `the aisle at ${u},${v}`); assert.equal(b.get(BX + u, L + 2, BZ + v), 0); }
  for (const [u, v] of glassCells()) assert.equal(b.get(BX + u, L + 3, BZ + v), ID.glass);
  assert.equal(b.spawns.length, 18);
  for (const s of b.spawns) assert.equal(b.get(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z)), ID.water_8, `${s.kind} at ${s.x},${s.y},${s.z} is not in water`);
});

test("aquariumView: inside the door, looking down the aisle at the back window", () => {
  const v = aquariumView(BX, BZ, L);
  assert.ok(Math.abs(v.x - BX) < 1 && v.z > BZ - HALL.half && v.z < BZ - 4 && v.y === L + 1 && Math.abs(v.yaw - Math.PI) < 1e-9);
});

console.log(`${passed} aquarium295 tests passed`);
