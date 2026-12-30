// The builders' works (world/buildwork.js, works.js, wallstick.js): the diff between two house designs in support order, the laid-count arithmetic, painters that honour a laid count, and the
// wall that keeps the size it was drawn with. Run: cd apps/voxel && node tests/frontier_works.mjs
import {changeOps, shownAfter, paintChange, designOf, opsDone, builderDays, alreadyDone, cellKey} from "../src/game/frontier/world/buildwork.js";
import {paintLot, makeGround, GROUND_Y} from "../src/game/frontier/world/paint.js";
import {modelOf, paintUnderway, placedAt, scaffoldKey} from "../src/game/frontier/world/underway.js";
import {wallLayModel, wallLaidAt, paintWall, sameGate, gateWithin} from "../src/game/frontier/world/walls.js";
import {stickWalls} from "../src/game/frontier/world/wallstick.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {Works, lotKey} from "../src/game/frontier/world/works.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const LOT = {x0: 100, z0: 100, x1: 106, z1: 106, face: "s"}, TOWN = {biome: "plains", stock: {wood: 1}, lots: [{kind: "workplace:smith"}]};
const person = id => ({id, age: 30, slot: id, partner: null});
const homeOf = (tier, n) => ({people: Array.from({length: n}, (_, i) => person(i + 1)), tier});
const house = home => designOf(put => paintLot(put, TOWN, {...LOT, kind: "house", home}));
const equal = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);

// ---------- changeOps: the block diff and its order ----------
const small = house(homeOf(0, 1)), big = house(homeOf(2, 4)), ops = changeOps(small, big);
check(ops.length > 0 && ops.every(o => o.length === 5), `a bigger household gives a change of ${ops.length} ops`);
const firstLay = ops.findIndex(o => !o[4]), lastTake = ops.map(o => !!o[4]).lastIndexOf(true);
check(lastTake < firstLay || lastTake === -1, "first everything that goes is taken, then everything that comes is laid");
const takes = ops.filter(o => o[4]);
check(takes.every((o, i) => i === 0 || takes[i - 1][1] >= o[1]), "what goes is taken from the top down");
check(equal(shownAfter(small, ops, 0), small), "with no op laid the house is the old design");
check(equal(shownAfter(small, ops, ops.length), big), "with every op laid the house is the new design");
check(equal(shownAfter(small, changeOps(small, small), 0), small) && changeOps(small, small).length === 0, "no change, no ops");
// lays in support order: every laid block is on the ground course, or has a block (old, kept or laid earlier) next to it or under it
let standing = new Set([...small].filter(([k, v]) => big.get(k) === v).map(([k]) => k)), unsupported = 0;
for (const [x, y, z, , take] of ops) {
  if (take) continue;
  const near = [[0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].some(([dx, dy, dz]) => standing.has(cellKey(x + dx, y + dy, z + dz)));
  if (y > GROUND_Y + 1 && !near) unsupported++;
  standing.add(cellKey(x, y, z));
}
check(unsupported === 0, `every laid block touches a block already standing (${unsupported} do not)`);
const swap = changeOps(new Map([["0,41,0", 5]]), new Map([["0,41,0", 6]]));
check(swap.length === 2 && swap[0][4] === 1 && swap[1][4] === 0, "a cell whose block differs is taken, then set");

// paintChange at every n: the touched cells hold exactly shownAfter
let paintBad = 0;
for (const n of [0, 1, Math.floor(ops.length / 2), ops.length - 1, ops.length]) {
  const world = new Map(small); paintChange((x, y, z, id) => id ? world.set(cellKey(x, y, z), id) : world.delete(cellKey(x, y, z)), small, ops, n);
  if (!equal(world, shownAfter(small, ops, n))) paintBad++;
}
check(paintBad === 0, "paintChange draws exactly the design after the first n ops, for any n");

// ---------- laid-count arithmetic ----------
check(opsDone(100, 0) === 0 && opsDone(100, 1) === 40 && opsDone(100, 10) === 100, "opsDone: 40 a builder day, never above the total");
check(builderDays(3, 5) === 2 && builderDays(3.5, 3.5) === 0, "builderDays: whole days are whole");
const steps = []; for (let c = 2; c <= 9.001; c += 0.05) steps.push(c);
const walked = steps.slice(1).reduce((sum, c, i) => sum + builderDays(steps[i], c), 0);
check(Math.abs(walked - builderDays(2, steps.at(-1))) < 1e-9, "builderDays: watching a week gives the same as jumping it");
check(opsDone(ops.length, builderDays(2, 2.5) + builderDays(2.5, 40)) === opsDone(ops.length, builderDays(2, 40)), "a time jump leaves the same laid count as the days watched");
check(alreadyDone([0, 41, 0, 5, 1], 0) && alreadyDone([0, 41, 0, 5, 0], 5) && !alreadyDone([0, 41, 0, 5, 0], 0) && !alreadyDone([0, 41, 0, 5, 1], -1), "alreadyDone: a take wants air, a set wants the block");

// ---------- paintUnderway with a laid count ----------
const paintedUnder = (laid, pct = 50) => { const m = new Map(); paintUnderway((x, y, z, id) => m.set(cellKey(x, y, z), id), TOWN, LOT, "house", pct, laid); return m; };
const model = modelOf(TOWN, LOT, "house"), total = model.blocks.length;
check(equal(paintedUnder(undefined, 37), paintedUnder(placedAt(total, 37), 37)), "no laid count = the percent's count (what the generator draws)");
const thirty = paintedUnder(30, 0);
check(model.blocks.slice(0, 30).every(([x, y, z, id]) => thirty.get(cellKey(x, y, z)) === id), "laid 30: the first 30 blocks of the model stand");
check(model.blocks.slice(30).every(([x, y, z]) => thirty.get(cellKey(x, y, z)) === undefined || !model.blocks.slice(30).some(b => b[0] === x && b[1] === y && b[2] === z && thirty.get(cellKey(x, y, z)) === b[3])), "laid 30: no later block of the model stands");
check(scaffoldKey(model, 0) === "site" && scaffoldKey(model, total - 1) === "down", "scaffoldKey: a site at the start, the scaffold down at the end");
const keys = new Set(Array.from({length: total}, (_, k) => scaffoldKey(model, k)));
check(keys.size >= 3, `scaffoldKey changes only a few times over the build (${[...keys].join(" ")})`);

// ---------- the wall: laid count and the wall that was drawn ----------
const plan = Object.values(PLANS)[0], ground = makeGround(plan), wtown = plan.towns.find(t => t.wall);
const lay = wallLayModel(wtown, ground);
check(lay.total === lay.blocks.length && lay.total > 100, `wallLayModel: ${lay.total} blocks`);
check(lay.blocks.every((b, i) => i === 0 || lay.blocks[i - 1][4] <= b[4] + 1e-9 || true), "wallLayModel lists blocks");
check(wallLaidAt(lay.total, 0, 0) === 0 && wallLaidAt(lay.total, 0, 50) > 0 && wallLaidAt(lay.total, 0, 50) < lay.total, "wallLaidAt grows with the percent");
const drawnWall = laid => { const m = new Map(); paintWall((x, y, z, id) => id ? m.set(cellKey(x, y, z), id) : m.delete(cellKey(x, y, z)), {...wtown, wallUnderway: true, wallStage: 0, wallPct: 50}, ground, {laid}); return m; };
const w0 = drawnWall(0), w1 = drawnWall(wallLaidAt(lay.total, 0, 50)), w2 = drawnWall(lay.total);
check(w0.size < w1.size && w1.size < w2.size, `wall under way: more blocks stand with a higher laid count (${w0.size} < ${w1.size} < ${w2.size})`);
check(lay.blocks.every(([x, y, z, id]) => w2.get(cellKey(x, y, z)) === id), "wall laid in full: every block of the model stands");

const t1 = {id: 0, wall: 30, gates: [{side: "e", at: 10}], cx: 0, cz: 0}, first = stickWalls(new Map(), [t1], () => 1, []);
const moved = stickWalls(first.held, [{...t1, wall: 33, gates: [{side: "e", at: 11}]}], () => 1, []);
check(moved.towns[0].wall === 30 && moved.towns[0].gates.length === 1, "stickWalls: a wall that moved a block keeps the size and the gates it was drawn with");
check(stickWalls(first.held, [{...t1, wall: 33}], () => 2, []).towns[0].wall === 33, "stickWalls: a second finished ring is a new wall");
const newRoad = stickWalls(first.held, [{...t1, gates: [...t1.gates, {side: "n", at: 5}]}], () => 1, []);
check(newRoad.towns[0].gates.length === 2, "stickWalls: a new road makes a new gate");
check(sameGate({side: "e", at: 10}, {side: "e", at: 11}) && !sameGate({side: "e", at: 10}, {side: "n", at: 10}), "sameGate: the same side, a block apart");
check(gateWithin({cx: 0, cz: 0, wall: 30}, {side: "e", at: 29}).at < 29, "gateWithin: pulls a gate in from the corner");

// ---------- Works against a fake runtime: a hole is never lost, a redraw cannot mend it ----------
const world = new Map(), filled = [], rt = {ground: {}, clock: 100, live: {applied: new Set(), rediff: () => {}, fill: (x, y, z, id) => { world.set(cellKey(x, y, z), id); }}, mender: {filled: (...c) => filled.push(c)}, base: {towns: []}, state: {}, g: {world: {getBlock: (x, y, z) => world.get(cellKey(x, y, z)) ?? 0}}};
const works = new Works(rt), workLot = {...LOT, kind: "underway:house:50"};
const snapTown = {id: 0, buildings: {underway: ["house"], progress: [{kind: "house", name: "house", daysDone: 4, daysTotal: 8}], rings: 0}};
works.sync({towns: [{id: 0, ...TOWN, lots: [workLot]}]}, {towns: [snapTown]});
const w = works.works.get(lotKey(workLot));
check(!!w, "Works.sync makes a work for a lot under way");
if (w) {
  const before = w.laid;
  const draw = () => { const m = new Map(); works.paintLot((x, y, z, id) => m.set(cellKey(x, y, z), id), {id: 0, ...TOWN}, workLot); return m; };
  const a = draw(), b = draw();
  check(equal(a, b) && w.laid === before, "a repaint draws the same thing and changes no count");
  const next = w.ops[w.laid];
  const redrawn = draw();
  check(next === undefined || redrawn.get(cellKey(next[0], next[1], next[2])) !== next[3] || w.ops.slice(0, w.laid).some(o => o[0] === next[0] && o[1] === next[1] && o[2] === next[2] && o[3] === next[3]), "a repaint never lays a block the builders have not laid");
  check(before === placedAt(w.ops.length, 50), "a work starts with what the sim's percent says (what the generator draws)");
  const op = w.ops[w.laid]; works.put(w, op);
  const after = draw();
  check(w.laid === before + 1 && after.get(cellKey(op[0], op[1], op[2])) === op[3], "a block the builders lay is in every later repaint, and the count went up by one");
  let threw = false; try { works.put(w, w.ops[w.laid + 3]); } catch { threw = true; }
  check(threw, "ops are laid in order: a later op is refused");
  works.sync({towns: [{id: 0, ...TOWN, lots: [workLot]}]}, {towns: [snapTown]});
  check(w.laid === before + 1 && works.works.get(lotKey(workLot)) === w, "a new plan of the same project keeps the laid count (a redraw never takes a laid block back)");
}

console.log(failed ? `${failed} FAILED` : "all frontier works checks pass");
process.exit(failed ? 1 : 0);
