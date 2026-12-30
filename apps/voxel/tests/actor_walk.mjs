// A villager's errand WALKS to the work, on the real blocks of a Frontier town with the real Bodies (headless, no browser): the errand asks the body layer to go to a standing spot
// within reach of the soil (entry.goTo), the body walks there, the errand hoes and sows the soil with the player's verbs, then the body is given back (goTo cleared).
// A request nobody can meet fails loudly with the body layer's reason. Run: node tests/actor_walk.mjs   (about a minute: the sim is run to the demo year)
import assert from "node:assert/strict";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {Sim} from "../src/game/sim.js";
import {DropList} from "../src/game/droplist.js";
import {newStack, Inventory} from "../src/game/inventory.js";
import {Actor} from "../src/game/actor/actor.js";
import {Errand, cropSteps} from "../src/game/actor/errands.js";
import {makeHeadTown, spawnBody, WALK_SPEED, paceOf} from "../src/game/frontier/match/headtown.js";
import {goIntent, goResult} from "../src/game/frontier/world/bodies.js";
import {bareSoilNear, standSpotFor, bodyWalker} from "../src/game/frontier/world/actorwork.js";

/** Game seconds of one tick, and the longest an errand may take in this test (a hard stop so a bug fails instead of hanging). */
const TICK = 0.1, MAX_SECONDS = 240;
/** The day's clock in days: mid-morning, when a farmer is out of doors. */
const MORNING = 0.35;
/** Blocks away, eight directions, at which the soil to work is looked for (far enough that the body must walk). */
const AWAY = 12, SOIL_RADIUS = 6;

const head = makeHeadTown({townId: 0}), {rt, av, world} = head;
rt.clock = MORNING;
const farmer = head.entries.find(e => { if (e.person.job !== "farmer") return false; const w = av.placeAt(e, rt.timeOfDay()); return !w.hidden; });
assert.ok(farmer, "a farmer is out in the morning");
spawnBody(head, farmer, av.placeAt(farmer, rt.timeOfDay()));
const body = farmer.mob.body, start = {x: body.x, y: body.y, z: body.z};

/** The part of life.js frame (lines that give the request and its answer) for one entry: the real Bodies step on the real blocks. */
function tick() {
  av.bodies.frame(TICK);
  const w0 = av.placeAt(farmer, rt.timeOfDay()), w = farmer.goTo ? goIntent(w0, farmer.goTo) : w0, floorY = av.standY(farmer, w.x, w.z);
  const r = av.bodies.step(farmer, w, TICK, paceOf(farmer.person), WALK_SPEED, false, floorY);
  if (farmer.goTo) farmer.goResult = goResult(r, r.y, farmer.goTo);
}

const getBlock = (x, y, z) => world.getBlock(x, y, z);
const around = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const soil = around.map(([dx, dz]) => bareSoilNear(getBlock, [start.x + dx * AWAY, start.y, start.z + dz * AWAY], SOIL_RADIUS)[0]).find(Boolean);
assert.ok(soil, "bare soil to work lies within reach of one of the eight places");

const sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), inv = new Inventory();
inv.slots[0] = newStack(ITEM.copper_hoe, 1); inv.slots[1] = newStack(ITEM.wheat_seeds, 1);
const actor = new Actor({realm: {world, sim, drops: new DropList(), containers: new Map(), bodies: () => [body], rng: () => Math.random()}, body, inventory: inv});
const near = cell => [{label: `walk to within reach of ${cell.x},${cell.y},${cell.z}`, walk: a => standSpotFor(world, cell, a.feet)}];
const errand = new Errand(actor, cropSteps(soil, soil, {near}).sow, bodyWalker(farmer));

const apart = Math.hypot(soil.x + 0.5 - start.x, soil.z + 0.5 - start.z);
for (let t = 0; t < MAX_SECONDS && !errand.over; t += TICK) { errand.update(TICK); sim.update(TICK); tick(); }
assert.ok(errand.done, `the errand finished: ${JSON.stringify(errand.failed)} (${apart.toFixed(1)} blocks to the soil)`);
assert.deepEqual(errand.log.map(l => l.verb), ["walk", "use", "use"], "walked, then hoed, then sowed");
assert.ok(apart > 6, "it had a real walk to do");
assert.equal(world.getBlock(soil.x, soil.y + 1, soil.z), ID.crop_wheat_sprout, "the seed is in the ground the player's way");
assert.equal(farmer.goTo, null, "the body is given back to the day");
console.log(`ok a farmer walked ${apart.toFixed(1)} blocks over the real blocks to the soil and sowed it`);

// a spot the body can reach sideways but never arrives at (far under the ground): the errand does not hold the body for ever
const lost = new Errand(actor, [{label: "walk into the rock", walk: () => ({x: body.x + 3.5, y: 2, z: body.z + 3.5})}], bodyWalker(farmer));
for (let t = 0; t < MAX_SECONDS && !lost.over; t += TICK) { lost.update(TICK); tick(); }
assert.ok(lost.failed && /did not arrive/.test(lost.failed.why), `a walk that never arrives fails loudly: ${JSON.stringify(lost.failed)}`);
assert.equal(farmer.goTo, null, "and the body is given back");
console.log("ok a walk that never arrives fails the errand in time");
console.log("2 tests passed");
