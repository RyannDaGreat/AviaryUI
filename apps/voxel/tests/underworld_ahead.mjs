// Designing the Underworld courses ahead (step F: coasters/plan.js recipe, replay and table; planner.js PlanScout designs; world/designahead.js), without a browser:
//  - the arithmetic: reach from speed and design seconds, distance to a zone, the cells in reach, the top speed of a way of moving,
//  - an era before the Underworld coasters asks nothing and holds nothing back (era 27 stays as it was),
//  - the scout holds back a column that touches an undesigned zone, starts the design worker with ONE design at a time, and lets the column go when the recipe comes,
//  - before the first design is measured only the nearest cell is asked; after it, the cells the player reaches in one design's time,
//  - a design's recipe replayed in a second generator gives the same plan (numbers and the blocks of columns along the course), in a fraction of a second, without a search.
// Run: node tests/underworld_ahead.mjs     Exit code 1 when a check fails. About one minute (one real design).
import {reachOf, distanceToRect, cellsInReach, zoneCellsTouching, topSpeedOf, cellKeyOf} from "../src/game/world/designahead.js";
import {PlanScout} from "../src/game/planner.js";
import {planAt} from "../src/game/structures.js";
import {createTerrain} from "../src/game/terrain.js";
import {underworldZoneAt, setUnderworldDesigns, samplesOf, UNDERWORLD, designedHere, takeDesignedHere} from "../src/game/coasters/plan.js";
import {CS} from "../src/game/constants.js";
import {ERA_VARIETY, ERA_UNDERWORLD} from "../src/game/world/era.js";
import {columnRect} from "../src/game/world.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const SEED = 1, json = JSON.stringify;

check("reachOf: speed times design seconds plus the ring", reachOf(22, 71, 128) === 1690 && Math.abs(reachOf(6.6, 36, 112) - 349.6) < 1e-9);
check("distanceToRect: 0 inside, the gap outside", distanceToRect([5, 5], [0, 0, 9, 9]) === 0 && distanceToRect([0, 0], [3, 4, 9, 9]) === 5);
check("topSpeedOf: ride before glide before flight before walk, scaled", topSpeedOf({flying: true, gliding: false, riding: true, scale: 1}, {walk: 6.6, fly: 22, glide: 24, ride: 116}) === 116 && topSpeedOf({flying: true, gliding: false, riding: false, scale: 2}, {walk: 6.6, fly: 22, glide: 24, ride: 116}) === 44);
check("columnRect: the 16 block square of a column", json(columnRect({cx: -1, cz: 2})) === "[-16,32,-1,47]");

const old = {seed: SEED, era: ERA_VARIETY}, now = {seed: SEED, era: ERA_UNDERWORLD}, cells = cellsInReach(now, [0, 0], 2 * UNDERWORLD.cell);
check("cellsInReach: nothing before the Underworld era; four zones beside the origin within two cells, nearest first", cellsInReach(old, [0, 0], 1e6).length === 0 && cells.length >= 4 && cells.every((c, i) => i === 0 || cells[i - 1].distance <= c.distance), `${cells.length} cells, nearest ${Math.round(cells[0].distance)} blocks`);
const near = cells[0], zone = underworldZoneAt(now, near.ix, near.iz), inside = [zone.rect[0] + 40, zone.rect[1] + 40, zone.rect[0] + 55, zone.rect[1] + 55];
check("zoneCellsTouching: the column inside a zone needs that cell, a column at the origin none", json(zoneCellsTouching(now, inside)) === json([[near.ix, near.iz]]) && zoneCellsTouching(now, columnRect({cx: 0, cz: 0})).length === 0 && zoneCellsTouching(old, inside).length === 0);

/** A stand-in for a worker: keeps what it is sent; `answer` replies to the first design message with a recipe. */
const standIn = () => { const w = {posts: [], onmessage: null, terminated: false, postMessage(m) { w.posts.push(m); }, terminate() { w.terminated = true; }, answer(seconds) { const m = w.posts.find(p => p.type === "design" && !p.done); m.done = true; w.onmessage({data: {type: "design", ix: m.ix, iz: m.iz, recipe: {x: 1, z: 2, k: 0, design: 0}, seconds}}); }}; return w; };

const oldWorkers = [], oldScout = new PlanScout(SEED, () => { const w = standIn(); oldWorkers.push(w); return w; }, ERA_VARIETY);
check("era 27: nothing held back, no table, no worker, designAhead asks nothing", oldScout.designed(inside) && oldScout.designTable() === undefined && (oldScout.designAhead([0, 0], 22, 128), oldWorkers.length === 0));

const workers = [], scout = new PlanScout(SEED, () => { const w = standIn(); workers.push(w); return w; }, ERA_UNDERWORLD);
check("era 28: a column outside every zone is not held back, and starts no worker", scout.designed(columnRect({cx: 0, cz: 0})) && workers.length === 0);
check("era 28: a column in a zone is held back and the design worker gets ONE design message for that cell", !scout.designed(inside) && !scout.designed(inside) && workers.length === 1 && workers[0].posts.length === 1 && workers[0].posts[0].ix === near.ix && workers[0].posts[0].iz === near.iz);
check("era 28: a calm question about the held column waits, and so does the card of the cell", scout.calmColumn(Math.floor(inside[0] / CS), Math.floor(inside[1] / CS), []) === null && scout.cells("underworld", [[near.ix, near.iz]]) === null && workers.length === 1);
scout.designAhead([0, 0], 22, 128);
check("before the first design is measured only the cell in front is asked, and nothing else while it runs", workers[0].posts.length === 1 && scout.ahead.length === 0);
workers[0].answer(70);
check("the recipe comes: the column is let go, the table holds it, the longest design is kept", scout.designed(inside) && json(Object.keys(scout.designTable())) === json([cellKeyOf(near.ix, near.iz)]) && scout.longest === 70);
const reach = reachOf(22, 70, 128), want = cellsInReach(now, [0, 0], reach).filter(c => !(c.ix === near.ix && c.iz === near.iz)).map(c => [c.ix, c.iz]);
scout.designAhead([0, 0], 22, 128);
check("after it: the next design is the nearest zone the player reaches in one design's time, one at a time", want.length > 0 ? workers[0].posts.length === 2 && workers[0].posts[1].ix === want[0][0] && workers[0].posts[1].iz === want[0][1] : workers[0].posts.length === 1, `${want.length} cells in reach ${Math.round(reach)}`);
scout.stop();
check("stop ends the design worker too", workers[0].terminated && scout.designers.length === 0);

// the replay: one real design (the cell nearest the origin of seed 1), then the same course from its recipe in a second generator
const gen = createTerrain(SEED, ERA_UNDERWORLD), other = createTerrain(SEED, ERA_UNDERWORLD), c0 = process.cpuUsage();
const plan = planAt(gen, "underworld", 0, 0), designS = (u => (u.user + u.system) / 1e6)(process.cpuUsage(c0));
check("design: the cell (0, 0) of seed 1 is designed and its plan carries a recipe of plain numbers", !!plan?.recipe && Object.values(plan.recipe).every(Number.isInteger), json(plan?.recipe));
setUnderworldDesigns(other, {"0,0": plan.recipe});
const c1 = process.cpuUsage(), again = planAt(other, "underworld", 0, 0), replayS = (u => (u.user + u.system) / 1e6)(process.cpuUsage(c1));
const same = (a, b) => json([a.rect, a.centre, a.view, a.parts.map(p => [p.rect, p.top]), a.coaster.course.zones, a.coaster.course.n, a.claim, Array.from(a.coaster.course.P), Array.from(a.coaster.course.U)]) === json([b.rect, b.centre, b.view, b.parts.map(p => [p.rect, p.top]), b.coaster.course.zones, b.coaster.course.n, b.claim, Array.from(b.coaster.course.P), Array.from(b.coaster.course.U)]);
check("replay: the same plan (rect, parts, course samples, zones) from the recipe alone", same(plan, again), `design ${designS.toFixed(1)} s, replay ${replayS.toFixed(2)} s`);
check("replay: a fraction of the design (no search, no ride check, no ranking of places)", replayS < designS / 10);
const block = out => Buffer.from(out.blocks.buffer, out.blocks.byteOffset, out.blocks.byteLength).toString("base64");
const P = samplesOf(plan.coaster.course.P, 0, plan.coaster.course.n - 1), spots = [P[0], P[Math.floor(P.length / 2)], P[P.length - 1]].map(([x, , z]) => [Math.floor(x / CS), Math.floor(z / CS)]);
check("replay: the blocks of the columns at the start, the middle and the end of the course are the same", spots.every(([cx, cz]) => block(gen.generateColumn(cx, cz, [])) === block(other.generateColumn(cx, cz, []))));
check("replay: a generator that holds the table designed nothing itself", designedHere.cells.length === 0 && takeDesignedHere() === null);
setUnderworldDesigns(other, {"-1,-1": null});
check("a cell the table holds as empty is no plan, with no search", planAt(other, "underworld", -1, -1) === null && designedHere.cells.length === 0);

console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
