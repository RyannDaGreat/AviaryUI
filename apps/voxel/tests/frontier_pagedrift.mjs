// The page's "the books drifted" (kernel23 found it, kernel24 fixed it; packdesk.js reportShared, nearwork.js syncNearMarks, v9/index.js batch). With nearEat and nearCrate on the sim refuses a crate put from a body it has not marked near_eat (v9/packs.js packDown).
// The desk used to book the share first and ignore the refusal: share > store for ever. PD1 a put the sim refuses gives the share back (and the refusal stays loud: settle throws). PD2 a body the sim would refuse does not put yet:
// the card words "waits to be counted in before he stores X", nothing is booked, nothing is sent; once he is marked the put goes through and share = store.
// Run: node tests/frontier_pagedrift.mjs
import assert from "node:assert/strict";
import {World} from "../src/game/world.js";
import {ID as BLOCK} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {withPlace} from "../src/game/actor/carry.js";
import {Inventory, inventoryOver} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {Sim} from "../src/game/sim.js";
import {CONTAINER_SLOTS} from "../src/game/blockwork.js";
import {Actor} from "../src/game/actor/actor.js";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {PackDesk} from "../src/game/frontier/world/packdesk.js";

const WOOD = G.wood, CRATE = {x: 2, y: 0, z: 0}, LOGS = 3;

/** A flat world with a crate at CRATE. */
class YardWorld {
  constructor() { Object.assign(this, {minY: -64, seed: "penguin", terrain: {age: {id: "frontier"}}, testBoxes: World.prototype.testBoxes}); }
  getBlock(x, y, z) { return x === CRATE.x && y === CRATE.y && z === CRATE.z ? BLOCK.crate : y < -1 ? BLOCK.stone : y === -1 ? BLOCK.grass : 0; }
  setBlock() { return 0; }
  getLight() { return {sky: 15, block: 0}; }
}

/** A real v9 sim with the near switches on, the first person with a body holding LOGS logs (told to the sim) beside a SHARED crate, and another person already marked near_eat (so the sim checks marks at all). */
function scene(seed) {
  Object.assign(ID.v9, {packs: 1, nearEat: 1, nearCrate: 1}); ID.v9.ledger.on = 0;
  const sim = iterations.v9.create(seed), w = sim.world, [n, other] = w.living.filter(p => p.alive && p.job >= 0 && p.town === w.towns[0].id);
  sim.command({kind: "near_eat", person: other.id, on: true});
  const world = new YardWorld(), drops = new DropList(), containers = new Map(), slots = Array(CONTAINER_SLOTS).fill(null);
  containers.set(`${CRATE.x},${CRATE.y},${CRATE.z}`, slots);
  const body = {x: 1.5, y: 0, z: 1.5, w: 0.6, h: 1.25}, lone = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), realm = {world, sim: lone, drops, containers, bodies: () => [body], rng: () => 0.5};
  const rt = {sim, packsOn: true, g: {crateSlots: (x, y, z) => containers.get(`${x},${y},${z}`)}}, desk = new PackDesk(rt), actor = new Actor({realm, body, inventory: new Inventory(), name: "Wren"});
  desk.registerHouseCrate(CRATE, n.id); desk.registerSharedCrate(CRATE); // a crate of the house the sim books as shares of the people's stores
  desk.watch(actor, n.id);
  withPlace([actor.inv], "work", () => actor.inv.add(ITEM.oak_log, LOGS)); // the logs the body carries (a drop picked up): the desk tells the sim, which holds them in his pack
  const share = () => desk.sharedCrates.get(`${CRATE.x},${CRATE.y},${CRATE.z}`)?.get(n.id)?.get("wood") ?? 0;
  return {sim, w, n, rt, desk, actor, share, crate: inventoryOver(slots), step: seconds => lone.update(seconds)};
}

{ // PD1 the sim refuses the put: the share is given back, the refusal is loud (a sim that answers at once throws it at the put; the page's worker rejects it, and the desk logs it and settle throws it)
  const sync = scene("t-pagedrift1a"), storeSync = sync.n.hold[WOOD];
  assert.throws(() => sync.actor.put(CRATE, "oak_log", LOGS), /not marked near_eat/, "an immediate sim throws the refusal");
  assert.equal(sync.n.hold[WOOD], storeSync); assert.equal(sync.share(), 0, "share = store (it was " + LOGS + " > the store before the fix)");
  const page = scene("t-pagedrift1b"), store = page.n.hold[WOOD], errors = [], consoleError = console.error, sim = page.sim;
  page.rt.sim = {command: async cmd => sim.command(cmd)}; // the page's worker: every answer is a promise
  console.error = (...args) => errors.push(args.join(" "));
  page.actor.put(CRATE, "oak_log", LOGS);
  await assert.rejects(page.desk.settle(), /not marked near_eat/, "the refusal is loud: settle throws it");
  console.error = consoleError;
  assert.ok(errors.some(line => /the sim refused/.test(line)), "and it was logged when it happened");
  assert.equal(page.n.hold[WOOD], store, "the put never reached his store");
  assert.equal(page.share(), 0, "so his share of the crate is 0: share = store");
  console.log("ok PD1 a refused put gives the share back");
}
{ // PD2 a body the sim would refuse waits, in words
  const m = scene("t-pagedrift2"), store = m.n.hold[WOOD]; await m.desk.settle(); // (the pick-up of the logs)
  m.rt.nearMarks = {eat: new Set(), work: new Set()}; // the page's marks are in use and he is not in them yet
  const first = m.actor.put(CRATE, "oak_log", LOGS);
  assert.equal(first.ok, false); assert.match(first.why, /waits to be counted in before he stores oak_log/);
  assert.equal(m.desk.pending.length, 0, "nothing was sent"); assert.equal(m.share(), 0, "nothing was booked"); assert.equal(m.actor.inv.count("oak_log"), LOGS, "he still holds the logs");
  m.rt.nearMarks.eat.add(m.n.id); m.sim.command({kind: "near_eat", person: m.n.id, on: true}); // the sync marks him
  const second = m.actor.put(CRATE, "oak_log", LOGS); await m.desk.settle();
  assert.equal(second.ok, true, "after the mark the same put goes through");
  assert.equal(m.n.hold[WOOD], store + LOGS * Q); assert.equal(m.share(), LOGS, "share = store");
  console.log("ok PD2 a body not yet marked waits, then puts");
}
process.exit(0);
