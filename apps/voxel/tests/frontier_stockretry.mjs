// A house whose larder and tool cell are no container when its household is first stocked (the page streams columns as the player comes near) is remembered, said once, and stocked the look its container is placed (farm9; not approved by the owner).
// Old code: stocking was tried again only at the sim day end, the words came again every day and never said "now stocked".
// Run: node tests/frontier_stockretry.mjs [townId]   (makes a year-100 sim: some minutes)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {foodCellOf, syncNearMarks, nearMarksOf} from "../src/game/frontier/match/nearwork.js";
import {housePlaces} from "../src/game/frontier/world/places.js";
import {GOOD_ITEM} from "../src/game/frontier/world/goods.js";
import {inventoryOver} from "../src/game/inventory.js";
import {G, Q} from "../src/game/frontier/v9/data.js";
import {idOf} from "../src/game/frontier/world/paint.js";

const TOWN = process.argv[2] === undefined ? undefined : Number(process.argv[2]), TICK_S = 0.25, FIRST_FRAMES_DAYS = 0.01 /* a few frames of the first morning: enough for the bodies to exist */, GRANT_UNITS = 5 /* grain granted (logged founding grant, invented, not approved by the owner; only this check sends it) */;
const head = await makeNearTown({townId: TOWN}), {rt} = head, world = head.sim.world;
const cellOf = p => ({x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z)});
const lotsAll = [...new Set([...rt.avatars.entries.values()].map(e => e.places?.homeLot).filter(Boolean))];
const cleared = lotsAll.filter((_, i) => i % 2 === 0), kept = lotsAll.filter((_, i) => i % 2 === 1); // every other house has no container at the start; the rest are left as painted
const saved = new Map();
for (const lot of cleared) for (const c of [cellOf(housePlaces(lot).food), cellOf(housePlaces(lot).tool)]) { saved.set(`${c.x},${c.y},${c.z}`, rt.g.world.getBlock(c.x, c.y, c.z)); rt.g.world.setBlock(c.x, c.y, c.z, 0); }
await runNearDays(head, FIRST_FRAMES_DAYS, {tick: TICK_S, marks: true}); // marks: the page's syncNear (who has a body is marked near and stocked)

const waiting = [...(rt.unstocked ?? [])];
assert.ok(waiting.length >= 1, "T0 setup: a marked house with no container is remembered (rt.unstocked)");
const stays = rt.shop.said.filter(s => /stays in the sim's store/.test(s));
assert.equal(stays.length, waiting.length, "T1 each remembered house is said once");
for (const [lot] of waiting) assert.equal(foodCellOf(rt, lot).cell, null, "T1b still no container");
const [lot, ids] = waiting[0], person = [...ids][0], entry = rt.avatars.entries.get(person), TOWN_ID = entry.town.id;
await rt.sim.command({kind: "founding_grant", person, good: "grain", qty: GRANT_UNITS});
const state = nearMarksOf(rt);
await syncNearMarks(rt, state);
assert.equal(rt.shop.said.filter(s => /stays in the sim's store/.test(s)).length, stays.length, "T2 a look with no container says nothing again");
assert.ok(rt.unstocked.has(lot), "T2b the house is still waiting");

const tool = cellOf(housePlaces(lot).tool);
rt.g.world.setBlock(tool.x, tool.y, tool.z, idOf("crate")); // the player's column streams in: the container is placed
const said0 = rt.shop.said.length;
await syncNearMarks(rt, state);
await rt.packs.settle();
assert.ok(!rt.unstocked.has(lot), "T3 the house is stocked: no longer waiting");
assert.match(rt.shop.said.slice(said0).join("\n"), /now stocked/, "T3b the words say it is now stocked");
const crate = inventoryOver(rt.g.crateSlots(tool.x, tool.y, tool.z)).count(GOOD_ITEM.grain);
const storeUnits = Math.floor((world.npcs[person].hold[G.grain] + 1e-6) / Q);
assert.ok(crate >= GRANT_UNITS, `T3c the grain is in the crate (${crate} items)`);
// the pack desk's books: his store equals his share (all crates) plus items in crates he owns alone
const share = [...rt.packs.sharedCrates.values()].reduce((s, c) => s + (c.get(person)?.get("grain") ?? 0), 0);
assert.equal(share, storeUnits, "T4 the books: the person's store equals his share in the crates");
const said1 = rt.shop.said.length, again = await syncNearMarks(rt, state);
assert.equal(inventoryOver(rt.g.crateSlots(tool.x, tool.y, tool.z)).count(GOOD_ITEM.grain), crate, "T5 a second look stocks nothing twice");
assert.equal(rt.shop.said.length, said1, "T5b and says nothing");

// control: a house with a container at the start was stocked at the start and never waited
const keptWaiting = kept.filter(l => rt.unstocked.has(l));
assert.deepEqual(keptWaiting, [], "T6 a house with a container at the start is not remembered");
console.log(`ok ${waiting.length} houses without container remembered and said once; the one given a crate (${entry.person.name}) is stocked at the next look, ${crate} grain items, books equal; ${kept.length} houses with containers unchanged`);
