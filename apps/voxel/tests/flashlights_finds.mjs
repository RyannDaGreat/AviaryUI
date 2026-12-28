// Where the lights are found and sold and listed (flashlights/loot.js, trades.js, guide.js): chests by table and by wild place, new worlds only, the cave folk's shelves, the guide page.
// Run (from apps/voxel): node tests/flashlights_finds.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import "../src/game/summon/register.js";
import {ITEM} from "../src/game/items.js";
import {LIGHTS, LIGHT_KEYS} from "../src/game/flashlights/table.js";
import {FINDS_BY_TABLE, FINDS_BY_PLACE, lightFindOf, addLightFind} from "../src/game/flashlights/loot.js";
import {LIGHT_SALES, lightSales} from "../src/game/flashlights/trades.js";
import {lightEntries} from "../src/game/flashlights/guide.js";
import {TABLES} from "../src/game/loot.js";
import {TABLE_OF_TYPE} from "../src/game/wild/loot.js";
import {ROLES} from "../src/game/deep/folk/roles.js";
import {ERA_LIGHTS, CURRENT_ERA, ERA_SEATS} from "../src/game/world/era.js";

let count = 0;
const test = (name, fn) => { fn(); count++; console.log("ok  ", name); };

// ---- where to get them
test("finds: every table and place row names a real table or wild place, a real light, and chances that make sense", () => {
  for (const [table, rows] of Object.entries(FINDS_BY_TABLE)) { assert.ok(TABLES[table], `table ${table} exists`); assert.ok(rows.reduce((n, r) => n + r[1], 0) <= 1, table); for (const [k] of rows) assert.ok(LIGHTS[k], k); }
  for (const [place, rows] of Object.entries(FINDS_BY_PLACE)) { assert.ok(place in TABLE_OF_TYPE, `wild place ${place} has a chest`); assert.ok(rows.reduce((n, r) => n + r[1], 0) <= 1, place); for (const [k] of rows) assert.ok(LIGHTS[k], k); }
  for (const k of LIGHT_KEYS) assert.ok([...Object.values(FINDS_BY_TABLE), ...Object.values(FINDS_BY_PLACE)].some(rows => rows.some(r => r[0] === k)) || k === "miner_flashlight", `${k} is found somewhere`);
});
test("finds: rolled from the seed and the position, the same every time, at about the stated chance, never from a plain crate", () => {
  assert.equal(lightFindOf("penguin", "maze_cache", null, 3, 40, 9), lightFindOf("penguin", "maze_cache", null, 3, 40, 9));
  assert.equal(lightFindOf("penguin", "crate", null, 3, 40, 9), null);
  let hits = 0; const N = 4000; for (let i = 0; i < N; i++) if (lightFindOf("penguin", "maze_cache", null, i * 7, 40, i * 3) === "mushroom_lamp") hits++;
  assert.ok(Math.abs(hits / N - 0.2) < 0.03, String(hits / N));
  let mines = 0; for (let i = 0; i < N; i++) if (lightFindOf("penguin", "wild_ruin", "abandoned_mine", i * 5, 40, i * 11) === "miner_flashlight") mines++;
  assert.ok(Math.abs(mines / N - 0.45) < 0.04, String(mines / N));
});
test("finds: added only in worlds of ERA_LIGHTS or later, into a free slot, with a found tank at 60 percent; a full chest loses the find and never an item", () => {
  const empty = () => Array(27).fill(null), at = era => ({seed: "penguin", terrain: {era}, table: "maze_cache", place: null});
  let x = 0; while (lightFindOf("penguin", "maze_cache", null, x, 40, 0) !== "mushroom_lamp") x++;
  const old = addLightFind(empty(), {...at(ERA_LIGHTS - 1), x, y: 40, z: 0}); assert.ok(old.every(s => !s), "an older world holds nothing extra");
  const fresh = addLightFind(empty(), {...at(ERA_LIGHTS), x, y: 40, z: 0}), lamp = fresh.find(Boolean);
  assert.equal(fresh.filter(Boolean).length, 1); assert.equal(lamp.id, ITEM.mushroom_lamp); assert.equal(lamp.dur, Math.ceil(LIGHTS.mushroom_lamp.tank * 0.6));
  const full = Array(27).fill({id: 1, n: 1}); addLightFind(full, {...at(ERA_LIGHTS), x, y: 40, z: 0}); assert.ok(full.every(s => s.id === 1));
  const none = addLightFind(empty(), {seed: "penguin", terrain: {}, table: "maze_cache", place: null, x, y: 40, z: 0}); assert.ok(none.every(s => !s), "a terrain with no era is old");
});
test("era: the lights' era comes after the earlier ones and is at or before the current one", () => { assert.ok(ERA_LIGHTS > ERA_SEATS); assert.ok(CURRENT_ERA >= ERA_LIGHTS); });
test("trades: the cave folk named exist, sell a light in new worlds only, and the roles table is unchanged", () => {
  for (const [role, rows] of Object.entries(LIGHT_SALES)) { assert.ok(ROLES[role], role); for (const [k, n] of rows) { assert.ok(LIGHTS[k] && n >= 1); assert.ok(!ROLES[role].sells.some(r => r[0] === k), "not in the old table"); } }
  assert.deepEqual(lightSales("lantern_keeper", {era: ERA_LIGHTS}), [["mushroom_lamp", 1]]); assert.deepEqual(lightSales("lantern_keeper", {era: ERA_LIGHTS - 1}), []); assert.deepEqual(lightSales("librarian", {era: ERA_LIGHTS}), []);
  assert.ok(LIGHT_KEYS.filter(k => k !== "sun_lens").every(k => Object.values(LIGHT_SALES).some(rows => rows.some(r => r[0] === k))), "every light but the Sun Lens is sold by someone");
});
test("guide: one entry per light, with the good, the bad, where to get it, and the technique", () => {
  const entries = lightEntries(); assert.deepEqual(entries.map(e => e.key), LIGHT_KEYS);
  for (const e of entries) { assert.ok(e.name && e.blurb && ITEM[e.icon] > 0); assert.ok(e.facts.length >= 3 && e.facts[0].startsWith("Good:") && e.facts[1].startsWith("Bad:") && e.facts[2].startsWith("Where:"), e.key); }
});

console.log(`${count} checks passed`);
