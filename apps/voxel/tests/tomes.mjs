// The takeable books (src/game/tomes/): catalog, pages written from the real recipe table, items. What shelves hold: tests/shelves_books295.mjs. Run: node tests/tomes.mjs
import assert from "node:assert/strict";
import "../src/game/summon/register.js"; // the books of the shelves are late items (tomes/catalog.js FIRST_TOMES): they exist only after this
import {TOMES, KINDS, BENCH_BANDS, tomeById, itemKeyOf} from "../src/game/tomes/catalog.js";
import {ENTRIES} from "../src/game/tomes/entries.js";
import {bandOf, recipeLine, recipePages, entryPages, pagesOf, RECIPES_PER_PAGE} from "../src/game/tomes/pages.js";
import {recipes, items, ITEM} from "../src/game/items.js";
import {bookEntries} from "../src/game/tomes/guide.js";

const nameOf = key => items[ITEM[key]].name;

// every book has a kind, a unique id and an item
assert.equal(new Set(TOMES.map(t => t.id)).size, TOMES.length, "duplicate tome id");
for (const t of TOMES) {
  assert.ok(KINDS[t.kind], `${t.id}: unknown kind`);
  const it = items[ITEM[itemKeyOf(t.id)]];
  assert.ok(it, `${t.id}: no item`);
  assert.equal(it.kind, "book"); assert.equal(it.tome, t.id); assert.equal(it.stack, 1);
  assert.ok(t.weight > 0, `${t.id}: weight`);
}

// every entry belongs to a book, and every tip or lore book has entries
const topics = new Set(TOMES.map(t => t.topic).filter(Boolean));
for (const e of ENTRIES) { assert.ok(topics.has(e.topic), `entry "${e.title}" has no book (${e.topic})`); assert.ok(e.title && e.text, "empty entry"); assert.ok(e.text.length < 260, `entry "${e.title}" is long`); }
for (const t of TOMES.filter(t => t.topic)) assert.ok(entryPages(t).length >= 4, `${t.id}: too few entries`);

// recipe books: every real recipe is in exactly one book, and each line names a real result
const recipeBooks = TOMES.filter(t => t.stations);
const seen = new Map();
for (const t of recipeBooks) for (const p of recipePages(t, recipes, nameOf)) { assert.ok(p.lines.length <= RECIPES_PER_PAGE); for (const l of p.lines) seen.set(l, (seen.get(l) ?? 0) + 1); }
const total = [...seen.values()].reduce((s, n) => s + n, 0);
assert.equal(total, recipes.length, `recipes in books ${total} against ${recipes.length} in the table`);
const known = new Set(recipes.map(r => r.station)), covered = new Set(recipeBooks.flatMap(t => t.stations));
for (const s of known) assert.ok(covered.has(s), `station ${s} is in no recipe book`);

// a line is written from the table: torch is a stick and a coal
const torch = recipes.find(r => r.out === "torch" && r.station === "hand");
assert.equal(recipeLine(torch, nameOf), "Torch x4: Stick, Coal");
const hand = recipePages(tomeById("recipes_hand"), recipes, nameOf).flatMap(p => p.lines);
assert.ok(hand.includes("Torch x4: Stick, Coal"));
const resultOf = line => line.split(":")[0].replace(/ x\d+$/, "").toLowerCase();
hand.forEach((line, i) => { if (i) assert.ok(resultOf(hand[i - 1]) <= resultOf(line), `pages are sorted by result: ${hand[i - 1]} before ${line}`); });

// bands: A to D, E to K, L to R, S to Z
assert.deepEqual(["Anvil", "Door", "Eel", "Kiln", "Lamp", "Rope", "Saw", "Zinc", "7 Slab"].map(bandOf), [0, 0, 1, 1, 2, 2, 3, 3, 0]);
assert.equal(BENCH_BANDS.length, 4);
assert.equal(pagesOf(tomeById("tips_basics"), recipes, nameOf)[0].title, "Digging");

assert.equal(bookEntries().length, TOMES.length);

console.log(`ok: ${TOMES.length} books, ${ENTRIES.length} entries, ${recipes.length} recipes in ${recipeBooks.length} recipe books`);
for (const t of recipeBooks) console.log(" ", t.id, recipePages(t, recipes, nameOf).length, "pages");
