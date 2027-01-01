// A house remembered as waiting for its container (rt.unstocked) is found again when the town plan is made again (farm10; not approved by the owner). The page rebuilds entries when the plan changes: the same house is then a NEW lot object, and the
// remembered one (keyed by object) was never looked at again: the house was stocked by its people's own lot but the old key stayed in rt.unstocked for good and "now stocked" was never said (page: unstocked 10/10/11 at hours 1/8/20, "now stocked" 0).
// Old code: after the plan is made again and the container is placed, the house is stocked but rt.unstocked still holds it and nothing says "now stocked". Run: node tests/frontier_stocklot.mjs [townId]  (makes a year-100 sim: some minutes)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import * as nearwork from "../src/game/frontier/match/nearwork.js";
import {housePlaces} from "../src/game/frontier/world/places.js";
import {idOf} from "../src/game/frontier/world/paint.js";

const {syncNearMarks, nearMarksOf, canonLot} = nearwork;
if (process.env.OLD !== "1") { // OLD=1: run the case on code that has no canonLot (the BEFORE)
  const first = {x0: 4, z0: 9}, rt0 = {};
  assert.equal(canonLot(rt0, first), canonLot(rt0, {x0: 4, z0: 9}), "canonLot: the second object at a corner is the first");
  assert.notEqual(canonLot(rt0, {x0: 5, z0: 9}), first, "canonLot: another corner is another lot");
  console.log("unit cases ok");
}

const TOWN = process.argv[2] === undefined ? undefined : Number(process.argv[2]), TICK_S = 0.25, FIRST_FRAMES_DAYS = 0.01;
const head = await makeNearTown({townId: TOWN}), {rt} = head;
const cellOf = p => ({x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z)});
const lotsAll = [...new Set([...rt.avatars.entries.values()].map(e => e.places?.homeLot).filter(Boolean))];
for (const lot of lotsAll) for (const c of [cellOf(housePlaces(lot).food), cellOf(housePlaces(lot).tool)]) rt.g.world.setBlock(c.x, c.y, c.z, 0); // no house has a container at the start
await runNearDays(head, FIRST_FRAMES_DAYS, {tick: TICK_S, marks: true});
assert.ok(rt.unstocked.size >= 1, "T0 setup: marked houses with no container are remembered");
const [lot0] = [...rt.unstocked.keys()], corner = l => `${l.x0},${l.z0}`, waitingAt = key => [...rt.unstocked.keys()].some(l => corner(l) === key);

// the plan is made again: every entry holds a NEW lot object for the same house
const copies = new Map();
for (const e of rt.avatars.entries.values()) if (e.places?.homeLot) { const k = corner(e.places.homeLot); if (!copies.has(k)) copies.set(k, {...e.places.homeLot}); e.places = {...e.places, homeLot: copies.get(k)}; }
assert.notEqual(copies.get(corner(lot0)), lot0, "T1 setup: the house is a new object now");

const tool = cellOf(housePlaces(lot0).tool), state = nearMarksOf(rt);
rt.g.world.setBlock(tool.x, tool.y, tool.z, idOf("crate")); // the container is placed
const said0 = rt.shop.said.length;
await syncNearMarks(rt, state); await rt.packs.settle();
assert.ok(!waitingAt(corner(lot0)), "T2 the house is no longer waiting");
assert.match(rt.shop.said.slice(said0).join("\n"), /now stocked/, "T2b the words say it is now stocked");
console.log(`ok ${rt.unstocked.size} houses still wait for a container; the one whose plan was made again is stocked and said so`);
process.exit(0);
