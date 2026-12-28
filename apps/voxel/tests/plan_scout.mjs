// The planner worker's plan cards and the PlanScout that reads them (planner.js, structures/cards.js), without a browser:
//  - a card is the plan without its functions, and equals it when both are written out as JSON; it survives a structured clone,
//  - a plan with a class instance in it has no card (an error, not a quiet loss),
//  - the scout answers null until the worker has answered, asks for each cell once, and then gives the cards planAt gives plans (theme parks, wild places),
//  - it filters by overlap the way plansOverlapping does, and stops its worker.
// Usage: node apps/voxel/tests/plan_scout.mjs   (exit code 1 when a check fails)
import {planAt, plansOverlapping, cellsAround} from "../src/game/structures.js";
import {NATURAL} from "../src/game/structures/kinds.js";
import {planCard, cardsOf} from "../src/game/structures/cards.js";
import {PlanScout} from "../src/game/planner.js";
import {createTerrain} from "../src/game/terrain.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const throws = (fn, text) => { try { fn(); } catch (e) { return e.message.includes(text); } return false; };
const json = JSON.stringify;

check("planCard cuts the draw functions", json(planCard({rect: [0, 0, 9, 9], draw: () => 1, park: {origin: [3, 4, 5]}})) === json({rect: [0, 0, 9, 9], park: {origin: [3, 4, 5]}}));
check("planCard cuts them inside a list of parts", json(planCard({parts: [{rect: [1, 2, 3, 4], draw() {}}]})) === json({parts: [{rect: [1, 2, 3, 4]}]}));
check("a class instance has no card", throws(() => planCard({coaster: {track: new Map()}}), "plan.coaster.track is a Map"));
check("a function that is not a draw has no card (nothing is lost quietly)", throws(() => planCard({entities: [{act: () => 1}]}), "plan.entities[0].act is a function"));
check("a function inside a list has no card", throws(() => planCard({list: [() => 1]}), "plan.list[0] is a function"));

const SEED = "penguin", REGION = [-700, -700, 700, 700];
const gen = createTerrain(SEED);
const plansOf = kindName => cellsAround(NATURAL.find(k => k.name === kindName), REGION).map(([ix, iz]) => [ix, iz, planAt(gen, kindName, ix, iz)]).filter(([, , p]) => p);
for (const kindName of ["themepark", "wild", "vignette", "secret", "story", "pier"]) {
  const plans = plansOf(kindName), cards = cardsOf(gen, kindName, plans.map(([ix, iz]) => [ix, iz]));
  check(`${kindName}: a card is its plan written out as JSON`, plans.length > 0 && plans.every(([, , p], i) => json(p) === json(cards[i][2])), `${plans.length} plans`);
  check(`${kindName}: cards survive a structured clone`, json(structuredClone(cards)) === json(cards));
}
check("scout.cells gives a card (or null) for each cell, in order, once the worker answered", (() => {
  const w = standIn(), sc = new PlanScout(SEED, () => w), list = [[1000, 1000], ...plansOf("themepark").slice(0, 2).map(([ix, iz]) => [ix, iz])];
  const before = sc.cells("themepark", list); w.flush(); const after = sc.cells("themepark", list);
  // the number of theme parks in the region is whatever the generator makes (military sites now keep them off, fixcars295): the cards must be one per cell, a null for the empty cell and a park for the rest
  return list.length > 1 && before === null && after[0] === null && after.length === list.length && after.slice(1).every(card => card.kind === "themepark");
})());
check("a cell without a plan is a null card", cardsOf(gen, "themepark", [[1000, 1000]])[0][2] === null);

/** A stand-in for the planner worker: it answers (with the same code the real one runs) when flush() is called. */
function standIn() {
  const w = {posts: [], queue: [], terminated: false, onmessage: null,
    postMessage(m) { w.posts.push(m); w.queue.push(m); },
    terminate() { w.terminated = true; },
    flush() { for (const m of w.queue.splice(0)) w.onmessage({data: {kind: m.kind, results: cardsOf(gen, m.kind, m.cells)}}); }};
  return w;
}
const worker = standIn(), scout = new PlanScout(SEED, () => worker);
const park = plansOf("themepark")[0][2], near = [park.centre[0] - 20, park.centre[1] - 20, park.centre[0] + 20, park.centre[1] + 20];
check("the worker starts with the first question, not before", worker.posts.length === 0 && scout.worker === null);
check("nothing is known before the worker answers", scout.plans("themepark", near) === null);
const asked = worker.posts.length;
check("asking again does not ask again", scout.plans("themepark", near) === null && worker.posts.length === asked && asked === 1);
worker.flush();
const found = scout.plans("themepark", near);
check("after the answer the cards are the plans", found?.some(c => json(c.centre) === json(park.centre) && json(c.park.origin) === json(park.park.origin)), `${found?.length} card(s)`);
check("a known question sends nothing", worker.posts.length === asked);
const wildPlan = plansOf("wild")[0][2], onWild = [wildPlan.rect[0] + 1, wildPlan.rect[1] + 1, wildPlan.rect[0] + 3, wildPlan.rect[1] + 3];
check("overlapping: null while the worker plans, then the plans that touch the rectangle", scout.overlapping("wild", onWild) === null);
worker.flush();
const touching = scout.overlapping("wild", onWild), expected = plansOverlapping(gen, "wild", onWild);
check("overlapping equals plansOverlapping", touching.length === expected.length && touching.length > 0 && json(touching.map(c => c.rect)) === json(expected.map(p => p.rect)));
const empty = [90000, 90000, 90004, 90004];
scout.overlapping("wild", empty); worker.flush();
check("an empty place is an empty list, not null", json(scout.overlapping("wild", empty)) === "[]");
check("an unknown kind is an error", throws(() => scout.plans("nothing_like_this", near), "no natural kind"));
scout.stop();
check("stop ends the worker", worker.terminated && scout.worker === null);

if (failed) { console.log(`${failed} check(s) FAILED`); process.exit(1); }
console.log("all checks passed");
