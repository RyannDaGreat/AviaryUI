// Universe atlas checks without a browser (src/game/universe/): the registry's pure functions, every place row (a start, a Places row), every
// demo that names a place (going there puts you where the demo starts, in the same world), and the space budget (universe/regions.js: no two
// region discs overlap, all inside the home cube's face).
// Run: node tests/universe.mjs     Exit code 1 when a check fails.
import * as U from "../src/game/universe/index.js";
import * as R from "../src/game/universe/regions.js";
import {DEMOS} from "../src/game/demos.js";
import {placeKinds} from "../src/game/places.js";
import {createTerrain} from "../src/game/terrain.js";
import {forcedPlan, forcedReach} from "../src/game/structures/kinds.js";
import {ERA_OLD, CURRENT_ERA} from "../src/game/world/era.js";

let failed = 0;
/** Command. Prints one check (and counts a failure). */
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};

// the registry's pure functions (their doc examples)
check("requestKey ignores field order", U.requestKey({z: 440, kind: "castle", x: 0}) === U.requestKey({kind: "castle", x: 0, z: 440}), true);
check("merge keeps one of each", U.mergeRequests([{kind: "castle", x: 0, z: 440}], [{kind: "castle", x: 0, z: 440}, {kind: "ruin", x: 5, z: 5}]).map(r => r.kind), ["castle", "ruin"]);
check("merge drops legacy", U.mergeRequests([], [{kind: "tower", x: 1, z: 1}], [{kind: "tower", x: 1, z: 1}]), []);
check("without", U.withoutRequests([{kind: "castle", x: 0, z: 440}, {kind: "ruin", x: 5, z: 5}], [{kind: "castle", x: 0, z: 440}]).map(r => r.kind), ["ruin"]);
check("another seed keeps its own requests", U.universeExtras("other", [{kind: "ruin", x: 1, z: 1}]).length, 1);
check("the universe seed gets the fixed sites", U.universeExtras(U.UNIVERSE_SEED, []).length, U.FIXED_SITES.length);
check("a save keeps only its own requests", U.ownExtras(U.UNIVERSE_SEED, U.universeExtras(U.UNIVERSE_SEED, [{kind: "ruin", x: 1, z: 1}])), [{kind: "ruin", x: 1, z: 1}]);
check("seedOf home", U.seedOf("home", "penguin"), "penguin");
check("seedOf moon", U.seedOf("moon", "penguin"), "age:moon:penguin");

// every place: a start, and a row in the Places menu
for (const row of U.atlasPlaces()) {
  const s = U.startOf(row.id);
  if (![s.x, s.z].every(Number.isFinite)) { failed++; console.log("FAIL start of", row.id, JSON.stringify(s)); }
  if (!placeKinds().some(k => k.id === `atlas:${row.id}`)) { failed++; console.log("FAIL no Places row for", row.id); }
}
// every demo with a place: going there puts you where the demo starts, in the demo's world
for (const d of DEMOS) {
  const id = U.placeOfDemo(d);
  if (!id) continue;
  const spec = d.spec, s = U.startOf(id), p = spec.player ?? {};
  const same = ["x", "y", "z", "yaw", "pitch"].every(k => (s[k] ?? 0) === (p[k] ?? 0)) && spec.seed === U.seedOf(U.placeById(id).body);
  if (!same) { failed++; console.log("FAIL demo start differs from its place", d.id, JSON.stringify(p), JSON.stringify(s)); }
}
// a fixed site's reach holds its whole plan (the generator skips columns past it, structures.js): in a world of every era, with the reach the generator uses in that era (forcedReach)
for (const era of [ERA_OLD, CURRENT_ERA]) {
  const gen = createTerrain(U.UNIVERSE_SEED, era);
  for (const site of U.FIXED_SITES) {
    if (site.reach === undefined) continue;
    const [x0, z0, x1, z1] = forcedPlan(gen, site).rect, far = Math.max(site.x - x0, x1 - site.x, site.z - z0, z1 - site.z);
    const reach = forcedReach(gen, site);
    if (far > reach) { failed++; console.log(`FAIL era ${era} ${site.kind} at ${site.x} ${site.z}: its plan reaches ${far}, more than its reach ${reach}`); }
  }
}
// the space budget
check("slot 0 of ring 1", R.slotCentre(R.RING_1, 0), [8000, 0]);
check("ring 1 slots do not touch", R.slotGap(R.RING_1, R.BUDGET.slot) > 0, true);
check("overlaps are found", R.layoutProblems([{id: "a", kind: "gym", body: "home", face: "top", at: [0, 0], band: "surface"}, {id: "b", kind: "gym", body: "home", face: "top", at: [100, 0], band: "surface"}]), ["a and b overlap by 200 blocks"]);
check("a region inside its parent is fine", R.layoutProblems([{id: "a", kind: "creatures", body: "home", face: "top", at: [0, 0], band: "surface"}, {id: "g", kind: "gym", body: "home", face: "top", at: [500, 0], band: "surface", within: "a"}]), []);
check("the layout is sound", R.layoutProblems(R.REGIONS), []);
const withPlace = DEMOS.filter(d => U.placeOfDemo(d)).length;
console.log(`${U.atlasPlaces().length} places, ${U.FIXED_SITES.length} fixed sites, ${R.REGIONS.length} regions, ${withPlace}/${DEMOS.length} demos with a place; ${failed ? failed + " FAILED" : "all ok"}`);
process.exit(failed ? 1 : 0);
