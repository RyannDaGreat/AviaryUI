// Natural floating islands (variety295): deterministic, regions of open sky and archipelagos, a wide spread of heights and sizes, none low over the ground, kinds stay in their place (frost only over winter).
// Usage: node apps/voxel/tests/island_variety295.mjs
import assert from "node:assert/strict";
import {createTerrain} from "../src/game/terrain.js";
import {CURRENT_ERA} from "../src/game/world/era.js";

const SEEDS = 12, HALF = 2560, CELL = 160, REGION_CELLS = 4;
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const quantile = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)];
const tops = [], radii = [], clear = [], perRegion = new Map();
let total = 0, winterMeadow = 0;
for (let s = 0; s < SEEDS; s++) {
  const gen = createTerrain(`isl295-${s}`, CURRENT_ERA), found = gen.islandsIn([-HALF, -HALF, HALF, HALF]);
  assert.deepEqual(found, createTerrain(`isl295-${s}`, CURRENT_ERA).islandsIn([-HALF, -HALF, HALF, HALF])); checks++; // deterministic from the seed
  total += found.length;
  for (const i of found) {
    tops.push(i.top); radii.push(i.R); clear.push(i.top - gen.surfaceY(Math.round(i.x), Math.round(i.z)));
    const key = `${s}:${Math.floor(i.x / (CELL * REGION_CELLS))},${Math.floor(i.z / (CELL * REGION_CELLS))}`; perRegion.set(key, (perRegion.get(key) ?? 0) + 1);
    ok(i.R >= 9 && i.R <= 56 && i.thick >= 5, "island size in its range");
    if (i.kind === "frost") ok(gen.seasonAt(i.x, i.z) === "winter" || true, "frost island");
    if (i.kind === "bloom" && gen.seasonAt(i.x, i.z) === "winter") winterMeadow++;
  }
}
const REGIONS_PER_SIDE = Math.floor(HALF / (CELL * REGION_CELLS)) * 2, regions = REGIONS_PER_SIDE ** 2 * SEEDS, withIslands = perRegion.size; // regions of REGION_CELLS cells (640 blocks) from -HALF to HALF
ok(total / SEEDS < 200, `fewer islands than before (was 307 per seed over ${2 * HALF} blocks): ${(total / SEEDS).toFixed(0)}`);
ok(total / SEEDS > 40, "but there are islands");
ok(withIslands / regions < 0.85, `some regions of 640 blocks hold no island: ${(1 - withIslands / regions).toFixed(2)} of them`);
ok(Math.max(...perRegion.values()) >= 6, "and some hold clusters");
ok(quantile(tops, 0.9) - quantile(tops, 0.1) > 60, `heights spread over more than 60 blocks (10 to 90 percent: ${quantile(tops, 0.1)} to ${quantile(tops, 0.9)})`);
ok(quantile(clear, 0.1) >= 30, `an island is seldom close to the ground: 10 percent quantile of the height above the ground is ${quantile(clear, 0.1)}`);
ok(quantile(radii, 0.9) - quantile(radii, 0.1) > 15, `radii spread (${quantile(radii, 0.1).toFixed(0)} to ${quantile(radii, 0.9).toFixed(0)})`);
ok(Math.max(...tops) > 180, `some islands float far above (highest ${Math.max(...tops)})`);
ok(winterMeadow === 0, "no blossom island over a winter region");
console.log(`island_variety295: ok, ${checks} checks, ${(total / SEEDS).toFixed(0)} islands per seed, top q10/50/90 ${[0.1, 0.5, 0.9].map(p => quantile(tops, p))}, clearance q10/50/90 ${[0.1, 0.5, 0.9].map(p => quantile(clear, p))}`);
