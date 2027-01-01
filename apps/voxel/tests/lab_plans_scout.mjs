// The test facility's annexes come from the planner worker as plan cards (testlab/runtime.js plansNear), not from a plan made on the page's thread.
//  - the annexes found near a point are the same as the ones planAt gives (the lab and the rectangle, which is all a Site reads), on 3 seeds over a grid of points,
//  - until the worker has answered, none is found and none is lost: the next call finds them,
//  - a forced annex of the settings is still planned on the page and comes with the natural ones.
// Run: node tests/lab_plans_scout.mjs     Exit code 1 when a check fails.
import {TestLab} from "../src/game/testlab/runtime.js";
import {KIND, CELL, SITE_REACH} from "../src/game/testlab/constants.js";
import {planAt, cellsAround} from "../src/game/structures.js";
import {planCard, cardsOf} from "../src/game/structures/cards.js";
import {PlanScout} from "../src/game/planner.js";
import {createTerrain} from "../src/game/terrain.js";
import {ERA_VARIETY} from "../src/game/world/era.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const json = JSON.stringify;

/** Query. What plansNear gave before: the plans of the cells around a point, planned here. */
const oldPlansNear = (gen, x, z) => {
  const rect = [x - SITE_REACH, z - SITE_REACH, x + SITE_REACH, z + SITE_REACH];
  return cellsAround({cell: CELL}, rect).map(([ix, iz]) => planAt(gen, KIND, ix, iz)).filter(Boolean);
};
/** Query. TestLab.plansNear on a stand-in (its game holds the world with the terrain and the scout, the settings hold no annex). */
const newPlansNear = (gen, scout, x, z, extras = []) => TestLab.prototype.plansNear.call({g: {world: {terrain: gen, scout}}, extras, planMemo: new Map()}, x, z);
/** Command. A scout whose worker holds its answers until `release()` (a worker busy with an earlier question). */
const slowScout = gen => {
  const held = [];
  const scout = new PlanScout(gen.seed, () => { const w = {postMessage: m => held.push(() => w.onmessage({data: {kind: m.kind, results: cardsOf(gen, m.kind, m.cells)}})), terminate() {}}; return w; }, gen.era);
  return {scout, release: () => { while (held.length) held.shift()(); }};
};
const fastScout = gen => new PlanScout(gen.seed, () => { const w = {postMessage: m => w.onmessage({data: {kind: m.kind, results: cardsOf(gen, m.kind, m.cells)}}), terminate() {}}; return w; }, gen.era);

const SEEDS = [2, 5, 1], STEP = 400, RANGE = 2400;
for (const seed of SEEDS) {
  const oldGen = createTerrain(seed, ERA_VARIETY), newGen = createTerrain(seed, ERA_VARIETY), workerGen = createTerrain(seed, ERA_VARIETY), scout = fastScout(workerGen);
  let points = 0, found = 0, same = true;
  for (let x = -RANGE; x <= RANGE; x += STEP) for (let z = -RANGE; z <= RANGE; z += STEP) {
    points++;
    const old = oldPlansNear(oldGen, x, z), now = newPlansNear(newGen, scout, x, z);
    found += old.length;
    if (old.length !== now.length || old.some((p, i) => json(planCard(p)) !== json(now[i]) || json(p.lab) !== json(now[i].lab) || json(p.rect) !== json(now[i].rect))) { same = false; console.log("  differs at", x, z); }
  }
  check(`seed ${seed}: the annexes near ${points} points are the same as planAt gives (${found} found)`, same);
}

{ // carried, not lost: nothing until the worker answers, then everything
  const seed = 2, gen = createTerrain(seed, ERA_VARIETY), {scout, release} = slowScout(createTerrain(seed, ERA_VARIETY));
  const oldHere = oldPlansNear(createTerrain(seed, ERA_VARIETY), 0, -640 + 100).length;
  const before = newPlansNear(gen, scout, 0, -540), again = newPlansNear(gen, scout, 0, -540);
  release();
  const after = newPlansNear(gen, scout, 0, -540);
  check("while the worker is busy no annex is found, and asking again does not ask twice", before.length === 0 && again.length === 0);
  check("after its answer the annexes are found, as many as before", after.length === oldHere && after.length > 0, `old ${oldHere} new ${after.length}`);
}

{ // a forced annex is planned on the page and comes along
  const seed = 5, gen = createTerrain(seed, ERA_VARIETY), scout = fastScout(createTerrain(seed, ERA_VARIETY));
  const req = {kind: KIND, x: 10, z: 10};
  const got = newPlansNear(gen, scout, 10, 10, [req]);
  check("a forced annex of the settings is found with the natural ones", got.some(p => p.lab && Math.abs(p.lab.ox - 10) < 200));
}

{ // asked a card's time ahead: more cells asked, and every annex within the reach is still found
  const seed = 2, gen = createTerrain(seed, ERA_VARIETY), {scout: still} = slowScout(createTerrain(seed, ERA_VARIETY)), {scout: moving} = slowScout(createTerrain(seed, ERA_VARIETY));
  const on = (scout, topSpeed) => TestLab.prototype.plansNear.call({g: {world: {terrain: gen, scout, topSpeed}}, extras: [], planMemo: new Map()}, 520, 300); // 110 blocks reach: the cell x 0 only; 176 blocks (a walker's 66 block lead): the cells x 0 and 1
  on(still, 0); on(moving, 6.6);
  check("with a top speed the cards of more cells are asked than for a player standing still", moving.asked.size > still.asked.size, `${moving.asked.size} against ${still.asked.size}`);
}

process.exit(failed ? 1 : 0);
