// Crawling into a vent (places295): Sneak at the mouth of a one block high gap lies the player down; the flat body passes the gap and stands up again where there is
// room; a standing walk is stopped by the gap; the hint event fires once; and the Yellow Rooms generator makes crawl hatches (thin walls with a one block hole).
// Run: node tests/crawl295.mjs
import assert from "node:assert/strict";
import {Player, PLAYER} from "../src/game/player.js";
import {SWIM, lowGapAhead} from "../src/game/swim.js";
import {ID} from "../src/game/blocks.js";
import {hatchFacing, yellowRoomsGenerator} from "../src/game/liminal/gen.js";
import {FLOOR, CEIL} from "../src/game/liminal/layout.js";
import {colIndex} from "../src/game/constants.js";

const DT = 0.05, WALL_Z = 5, STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // the generator's facing steps (liminal/gen.js)
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** A hall: stone floor (y < 40), open air, and a wall across z = WALL_Z with a hole one block high at y = 40 (the hole's only row). */
const hall = (hole = true) => ({minY: -64, getBlock: (x, y, z) => y < 40 ? ID.stone : z === WALL_Z && !(hole && y === 40 && x === 0) ? ID.stone : 0});
function keys() {
  const down = new Set();
  return {isDown: a => down.has(a), wasPressed: () => false, press: a => down.add(a), release: a => down.delete(a)};
}
function setup(world, at, yaw) {
  const p = new Player(), events = [];
  p.mode = "survival"; p.teleport(...at); p.yaw = yaw; p.pitch = 0;
  const input = keys(), ctx = {glider: false, emit: (type, data) => events.push({type, data})};
  return {p, input, events, step: (n = 1) => { for (let i = 0; i < n; i++) p.update(DT, world, input, ctx); }};
}
const NORTH = 0, SOUTH_TO_NORTH_START = [0.5, 40, WALL_Z + 3.5]; // the wall is at z = 5, the player starts south of it (z 8.5) and walks toward -z

test("lowGapAhead: true in front of the hole, false in front of a solid wall or open air", () => {
  const body = {x: 0.5, y: 40, z: WALL_Z + 1.2, w: 0.6};
  assert.equal(lowGapAhead(hall(), body, NORTH, PLAYER.height), true);
  assert.equal(lowGapAhead(hall(false), body, NORTH, PLAYER.height), false, "a solid wall is not a gap");
  assert.equal(lowGapAhead(hall(), {...body, z: 9}, NORTH, PLAYER.height), false, "open air ahead fits a standing body too");
});

test("walking upright stops at the hole; sneaking lies down, crawls through, and stands up on the far side", () => {
  const standing = setup(hall(), SOUTH_TO_NORTH_START, NORTH);
  standing.input.press("forward"); standing.step(80);
  assert.ok(standing.p.body.z > WALL_Z + 1, `an upright walk is stopped by the wall: z ${standing.p.body.z.toFixed(2)}`);
  const s = setup(hall(), SOUTH_TO_NORTH_START, NORTH);
  s.input.press("sneak"); s.input.press("forward");
  let flatAtWall = false;
  for (let i = 0; i < 200; i++) { s.step(); if (Math.abs(s.p.body.z - WALL_Z) < 0.6 && s.p.body.h === SWIM.height) flatAtWall = true; }
  assert.ok(flatAtWall, "lies flat while passing the wall");
  assert.ok(s.p.body.z < WALL_Z - 1, `crawled through: z ${s.p.body.z.toFixed(2)}`);
  s.input.release("sneak"); s.step(10);
  assert.equal(s.p.body.h, PLAYER.height, "stands up where there is room");
});

test("the hint fires once, at the mouth of a gap, to a player who is not sneaking", () => {
  const s = setup(hall(), SOUTH_TO_NORTH_START, NORTH);
  s.input.press("forward"); s.step(80);
  assert.equal(s.events.filter(e => e.type === "crawl_gap").length, 1);
});

test("hatchFacing: a thin wall opens onto both sides; a corner, a thick wall and a doorway do not", () => {
  const along = (x, z) => z === 5;
  assert.equal(hatchFacing(along, 3, 5), 0);
  assert.equal(hatchFacing((x, z) => x === 5, 5, 3), 1);
  assert.equal(hatchFacing((x, z) => z === 5 || z === 6, 3, 5), -1, "a thick wall");
  assert.equal(hatchFacing((x, z) => (z === 5 || x === 5), 5, 5), -1, "a corner");
});

test("the Yellow Rooms generator makes crawl hatches: a one block hole at carpet level under a vent grille, in a thin wall, open to both neighbours", () => {
  const gen = yellowRoomsGenerator(1234), CS = 16, vents = ["n", "e", "s", "w"].map(f => ID[`lim_vent_${f}`]);
  let hatches = 0, bothSides = 0;
  const cols = new Map();
  const col = (cx, cz) => { const k = `${cx},${cz}`; if (!cols.has(k)) cols.set(k, gen.column(cx, cz)); return cols.get(k); };
  for (let cz = -4; cz < 4; cz++) for (let cx = -4; cx < 4; cx++) {
    const {blocks} = col(cx, cz), get = (x, y, z) => blocks[colIndex(x - cx * CS, y, z - cz * CS)];
    for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const x = cx * CS + lx, z = cz * CS + lz;
      if (get(x, FLOOR + 1, z) !== 0 || !vents.includes(get(x, FLOOR + 2, z))) continue;
      hatches++;
      assert.ok(vents.includes(get(x, FLOOR + 3, z)), "a grille on the other side too");
      assert.notEqual(get(x, FLOOR, z), 0, "the floor of the hole is wall, at carpet level");
      const [dx, dz] = STEP[vents.indexOf(get(x, FLOOR + 2, z))]; // the vent's facing is the open side
      const world = (wx, y, wz) => { const {blocks: b} = col(Math.floor(wx / CS), Math.floor(wz / CS)); return b[colIndex(wx - Math.floor(wx / CS) * CS, y, wz - Math.floor(wz / CS) * CS)]; };
      if (world(x + dx, FLOOR + 1, z + dz) === 0 && world(x - dx, FLOOR + 1, z - dz) === 0) bothSides++;
    }
  }
  assert.ok(hatches > 5, `hatches in 8 x 8 columns: ${hatches}`);
  assert.equal(bothSides, hatches);
  console.log(`   ${hatches} hatches in 64 columns`);
});

console.log(`${passed} crawl295 tests passed`);
