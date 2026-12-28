// The craftable Glider Rack (landmarks/gliderrack.js): the block of the summit's launch ramp is also an item with a bench recipe; one a player puts down starts empty.
// Run: node tests/gliderrack_item.mjs
import assert from "node:assert/strict";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items, recipes} from "../src/game/items.js";
import {lootFor} from "../src/game/loot.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("the item places the rack block, and the block is the same one the summit uses", () => {
  const item = items[ITEM.glider_rack];
  assert.equal(item.kind, "block");
  assert.equal(item.block, ID.glider_rack);
  assert.equal(blocks[ID.glider_rack].container, 27);
  assert.equal(blocks[ID.glider_rack].loot, "glider_rack", "the summit's rack still holds the wings");
  assert.ok(item.desc.length > 10 && !/\b(seamless|robust|leverage|elevate)\b/i.test(item.desc));
});

test("the recipe: planks, sticks and rope at the bench; every ingredient is an item (R throws otherwise)", () => {
  const rs = recipes.filter(r => r.out === "glider_rack");
  assert.equal(rs.length, 1);
  assert.equal(rs[0].station, "bench");
  assert.deepEqual(rs[0].in, [["#plank", 6], ["stick", 4], ["rope", 2]]);
});

test("the item id is registered after the hang glider, so no saved id moves", () => {
  assert.ok(ITEM.glider_rack > ITEM.hang_glider && ITEM.glider_rack > ITEM.sled && ITEM.glider_rack > ITEM.coffin);
});

test("a rack from the summit holds three wings (the loot table is untouched)", () => {
  assert.equal(lootFor(1, 5, 5, 5, "glider_rack").filter(Boolean).length, 3);
});

console.log(`${passed} tests passed`);
