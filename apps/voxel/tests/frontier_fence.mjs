// A household opens its own fence by hand (farm3; not approved by the owner): a field of 25 cells inside a fenced lot with arable ground beside it grows past the old fence line, the farmer breaks the fence
// where he takes ground (the player's break), sets posts round the new edge (the player's place), keeps the gate open, and no cell of the field is left open to the outside.
// Real Actor, Sim and DropList on a stand-in world (as tests/farm_errands.mjs); no browser. Run: node tests/frontier_fence.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import "../src/game/summon/register.js";
import {blocks, ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {Sim} from "../src/game/sim.js";
import {Inventory, newStack} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {Actor} from "../src/game/actor/actor.js";
import {Errand} from "../src/game/actor/errands.js";
import {Claims, FENCE, cellsOfLot, fenceGaps, onRing, takeGround} from "../src/game/farm/land.js";
import {fieldErrand} from "../src/game/farm/errands.js";
import {setSkillLaw} from "../src/game/actor/skilltime.js";
import {installMobShading} from "../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
setSkillLaw({enabled: false});
const GROUND = 0, LOT = {x0: 0, z0: 0, x1: 6, z1: 6}, GATE = {x: 3, z: 6};
/** Cells the household wants in its field in this test (the knob that stops the growth; the real farmer's want is its need). */
const WANTED = 40;
const DT = 0.05, MAX_FRAMES = 2000000;
const key = (x, y, z) => `${x},${y},${z}`;

/** A world on a Map: grass at the ground level and dirt below; a fence ring on the lot's edge except the gate. */
function fencedLot() {
  const cells = new Map(), world = {cells, minY: -64, getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? (y === GROUND ? ID.grass : y < GROUND ? ID.dirt : 0), setBlock: (x, y, z, id) => { const old = world.getBlock(x, y, z); cells.set(key(x, y, z), id); return old; }, getLight: () => ({sky: 15, block: 0})};
  for (let x = LOT.x0; x <= LOT.x1; x++) for (let z = LOT.z0; z <= LOT.z1; z++) if (onRing(LOT, {x, z}) && !(x === GATE.x && z === GATE.z)) cells.set(key(x, GROUND + 1, z), ID.fence);
  return world;
}

/** Whether a body can stand in a cell holding this block id: air, or a plant (a crop, grass) it walks through. */
const walkable = id => id === 0 || blocks[id].replaceable;

/** Walk steps that stand the body in the free cell beside a block (its centre), the way a player walks up to it. The body is put there at once: walking is the body layer's. */
const near = world => cell => {
  const spots = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1], [0, 2], [0, -2], [2, 0], [-2, 0]].map(([dx, dz]) => ({x: cell.x + dx, z: cell.z + dz})).filter(s => walkable(world.getBlock(s.x, GROUND + 1, s.z)) && walkable(world.getBlock(s.x, GROUND + 2, s.z)));
  return [{label: "walk near", walk: () => ({x: spots[0].x + 0.5, y: GROUND + 1, z: spots[0].z + 0.5})}];
};
const INSTANT = {step: (actor, spot) => { Object.assign(actor.body, {x: spot.x, y: spot.y, z: spot.z}); return {arrived: true, blocked: false}; }};

const world = fencedLot(), sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), drops = new DropList(), inv = new Inventory();
[["copper_hoe", 1], ["wheat_seeds", 200]].forEach(([k, n], i) => { inv.slots[i] = newStack(ITEM[k], n); });
const body = {x: 3.5, y: GROUND + 1, z: 3.5, w: 0.6, h: 1.25}, realm = {world, sim, drops, containers: new Map(), bodies: () => [body], rng: () => Math.random()};
const actor = new Actor({realm, body, inventory: inv, skills: {}});
const claims = new Claims(), soils = cellsOfLot(LOT, GROUND), posts = new Set(), getBlock = (x, y, z) => world.getBlock(x, y, z);
claims.claim("me", soils);
assert.equal(soils.length, 25, "a field of 25 cells");
const closed = cell => (cell.x === GATE.x && cell.z === GATE.z ? "the gate" : null), opens = cell => onRing(LOT, cell) || posts.has(`${cell.x},${cell.z}`);
const ctx = {getBlock, claims, holder: "me", field: soils, closed, opens, aroundY: GROUND};
const more = (a, spare) => spare >= 1 && soils.length < WANTED && !!takeGround(ctx, Infinity).took;
const fence = {key: FENCE, gaps: () => fenceGaps(ctx, soils, GATE), placed: cell => posts.add(`${cell.x},${cell.z}`), short: n => { throw new Error(`the farmer has no fence post for ${n} gaps`); }};
const tools = {hoe: "copper_hoe", seed: "wheat_seeds", near: near(world), onto: c => [{label: "walk onto", walk: () => ({x: c.x + 0.5, y: GROUND + 1, z: c.z + 0.5})}]};
const errand = new Errand(actor, fieldErrand({getBlock, soils, tools, daysToFrost: () => 9, growthLeft: () => 9, more, fence}), INSTANT);
let frames = 0;
for (; frames < MAX_FRAMES && !errand.over; frames++) { errand.update(DT); drops.age(DT); sim.update(DT); }
if (errand.failed) console.log("body at", JSON.stringify(body), "field cells", soils.length, "posts", [...posts].join(" "), "log", JSON.stringify(errand.log.slice(-4)));
assert.equal(errand.failed, null, `refused: ${JSON.stringify(errand.failed)}`);
assert.ok(errand.done, "the errand finished");

const keyAt = (x, y, z) => { const id = world.getBlock(x, y, z); return id > 0 ? blocks[id].key : null; }, inField = new Set(soils.map(c => `${c.x},${c.z}`));
assert.equal(soils.length, WANTED, `the field grew from 25 to ${WANTED} cells`);
const labels = errand.log.map(l => l.label);
assert.ok(labels.indexOf("set a fence post") > labels.lastIndexOf("sow the seed"), "the fence is optional work: no post is set before the last cell is sown (it never stands in the way of taking ground or sowing)");
const past = soils.filter(c => !onRing({x0: LOT.x0 - 1, z0: LOT.z0 - 1, x1: LOT.x1 + 1, z1: LOT.z1 + 1}, c) && (c.x <= LOT.x0 || c.x >= LOT.x1 || c.z <= LOT.z0 || c.z >= LOT.z1));
assert.ok(soils.some(c => c.x <= LOT.x0 || c.x >= LOT.x1 || c.z <= LOT.z0 || c.z >= LOT.z1), "the field reaches past the old fence line");
const open = [];
for (const c of soils) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
  const x = c.x + dx, z = c.z + dz;
  if (inField.has(`${x},${z}`) || (x === GATE.x && z === GATE.z)) continue;
  if (keyAt(x, GROUND + 1, z) !== "fence") open.push(`${x},${z}`);
}
assert.deepEqual(open, [], `the fence stands round the new field: gaps at ${open.join(" ")}`);
assert.equal(keyAt(GATE.x, GROUND + 1, GATE.z), null, "the gate is still open");
assert.ok(soils.every(c => keyAt(c.x, GROUND + 1, c.z) !== "fence"), "no fence stands inside the field");
assert.ok(soils.every(c => ["tilled", "tilled_wet"].includes(keyAt(c.x, GROUND, c.z))), "every cell of the field is hoed");
const posts_n = [...world.cells].filter(([k, id]) => id === ID.fence).length;
console.log(`ok: 25 -> ${soils.length} cells (${past.length} outside the old line), ${posts.size} posts set by hand, ${posts_n} fence blocks stand, ${inv.count("fence")} left in the pack, ${(frames * DT).toFixed(0)} game seconds`);
