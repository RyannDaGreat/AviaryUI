// The stow cell (housePlaces(lot).tool, where the house crate stands) of EVERY house lot of the static v9 land plan (what the page paints) is a container block: market11, playtest8 item 3 (Coldfield: a stone wall at 546,41,422).
// Run: node tests/frontier_planhouses.mjs [maxPrinted]
import assert from "node:assert/strict";
import {LAND_PLANS} from "../src/game/frontier/world/land/plan.js";
import {createFrontierTerrainOfPlan} from "../src/game/frontier/world/terrain.js";
import {makeBlockWorld} from "../src/game/frontier/match/headtown.js";
import {housePlaces} from "../src/game/frontier/world/places.js";
import {blocks} from "../src/game/blocks.js";

const MAX_PRINTED = Number(process.argv[2] ?? 15), PLAN = LAND_PLANS.v9;
const world = makeBlockWorld(createFrontierTerrainOfPlan("age:frontier:v9", PLAN));
const rows = PLAN.towns.flatMap(town => town.lots.filter(lot => lot.kind === "house").map(lot => {
  const tool = housePlaces(lot).tool, cell = {x: Math.floor(tool.x), y: Math.floor(tool.y), z: Math.floor(tool.z)}, id = world.getBlock(cell.x, cell.y, cell.z);
  return {town: town.name, lot, cell, name: id > 0 ? blocks[id].name : "nothing", ok: !!blocks[id]?.container};
}));
const bad = rows.filter(r => !r.ok);
for (const r of bad.slice(0, MAX_PRINTED)) console.log(`  ${r.town} house x ${r.lot.x0}..${r.lot.x1} z ${r.lot.z0}..${r.lot.z1} face ${r.lot.face}: stow cell ${JSON.stringify(r.cell)} is ${r.name}`);
console.log(`  ${rows.length} house lots in ${PLAN.towns.length} towns; ${bad.length} stow cells are not a container`);
assert.equal(bad.length, 0, "every house lot has its crate at the stow cell");
console.log("ok");
