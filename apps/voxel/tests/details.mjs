// The rarity rules of the small details, checked on a large sampled area (src/game/vignettes/rules.js is the data, rarity.js the engine):
//  - spacing: no two vignettes or secrets closer than the guaranteed `any` distance; two of one type no closer than the class spacing
//  - budget: no 1024-block region holds more than `region.max` details (counted by anchor)
//  - silence: no detail inside the quiet kept around landmarks, cities and towns
//  - stories: two threads of one kind keep their anchors STORY.cells cells apart, and a stop keeps KEEP blocks from any vignette or secret
//  - density: the number per square kilometre stays in a band (rare, not absent)
//  - arrival: every planned detail can be arrived at from the Places menu (open ground, nothing in the face, the scene in view), as places_node.mjs checks
//  - determinism: a second terrain asked in another order plans the same details
//  - sanity: every type of every registry has a name, a reach within MAX_REACH and an inspect line
// Run: node tests/details.mjs [half=2500] [seed=penguin]     Exit code 1 on a failure.
import {createTerrain} from "../src/game/terrain.js";
import {planAt, plansOverlapping, cellsAround} from "../src/game/structures.js";
import {NATURAL} from "../src/game/structures/kinds.js";
import {HOME, STORY, SILENCE, KEEP, guaranteed} from "../src/game/vignettes/rules.js";
import {STORY_GRID} from "../src/game/stories/plan.js";
import {MAX_REACH} from "../src/game/vignettes/plan.js";
import {SCENES} from "../src/game/vignettes/scenes.js";
import {SECRETS} from "../src/game/vignettes/secrets.js";
import {LAND_SCENES} from "../src/game/vignettes/details_land.js";
import {LAND_SECRETS} from "../src/game/vignettes/details_secrets.js";
import {growRect} from "../src/game/structures/kit.js";
import {spotOfPlan, locate} from "../src/game/places.js";
import {findOpenGround} from "../src/game/spawn.js";
import {viewProblems, clearArrival} from "../src/game/arrival.js";
import {LiteWorld, landY} from "./lite_world.mjs";

const half = +(process.argv[2] ?? 2500), seed = process.argv[3] ?? "penguin";
/** The density band for vignettes plus secrets, per square kilometre: sparse enough to stay rare, full enough to be found. */
const DENSITY_BAND = [2, 12];
let failures = 0;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failures++; };

/** Query. Every plan of a kind whose cell is inside the sampled square. */
function plansOf(gen, name, order = 1) {
  const kind = NATURAL.find(k => k.name === name), cells = cellsAround(kind, [-half, -half, half, half]);
  if (order < 0) cells.reverse();
  return cells.map(([ix, iz]) => planAt(gen, name, ix, iz)).filter(Boolean);
}
const dist = (a, b) => Math.hypot(a.centre[0] - b.centre[0], a.centre[1] - b.centre[1]);

const t0 = Date.now(), gen = createTerrain(seed);
const small = [...plansOf(gen, "vignette"), ...plansOf(gen, "secret")], stories = plansOf(gen, "story"), wizards = plansOf(gen, "wizard");
const km2 = (2 * half) ** 2 / 1e6;
console.log(`seed ${seed}, ${(2 * half)} x ${(2 * half)} blocks (${km2} km2): ${small.length} vignettes and secrets, ${stories.length} story threads, ${wizards.length} wizards, planned in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

// spacing: any two
let minAny = Infinity, minPair = "";
for (let i = 0; i < small.length; i++) for (let j = i + 1; j < small.length; j++) { const d = dist(small[i], small[j]); if (d < minAny) { minAny = d; minPair = `${small[i].type} / ${small[j].type}`; } }
check(minAny >= guaranteed(HOME, "any"), `no two details closer than ${guaranteed(HOME, "any")} blocks (closest ${minAny.toFixed(0)}: ${minPair})`);

// spacing: same type (a type may carry its own spacing, as the roadside stall does: it needs a road, so it cannot afford a long one)
for (const kind of ["vignette", "secret"]) {
  const registry = kind === "vignette" ? SCENES : SECRETS, limitOf = type => (registry.find(t => t.key === type).spacing ?? HOME.spacing[kind]) - 2 * HOME.slack;
  let minSame = Infinity, who = "", tooClose = [];
  const byType = Map.groupBy(small.filter(p => p.kind === kind), p => p.type);
  for (const [type, list] of byType) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const d = dist(list[i], list[j]);
    if (d < minSame) { minSame = d; who = type; }
    if (d < limitOf(type)) tooClose.push(`${type} ${d.toFixed(0)} < ${limitOf(type)}`);
  }
  check(tooClose.length === 0, `two ${kind}s of one type at least ${guaranteed(HOME, kind)} blocks apart, or their own spacing (closest ${Number.isFinite(minSame) ? minSame.toFixed(0) : "none repeats"}${who ? `: ${who}` : ""}${tooClose.length ? `; too close: ${tooClose.join(", ")}` : ""})`);
}

// budget: per region, by anchor
const perRegion = new Map();
for (const p of small) {
  const a = p.spec.anchor, key = `${Math.floor(a.x / HOME.region.size)},${Math.floor(a.z / HOME.region.size)}`;
  perRegion.set(key, (perRegion.get(key) ?? 0) + 1);
}
const busiest = Math.max(...perRegion.values());
check(busiest <= HOME.region.max, `no region of ${HOME.region.size} blocks holds more than ${HOME.region.max} (busiest ${busiest} of ${perRegion.size} regions, mean ${(small.length / perRegion.size).toFixed(1)})`);

// silence around landmarks
for (const [kind, extra] of Object.entries(SILENCE)) {
  const hits = small.filter(p => plansOverlapping(gen, kind, growRect(p.rect, extra)).length);
  check(hits.length === 0, `no detail within ${extra} blocks of a ${kind} (${plansOverlapping(gen, kind, [-half, -half, half, half]).length} ${kind}s in the area, ${hits.length} details too close)`);
}

// stories
const threads = Map.groupBy(stories, p => p.type);
let storyClose = 0, minThread = Infinity;
for (const list of threads.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
  const d = Math.hypot(list[i].spec.anchor.x - list[j].spec.anchor.x, list[i].spec.anchor.z - list[j].spec.anchor.z);
  minThread = Math.min(minThread, d);
  if (d < STORY.cells * STORY_GRID.cell) storyClose++;
}
check(storyClose === 0, `two threads of one kind have anchors at least ${STORY.cells * STORY_GRID.cell} blocks apart (${storyClose} pairs closer, closest ${Number.isFinite(minThread) ? minThread.toFixed(0) : "none repeats"}; ${stories.length} threads of ${threads.size} kinds)`);
let storyNear = 0;
for (const s of stories) for (const stop of s.spec.stops) for (const p of small) if (Math.hypot(stop.x - p.centre[0], stop.z - p.centre[1]) < KEEP) storyNear++;
check(storyNear === 0, `no story stop within ${KEEP} blocks of a vignette or secret (${storyNear} found)`);

// density
const density = small.length / km2;
check(density >= DENSITY_BAND[0] && density <= DENSITY_BAND[1], `${density.toFixed(1)} vignettes and secrets per km2, inside the band ${DENSITY_BAND.join(" to ")}`);
const typesSeen = new Set(small.map(p => `${p.kind}:${p.type}`)).size;
console.log(`     ${typesSeen} of ${SCENES.length + SECRETS.length} types appear in this area; the commonest appears ${Math.max(...[...Map.groupBy(small, p => `${p.kind}:${p.type}`).values()].map(l => l.length))} times`);

// arrival: the Places menu stands a visitor at plan.view; that spot must be open ground with the scene in view (a wall in the face fails it)
const world = new LiteWorld(seed), MAX_SETTLE_FALL = 1.5; // the most an arrival may fall before it counts as arriving in mid-air (as places_node.mjs)

/** Query. The arrival problems of a spot (as places_node.mjs finds them), an empty list when it is fine. */
function problemsAt(spot) {
  let [x, y, z] = [spot.x, spot.y, spot.z];
  if (!spot.exact) [x, y, z] = findOpenGround(world, Math.floor(x), Math.floor(z));
  const ground = landY(world, x, y, z), problems = [];
  if (y - ground > MAX_SETTLE_FALL) problems.push(`arrives ${(y - ground).toFixed(1)} blocks above the ground`);
  return [...problems, ...viewProblems(world, [x, ground, z], spot.yaw ?? 0, spot.pitch ?? 0, spot.focus)];
}

/** Query. What the Places menu does with a spot: a view inside a trunk or facing a bank is moved to a place that shows the scene. */
function cleared(spot) {
  const run = clearArrival(gen, spot);
  let step = run.next();
  while (!step.done) step = run.next();
  return step.value;
}

const arrivalFailures = [];
for (const p of small) { const problems = problemsAt(cleared(spotOfPlan(gen, p))); if (problems.length) arrivalFailures.push(`${p.kind}:${p.type} at ${p.centre.join(",")}: ${problems.join("; ")}`); }
for (const f of arrivalFailures) console.log("     ", f);
check(arrivalFailures.length === 0, `every planned detail can be arrived at (${small.length - arrivalFailures.length} of ${small.length})`);

// a visit must not start in a pit: the visitor spot of the new types is at most this far below the scene's ground (the older types, such as cairn and waterfall_room, are not held to this)
const MAX_BELOW_SCENE = 4, NEW_KEYS = new Set([...LAND_SCENES, ...LAND_SECRETS].map(t => t.key));
const pitVisits = small.filter(p => NEW_KEYS.has(p.type) && p.view.y - (p.spec.L + 1) < -MAX_BELOW_SCENE).map(p => `${p.type} at ${p.centre.join(",")}: ${(p.spec.L + 1 - p.view.y).toFixed(0)} blocks down`);
for (const f of pitVisits) console.log("     ", f);
check(pitVisits.length === 0, `no new detail starts its visit more than ${MAX_BELOW_SCENE} blocks below the scene (${small.filter(p => NEW_KEYS.has(p.type)).length} checked)`);

// the two types that once failed far from the origin: a blanket on a hill seen from under a cliff, a stargazer's chair seen from inside the trees
const FAR_ORIGINS = [[0, 0], [2500, 1800], [-2200, -2600]], FAR_TYPES = ["vignette:blanket_hill", "vignette:stargazer_chair"], farFailures = [];
for (const id of FAR_TYPES) for (const [ox, oz] of FAR_ORIGINS) {
  const spot = locate(id, gen, {x: ox, z: oz}), problems = spot ? problemsAt(spot) : ["none found"];
  if (problems.length) farFailures.push(`${id} from ${ox},${oz}: ${problems.join("; ")}`);
}
for (const f of farFailures) console.log("     ", f);
check(farFailures.length === 0, `${FAR_TYPES.join(" and ")} arrive well from ${FAR_ORIGINS.length} origins each`);

// determinism: a second terrain, other order
const gen2 = createTerrain(seed), again = [...plansOf(gen2, "secret", -1), ...plansOf(gen2, "vignette", -1)];
const key = p => `${p.kind}:${p.type}@${p.centre.join(",")}`;
check(again.length === small.length && new Set(small.map(key)).size === small.length && again.every(p => small.some(q => key(q) === key(p))), `a second terrain asked in the other order plans the same ${small.length} details`);

// sanity of the registries
const types = [...SCENES, ...SECRETS], keys = types.map(t => t.key);
check(new Set(keys).size === keys.length, `${types.length} types, every key unique`);
check(types.every(t => t.name && t.reach <= MAX_REACH && t.reach > 0 && typeof t.site === "function" && typeof t.draw === "function"), "every type has a name, a reach within MAX_REACH, a site and a draw");

console.log(failures ? `${failures} FAILED` : "all details checks pass");
process.exit(failures ? 1 : 0);
