// Physical sanity of everything the Frontier painter draws (src/game/frontier/world/sanity.js): nothing floats, nothing overhangs
// further than a beam could. Part 1 checks the checker on small models; part 2 runs it over every lot kind (every biome style, every
// door side, every workshop job, every stage of a building under way), the town pieces, the walls (finished, under way, with gate gaps),
// the road cells and the stock piles of every town of every Frontier plan.
// Run: cd apps/voxel && node tests/frontier_sanity.mjs
import {PLANS} from "../src/game/frontier/world/plan.js";
import {ID} from "../src/game/blocks.js";
import {makeGround, paintLot, paintTown, paintPile, paintRoadCell, WORKSHOP, GROUND_Y} from "../src/game/frontier/world/paint.js";
import {checkPainted, checkModel, describe, roleOf, ROLE, MAX_CANTILEVER, MAX_SPAN} from "../src/game/frontier/world/sanity.js";
import {createAgeTerrain} from "../src/game/ages/terrainAge.js";
import {ageSeed} from "../src/game/ages/catalog.js";
import {CS, colIndex} from "../src/game/constants.js";
import {paintScaffold, paintWallScaffold, standardsAlong, ringPlan, bayCell, wallBayFits} from "../src/game/frontier/world/scaffold.js";

let failed = 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

/**
 * Parts the checker reports and that are accepted as they are, each with its reason. A problem is known when its structure label
 * starts with `where`, and its block key and rule match. Nothing is silently skipped: known problems are counted and printed.
 */
const KNOWN_FLOATING = [
  // {where: "house", key: "lantern", rule: "disconnected", reason: "..."},
];
const known = (label, p) => KNOWN_FLOATING.find(k => label.startsWith(k.where) && (!k.key || k.key === p.key) && (!k.rule || k.rule === p.rule));

const LOT = {x0: 100, z0: 100, x1: 106, z1: 106}, LOT_S = {...LOT, face: "s"}; // every lot of the plans is 7 x 7
const G = GROUND_Y, at = (x, y, z) => [x, G + y, z];
const plank = ID.oak_planks, log = ID.oak_log;
const put1 = (put, x, y, z, id) => put(...at(x, y, z), id);

// ---------- part 1: the checker on small models ----------
const rules = fn => checkPainted(fn).map(p => `${p.key}@${p.x},${p.y - G},${p.z}:${p.rule}`);
check(rules(put => put1(put, 0, 1, 0, plank)).length === 0, "a block on the ground is fine");
check(rules(put => put1(put, 0, 4, 0, plank)).join() === "oak_planks@0,4,0:disconnected", "a floating block is reported (disconnected)");
check(rules(put => { for (let y = 1; y <= 5; y++) put1(put, 0, y, 0, log); }).length === 0, "a pole on the ground is fine");
check(rules(put => { for (let y = 1; y <= 5; y++) put1(put, 0, y, 0, log); put1(put, 3, 5, 0, plank); }).join() === "oak_planks@3,5,0:disconnected", "a pole with a block floating beside it (not touching) is reported");
check(rules(put => { for (const [x, z] of [[0, 0], [2, 0], [0, 2], [2, 2]]) for (let y = 1; y <= 3; y++) put1(put, x, y, z, log); for (let x = 0; x <= 2; x++) for (let z = 0; z <= 2; z++) put1(put, x, 4, z, plank); }).length === 0, "a plank deck on 4 posts is fine");
check(rules(put => { for (let y = 1; y <= 3; y++) put1(put, 0, y, 0, log); for (let x = 0; x <= 5; x++) put1(put, x, 4, 0, plank); }).length === 3, `a 5-long cantilever is reported (${MAX_CANTILEVER} may hang free, so the 3 blocks past it)`);
check(rules(put => { for (let y = 1; y <= 3; y++) put1(put, 0, y, 0, log); for (let x = 0; x <= MAX_CANTILEVER; x++) put1(put, x, 4, 0, plank); }).length === 0, `an eave of ${MAX_CANTILEVER} blocks is fine`);
check(rules(put => { for (const x of [0, MAX_SPAN + 1]) for (let y = 1; y <= 3; y++) put1(put, x, y, 0, log); for (let x = 0; x <= MAX_SPAN + 1; x++) put1(put, x, 4, 0, plank); }).length === 0, `a beam across a ${MAX_SPAN}-block bay between two posts is fine`);
check(rules(put => { for (const x of [0, MAX_SPAN + 2]) for (let y = 1; y <= 3; y++) put1(put, x, y, 0, log); for (let x = 0; x <= MAX_SPAN + 2; x++) put1(put, x, 4, 0, plank); }).length > 0, `a beam across a ${MAX_SPAN + 1}-block bay is reported`);
check(rules(put => { for (let y = 1; y <= 3; y++) put1(put, 0, y, 0, log); put1(put, 1, 3, 0, ID.torch_e); }).length === 0, "a wall torch on a post is fine");
check(rules(put => put1(put, 0, 3, 0, ID.torch_e)).join() === "torch_e@0,3,0:disconnected", "a wall torch on nothing is reported");
check(rules(put => { for (let y = 1; y <= 4; y++) put1(put, 0, y, 0, log); put1(put, 1, 1, 0, ID.ladder_e); put1(put, 1, 2, 0, ID.ladder_e); }).length === 0, "a ladder on a post is fine");
check(rules(put => { for (let y = 1; y <= 4; y++) put1(put, 0, y, 0, log); put1(put, 1, 1, 0, ID.ladder_w); }).length === 1, "a ladder that points into the wall (hangs on the wrong side) is reported");
check(rules(put => { for (let y = 1; y <= 4; y++) put1(put, 0, y, 0, ID.fence); put1(put, 0, 5, 0, ID.lantern); }).length === 0, "a lantern on a fence post is fine");
check(rules(put => { put(0, G, 0, ID.water_8); put1(put, 0, 1, 0, plank); }).length === 0, "a plank deck on water floats (pontoon)");
check(rules(put => put1(put, 0, 3, 0, ID.scaffold)).join() === "scaffold@0,3,0:disconnected", "a scaffold block in the air is reported");
check(rules(put => { for (let y = 1; y <= 3; y++) put1(put, 0, y, 0, log); put1(put, 1, 3, 0, plank); put1(put, 1, 2, 0, plank); }).length === 0, "one block hanging under a supported block (pendant) is fine");
check(roleOf({id: 0}) === ROLE.EMPTY && roleOf(ID && {id: ID.water_8, liquid: "water"}) === ROLE.EMPTY && roleOf({id: ID.tallgrass, replaceable: true, attached: "floor"}) === ROLE.EMPTY, "air, water and replaceable plants are empty");
{ // the model API with a hand-made accessor
  const model = {get: (x, y, z) => (y === 45 ? plank : 0), bbox: {x0: 0, y0: G, z0: 0, x1: 2, y1: 46, z1: 0}, isGround: (x, y) => y <= G};
  check(checkModel(model).floating.length === 3, "checkModel on a plain accessor reports a floating row");
}
{ // the pieces of the scaffold, on their own: a scaffold with a part missing is reported (so the checker really judges the scaffold)
  const without = (drop, stage) => checkPainted(put => paintScaffold((x, y, z, id) => put(x, y, z, drop(x, y, z, id) ? 0 : id), {...LOT, face: "s"}, {}, stage)).length;
  check(without(() => false, 3) === 0 && without(() => false, 2) === 0, "the stage 2 and 3 scaffolds are sound as drawn");
  check(without((x, y, z, id) => id === ID.oak_log && y < G + 3, 3) > 0, "stage 3 scaffold with its lower standards missing is reported (the ledgers and ladders hang in the air)");
  check(without((x, y, z, id) => id === ID.oak_log && x === 99, 2) > 0, "stage 2 scaffold with its whole west side of posts and ledgers missing is reported (the deck planks left there hang free)");
  check(without((x, y, z, id) => id === ID.oak_log && z === 99 && x === 102, 3) > 0, "stage 3 scaffold with the standard its ladder hangs on missing is reported");
}
check(same(ringPlan(LOT_S, [103, 107]).ladders[0], {cell: [103, 99], face: "e", holder: [102, 99]}), "ringPlan example");
check(same(bayCell(10, 20, "n")(2, 1), [12, 19]) && same(bayCell(10, 20, "e")(2, 1), [11, 22]), "bayCell examples");
check(wallBayFits(10, 20, "n", () => true, () => false) && !wallBayFits(10, 20, "n", (x, z) => x !== 12, () => false) && !wallBayFits(10, 20, "n", () => true, (x, z) => x === 11 && z === 19), "wallBayFits examples (a gate gap or a road in the way refuses the bay)");
check(standardsAlong(9).join() === "0,3,5,8" && standardsAlong(3).join() === "0,2", "standardsAlong examples");

// ---------- part 2: everything the Frontier paints ----------
const results = [], knownSeen = new Map();
/** Command. Checks one painter, records its problems (or known ones) under `label`. */
function sweep(label, paintFn, group = label, options) {
  const found = checkPainted(paintFn, options), bad = [];
  for (const p of found) { const k = known(label, p); if (k) knownSeen.set(k, (knownSeen.get(k) ?? 0) + 1); else bad.push(p); }
  results.push({label, group, bad, found: found.length});
}
const noSign = () => {};
const biomes = ["plains", "forest", "hills", "coast", "desert", "snow"];
const jobs = Object.keys(WORKSHOP);
const lotKinds = ["house", "plot", "ruin", "library", "venue:tavern", "venue:hall", "ruin:house", ...jobs.map(j => "workplace:" + j), "underway:house", ...[0, 1, 10, 25, 50, 75, 99].map(s => `underway:house:${s}`)];
for (const biome of biomes) for (const face of ["n", "e", "s", "w"]) for (const kind of lotKinds) {
  for (const core of [false, true]) for (const tier of [0, 1, 2]) sweep(`lot ${kind} ${biome} door ${face} core ${core} tier ${tier}`, put => paintLot(put, {biome, stock: {wood: 1}, lots: [{kind: "workplace:smith"}]}, {...LOT, face, kind, core, home: {people: [{id: 1, age: 30, slot: 0, partner: null}], tier}}), `lot ${kind}`);
}
console.log(`lots: ${biomes.length} biomes x 4 door sides x ${lotKinds.length} kinds (${jobs.length} workshop jobs)`);

for (const [id, plan] of Object.entries(PLANS)) {
  const ground = makeGround(plan);
  for (const town of plan.towns) {
    sweep(`${id} ${town.name} (${town.biome}) whole town`, put => paintTown(put, noSign, town, ground, () => true), "whole town");
    const wall = town.wall || town.reach + 3;
    for (const [underway, guards, wallStage] of [[false, 0, 3], [false, 3, 3], [true, 0, 1], [true, 0, 2], [true, 0, 3]]) sweep(`${id} ${town.name} wall ${underway ? "under way" : "finished"} guards ${guards} stage ${wallStage} (half-size ${wall})`, put => paintTown(put, noSign, {...town, lots: [], wall, wallUnderway: underway, guards, wallStage, gates: town.gates?.length ? town.gates : [{side: "e", at: town.cz - 1}, {side: "n", at: town.cx - 1}]}, ground, () => true), `wall ${underway ? "under way" : "finished"}`);
    // every distinct lot shape of every town of every plan (size, door side, core plot, wealth, household size): a plan change brings new shapes, and a 9 wide house fails where a 7 wide one does not
    const shapeOf = l => `${l.x1 - l.x0}x${l.z1 - l.z0} ${l.face} ${l.core} ${l.home?.tier} ${l.home?.people.length}`, seen = new Set();
    const shapes = town.lots.filter(l => { const k = shapeOf(l); if (seen.has(k)) return false; seen.add(k); return true; });
    for (const pct of [0, 1, 10, 25, 50, 75, 99]) for (const lot of shapes) sweep(`${id} ${town.name} underway ${pct} percent in its own lot`, put => paintLot(put, town, {...lot, kind: `underway:house:${pct}`}), `underway ${pct} percent in a town lot`);
  }
  sweep(`${id} road cells (built and planned)`, put => {
    plan.roads.forEach((r, ri) => r.segs.forEach((s, si) => { for (const cell of ground.segCells(ri, si)) {
      for (let y = ground.heightAt(cell.x, cell.z) + 1; ground.waterAt(cell.x, cell.z) && y < G; y++) put(cell.x, y, cell.z, ID.water_8); // the lake under a deck (the world's columns fill it)
      paintRoadCell(put, ground, cell, s.built);
    } }));
  }, "road cells", {groundTop: (x, z) => ground.heightAt(x, z)});
}
for (const good of Object.keys(PLANS.v3.towns[0].stock)) for (const units of [0, 1, 10, 1000, 100000]) sweep(`pile of ${good} ${units}`, put => { put(0, G + 1, 0, 1); paintPile(put, {good, at: [3, 3]}, units); }, "stock piles");
sweep("scaffold bays on all four sides", put => { for (const [i, side] of ["n", "e", "s", "w"].entries()) paintWallScaffold(put, 40 * i, 0, G + 1, G + 3, side); });
for (const stage of [0, 1, 2, 3]) sweep(`bare scaffold stage ${stage}`, put => paintScaffold(put, {...LOT, face: "s"}, {wall: "oak_planks"}, stage));

// generated columns: trees, cacti, hills, lakes and roads of the real terrain, a 64 x 64 block patch just outside each biome's first town
const PATCH_EDGE = 4; // blocks: a tree cut by the patch border (leaves reach 2, plus the trunk's own cell and a margin) is not judged
const TREE_PATCH = 64, PATCH_GAP = 10, PATCH_TOP = 70; // blocks: the patch's side, its distance past the town's reach (trees start 6 past it), and its height over the flat level (hills 12 + the tallest tree 11)
for (const id of Object.keys(PLANS)) {
  const terrain = createAgeTerrain(ageSeed("frontier", id)), ground = terrain.frontierGround, seen = new Set();
  for (const town of PLANS[id].towns) {
    if (seen.has(town.biome)) continue;
    seen.add(town.biome);
    const x0 = town.cx + town.reach + PATCH_GAP, z0 = town.cz - TREE_PATCH / 2, cols = new Map();
    for (let cz = z0 >> 4; cz <= (z0 + TREE_PATCH) >> 4; cz++) for (let cx = x0 >> 4; cx <= (x0 + TREE_PATCH) >> 4; cx++) cols.set(`${cx},${cz}`, terrain.generateColumn(cx, cz));
    const get = (x, y, z) => { const col = cols.get(`${x >> 4},${z >> 4}`); return col ? col.blocks[colIndex(x - (x >> 4) * CS, y, z - (z >> 4) * CS)] : 0; };
    const [cxs, czs] = [[...cols.keys()].map(k => +k.split(",")[0]), [...cols.keys()].map(k => +k.split(",")[1])];
    const bbox = {x0: Math.min(...cxs) * CS, z0: Math.min(...czs) * CS, x1: Math.max(...cxs) * CS + CS - 1, z1: Math.max(...czs) * CS + CS - 1, y0: G - 8, y1: G + PATCH_TOP};
    const {floating, overhangs} = checkModel({get, isGround: (x, y, z) => y <= ground.heightAt(x, z), bbox});
    const inside = p => p.x >= bbox.x0 + PATCH_EDGE && p.x <= bbox.x1 - PATCH_EDGE && p.z >= bbox.z0 + PATCH_EDGE && p.z <= bbox.z1 - PATCH_EDGE;
    const bad = [...floating, ...overhangs].filter(p => inside(p) && !known(`terrain ${town.biome}`, p));
    results.push({label: `${id} terrain patch beside ${town.name}`, group: "generated terrain patches", bad, found: bad.length});
  }
}

const total = results.reduce((a, r) => a + r.found, 0), badTotal = results.reduce((a, r) => a + r.bad.length, 0);
for (const group of new Set(results.filter(r => r.bad.length).map(r => r.group))) {
  const failing = results.filter(r => r.group === group && r.bad.length), r = failing[0];
  console.log("FAIL", `${group}: ${failing.length} of ${results.filter(x => x.group === group).length} fail; first: ${r.label}`);
  for (const p of r.bad.slice(0, 5)) console.log("     ", describe(p));
  if (r.bad.length > 5) console.log(`      ... and ${r.bad.length - 5} more`);
}
for (const [k, n] of knownSeen) console.log(`known (${n}): ${k.where}${k.key ? " " + k.key : ""} - ${k.reason}`);
check(badTotal === 0, `${results.length} painted structures checked: ${badTotal} unknown floating or overhanging blocks (${total - badTotal} known and listed in KNOWN_FLOATING, ${results.filter(r => r.bad.length).length} structures fail)`);
check(KNOWN_FLOATING.every(k => knownSeen.has(k)), "every KNOWN_FLOATING entry still matches something (a fixed one must be removed from the list)");

console.log(failed ? `${failed} FAILED` : "all frontier sanity checks pass");
process.exit(failed ? 1 : 0);
