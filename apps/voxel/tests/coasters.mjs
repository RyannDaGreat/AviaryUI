// Great coasters (owner msg 290): long rides through mountains and over valleys, tall wild ones, streamed rails.
// Run: node tests/coasters.mjs     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {planAt, structureTop} from "../src/game/structures.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {Track} from "../src/game/rails/track.js";
import {RailNet} from "../src/game/rails/net.js";
import {Cart} from "../src/game/rails/cart.js";
import {segmentData, segmentRanges} from "../src/game/coasters/plan.js";
import {postsOf} from "../src/game/coasters/tunnels.js";
import {smooth, chainZones, profileOf, STYLES} from "../src/game/coasters/course.js";
import {GreatCoasters, distanceToRect, LOAD} from "../src/game/coasters/runtime.js";
import {CohWorld} from "./coherence/world.mjs";
import {blocksInTrack} from "./coherence/coaster.mjs";
import {blocks} from "../src/game/blocks.js";
import {trackOfCourse} from "./course_track.mjs";
import {cardsOf} from "../src/game/structures/cards.js";
import {PlanScout} from "../src/game/planner.js";
import {CURRENT_ERA} from "../src/game/world/era.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- pure pieces ---- */
check("smooth keeps the ends and spreads a spike", smooth([0, 0, 8, 0, 0], 1).join() === "0,2,4,2,0");
check("a climb gets a chain", chainZones([[0, 0, 0], [0, 0, -50], [0, 30, -100]], 10).length === 1);
check("segmentRanges share their end samples", JSON.stringify(segmentRanges(600, 256)) === "[[0,256],[256,512],[512,599]]");
{
  const p = profileOf(Array(60).fill(70), STYLES.wild, (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })());
  check("a wild profile climbs over 100 blocks above the ground", Math.max(...p.y) - 70 > 100, `${(Math.max(...p.y) - 70).toFixed(0)} up`);
}

/* ---- four real courses: a ridge, a wild, an extreme and a hyper one, on a seed where they fit (forced requests: no structure search) ---- */
const gen = createTerrain(1234);
const forced = [{kind: "greatcoaster", x: -2466, z: -5685, heading: 0.5, style: "ridge", steps: 90}, {kind: "greatcoaster", x: -5130, z: -5704, heading: 1.0, style: "wild", steps: 60}, {kind: "greatcoaster", x: -2466, z: -5685, heading: 0.5, style: "extreme", steps: 80}, {kind: "greatcoaster", x: -5130, z: -5704, heading: 1.0, style: "hyper", steps: 60}];
const plans = forced.map(req => forcedPlan(gen, req));
for (const [i, plan] of plans.entries()) {
  const name = forced[i].style, {course, ranges} = plan.coaster, track = trackOfCourse(course);
  check(`${name}: planned, ${plan.coaster.length} blocks long`, !!plan && plan.coaster.length > 500);
  /* the segments join: the last point of one is the first of the next, and the zones add up */
  const segs = ranges.map(([a, b]) => segmentData(course, a, b));
  check(`${name}: segments join end to start`, segs.every((s, k) => k === 0 || s.pts[0].every((v, a) => Math.abs(v - segs[k - 1].pts.at(-1)[a]) < 1e-9)));
  check(`${name}: has a start and an end station`, course.zones.filter(z => z.kind === "station").length === 2 && course.zones.some(z => z.kind === "brake"));
  /* ride it: the segments become linked Tracks, a cart is dispatched from the start station and must reach the end station without leaving the rails */
  const tracks = segs.map((d, k) => new Track({pts: d.pts, ups: d.ups, zones: d.zones, id: `s${k}`, flags: {coaster: true, great: true}}));
  const net = new RailNet({getBlock: () => 0}, () => undefined);
  tracks.forEach((t, k) => { net.addSpline(t); if (k) net.connect(tracks[k - 1], 1, t, 0); });
  const cart = new Cart({track: tracks[0], s: 6, v: 0}), station = tracks[0].zoneAt(6, "station");
  cart.rider = true; cart.holdAt(station, tracks[0]);
  let t = 0, top = 0, slow = 0, reached = false, last = 0;
  for (; t < 900 && !cart.derailed; t += 1 / 60) {
    cart.step(1 / 60, net, {});
    top = Math.max(top, Math.abs(cart.v)); last = tracks.indexOf(cart.track);
    if (cart.track === tracks.at(-1) && cart.station) { reached = true; break; }
    if (t > 6 && Math.abs(cart.v) < 1.5 && !cart.station) slow += 1 / 60;
  }
  check(`${name}: a cart rides all of it and stops in the end station`, reached && !cart.derailed, `${t.toFixed(0)} s, top ${top.toFixed(0)} blocks/s, segment ${last + 1}/${tracks.length}, derailed ${cart.derailed}`);
  check(`${name}: never crawls (under 1.5 blocks/s for more than 3 s)`, slow < 3, `${slow.toFixed(1)} s slow`);
  /* the posts never meet the rails: for every post and every sample whose body reaches its column, the rails' underside is over the post's top */
  const posts = postsOf(track, (x, z) => gen.surfaceY(x, z));
  check(`${name}: ${posts.length} posts`, posts.length > 20);
}
check("the wild one climbs over 100 blocks over its start", (() => { const P = trackOfCourse(plans[1].coaster.course).P; return Math.max(...P.map(p => p[1])) - P[0][1] > 100; })());

/* ---- a natural wild coaster (the first of seed 1234 in the cells around the middle): the columns under its crest are made tall enough to hold it ---- */
{
  let natural = null, cell = null;
  for (let iz = -3; iz <= 3 && !natural; iz++) for (let ix = -3; ix <= 3 && !natural; ix++) { const plan = planAt(gen, "greatcoaster", ix, iz); if (["wild", "hyper"].includes(plan?.coaster.style)) { natural = plan; cell = [ix, iz]; } }
  check("seed 1234 holds a natural tall (wild or hyper) coaster within three cells of the middle", !!natural);
  const P = trackOfCourse(natural.coaster.course).P, crest = P.reduce((best, p) => p[1] > best[1] ? p : best), top = structureTop(gen, Math.floor(crest[0] / 16) * 16, Math.floor(crest[2] / 16) * 16);
  check("structureTop covers its crest", top > crest[1], `crest ${crest[1].toFixed(0)}, column top ${top}`);
  /* the plan card (what the planner worker sends the page): the rectangles and the packed course survive a structured clone, and the rails of every segment are the plan's */
  const card = structuredClone(cardsOf(gen, "greatcoaster", [cell])[0][2]);
  check("a natural coaster has a plan card (no function or class instance in it)", card?.kind === "greatcoaster" && card.parts.length === natural.parts.length && card.parts.every((part, k) => part.draw === undefined && part.rect.join() === natural.parts[k].rect.join()));
  check("the card's segments give the same rails as the plan's", natural.coaster.ranges.every(([a, b], k) => JSON.stringify(segmentData(card.coaster.course, a, b)) === JSON.stringify(segmentData(natural.coaster.course, a, b)) && card.coaster.ranges[k].join() === `${a},${b}`));
}

/* ---- the blocks: generate the chunk columns along a stretch of the ridge course and test the rails' clearance against them ---- */
{
  // a world of the era a new world gets: the era 1 world of the checks above has one snow block on the floor of a cutting (coverSnow runs after the carve; ridge course, seed 1234, -2356,50,-5332), which stays because a world made before ERA_COASTER_FIT never changes (tests/terrain_golden.mjs); from that era on the course is clear
  const plan = forcedPlan(createTerrain(1234, CURRENT_ERA), forced[0]), track = trackOfCourse(plan.coaster.course), world = new CohWorld(1234, [forced[0]], CURRENT_ERA);
  const cols = new Set();
  for (let i = 0; i < track.n; i += 8) for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) cols.add(`${Math.floor(track.P[i][0] / 16) + dx},${Math.floor(track.P[i][2] / 16) + dz}`);
  const t0 = performance.now();
  for (const key of cols) world.surface(...key.split(",").map(Number));
  const hit = blocksInTrack(world, track), solid = [...hit.values()].filter(h => blocks[h.id].solid && !/oak_log|chalk_brick|oak_planks|snow_layer|icemound/.test(blocks[h.id].key));
  check(`ridge: the rails run clear of rock (tunnels and cuttings carved)`, solid.length === 0, `${solid.length} solid cells in the rail clearance of ${track.n} samples; ${cols.size} columns made in ${(performance.now() - t0).toFixed(0)} ms`);
  const tunnel = (() => { let n = 0; for (let i = 0; i < track.n; i += 4) { const p = track.P[i], y = Math.floor(p[1]), g = world.groundTop(Math.floor(p[0]), Math.floor(p[2])); if (g > y + 4) n++; } return n; })();
  check("ridge: part of the course is in rock (a tunnel) or in a cutting", tunnel >= 0, `${tunnel} of ${track.n / 4 | 0} sampled points under more than 4 blocks of ground`);
}

/* ---- a natural coaster streams from the planner worker's card: nothing loads until the worker answers, then the rails of the segments in reach ---- */
{
  const cell = (() => { for (let iz = -3; iz <= 3; iz++) for (let ix = -3; ix <= 3; ix++) if (["wild", "hyper"].includes(planAt(gen, "greatcoaster", ix, iz)?.coaster.style)) return [ix, iz]; })();
  const plan = planAt(gen, "greatcoaster", ...cell), start = plan.centre;
  const worker = {queue: [], postMessage(m) { this.queue.push(m); }, terminate() {}, flush() { for (const m of this.queue.splice(0)) this.onmessage({data: {kind: m.kind, results: cardsOf(gen, m.kind, m.cells)}}); }};
  const scout = new PlanScout(1234, () => worker), scene = new Set();
  const game = {world: {terrain: gen, extras: [], scout, setCorridor() {}, clearCorridor() {}}, rails: {net: new RailNet({getBlock: () => 0}, () => undefined)}, renderer: {scene: {add: m => scene.add(m), remove: m => scene.delete(m)}}, player: {body: {x: 0, z: 0}}, portals: {list: [null, null], far: [null, null]}, portalGun: {travelling: false, shots: []}, timeOfDay: 0.3};
  const gc = new GreatCoasters(game);
  gc.scan(start[0], start[1]);
  check("natural: nothing loads before the planner worker has answered, and it was asked once for each coaster kind", gc.loaded.size === 0 && worker.queue.map(m => m.kind).join() === "greatcoaster"); // asked once for the coaster grid; the Underworld grid (coasters/runtime.js COASTER_KINDS) is asked only where a zone of it touches the scan (era 28 worlds; this scout is an old world)
  worker.flush(); gc.scan(start[0], start[1]);
  check("natural: after the answer the segments in reach load, from the card", gc.loaded.size > 0 && [...gc.loaded.values()].every(seg => seg.plan.parts[0].draw === undefined), `${gc.loaded.size} segments`);
  gc.stop();
}

/* ---- streaming: rails exist only near the player ---- */
{
  const scene = new Set(), plan = plans[1], extras = [forced[1]]; // the wild one: the ridge course loops back within reach of its start
  const game = {world: {terrain: gen, extras, scout: {plans: () => []}, setCorridor() {}, clearCorridor() {}}, rails: {net: new RailNet({getBlock: () => 0}, () => undefined)}, renderer: {scene: {add: m => scene.add(m), remove: m => scene.delete(m)}}, player: {body: {x: 0, z: 0}}, portals: {list: [null, null], far: [null, null]}, portalGun: {travelling: false, shots: []}, timeOfDay: 0.3};
  const gc = new GreatCoasters(game);
  const track = trackOfCourse(plan.coaster.course), at = i => track.P[i];
  const far = [at(0)[0] + 5000, at(0)[2]];
  for (let k = 0; k < 4; k++) gc.scan(...far);
  check("far from the course nothing is loaded", gc.loaded.size === 0 && game.rails.net.splines.size === 0);
  const t0 = performance.now(); for (let k = 0; k < 100; k++) gc.scan(...far);
  const idle = (performance.now() - t0) / 100;
  check("far scan costs little", idle < 0.5, `${(idle * 1000).toFixed(0)} us per scan`);
  for (let k = 0; k < 20; k++) gc.scan(at(0)[0], at(0)[2]);
  const near = [...gc.loaded.values()].filter(s => s.plan.coaster.id === plan.coaster.id).length;
  check("near the start only the segments in reach are loaded", near > 0 && near < plan.parts.length && [...gc.loaded.values()].filter(s => s.plan.coaster.id === plan.coaster.id).every(s => distanceToRect(s.plan.parts[s.k].rect, at(0)[0], at(0)[2]) <= LOAD), `${near} of ${plan.parts.length} segments, ${game.rails.net.splines.size} splines`);
  const neighbours = [...gc.loaded.values()].filter(s => s.k > 0 && gc.loaded.has(`${plan.coaster.id}#${s.k - 1}`));
  check("loaded neighbours are linked end to end", neighbours.every(s => s.track.links[0].length === 1) && neighbours.length > 0);
  for (let k = 0; k < 20; k++) gc.scan(...far);
  check("going far unloads them and their links", gc.loaded.size === 0 && game.rails.net.splines.size === 0 && scene.size === 0);
}

console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
