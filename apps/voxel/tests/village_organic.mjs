// Organic villages (era 2): the pure helpers (the docstring examples, run as asserts) and properties of the planned villages over seeds.
// Usage: node apps/voxel/tests/village_organic.mjs            (exit code 1 on the first failure)
import assert from "node:assert/strict";
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {ERA_OLD, ERA_ORGANIC, eraOf} from "../src/game/world/era.js";
import {toSaveObject, fromSaveObject} from "../src/game/save.js";
import {spreadAngles, blob, thicken, assignHeights, stairFacings, rimCells, meanRun} from "../src/game/structures/villages/growth.js";
import {swapFamily} from "../src/game/structures/villages/age.js";
import {entropy, cv, layoutScore} from "../src/game/structures/villages/layoutscore.js";
import {localRect, rectsOverlap, growRect} from "../src/game/structures/kit.js";
import {joinParty} from "../src/game/structures/villages/rows.js";
import {partyLot} from "../src/game/structures/villages/lots.js";

/** Seeds and half width (grid cells) of the block scanned for ring villages; the fewest villages the scan must find. */
const SEEDS = ["penguin", "coh-a", "coh-b", "golden-4", "organic-5"], SCAN = 6, MIN_FOUND = 10;
/** The least share of houses that must share a wall over the scan (the planner reaches about 0.3; a drop to a few percent means rows stopped working). */
const MIN_ATTACHED_SHARE = 0.15;
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

// docstring examples
eq(spreadAngles(4, () => 0.5, 0), [Math.PI, 1.5 * Math.PI, 2 * Math.PI, 2.5 * Math.PI]);
eq(blob(0, 0, 3, () => 0, 0).cells.length, 29);
eq(blob(0, 0, 3, () => 0.5, 0.3).radiusAt(0), 3);
eq(thicken([[0, 0], [1, 0], [1, 1]], 2, () => 5), [[0, 0, 5], [1, 0, 5], [1, 1, 5], [0, 1, 5], [2, 0, 5]]);
eq(thicken([[0, 0], [1, 0]], 1, () => 5), [[0, 0, 5], [1, 0, 5]]);
eq(assignHeights([[0, 0, 9, 10], [1, 0, 14], [2, 0, 14], [3, 0, 14]]), [10, 11, 12, 13]);
eq(assignHeights([[0, 0, 9, 10], [1, 0, 8]]), [10, 9]);
assert.throws(() => assignHeights([[0, 0, 9, 10], [5, 5, 8]]), "disconnected cells must throw"); checks++;
eq(stairFacings([[0, 0], [1, 0], [2, 0]], [5, 5, 6]), [-1, -1, 1]);
eq(stairFacings([[0, 0], [1, 0]], [7, 6]), [3, -1]);
eq(rimCells(0, 0, () => 5, 1).length, 32);
eq(rimCells(0, 0, () => 5, 1)[0], [4, 0]);
eq(meanRun([[0, 0], [1, 0], [2, 0], [3, 0]]), 4);
eq(meanRun([[0, 0], [1, 0], [1, 1], [2, 1]]), 2);
eq(swapFamily("slate_tile_stair_n", "slate_tile", "thatch"), "thatch_stair_n");
eq(swapFamily("slate_tile", "slate_tile", "thatch"), "thatch");
eq(swapFamily("stone_brick", "slate_tile", "thatch"), null);
eq(entropy(["a", "a", "b", "b"]), 1);
eq(entropy(["a", "a", "a"]), 0);
ok(Math.abs(cv([2, 4, 4, 4, 5, 5, 7, 9]) - 0.4) < 1e-9);
eq(cv([5, 5, 5]), 0);
eq(layoutScore([{ox: 0, oz: 0, rot: 0, hw: 1, d: 3, height: 4, wall: "a", roof: "x"}, {ox: 10, oz: 0, rot: 2, hw: 2, d: 5, height: 8, wall: "b", roof: "y"}], [[0, 5], [1, 5]], [5, 5]).orientation, 1);

// rows of attached houses
eq(joinParty({hw: 2, seed: 0, roof: {kind: "hip"}, leanTo: true, margins: {l: 0, r: 3, f: 0, b: 0}}, {l: false, r: true}).roof.kind, "gable");
eq(joinParty({hw: 2, seed: 0, roof: {kind: "flat"}, margins: {l: 1, r: 0, f: 0, b: 0}}, {l: true, r: false}).margins.l, 0);
eq(partyLot({ox: 10, oz: 10, rot: 0, hw: 1, d: 4, margins: {l: 0, r: 0, f: 0, b: 0}}, {l: true, r: true}, 1), [10, 9, 11, 14]);

// eras and saves
eq(eraOf({}), ERA_OLD);
eq(eraOf({era: ERA_ORGANIC}), ERA_ORGANIC);
eq(createTerrain("penguin").era, ERA_OLD);
eq(createTerrain("penguin", ERA_ORGANIC).era, ERA_ORGANIC);
const snap = {name: "t", seed: "s", extras: [], mode: "survival", time: 0, player: {}, inventory: [], edits: new Map(), containers: [], zips: []};
eq(fromSaveObject(toSaveObject({...snap, era: ERA_ORGANIC})).era, ERA_ORGANIC);
const oldSave = toSaveObject(snap); delete oldSave.era;
eq(fromSaveObject(oldSave).era, ERA_OLD, "a save without an era is an old world");

// villages over seeds
const rectOf = h => localRect(h.ox, h.oz, h.rot, -h.hw, 0, h.hw, h.d - 1);
let found = 0, attached = 0, courts = 0, houseCount = 0;
for (const seed of SEEDS) {
  const gen = createTerrain(seed, ERA_ORGANIC), old = createTerrain(seed, ERA_OLD);
  for (let ix = -SCAN; ix <= SCAN; ix++) for (let iz = -SCAN; iz <= SCAN; iz++) {
    const plan = planAt(gen, "village", ix, iz);
    if (!plan || plan.style !== "ring") continue;
    found++;
    const tag = `${seed} ${ix},${iz}`;
    eq(JSON.stringify(planAt(createTerrain(seed, ERA_ORGANIC), "village", ix, iz).layout), JSON.stringify(plan.layout), `${tag}: same seed, same layout`);
    const [x0, z0, x1, z1] = plan.rect;
    for (const h of plan.layout) {
      const r = rectOf(h);
      ok(r[0] >= x0 && r[1] >= z0 && r[2] <= x1 && r[3] <= z1, `${tag}: house inside the plan rectangle`);
    }
    const bodies = plan.layout.map(rectOf);
    bodies.forEach((a, i) => bodies.forEach((b, j) => { // bodies may only share the one wall column of a row of attached houses
      if (i >= j || !rectsOverlap(a, b)) return;
      const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]) + 1, d = Math.min(a[3], b[3]) - Math.max(a[1], b[1]) + 1;
      ok(plan.layout[i].attached && plan.layout[j].attached && Math.min(w, d) === 1, `${tag}: houses ${i} and ${j} overlap`);
    }));
    plan.layout.forEach((h, i) => { houseCount++; if (h.attached) { attached++; ok(bodies.some((o, j) => j !== i && rectsOverlap(growRect(bodies[i], 1), o)), `${tag}: attached house ${i} touches a neighbour`); } });
    plan.layout.forEach((h, i) => { if (h.character !== "court") return; courts++; const a = plan.layout.find(o => o.character === "arch" && o.rot === h.rot); ok(!!a, `${tag}: the court house faces an arch`); });
    ok(plan.houses === plan.layout.length && plan.houses >= 1, `${tag}: house count`);
    const church = plan.landmarkSites.find(s => s.kind === "church");
    if (church) ok(Math.hypot(church.ox - plan.square[0], church.oz - plan.square[1]) < 22, `${tag}: church near the square`);
    for (const s of plan.landmarkSites) ok(s.hw >= 2 && s.d >= 5, `${tag}: ${s.kind} keeps a working size`);
    const oldPlan = planAt(old, "village", ix, iz);
    if (oldPlan && oldPlan.style === "ring") ok(!oldPlan.landmarks?.includes("church"), `${tag}: the old planner has no church`);
  }
}
ok(found >= MIN_FOUND, `only ${found} ring villages found`);
ok(attached / houseCount > MIN_ATTACHED_SHARE, `attached share ${attached / houseCount}`);
ok(courts >= 1, "no arch court found");
console.log(`ok: ${checks} checks, ${found} organic villages, ${attached}/${houseCount} houses attached, ${courts} courts`);
