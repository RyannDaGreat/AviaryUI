// Every villager's house crate (the cell stallbuy.js stow puts the shopping in) is a container block in the painted world (market11, playtest8 item 3: "nothing at 546,41,422 is not a container" at page load).
// Run: node tests/frontier_housecrate.mjs [townId ...]   (one town: some minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {housePlaces} from "../src/game/frontier/world/places.js";
import {blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {idOf} from "../src/game/frontier/world/paint.js";

const TOWNS = process.argv.slice(2).map(Number), TICK_S = 0.25, FIRST_FRAMES_DAYS = 0.01 /* a few frames of the first morning: enough for the bodies to exist */;
const head = await makeNearTown({townId: TOWNS[0]}), {rt} = head;
const stowCell = e => { const tool = housePlaces(e.places.homeLot).tool; return {x: Math.floor(tool.x), y: Math.floor(tool.y), z: Math.floor(tool.z)}; };
const kindAt = cell => { const id = rt.g.world.getBlock(cell.x, cell.y, cell.z); return id > 0 ? blocks[id].name : "nothing"; };
const entries = [...rt.avatars.entries.values()].filter(e => e.places?.homeLot);
const bad = entries.filter(e => !blocks[rt.g.world.getBlock(...Object.values(stowCell(e)))]?.container);
for (const e of bad.slice(0, 12)) console.log(`  ${e.person.name} (${e.person.job}, home lot kind ${e.places.homeLot.kind}) stow cell ${JSON.stringify(stowCell(e))}: ${kindAt(stowCell(e))}`);
console.log(`  town ${head.townId ?? TOWNS[0]}: ${entries.length} villagers with a home lot; ${bad.length} stow cells are not a container`);
assert.equal(bad.length, 0, "every stow cell is a container");
console.log("ok every stow cell is a container");

// every house lot of every town of the plan the world is painted from (not only the people of this town)
const plan = rt.g.world.terrain.frontierPlan, lots = plan.towns.flatMap(town => town.lots.filter(lot => lot.kind === "house").map(lot => ({town: town.name, lot})));
const cellOfLot = lot => { const tool = housePlaces(lot).tool; return {x: Math.floor(tool.x), y: Math.floor(tool.y), z: Math.floor(tool.z)}; };
const badLots = lots.filter(({lot}) => !blocks[rt.g.world.getBlock(...Object.values(cellOfLot(lot)))]?.container);
for (const {town, lot} of badLots.slice(0, 12)) console.log(`  ${town} house x ${lot.x0}..${lot.x1} z ${lot.z0}..${lot.z1} face ${lot.face}: stow cell ${JSON.stringify(cellOfLot(lot))} is ${kindAt(cellOfLot(lot))}`);
console.log(`  ${lots.length} house lots in ${plan.towns.length} towns of the plan; ${badLots.length} stow cells are not a container`);
assert.equal(badLots.length, 0, "every house lot of the plan has its crate");
console.log("ok every house lot of the plan has its crate");

// A block between the shopper's eye and the crate (woodsale fork, Ashglade: "could not put 1 grain in the house crate: cannot see 854,41,394: a block is in the way"): the shopper is not yet at the crate; no throw, the goods stay in the pack,
// the page says so once, and the put goes through when the way is clear.
{
  await runNearDays(head, FIRST_FRAMES_DAYS, {tick: TICK_S}); // the bodies get made as the day starts
  const e = entries.find(m => m.mob?.body), id = e.person.id, actor = rt.stalls.actorOf(e), cell = stowCell(e), UNITS = 1, blocker = {x: cell.x, y: cell.y + 1, z: cell.z + 1};
  Object.assign(actor.body, {x: cell.x + 0.5, y: cell.y, z: cell.z + 2.5});
  actor.inv.addQuietly(ITEM.wheat, UNITS); rt.packs.stallGain(actor.inv, "grain", UNITS);
  rt.shop.carrying.set(id, [{good: "grain", units: UNITS}]);
  const before = rt.g.world.getBlock(blocker.x, blocker.y, blocker.z);
  rt.g.world.setBlock(blocker.x, blocker.y, blocker.z, idOf("stone"));
  assert.match(actor.touchProblem(cell) ?? "", /cannot see/, "setup: the view to the crate is blocked");
  await rt.shop.stow(e);
  assert.equal(actor.inv.count("wheat"), UNITS, "the goods stay in the pack");
  assert.ok(rt.shop.carrying.has(id), "the shopping is still to be put away");
  assert.match(rt.shop.said.at(-1), new RegExp(`${e.person.name}.*cannot see`), rt.shop.said.at(-1));
  rt.g.world.setBlock(blocker.x, blocker.y, blocker.z, before);
  assert.equal(actor.touchProblem(cell), null, "the way is clear: the next look puts the shopping in (not run here: the sim holds no such grain to book)");
  rt.shop.carrying.delete(id); // the planted shopping: the sim holds no such grain, so nothing may stow it
  console.log("ok a blocked view: " + rt.shop.said.at(-1));
}

// A house whose crate is gone (the page's Milo Drummond: the cell was air, or the page's stone wall, where the crate should be): the stow does not throw; the goods stay in the pack and the words say whose crate is missing.
{
  const e = entries.find(m => m.mob?.body), id = e.person.id, actor = rt.stalls.actorOf(e), cell = stowCell(e), UNITS = 3 /* wheat carried home in the test */;
  rt.g.world.setBlock(cell.x, cell.y, cell.z, idOf("stone_wall")); // the crate is gone: the page had a stone wall at the stow cell
  Object.assign(actor.body, {x: cell.x + 0.5, y: cell.y, z: cell.z + 1.5});
  const held0 = actor.inv.count("wheat");
  actor.inv.addQuietly(ITEM.wheat, UNITS); rt.packs.stallGain(actor.inv, "grain", UNITS);
  rt.shop.carrying.set(id, [{good: "grain", units: UNITS}]);
  await rt.shop.stow(e);
  assert.equal(actor.inv.count("wheat"), held0 + UNITS, "the goods stay in the pack");
  assert.ok(!rt.shop.carrying.has(id), "the shopping is not carried home again and again");
  assert.match(rt.shop.said.at(-1), new RegExp(`${e.person.name}.*no crate.*${UNITS} grain`), rt.shop.said.at(-1));
  console.log("ok a house with no crate: " + rt.shop.said.at(-1));
}
