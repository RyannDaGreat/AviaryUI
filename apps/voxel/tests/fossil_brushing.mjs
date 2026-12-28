// Checks of the Buried Fossil and the Dig Brush (deep/biomes/brushing.js, interact.js breakTime, game.js dropBlock; Fossil Gallery):
//  - every find in a table is an item or block that exists, and the block rows of the tables are what the blocks carry;
//  - pickDrop: the weights hold (bone is the most common find of a dig, shells of a shell), counts stay in range;
//  - only the Dig Brush lifts a buried fossil whole (a pick or a bare hand breaks it and gets nothing), and the brush is quick on it;
//  - the field crate's loot table names real items.
// Run: node tests/fossil_brushing.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items, recipes} from "../src/game/items.js";
import {TABLES} from "../src/game/loot.js";
import {Interact} from "../src/game/interact.js";
import {DIG_TABLES, pickDrop} from "../src/game/deep/biomes/brushing.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const known = key => ITEM[key] !== undefined;
check("every find of every table is an item that exists", Object.values(DIG_TABLES).every(t => t.every(([key]) => known(key))), Object.values(DIG_TABLES).flatMap(t => t.map(r => r[0]).filter(k => !known(k))).join());
check("the buried blocks carry their own table and need the brush", ["fo_buried", "fo_buried_shell"].every(k => blocks[ID[k]].dropTable === DIG_TABLES[k] && blocks[ID[k]].toolOnly && blocks[ID[k]].tool === "brush"));

/** A seeded random generator (0..1). */
const lcg = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const SAMPLES = 20000, rnd = lcg(11), tally = {fo_buried: {}, fo_buried_shell: {}};
for (const k of Object.keys(tally)) for (let i = 0; i < SAMPLES; i++) { const d = pickDrop(DIG_TABLES[k], rnd(), rnd()); tally[k][d.key] = (tally[k][d.key] ?? 0) + d.n; }
const top = t => Object.entries(t).sort((a, b) => b[1] - a[1])[0][0];
check("a bone dig gives mostly bone, a shell dig mostly shells", top(tally.fo_buried) === "fossil_bone" && top(tally.fo_buried_shell) === "ammonite_shell", `${top(tally.fo_buried)}, ${top(tally.fo_buried_shell)}`);
check("every find in a table can come up", Object.entries(DIG_TABLES).every(([k, t]) => t.every(([key]) => tally[k][key] > 0)));
check("counts stay between least and most", Object.values(DIG_TABLES).every(t => t.every(([, lo, hi]) => { for (const c of [0, 0.5, 0.999999]) { const n = pickDrop([[ "x", lo, hi, 1 ]], 0.5, c).n; if (n < lo || n > hi) return false; } return true; })));

const interact = {breakTime: Interact.prototype.breakTime}, fossil = blocks[ID.fo_buried];
const tool = key => items[ITEM[key]], brush = tool("dig_brush"), pick = tool("iron_pickaxe");
const withBrush = interact.breakTime(fossil, brush), withPick = interact.breakTime(fossil, pick), bare = interact.breakTime(fossil, null);
check("the Dig Brush lifts it whole; a pick and a bare hand do not", withBrush.harvest && !withPick.harvest && !bare.harvest);
check("the brush is quick on it (under a second and a half)", withBrush.time < 1.5, `${withBrush.time.toFixed(2)} s`);
check("the field crate's loot names items that exist", TABLES.dig_site.every(g => g.rows.every(([key]) => known(key))) && TABLES.dig_site[0].rows.some(r => r[0] === "dig_brush"), TABLES.dig_site.flatMap(g => g.rows.map(r => r[0]).filter(k => !known(k))).join());
const made = recipes.find(r => r.out === "dig_brush");
check("the Dig Brush is made by hand from a stick and fibre; the crate holds 27 stacks of dig_site loot", made?.station === "hand" && made.in.some(([k]) => k === "stick") && made.in.some(([k]) => k === "fiber") && items[ITEM.dig_brush].tool === "brush" && blocks[ID.fo_crate].container === 27 && blocks[ID.fo_crate].loot === "dig_site");

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all brushing checks passed");
