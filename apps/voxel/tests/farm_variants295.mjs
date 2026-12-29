// Countryside variants (variety295): the recipes are pure and deterministic, vary a lot, stay inside the old footprints; drawn plots keep their plateau.
// Usage: node apps/voxel/tests/farm_variants295.mjs
import assert from "node:assert/strict";
import {campRecipe, orchardRecipe, barnyardRecipe, windmillRecipe, TENT_WOOLS, CAMP_TRADERS} from "../src/game/structures/farmvariants.js";
import {treeOffsets, recipeOf, PLATEAU} from "../src/game/structures/farms.js";
import {tentWool} from "../src/game/structures/camps.js";
import {PALETTES, lookFor} from "../src/game/doors/palettes.js";
import {ID} from "../src/game/blocks.js";

const SEEDS = 2000;
const distinct = fn => new Set(Array.from({length: SEEDS}, (_, i) => JSON.stringify(fn(i * 7919 + 13)))).size;
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// determinism
for (const f of [campRecipe, orchardRecipe, barnyardRecipe, windmillRecipe]) { assert.deepEqual(f(77), f(77)); checks++; }
// variety (before this work: camp 10 looks, the others 1)
ok(distinct(campRecipe) > 1000, "camp recipes vary");
ok(distinct(orchardRecipe) > 100, "orchard recipes vary");
ok(distinct(barnyardRecipe) > 50, "barnyard recipes vary");
ok(distinct(windmillRecipe) > 30, "windmill recipes vary");
for (let i = 0; i < SEEDS; i++) {
  const seed = i * 7919 + 13, c = campRecipe(seed), o = orchardRecipe(seed), b = barnyardRecipe(seed), w = windmillRecipe(seed);
  ok(c.tents.length >= 1 && c.tents.length <= 2 && c.tents.every(t => t.a !== t.c && TENT_WOOLS.includes(t.a) && TENT_WOOLS.includes(t.c) && t.len >= 3 && t.len <= 5), "camp tents");
  ok(c.extras.length >= 2 && new Set(c.extras).size === c.extras.length, "camp extras are different");
  ok(CAMP_TRADERS.includes(c.trader), "camp trader");
  // an orchard's trees and their crowns stay inside the plateau: outermost tree offset + jitter + crown reach 7 within the plan rectangle (plateau 12 + blend 4)
  const far = Math.max(...treeOffsets(o.n, o.spacing).map(Math.abs));
  ok(far + 1 + 7 <= PLATEAU.orchard + 4 && far < o.half, `orchard trees inside the fence (${far} of ${o.half})`);
  ok(b.barnSide === 1 || b.barnSide === -1, "barn side");
  // barn: 6 * side +- hw must stay within the cleared 12 and its far end within v 14
  ok(6 + b.barnHw <= 12 && 5 + b.barnD - 1 <= 14, "barn inside the yard");
  ok(w.R + 1 <= PLATEAU.windmill && w.sail <= w.H - 4 && w.step < w.H && w.sail >= 4, "windmill fits");
}
// the tent wool patterns
assert.equal(tentWool({a: "red", c: "white", pattern: "stripes"}, 0, 0), "fluff_red"); assert.equal(tentWool({a: "red", c: "white", pattern: "stripes"}, 0, 1), "fluff_white"); checks += 2;
assert.equal(tentWool({a: "red", c: "white", pattern: "solid"}, 2, 0), "fluff_white"); checks++;
// strip fields have no recipe (they vary by themselves), the rest have one
assert.equal(recipeOf("fields", 5), null); assert.ok(recipeOf("camp", 5).tents.length >= 1); checks += 2;
// every palette's wall and roof keys of the windmill are blocks
for (const name of Object.keys(PALETTES)) for (let s = 0; s < 20; s++) { const l = lookFor(name, s); ok(l.walls.every(w => ID[w] !== undefined), `${name} wall ids`); ok(ID[l.gable] !== undefined, `${name} gable id ${l.gable}`); }
console.log(`farm_variants295: ok, ${checks} checks`);
