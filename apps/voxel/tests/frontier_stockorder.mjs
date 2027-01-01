// kernel15 B1 (main's ruling, not approved by the owner): stockHouse fills a larder with ready food first. Dunfell person 388 (Sven): 9319 grain and 1999 bread booked, the larder full of grain, no bread in any crate.
// No sim needed: a stub sim answers crate_stock. Run: node tests/frontier_stockorder.mjs
import assert from "node:assert/strict";
import {PackDesk, fillOrder} from "../src/game/frontier/world/packdesk.js";
import {CONTAINER_SLOTS} from "../src/game/blockwork.js";
import {inventoryOver} from "../src/game/inventory.js";
import {GOOD_ITEM} from "../src/game/frontier/world/goods.js";

const SVEN = 388, CELL = {x: 5, y: 6, z: 7}, BREAD_BOOKED = 1999, GRAIN_BOOKED = 9319, SMALL_BREAD = 100;

/** Command (stub). A desk whose sim says every member's food is `stores` (person -> good -> units) and whose crate cell holds nothing yet. */
const deskOf = stores => {
  const slots = Array(CONTAINER_SLOTS).fill(null);
  const rt = {sim: {command: async cmd => { assert.equal(cmd.kind, "crate_stock"); return {shares: stores, gone: [], away: []}; }}, g: {crateSlots: () => slots}};
  return {desk: new PackDesk(rt), crate: inventoryOver(slots)};
};

// S0 the order: ready food first, the rest as before
assert.deepEqual(fillOrder([{good: "grain"}, {good: "fish"}, {good: "bread"}]).map(p => p.good), ["bread", "grain", "fish"], "S0 bread first");
console.log("ok S0 fillOrder puts bread before grain and fish");

// S1 Sven's larder: the bread has a place, books exact (shares = items, items + overflow = booked)
{
  const {desk, crate} = deskOf({[SVEN]: {grain: GRAIN_BOOKED, bread: BREAD_BOOKED, fish: 0}});
  const done = await desk.stockHouse(CELL, [SVEN], 4);
  const key = `${CELL.x},${CELL.y},${CELL.z}`, share = good => desk.sharedCrates.get(key).get(SVEN).get(good) ?? 0, items = good => crate.count(GOOD_ITEM[good]), over = good => done.overflow.filter(o => o.good === good).reduce((s, o) => s + o.units, 0);
  assert.ok(items("bread") > 0, "S1 bread is in the larder");
  for (const [good, booked] of [["bread", BREAD_BOOKED], ["grain", GRAIN_BOOKED]]) {
    assert.equal(share(good), items(good), `S1 ${good}: his share is the items`);
    assert.equal(items(good) + over(good), booked, `S1 ${good}: items and overflow are the booked units, none twice, none lost`);
  }
  console.log(`ok S1 Sven: ${items("bread")} bread and ${items("grain")} grain in the larder, overflow bread ${over("bread")} grain ${over("grain")}`);
}

// S2 a little bread and a lot of grain: both are there, the grain takes the slots the bread leaves
{
  const {desk, crate} = deskOf({[SVEN]: {grain: GRAIN_BOOKED, bread: SMALL_BREAD, fish: 0}});
  await desk.stockHouse(CELL, [SVEN], 4);
  assert.equal(crate.count(GOOD_ITEM.bread), SMALL_BREAD, "S2 all the bread is in the larder");
  assert.ok(crate.count(GOOD_ITEM.grain) > 0, "S2 grain fills the rest");
  console.log(`ok S2 ${SMALL_BREAD} bread and ${crate.count(GOOD_ITEM.grain)} grain`);
}
process.exit(0);
