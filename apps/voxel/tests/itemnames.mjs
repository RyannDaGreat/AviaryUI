// Standard display names (game/itemnames.js): the renamed things show the genre name, keep their keys and ids, stay findable by their old name,
// and no description or recipe label still uses the old word. Run: node tests/itemnames.mjs
import assert from "node:assert/strict";
import {items, ITEM, TIERS} from "../src/game/items.js";
import {blocks, ID} from "../src/game/blocks.js";
import {listedItems, filterItems} from "../src/game/itemindex.js";
import {itemDesc, stationLabel} from "../src/game/describe.js";
import {STANDARD_NAMES, standardNames, woolName, ARMOR_TIER_WORDS} from "../src/game/itemnames.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const all = listedItems(items);
const nameOf = key => items[ITEM[key]].name;

test("every single rename shows its standard name on the item and the block, and keeps its key", () => {
  for (const [key, name] of Object.entries(STANDARD_NAMES)) {
    assert.equal(nameOf(key), name, key);
    if (blocks[ID[key]]) assert.equal(blocks[ID[key]].name, name, `${key} block`);
    assert.equal(items[ITEM[key]].key, key);
  }
});

test("tools and armour follow the standard words", () => {
  assert.equal(nameOf("iron_spade"), "Iron Shovel");
  assert.equal(nameOf("wood_hatchet"), "Wooden Axe");
  assert.equal(nameOf("slag_mallet"), "Slag Hammer");
  assert.equal(nameOf("hide_cap"), "Leather Helmet");
  assert.equal(nameOf("copper_vest"), "Copper Chestplate");
  assert.equal(nameOf("iron_legs"), "Iron Leggings");
  assert.equal(nameOf("slag_boots"), "Slag Boots");
  assert.equal(nameOf("crystal_cap"), "Crystal Helmet");
  assert.equal(nameOf("pickaxe" in ITEM ? "pickaxe" : "iron_pickaxe"), "Iron Pickaxe");
  for (const t of TIERS) assert.equal(nameOf(`${t.key}_hatchet`), `${t.name} Axe`);
  assert.ok(!all.some(d => /\b(Spade|Hatchet|Mallet|Greaves|Pail)\b/.test(d.name)), "no old tool or armour word is left in a name");
});

test("the old name still finds the thing in the item list, and so do other games' names", () => {
  const keys = q => filterItems(all, q).map(d => d.key);
  assert.ok(keys("pail").includes("pail") && keys("bucket").includes("pail"));
  assert.ok(keys("hatchet").includes("iron_hatchet") && keys("axe").includes("iron_hatchet"));
  assert.ok(keys("whetwheel").includes("whetwheel") && keys("grindstone").includes("whetwheel"));
  assert.ok(keys("kiln").includes("kiln") && keys("furnace").includes("kiln") && keys("smelter").includes("kiln"));
  assert.ok(keys("crafting table").includes("workbench"));
  assert.ok(keys("slime block").includes("jelly_block") && keys("honey block").includes("syrup_block"));
  assert.ok(keys("wings").includes("leaf_glider"));
  assert.ok(keys("fluff").includes("fluff_white") && keys("wool").includes("fluff_white"));
});

test("fluff blocks are wool, the tuft is wool, and wool names read right", () => {
  assert.equal(nameOf("fluff_white"), "White Wool");
  assert.equal(nameOf("tuft"), "Wool");
  assert.equal(woolName("Pink Fluff Slab"), "Pink Wool Slab");
  assert.ok(!all.some(d => /\bFluff\b/.test(d.name) && d.kind !== "creature"), "no block or item is still called Fluff");
});

test("two different things never share one name by accident of renaming", () => {
  const byName = new Map();
  for (const key of Object.keys(STANDARD_NAMES)) {
    const owner = byName.get(STANDARD_NAMES[key]);
    assert.ok(!owner, `${key} and ${owner} are both called ${STANDARD_NAMES[key]}`);
    byName.set(STANDARD_NAMES[key], key);
  }
  for (const name of Object.values(STANDARD_NAMES)) {
    const same = all.filter(d => d.name === name);
    assert.equal(same.length, 1, `${name}: ${same.map(d => d.key).join(", ")}`);
  }
});

test("descriptions and station labels use the standard words", () => {
  assert.equal(stationLabel("kiln"), "furnace");
  for (const d of all) {
    const text = itemDesc(d.id) ?? "";
    assert.ok(!/\b(kilns?|pails?|spades?|hatchets?|fluff|blast kegs?)\b/i.test(text), `${d.key}: ${text}`);
  }
});

test("the name table and the generated names are consistent", () => {
  const names = standardNames(TIERS, Object.keys(ARMOR_TIER_WORDS));
  assert.equal(names.iron_spade, "Iron Shovel");
  assert.equal(names.pail, "Bucket");
});

console.log(`${passed} item name tests passed`);
