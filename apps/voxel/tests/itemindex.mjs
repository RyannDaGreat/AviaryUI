// The item list's data: every item and block is listed (none hidden), each has a name to search by, and the search matches words in any order.
// Run: node tests/itemindex.mjs
import assert from "node:assert/strict";
import {items, recipes} from "../src/game/items.js";
import {listedItems, filterItems, searchText} from "../src/game/itemindex.js";
import {recipesMaking} from "../src/game/describe.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const all = listedItems(items);

test("every item and block is in the list, but the old ones that load as another", () => {
  assert.equal(all.length, items.filter(d => d && !d.replacedBy).length);
  assert.ok(all.some(d => d.kind === "block") && all.some(d => d.kind !== "block"), "blocks and items");
  assert.ok(all.length > 500, `${all.length} listed`);
});

test("every crafted thing is in the list, so every recipe can be reached from it", () => {
  const keys = new Set(all.map(d => d.key));
  for (const r of recipes) assert.ok(keys.has(r.out), `recipe output ${r.out} listed`);
  const pick = all.find(d => d.key === "torch") ?? all.find(d => recipesMaking(d.key).length);
  assert.ok(recipesMaking(pick.key).length > 0, "the lookup finds its recipe");
});

test("search: words in any order, any case, by name, key, kind or category", () => {
  const planks = filterItems(all, "PLANKS oak");
  assert.ok(planks.some(d => d.key === "oak_planks"), "oak planks found");
  assert.ok(planks.every(d => searchText(d).includes("planks") && searchText(d).includes("oak")));
  assert.equal(filterItems(all, "").length, all.length, "empty search keeps all");
  assert.equal(filterItems(all, "zzqqxx").length, 0);
});

test("filtering the whole list is fast enough to run on every key press", () => {
  const t0 = performance.now(), N = 200;
  for (let i = 0; i < N; i++) filterItems(all, i % 2 ? "stone brick" : "iron");
  const ms = (performance.now() - t0) / N;
  console.log(`   ${ms.toFixed(3)} ms per search over ${all.length} items`);
  assert.ok(ms < 16, "under a frame");
});

console.log(`${passed} item list tests passed`);
