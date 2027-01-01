// The lit kiln, the oven and the lit oven (kilns/blockdefs.js): registered last, lit ones shine and count as fire, the oven has a bench recipe.
// Run: node tests/kiln_blocks.mjs
import assert from "node:assert/strict";
import {blocks, ID, LIGHT_EMIT} from "../src/game/blocks.js";
import "../src/game/summon/register.js";
import {ITEM, recipes} from "../src/game/items.js";
import {HEAT} from "../src/game/chimneys/heat.js";

const FIRE_LIGHT = 13;
const OVEN_RECIPE = {rubble: 48, iron_ingot: 8};

assert.ok(ID.kiln_lit > ID.path_sand && ID.oven > ID.kiln_lit && ID.oven_lit > ID.oven, "appended after the last older block");
assert.equal(ID.oven_lit, blocks.length - 1, "oven_lit is the last block");
for (const k of ["kiln_lit", "oven_lit"]) {
  assert.equal(LIGHT_EMIT[ID[k]], FIRE_LIGHT, `${k} shines`);
  assert.equal(HEAT[ID[k]], 1, `${k} is a fire under a chimney`);
  assert.equal(blocks[ID[k]].station, "kiln", `${k} is a kiln station`);
}
assert.equal(LIGHT_EMIT[ID.oven], 0, "a cold oven gives no light");
assert.equal(blocks[ID.kiln_lit].drop, "kiln");
assert.equal(blocks[ID.oven_lit].drop, "oven");
for (const k of ["oven", "dough", "burnt_loaf"]) assert.ok(ITEM[k] > 0, `item ${k}`);
const r = recipes.find(x => x.out === "oven");
assert.ok(r, "oven recipe");
assert.equal(r.station, "bench");
assert.deepEqual(Object.fromEntries(r.in), OVEN_RECIPE);
console.log("kiln_blocks ok");
