// A farmer clears the next cell while it pays him (farm/growth.js, FieldWork growWhenPays; main's ruling and theory11's bar GW1, not approved by the owner): the pure pieces, and the farmer's knowledge (the buyers
// he knows within the year, the idle seconds of yesterday). No browser. Run: node tests/farm_growth.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import fs from "node:fs";
import "../src/game/summon/register.js";
import {cellPays, whyNotPay, roomForCells, cellSecondsPerDay, cellWheatYear, cropsYear, cellsByHand} from "../src/game/farm/growth.js";
import {blocks, ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {Sim} from "../src/game/sim.js";
import {Inventory, newStack, inventoryOver} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {CONTAINER_SLOTS} from "../src/game/blockwork.js";
import {Actor} from "../src/game/actor/actor.js";
import {Errand} from "../src/game/actor/errands.js";
import {fieldErrand} from "../src/game/farm/errands.js";
import {FieldWork} from "../src/game/frontier/world/fieldwork.js";

const PLANT = {cropsYear: 2, wheatPerCrop: 1.5, seedBack: 0.9}, OWN_YEAR = {picked: 300, sown: 100, cells: 40, daysStood: 24}, OWN_YOUNG = {picked: 5, sown: 4, cells: 25, daysStood: 3};
assert.equal(cellSecondsPerDay({walk: 600, use: 300, idle: 900}, 100, 12, 0.6, 2), 1.5, "9 s a sowing, 2 sowings a cell-year, over 12 days");
assert.ok(Math.abs(cellSecondsPerDay({idle: 900}, 0, 12, 0.6, 2) - 0.1) < 1e-9, "nothing sown: a farmer who never worked a cell costs the act table seconds, not Infinity and not nothing");
assert.equal(cellWheatYear([OWN_YEAR], 12, PLANT), 2.5, "net of seed over cell-years");
// fix (e): a near farmer reads no far number. Under a year his own field says nothing: a neighbour's field that stood a year, else the plant (the block's drop range, the season clock, the seed chance).
assert.ok(Math.abs(cellWheatYear([OWN_YOUNG], 12, PLANT) - 2 * (1.5 - 0.1)) < 1e-9, "no field stood a year: crops a year x (wheat a crop - seed not given back)");
assert.equal(cellWheatYear([OWN_YOUNG], 12, {...PLANT, cropsYear: 3, wheatPerCrop: 2}), 3 * (2 - 0.1) , "the start value follows the plant's facts: it is not a constant");
assert.equal(cellWheatYear([OWN_YOUNG, OWN_YEAR], 12, PLANT), 2.5, "his own field is young: he reads the neighbour's year");
assert.equal(cropsYear([OWN_YEAR], 12, PLANT), 1.25, "sowings over cell-years of a field that stood a year");
assert.equal(cropsYear([OWN_YOUNG], 12, PLANT), 2, "no year stood: the crops the plant ripens in a year");
assert.ok(!/(^|[^.\d])1\.4([^\d]|$)|FIRST_YEAR|far law|theory9/.test(fs.readFileSync(new URL("../src/game/farm/growth.js", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "")), "the growth rule's code holds no far-sim constant");
const base = {short: false, cells: 33, needCells: 33, demandWheat: 0, idleSeconds: 40, cellSeconds: 1.5, netWheat: 2.42, handCells: 500};
assert.match(whyNotPay(base), /all the household and the buyers he knows want/, "no buyer: the household's need ends it");
assert.equal(cellPays({...base, cells: 20}), true, "inside the household's need");
assert.equal(cellPays({...base, demandWheat: 24.2}), true, "a buyer of 24.2 wheat takes 10 cells beyond the need");
assert.equal(cellPays({...base, cells: 43, demandWheat: 24.2}), false, "the buyer's wheat is all grown");
assert.equal(cellPays({...base, demandWheat: Infinity, cells: 500}), true, "a buyer who wants any amount: no count stops him");
assert.match(whyNotPay({...base, cells: 20, idleSeconds: 1}), /no idle time left/, "no time left in his day");
assert.match(whyNotPay({...base, cells: 20, netWheat: 0}), /no wheat beyond its seed/);
assert.equal(cellPays({...base, short: true, cells: 100}), true, "the household is short now");
for (const why of [whyNotPay(base), whyNotPay({...base, cells: 20, idleSeconds: 1})]) assert.ok(!/radius|at most|limit/.test(why), "no stop reason names a count or a radius");

const rt = {clock: 3, state: {snap: {daysPerYear: 12}}}, fw = Object.create(FieldWork.prototype);
Object.assign(fw, {rt, buyerDay: new Map(), idle: new Map()});
const e = {person: {id: 7}};
assert.equal(fw.demandWheat(e), 0, "no sale yet: no buyer known");
fw.knowBuyer(7, 10); fw.knowBuyer(7, 5);
assert.equal(fw.demandWheat(e), 15, "two sales today");
rt.clock = 3 + 12; assert.equal(fw.demandWheat(e), 15, "a year later still");
rt.clock = 3 + 12.5; assert.equal(fw.demandWheat(e), 0, "more than a year ago: forgotten");
rt.clock = 3.2; fw.noteIdle(e, 10); fw.noteIdle(e, 5);
assert.equal(fw.idleSeconds(e), 15, "no day before yet: today so far");
rt.clock = 4.1; fw.noteIdle(e, 2);
assert.equal(fw.idleSeconds(e), 15, "yesterday's idle seconds");
console.log("ok: growth pure pieces, buyers known for a year, idle seconds of yesterday");

// Room for cells, optional time, and the seed of new ground (fetched from a crate, else bought).
assert.equal(roomForCells({...base, cells: 20}), 13, "the need asks 13 more cells, the time fits 26");
assert.equal(roomForCells({...base, cells: 20, idleSeconds: 6}), 4, "only 4 cells fit the idle time");
assert.equal(roomForCells(base), 0, "no cell pays");
assert.equal(roomForCells({...base, short: true, cells: 20, idleSeconds: 2900, cellSeconds: 2.2, handCells: 60}), 60, "a household with no wheat wants any number of cells: his hands sow 60 before the growth runs out, not the 1318 his idle seconds fit");
assert.equal(cellsByHand(300, 8, 6), 400, "the cells his hands sow in the days left"); assert.equal(cellsByHand(300, 0, 6), 0, "none when the growth has run out");
assert.equal(cellSecondsPerDay({walk: 600, use: 300, idle: 900, optional: 5000}, 100, 12, 0.6, 2), 1.5, "fence work is spare time, no cost of a cell");

const DT = 0.05, MAX_FRAMES = 200000, INSTANT = {step: (actor, spot) => { Object.assign(actor.body, {x: spot.x, y: spot.y, z: spot.z}); return {arrived: true, blocked: false}; }};
const CRATE = {x: 4, y: 1, z: 0};
/** A one-cell field with a young crop, a pack with a hoe and no seed, a house crate holding `grain` wheat; `buys` collects the calls of buySeed. */
function seedRig(grain) {
  const cells = new Map(), world = {cells, minY: -64, getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? (y <= 0 ? ID.grass : 0), setBlock: (x, y, z, id) => { const old = world.getBlock(x, y, z); cells.set(`${x},${y},${z}`, id); return old; }, getLight: () => ({sky: 15, block: 0})};
  cells.set("0,0,0", ID.tilled); cells.set("0,1,0", ID.crop_wheat_young); cells.set(`${CRATE.x},${CRATE.y},${CRATE.z}`, ID.crate);
  const sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), drops = new DropList(), inv = new Inventory(), containers = new Map(), slots = Array(CONTAINER_SLOTS).fill(null);
  if (grain) inventoryOver(slots).add(ITEM.wheat, grain);
  containers.set(`${CRATE.x},${CRATE.y},${CRATE.z}`, slots);
  inv.slots[0] = newStack(ITEM.copper_hoe, 1);
  const body = {x: 1.5, y: 1, z: 1.5, w: 0.6, h: 1.25}, realm = {world, sim, drops, containers, realRules: true, bodies: () => [body], rng: () => Math.random()}, actor = new Actor({realm, body, inventory: inv, skills: {}});
  const soils = [{x: 0, y: 0, z: 0}], buys = [], tools = {hoe: "copper_hoe", seed: "wheat_seeds", grain: "wheat", near: c => [{label: "walk near", walk: () => ({x: c.x + 0.5, y: 1, z: c.z + 1.2})}], onto: c => [{label: "walk onto", walk: () => ({x: c.x + 0.5, y: 1, z: c.z + 0.5})}]};
  const home = {crate: CRATE, has: () => inventoryOver(slots).count("wheat"), name: "house crate"};
  const more = (a, spare) => { if (spare < 1) return false; world.cells.set("1,0,0", ID.grass); soils.push({x: 1, y: 0, z: 0}); return true; };
  const errand = new Errand(actor, fieldErrand({getBlock: world.getBlock, soils, tools, home, more, seedWanted: () => (inv.count("wheat") + inv.count("wheat_seeds") < 1 ? 2 : 0), buySeed: (a, units) => buys.push(units), daysToFrost: () => 9}), INSTANT);
  for (let i = 0; i < MAX_FRAMES && !errand.over; i++) { errand.update(DT); drops.age(DT); sim.update(DT); }
  assert.equal(errand.failed, null, `refused: ${JSON.stringify(errand.failed)}`);
  return {errand, buys, soils, key: x => { const id = world.getBlock(x, 1, 0); return id > 0 ? blocks[id].key : null; }, home};
}
const withGrain = seedRig(5), labels = withGrain.errand.log.map(l => l.label);
assert.ok(labels.includes("take seed grain from the house crate"), `the seed of the new ground is fetched from the house crate: ${labels.join(" | ")}`);
assert.equal(withGrain.soils.length, 2, "the new cell was taken once the seed was in the pack");
assert.equal(withGrain.key(1), "crop_wheat_sprout", "and sown");
assert.deepEqual(withGrain.buys, [], "grain in the crate: nothing is bought");
const noGrain = seedRig(0);
assert.deepEqual(noGrain.buys, [2], "no grain in any crate: the farmer is sent to buy the 2 grain the new ground wants");
assert.equal(noGrain.soils.length, 1, "no seed: no new cell");
console.log("ok: room for cells, spare time, seed fetched from the house crate or bought");

{ // a hoe that wears out in a farmer's hand is heard by the pack desk's tap at the place "used" (inventory.js wear): no place set, no crash
  const inv = new Inventory(), heard = [];
  inv.add(ITEM.wood_hoe, 1);
  inv.tap = (id, delta, place) => heard.push([id, delta, place]);
  const slot = inv.slots.findIndex(s => s);
  inv.slots[slot].dur = 1;
  assert.equal(inv.wear(slot, 1), true, "the last use breaks it");
  assert.deepEqual(heard, [[ITEM.wood_hoe, -1, "used"]], "worn out: lost at the place used");
}
console.log("ok: a worn-out hoe is lost at the place used");
