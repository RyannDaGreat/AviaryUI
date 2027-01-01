// The miner's pick chain (world/pickchain.js) and the coin strikes (frontier/coins.js STRIKES): the pure parts and the recipes. The whole chain in a live town (3 coal, 3 ingots, planks, sticks, the pick, by the
// player's craft verbs at the kiln and the workbench beside the miner's crate) is run by agents/.scratchpad/acts11/probe.mjs (SEED_CHAIN=1), see agents/.scratchpad/logs/acts11_chain_t4_1d.log.
// Run: node tests/frontier_pickchain.mjs
import assert from "node:assert/strict";
import "../src/game/summon/register.js";
import {recipes, ITEM} from "../src/game/items.js";
import {pickNeeds, pickSteps} from "../src/game/frontier/world/pickchain.js";
import {stationCell, storeCell, STATIONS_OF} from "../src/game/frontier/world/stores.js";
import {STRIKES, copperValue} from "../src/game/frontier/coins.js";
import {strikePlan, strikeSteps} from "../src/game/frontier/world/strike.js";
import {pickFor, lumpWorth, copperPickPays, copperPickPrice} from "../src/game/frontier/world/pickpolicy.js";

assert.deepEqual(pickNeeds(recipes, "copper"), {pick: "copper_pickaxe", head: "copper_ingot", headN: 3, lumps: 3, logs: 4, ingots: 3}, "a copper pick = 3 ingots (3 lumps, 3 logs for the coal) + 2 sticks (1 log of planks)");
const lot = {x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}, crate = storeCell(lot, "miner"), kiln = stationCell(lot, "miner", "kiln"), bench = stationCell(lot, "miner", "workbench");
assert.deepEqual(new Set([crate, kiln, bench].map(c => `${c.x},${c.z}`)).size, 3, "the crate, the kiln and the workbench stand in three different cells");
assert.equal(kiln.y, crate.y, "on the same level");
assert.equal(stationCell(lot, "smith", "kiln"), null, "no other trade has them");
assert.deepEqual(Object.keys(STATIONS_OF.miner), ["kiln", "workbench", "forge"]);
const forge = stationCell(lot, "miner", "forge");
assert.equal(new Set([crate, kiln, bench, forge].map(c => `${c.x},${c.z}`)).size, 4, "the forge stands in a fourth cell");
assert.deepEqual(strikePlan({copper_lump: 5, silver_lump: 2, gold_nugget: 0, coal: 4}, 3), [{coin: "silver_coin", lump: "silver_lump", n: 2}, {coin: "copper_coin", lump: "copper_lump", n: 2}], "silver first, copper above the reserve, one coal each");
assert.deepEqual(strikePlan({copper_lump: 5, silver_lump: 0, gold_nugget: 0, coal: 0}, 0), [], "no coal, no strike");
assert.deepEqual(strikeSteps({crate, kiln, forge, near: () => [], reserve: 0}).map(s => s.label), ["take the metal and the coal", "smelt the copper", "strike the coin"]);
assert.deepEqual(pickSteps({crate, kiln, bench, near: () => [], tier: "copper"}).map(s => s.label), ["take what the pick is made of", "smelt the ingots", "make the pick"]);
assert.deepEqual(pickNeeds(recipes, "rubble"), {pick: "rubble_pickaxe", head: "rubble", headN: 3, lumps: 0, logs: 1, ingots: 0}, "a rubble pick = 3 rubble + 2 sticks (1 log of planks), no kiln");
assert.deepEqual(pickSteps({crate, kiln, bench, near: () => []}).map(s => s.label), ["take what the pick is made of", "make the pick"], "the default tier is rubble: no smelting");
assert.equal(pickFor(1, ["copper_pickaxe", "rubble_pickaxe"]), "rubble_pickaxe", "the cheapest pick that lifts copper ore");
assert.equal(pickFor(2, ["rubble_pickaxe"]), null, "iron, silver and gold ore need the copper pick");
assert.equal(lumpWorth("silver_lump"), 400);
const price = copperPickPrice();
assert.equal(copperPickPays(["iron_lump"], price.strokes, price.lumps, price.makingSeconds, price.secondsPerLump).pays, false, "one iron ore does not pay a copper pick");
assert.equal(copperPickPays(["silver_lump"], price.strokes, price.lumps, price.makingSeconds, price.secondsPerLump).pays, true, "one silver ore does");
for (const [coin, n, ins] of STRIKES) {
  const r = recipes.find(x => x.out === coin);
  assert.ok(r && r.n === n && r.station === "forge" && ins.every(([k, c]) => r.in.some(([k2, c2]) => k2 === k && c2 === c)), `${coin} is struck at a forge: ${n} from ${ins.map(i => i.join(" ")).join(" + ")}`);
  assert.ok(ITEM[coin] !== undefined);
}
assert.equal(copperValue({silver_coin: 4}), 400, "four silver coins are 400 copper coins (the owner's ratio)");
console.log("1 test passed");
