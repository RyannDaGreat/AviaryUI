// What bookshelves hold (src/game/shelves/): a shelf is a container whose books are made the first time it is opened or broken, from the world seed, its position
// and the place it stands in (house, school, study, library). Checks: the place from the blocks round a shelf, never empty, deterministic, varied by place and
// position, the tables only name real items, a broken shelf throws out its books, the save round trip keeps an opened or emptied shelf, old saves load,
// story_shelf (a secret door, unbreakable) stays plain. Game.js cannot load in node, so the open and break steps below repeat its three lines
// (crateSlots, spillCrate, place) over the real lootFor; the source text of the hooks is checked too.
// Run (from apps/voxel): node tests/shelves_books295.mjs
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {blocks, ID} from "../src/game/blocks.js";
import {items, ITEM} from "../src/game/items.js";
import "../src/game/summon/register.js";
import {lootFor, TABLES} from "../src/game/loot.js";
import {SHELF_TABLES, SHELF_TABLE, shelfTableAt} from "../src/game/shelves/tables.js";
import {placeOf, shelfPlaceAt, LIBRARY_SHELVES, CROWD_RADIUS} from "../src/game/shelves/place.js";
import {TOMES, itemKeyOf} from "../src/game/tomes/catalog.js";
import {toSaveObject, fromSaveObject} from "../src/game/save.js";
import {bookArt} from "../src/game/ages/bookinfo.js";
import {paintBookAtlas} from "../src/game/ages/bookart.js";

const read = p => readFileSync(new URL(p, import.meta.url), "utf8");
const SEEDS = ["penguin", "kettle", "42"], SAMPLES = 400;
const key = (x, y, z) => `${x},${y},${z}`;
/** A map world: air except the blocks put in. */
const mapWorld = cells => ({getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? 0});
const keysOf = slots => slots.filter(Boolean).map(s => items[s.id].key);

// ---- the block flags: shelves are containers with the shelf table, the secret-door shelf is not
for (const k of ["bookshelf", "tome_shelf"]) { assert.equal(blocks[ID[k]].container, 27); assert.equal(blocks[ID[k]].loot, "shelf"); }
assert.ok(!blocks[ID.story_shelf].container, "story_shelf is a secret door, not a container");
assert.ok(ITEM.blank_book > 0 && items[ITEM.blank_book].key === "blank_book");
for (const t of TOMES) assert.ok(ITEM[itemKeyOf(t.id)] > 0, `${t.id} has no item`);

// ---- the place of a shelf from what stands round it
const lone = new Map([[key(10, 40, 10), ID.bookshelf]]);
assert.equal(shelfPlaceAt(mapWorld(lone), 10, 40, 10, "bookshelf"), "house");
const row = new Map(); for (let i = 0; i < LIBRARY_SHELVES + 2; i++) for (const dy of [0, 1]) row.set(key(10 + i, 40 + dy, 10), ID.bookshelf); // two high, as the Library of Ages stands
assert.equal(shelfPlaceAt(mapWorld(row), 12, 40, 10, "bookshelf"), "library");
const study = new Map([[key(10, 40, 10), ID.tome_shelf]]);
assert.equal(shelfPlaceAt(mapWorld(study), 10, 40, 10, "tome_shelf"), "study");
const cauldron = new Map([[key(10, 40, 10), ID.bookshelf], [key(12, 40, 10), ID.cauldron]]);
assert.equal(shelfPlaceAt(mapWorld(cauldron), 10, 40, 10, "bookshelf"), "study");
const school = new Map([[key(10, 40, 10), ID.bookshelf], [key(14, 40, 10), ID["kids_table@1"]]]);
assert.equal(shelfPlaceAt(mapWorld(school), 10, 40, 10, "bookshelf"), "school");
const far = new Map([[key(10, 40, 10), ID.bookshelf], [key(10 + CROWD_RADIUS + 1, 40, 10), ID.cauldron]]);
assert.equal(shelfPlaceAt(mapWorld(far), 10, 40, 10, "bookshelf"), "house", "a cue outside the radius does not count");
assert.equal(placeOf({kind: "bookshelf", crowd: 1, school: false, study: false}), "house");

// ---- tables: every item exists, every table is registered, every place has one
for (const [name, rolls] of Object.entries(SHELF_TABLES)) {
  assert.ok(TABLES[name], `${name} is not in loot.js TABLES`);
  for (const r of rolls) for (const row of r.rows) assert.ok(ITEM[row[0]] > 0, `${name}: no item ${row[0]}`);
}
assert.deepEqual(Object.values(SHELF_TABLE).sort(), Object.keys(SHELF_TABLES).sort());

// ---- contents by place: never empty, deterministic, varied by position, different per place
const worlds = {house: mapWorld(lone), library: mapWorld(row), study: mapWorld(study), school: mapWorld(school)};
const at = {house: [10, 40, 10, "bookshelf"], library: [12, 40, 10, "bookshelf"], study: [10, 40, 10, "tome_shelf"], school: [10, 40, 10, "bookshelf"]};
const stats = {};
for (const [place, world] of Object.entries(worlds)) {
  const [x, y, z, kind] = at[place], table = shelfTableAt(world, x, y, z, kind);
  assert.equal(table, SHELF_TABLE[place]);
  const titles = new Set(); let stacks = 0, blank = 0, minStacks = Infinity;
  for (const seed of SEEDS) for (let i = 0; i < SAMPLES; i++) {
    const sx = x + i * 7, sz = z + i * 3 + seed.length, a = lootFor(seed, sx, y, sz, table), b = lootFor(seed, sx, y, sz, table);
    assert.deepEqual(a, b, `${place}: a shelf must always hold the same books`);
    const n = a.filter(Boolean).length;
    assert.ok(n >= 1, `${place} shelf empty at ${sx},${sz} (${seed})`);
    minStacks = Math.min(minStacks, n); stacks += n;
    for (const k of keysOf(a)) { titles.add(k); if (k === "blank_book") blank++; }
    assert.ok(a.filter(Boolean).every(s => s.n >= 1), "a stack of zero");
  }
  stats[place] = {mean: stacks / (SEEDS.length * SAMPLES), min: minStacks, titles, blank};
  assert.ok(titles.size >= 4, `${place}: too little variety (${titles.size})`);
}
assert.ok(stats.library.mean > 2 * stats.house.mean, `a library shelf (${stats.library.mean}) holds many more than a house shelf (${stats.house.mean})`);
assert.ok(stats.library.min >= 8, "a library shelf is never thin");
assert.ok(stats.house.blank > 0 && stats.school.blank > 0 && stats.library.blank > 0, "blank books turn up");
const has = (place, k) => stats[place].titles.has(k);
assert.ok(has("house", "tome_home_hearth") && has("house", "almanac"), "a house keeps a cookbook and an almanac");
assert.ok(["tome_school_reader", "tome_school_counting", "tome_school_hills"].every(k => has("school", k)), "a school keeps textbooks");
assert.ok(!has("school", "tome_study_margins") && !has("house", "tome_school_reader"), "textbooks stay in schools");
assert.ok(has("study", "tome_study_margins") && has("study", "tome_study_glass") && has("study", "loose_page"), "a study keeps its own lore and old pages");
assert.equal(TOMES.filter(t => !has("library", itemKeyOf(t.id))).length, 0, "every book turns up in a library");
// different shelves, different books; a different world seed, different books
const sameSeed = lootFor("penguin", 12, 40, 10, "shelf_library"), nextShelf = lootFor("penguin", 13, 40, 10, "shelf_library"), otherSeed = lootFor("kettle", 12, 40, 10, "shelf_library");
assert.notDeepEqual(sameSeed, nextShelf); assert.notDeepEqual(sameSeed, otherSeed);

// ---- open and break (the lines of game.js crateSlots / spillCrate / placement over the real tables)
const seed = "penguin", containers = new Map(), drops = [], world = mapWorld(row);
const crateSlots = (x, y, z) => { const k = key(x, y, z); if (!containers.has(k)) containers.set(k, lootFor(seed, x, y, z, shelfTableAt(world, x, y, z, "bookshelf"))); return containers.get(k); };
const spill = (x, y, z) => { const k = key(x, y, z), slots = containers.get(k) ?? lootFor(seed, x, y, z, shelfTableAt(world, x, y, z, "bookshelf")); for (const s of slots) if (s) drops.push(s); containers.set(k, Array(27).fill(null)); };
assert.equal(containers.size, 0, "nothing is made before a shelf is opened (lazy)");
const opened = crateSlots(12, 40, 10), count = opened.filter(Boolean).length;
assert.ok(count >= 8 && containers.size === 1);
const taken = opened.findIndex(Boolean); opened[taken] = null; // the player takes one stack
assert.equal(crateSlots(12, 40, 10).filter(Boolean).length, count - 1, "a taken book stays taken");
opened[taken] = {id: ITEM.blank_book, n: 3}; // and puts a blank book back
assert.equal(keysOf(crateSlots(12, 40, 10)).filter(k => k === "blank_book").length >= 1, true);
spill(12, 40, 10);
assert.equal(drops.length, count, "breaking a shelf throws out every stack it holds");
assert.ok(containers.get(key(12, 40, 10)).every(s => s === null), "a broken shelf is empty");
assert.equal(crateSlots(12, 40, 10).filter(Boolean).length, 0, "a shelf built again where one was broken starts empty");
const unopened = lootFor(seed, 20, 40, 10, "shelf_library").filter(Boolean).length; spill(20, 40, 10);
assert.equal(drops.length, count + unopened, "a shelf broken before it was opened still throws out its books");

// ---- save round trip (containers are saved as [key, slots] pairs)
const snapshot = {name: "t", seed, era: 11, extras: [], mode: "survival", time: 0, player: {}, inventory: {}, edits: new Map(), containers: [...containers], zips: []};
const loaded = fromSaveObject(JSON.parse(JSON.stringify(toSaveObject(snapshot))));
assert.deepEqual(loaded.containers, JSON.parse(JSON.stringify([...containers])), "opened and emptied shelves survive a save");
assert.deepEqual(new Map(loaded.containers).get(key(12, 40, 10)), containers.get(key(12, 40, 10)));
// an old save (2.3.22) has no shelf in `containers`: it loads, and an unopened shelf makes its books when opened
const old = fromSaveObject(JSON.parse(JSON.stringify(toSaveObject({...snapshot, containers: []}))));
assert.deepEqual(old.containers, []);
assert.ok(lootFor(seed, 31, 40, 10, "shelf_library").filter(Boolean).length >= 8);

// ---- a book thrown out of a broken shelf gets a model: itemmesh.js paints the tome's cover from its emblem (it crashed on `bookArt(it.age)` with no age)
for (const t of TOMES) {
  const it = items[ITEM[itemKeyOf(t.id)]], art = bookArt(it.age ?? it.emblem, {cover: it.icon.c1, trim: it.icon.c2});
  assert.equal(art.cover, it.icon.c1, `${t.id}: the cover colour is the tome's own`);
  assert.ok(paintBookAtlas(art).length > 0, `${t.id}: the drop model paints`);
}
assert.match(read("../src/game/itemmesh.js"), /bookArt\(it\.age \?\? it\.emblem, \{cover: it\.icon\.c1, trim: it\.icon\.c2\}\)/, "itemmesh.js paints tomes by their emblem");

// ---- the hooks in the game files
assert.match(read("../src/game/game.js"), /def\?\.loot === "shelf"\) return shelfTableAt/, "game.js lootTable asks the shelf tables");
assert.match(read("../src/game/interact.js"), /if \(blocks\[id\]\.container\) g\.containers\.set\(`\$\{x\},\$\{y\},\$\{z\}`, Array\(27\)\.fill\(null\)\)/, "a shelf the player places starts empty");

console.log("shelves ok:", Object.entries(stats).map(([p, s]) => `${p} ${s.mean.toFixed(1)} stacks (min ${s.min}, ${s.titles.size} titles)`).join(", "));
