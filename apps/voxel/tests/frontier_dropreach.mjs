// A miner breaks a block only when its drop can be picked up afterwards (pitdig.js dropReachable), and walks back along his own heading in hops (headingBack). Not approved by the owner.
// D1 the heading's own order (a column that drops is dug top down) never meets a sealed drop: every cell, at its turn, has a place to stand for its drop.
// D2 the cell of town 4 (735,35,590): broken under the unbroken stone at 735,36,590 its drop is sealed; once the stone over it is gone it is reachable.
// D3 headingBack: hops of at most the stride along the heading, ending at its first cell; nothing within the stride.
// Run: node tests/frontier_dropreach.mjs
import assert from "node:assert/strict";
import {ID} from "../src/game/blocks.js";
import {dropReachable, headingBack, BACK_STRIDE} from "../src/game/frontier/world/pitdig.js";
import {headingCell, tunnelCell, levelStep, chooseTunnel, tunnelFace, nearestWorthwhileOre} from "../src/game/frontier/world/heading.js";
import {LOWER_Y, UPPER_Y} from "../src/game/frontier/world/pits.js";
import {torchNeeds, planTorches} from "../src/game/frontier/world/torchchain.js";
import {torchesBehind, TORCH_REACH} from "../src/game/frontier/world/torchreuse.js";
import {recipes} from "../src/game/items.js";
import {stepStart, heapCell, heapCentre} from "../src/game/frontier/world/spoilheap.js";
import {ActorWork} from "../src/game/frontier/world/actorwork.js";
import {EmergentDays} from "../src/game/frontier/world/day/emergent.js";

const ORIGIN = [732, 590], FLOOR = 34, CELLS = 80, CEILING_Y = 60, WORLD_BOTTOM = 0, BODY = {body: {x: ORIGIN[0] + 0.5, z: ORIGIN[1] + 0.5}};
/** Query. A stone world: solid from the bottom up to CEILING_Y except the cells in `dug` (keys "x,y,z"). */
const stoneWorld = dug => ({getBlock: (x, y, z) => (y >= WORLD_BOTTOM && y <= CEILING_Y && !dug.has(`${x},${y},${z}`) ? ID.stone : 0)});
/** Query. The cells of the 3 x 3 chamber round the shaft at the gallery's two levels, as keys. */
const dugChamber = () => { const dug = new Set(); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const y of [LOWER_Y, UPPER_Y]) dug.add(`${ORIGIN[0] + dx},${y},${ORIGIN[1] + dz}`); return dug; };
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("D1 the heading's own order has a place to stand for every drop", () => {
  const dug = dugChamber(), world = stoneWorld(dug), sealed = [];
  for (let n = 0; n < CELLS; n++) {
    const [x, y, z] = headingCell(ORIGIN, 0, n, FLOOR);
    if (!dropReachable(world, {x, y, z}, BODY)) sealed.push([x, y, z]);
    dug.add(`${x},${y},${z}`);
  }
  assert.deepEqual(sealed, [], "no sealed drop along " + CELLS + " cells");
});

test("D2 the cell 735,35,590 under unbroken stone is sealed; open when the stone is gone", () => {
  const dug = dugChamber(), cell = {x: 735, y: 35, z: 590};
  for (const [x, y, z] of [[734, 36, 590], [734, 37, 590]]) dug.add(`${x},${y},${z}`); // the first column of the heading is open, the second (735) is not
  assert.equal(dropReachable(stoneWorld(dug), cell, BODY), false, "under 735,36,590: sealed");
  for (const y of [37, 36]) dug.add(`735,${y},590`);
  assert.equal(dropReachable(stoneWorld(dug), cell, BODY), true, "the stone over it dug: reachable");
});

test("D4 an ore in the roof over the chamber: its drop falls to the chamber's floor and is reachable", () => {
  const dug = dugChamber(), roofOre = {x: ORIGIN[0] + 1, y: UPPER_Y + 1, z: ORIGIN[1]};
  assert.equal(dropReachable(stoneWorld(dug), roofOre, BODY), true, "falls through the open chamber");
});

test("D3 headingBack", () => {
  assert.deepEqual(headingBack([10, 10], 0, 34, {x: 70.5, z: 10.5}, 20).map(p => p.x), [50.5, 30.5, 12.5]);
  assert.deepEqual(headingBack([10, 10], 0, 34, {x: 13.5, z: 10.5}, 20), [], "inside the stride: nothing to hop");
  const far = headingBack(ORIGIN, 0, FLOOR, {x: 933.5, z: 590.5});
  assert.ok(far.every((p, i) => Math.abs(p.x - (far[i - 1]?.x ?? 933.5)) <= BACK_STRIDE), "hops of at most the stride");
  assert.equal(far.at(-1).x, 734.5, "ends at the heading's first cell");
  assert.deepEqual(headingBack([10, 10], 1, 34, {x: -50.5, z: 10.5}, 20).map(p => p.x), [-30.5, -10.5, 8.5], "west heading hops east");
});

test("D5 branches: geometry, no sealed drop along a branch, the nearer tunnel is chosen", () => {
  assert.equal(levelStep(34), 3, "the first level column of a floor-34 heading");
  assert.deepEqual(tunnelCell([10, 10], 0, 1, 0, 34), [15, 35, 11], "branch 0, left of the east heading");
  assert.deepEqual(tunnelCell([10, 10], 0, 2, 3, 34), [15, 34, 8], "branch 0, right, second column, floor");
  assert.deepEqual(tunnelCell([10, 10], 0, 3, 0, 34), [17, 35, 11], "branch 1 leaves two columns further out: one block of rock between branches");
  const dug = dugChamber(), world = stoneWorld(dug), sealed = [];
  for (let n = 0; n < 200; n++) { const [x, y, z] = headingCell(ORIGIN, 0, n, FLOOR); dug.add(`${x},${y},${z}`); } // a trunk of 100 columns
  for (let n = 0; n < CELLS; n++) {
    const [x, y, z] = tunnelCell(ORIGIN, 0, 1, n, FLOOR);
    if (!dropReachable(world, {x, y, z}, BODY)) sealed.push([x, y, z]);
    dug.add(`${x},${y},${z}`);
  }
  assert.deepEqual(sealed, [], "no sealed drop along " + CELLS + " cells of a branch");
  const all = () => 1, trunkDug = (x, y, z) => (z === 10 && x < 40 && y >= 34 ? 0 : 1);
  assert.equal(chooseTunnel([10, 10], 0, all, new Set(), 34).k, 0, "nothing dug: the trunk");
  assert.equal(chooseTunnel([10, 10], 0, trunkDug, new Set(), 34).k, 1, "the trunk is 30 columns out: a new branch near the shaft is nearer");
  const bothDug = (x, y, z) => (trunkDug(x, y, z) === 0 || (x === 15 && z >= 11 && z < 61) ? 0 : 1);
  assert.equal(chooseTunnel([10, 10], 0, bothDug, new Set(), 34).k, 2, "branch 0 left is 50 long: the untouched right side of branch 0 is the nearest face");
});

test("D6 headingBack from a branch: along the branch to the trunk, then out along the trunk", () => {
  assert.deepEqual(headingBack([10, 10], 0, 34, {x: 25.5, z: 50.5}, 20).map(p => [p.x, p.z]), [[25.5, 30.5], [25.5, 10.5]]);
  assert.deepEqual(headingBack([10, 10], 0, 34, {x: 70.5, z: 50.5}, 20).map(p => [p.x, p.z]), [[70.5, 30.5], [70.5, 10.5], [50.5, 10.5], [30.5, 10.5], [12.5, 10.5]]);
});

test("D14 headingBack from behind the shaft (another rank's tunnel): a spot of his heading, never 45 blocks up in the air (page: 'cannot walk to 216.5,86,670.5' x39)", () => {
  for (const from of [{x: -38.5, z: 30.5}, {x: -38.5, z: -10.5}, {x: 4.5, z: 30.5}, {x: -38.5, z: 10.5}]) {
    for (const p of headingBack([10, 10], 0, 34, from)) assert.ok(p.y >= 34 && p.y <= UPPER_Y, `spot y ${p.y} of a body at ${from.x},${from.z} lies in the heading's own rows`);
  }
  assert.deepEqual(headingBack([10, 10], 0, 34, {x: -38.5, z: 30.5}).map(p => [p.x, p.y, p.z]), [[12.5, LOWER_Y, 10.5]], "the heading's first cell");
});

test("D7 a skipped block ends its tunnel (nothing beyond it is reached); no reachable face: no tunnel, not a loop", () => {
  const all = () => 1, skipFirst = new Set(["15,35,11"]);
  assert.equal(tunnelFace([10, 10], 0, 1, all, skipFirst, 34), null, "the branch's first block was skipped: the branch is cut off");
  assert.notEqual(tunnelFace([10, 10], 0, 2, all, skipFirst, 34), null, "the other side of the same branch is not");
  const trunkOnlyFirst = (x, y, z) => (z === 10 && x === 12 ? 1 : 0), skipTrunk = new Set(["12,37,10", "12,36,10", "12,35,10", "12,34,10"]);
  assert.equal(chooseTunnel([10, 10], 0, trunkOnlyFirst, new Set(), 34).k, 0, "a trunk with one solid block is the tunnel");
  assert.equal(chooseTunnel([10, 10], 0, trunkOnlyFirst, new Set(skipTrunk), 34), null, "that block skipped, and every branch beyond it cut off: nothing to dig");
});

test("D8 ore he saw and could not lift: he goes back for it only when it is no farther than his next face", () => {
  const ores = [{x: 30, y: 35, z: 10}, {x: 18, y: 35, z: 11}];
  assert.deepEqual(nearestWorthwhileOre([10, 10], ores, 25), ores[1], "the nearer ore, inside the face distance");
  assert.equal(nearestWorthwhileOre([10, 10], [ores[0]], 15), null, "an ore farther than the face is left for now");
  assert.equal(nearestWorthwhileOre([10, 10], [], 50), null, "none remembered");
});

test("D9 a batch of torches is what one log makes, by the game's own recipes: 4 planks, 8 sticks, 8 crafts of 4 torches, 8 coal", () => {
  assert.deepEqual(torchNeeds(recipes), {crafts: 8, sticks: 8, coal: 8, planks: 4, logs: 1, perCraft: 4, perStickCraft: 4, perStick: 1});
});

test("D10 torches by the player's own charcoal (kiln recipe coal = 1 log): logs alone make a batch; coal he holds is used first; with nothing he buys", () => {
  const need = torchNeeds(recipes), none = {pack: 0, crate: 0, house: 0}, some = (pack, crate = 0, house = 0) => ({pack, crate, house});
  const logsOnly = planTorches(need, {coal: none, logs: some(9)});
  assert.deepEqual([logsOnly.crafts, logsOnly.coalMake, logsOnly.logsShort], [8, 8, 0], "9 logs: 1 for the sticks, 8 burnt to coal");
  const coalFirst = planTorches(need, {coal: some(0, 5), logs: some(0, 4)});
  assert.deepEqual([coalFirst.crafts, coalFirst.coalFromCrate, coalFirst.coalMake, coalFirst.logsFromCrate, coalFirst.logsShort], [8, 5, 3, 4, 0], "5 coal from the crate, 3 more burnt from 3 logs, 1 log of sticks");
  const noLogForSticks = planTorches(need, {coal: some(3), logs: none});
  assert.deepEqual([noLogForSticks.crafts, noLogForSticks.coalMake, noLogForSticks.logsShort], [3, 0, 1], "coal enough for 3 crafts, the log of sticks is to buy");
  const nothing = planTorches(need, {coal: none, logs: some(1)});
  assert.deepEqual([nothing.crafts, nothing.batchCoal, nothing.batchLogs], [0, 8, 8], "a log for the sticks and none to burn: he buys (8 coal, or 8 more logs)");
  assert.ok(recipes.some(r => r.out === "coal" && r.station === "kiln" && r.in[0][0] === "#log" && r.in[0][1] === 1), "the game's charcoal is a log at a kiln");
});

test("D11 torches he takes down are the side tunnels' ones too far behind the face to light it; the trunk's stay", () => {
  assert.equal(TORCH_REACH, 10, "torch light 14, work needs more than DARK_SPAWN 4: 10 blocks");
  const hung = new Map([["5,36,0", 0], ["25,36,1", 1], ["40,36,1", 1], ["12,36,0", 3]]);
  assert.deepEqual(torchesBehind(hung, {x: 12, y: 36, z: 0}, TORCH_REACH).map(c => c.x), [25, 40], "nearest behind first; the trunk torch at 5 stays; the one at 12 lights the face");
  assert.deepEqual(torchesBehind(new Map(), {x: 0, y: 36, z: 0}, TORCH_REACH), []);
});

test("D12 too dark to work does not end the work of a person whose pack holds a torch (day/emergent.js holdsLight); the 60 s stop of the miner's first day", () => {
  const pack = n => ({count: key => (key === "torch" ? n : 0)}), actors = Object.create(ActorWork.prototype);
  actors.byPerson = new Map([[1, pack(16)], [2, pack(0)]]);
  assert.equal(actors.holdsLight(1), true, "torches in the pack");
  assert.equal(actors.holdsLight(2), false, "an empty pack");
  assert.equal(actors.holdsLight(3), false, "no actor");
  const days = Object.create(EmergentDays.prototype); days.av = {rt: {actors}};
  assert.equal(days.holdsLight({person: {id: 1}}), true);
  assert.equal(days.holdsLight({person: {id: 2}}), false);
  days.av = {rt: {}};
  assert.equal(days.holdsLight({person: {id: 1}}), false, "no actor layer on the runtime");
});

test("D13 the spoil heap is a stepped pyramid: step R adds (2R+1)^2 blocks, every block rests on the one under it in its column, the centre first in a step", () => {
  assert.deepEqual([0, 1, 2, 3].map(stepStart), [0, 1, 10, 35]);
  assert.deepEqual([heapCell(0), heapCell(1), heapCell(2), heapCell(10)].map(c => [c.dx, c.dz, c.step, c.level]), [[0, 0, 0, 0], [0, 0, 1, 1], [-1, -1, 1, 0], [0, 0, 2, 2]]);
  assert.deepEqual(heapCentre([10, 20, 26, 36]), {x: 18, z: 28});
  const height = new Map(), N = stepStart(12);
  for (let n = 0; n < N; n++) {
    const c = heapCell(n), key = `${c.dx},${c.dz}`;
    assert.equal(c.level, height.get(key) ?? 0, `block ${n} goes on top of its column (level ${c.level})`);
    height.set(key, c.level + 1);
  }
  assert.equal(height.size, 23 ** 2, "12 steps (0 to 11) cover the square of radius 11");
  assert.equal(height.get("0,0"), 12, "the centre stands 12 high");
  assert.equal(height.get("11,11"), 1, "the outer corner one");
});

console.log(`${passed} ok`);
