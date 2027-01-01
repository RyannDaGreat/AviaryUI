// The stow duty follows the first thing carried (market14; found tracing the Dunfell baker: bakerwork bakes 27 of 29 wheat, the 2 wheat left are the first line of his shopping, the bread the second).
// A task keeps the place it was offered with (day/emergent.js offerDuties), so when the wheat line went (nothing of it in the pack) the task still stood at the tool cell and the bread, whose cell is the larder, was never taken there:
// the baker's 9 loaves stayed in his pack 2 days with the duty "stow" open ("is putting the shopping away").
// S0 the pure rules (stowMoved, stowSpotOf). S1 the duty on a desk with two lines of shopping: offered at the tool cell, the first line goes, the duty stops "next cell"; with the old stops it never did.
// Run: node tests/frontier_stowmoved.mjs   (seconds)
import assert from "node:assert/strict";
import {ShopDesk, stowMoved, stowSpotOf, stowCellOf} from "../src/game/frontier/world/stallbuy.js";
import {housePlaces} from "../src/game/frontier/world/places.js";

const lot = {x0: 0, z0: 0, x1: 8, z1: 8, face: "s", home: {people: [{id: 1, age: 30, slot: 0, partner: null}], tier: 1}};
const places = housePlaces(lot), cellOf = p => ({x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z)});
const cells = {food: cellOf(places.food), tool: cellOf(places.tool)};
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("S0 the pure rules", () => {
  assert.equal(stowMoved({spot: [1, 2]}, {spot: [3, 4]}), "next cell");
  assert.equal(stowMoved({spot: [1, 2]}, {spot: [1, 2]}), null);
  assert.equal(stowMoved(undefined, {spot: [1, 2]}), null);
  assert.deepEqual(stowSpotOf(cells.tool, cells, places).spot, [places.tool.x, places.tool.z], "the tool cell: the tool spot, as before");
  assert.deepEqual(stowSpotOf(cells.food, cells, places).spot, [places.food.stand.x, places.food.stand.z], "the larder: the cell a person stands on to take from it, not its own centre (a container block)");
  assert.notDeepEqual(stowSpotOf(cells.food, cells, places).spot, stowSpotOf(cells.tool, cells, places).spot);
});

test("S1 the stow duty stops when the first thing carried moves to another cell, so it is offered again with the new place", () => {
  const desk = Object.create(ShopDesk.prototype), entry = {person: {id: 7}, places: {homeLot: lot}};
  desk.carrying = new Map([[7, [{good: "grain", units: 2}, {good: "bread", units: 9}]]]);
  desk.stowCells = () => cells;
  const duty = desk.stowDuty(), offered = duty.wants(entry), run = {i: 0, tasks: [{duty: "stow", place: offered}]};
  assert.deepEqual(offered.spot, [places.tool.x, places.tool.z], "offered at the tool cell: the wheat is first");
  assert.equal(duty.stops(entry, run), null, "nothing changed: the duty goes on");
  desk.carrying.set(7, [{good: "bread", units: 9}]); // the wheat left over is gone (nothing of it in the pack)
  assert.equal(stowCellOf("bread", cells), cells.food);
  assert.equal(duty.stops(entry, run), "next cell", "the bread is next, in the larder: the task ends and the duty is offered again");
  assert.deepEqual(duty.wants(entry).spot, [places.food.stand.x, places.food.stand.z], "offered again, it goes to the larder's standing place");
  desk.carrying.delete(7);
  assert.equal(duty.stops(entry, run), "put away");
});
console.log(`${passed} passed`);
