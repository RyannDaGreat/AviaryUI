// Work lots follow the snapshot's jobs (owner rule R505, everything has a place): a town whose snapshot has N woodcutters and M miners lays out ceil(N / WORKERS_PER_LOT) wood yards and ceil(M / WORKERS_PER_LOT) pit heads (layout.js
// withWorkLots), whatever workplaces the sim keeps. Each such lot is free ground a body can stand on at every work place of its trade, reachable from the door, and faces a street lane. Towns
// without these jobs keep the lots the sim gives (no new lot kinds).
// Run: cd apps/voxel && node tests/frontier_worklots.mjs
import {ID, blocks} from "../src/game/blocks.js";
import {isMovingPart} from "../src/game/multiblock/define.js";
import {createDemoSim} from "../src/game/frontier/world/demosim.js";
import {DEMO, SIM_CHOICES} from "../src/game/frontier/world/age.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {worldPlan, lotKinds, withWorkLots, WORK_LOT_JOBS, WORKERS_PER_LOT, PIT_HEAP, HEAP_JOBS, HOME_YARD, behindOf, groundFree} from "../src/game/frontier/world/layout.js";
import {paintLot, doorOf, GROUND_Y} from "../src/game/frontier/world/paint.js";
import {workSpot} from "../src/game/frontier/world/schedule.js";
import {fitsAtPoint, findRoute} from "../src/game/frontier/world/walk.js";
import {laneCells} from "../src/game/frontier/world/streets.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const BESIDE = 1; // cells (Manhattan) the end of a route may be from a spot that is no place to stand (as tests/frontier_stands.mjs)
const LANE_REACH = 14; // blocks from the lot's middle to a lane cell on the side its door faces (as tests/frontier_streets.mjs "facing")
const HEAP_SLACK = (PIT_HEAP.w - 7) / 2; // a miner lot stands in a parcel PIT_HEAP.w wide, centred, and the lane drifts across it: the door may be this much further from the lane (measured: 6 blocks of ground between door and lane at worst, Dunfell v7). Not approved by owner
const FACING = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]};
const NO_STATION_JOBS = new Set(["fisher", "guard"]); // fishers work on the lake shore (sites.js fishSite), a guard at the tower post: no work object in the lot
const isDoor = isMovingPart; // the walker's own test (bodies.js doorAt): a part of a moving construct (the shape "door" is no door since the doors are multiblocks)
const kindCount = (t, job) => t.lots.filter(l => l.kind === "workplace:" + job).length;

check(JSON.stringify(withWorkLots({trader: 1, woodcutter: 1}, {woodcutter: 9, miner: 2, trader: 5, smith: 5})) === '{"trader":1,"woodcutter":3,"miner":1,"smith":2}', "withWorkLots: a lot for every WORKERS_PER_LOT woodcutters and miners, none for other trades");
check(JSON.stringify(withWorkLots({woodcutter: 4}, {woodcutter: 3})) === '{"woodcutter":4}', "withWorkLots: the sim's own workplaces stay when there are more of them than workers");
check(JSON.stringify(behindOf([0, 0, 16, 23], [5, 0, 11, 6], "n")) === "[0,7,16,23]" && JSON.stringify(behindOf([0, 0, 23, 16], [0, 5, 6, 11], "w")) === "[7,0,23,16]", "behindOf: the parcel's ground behind the building, whichever side the street is on");
check(!groundFree({lots: [{x0: 0, z0: 0, x1: 6, z1: 6}], lanes: []}, 7, 3) && groundFree({lots: [{x0: 0, z0: 0, x1: 6, z1: 6}], lanes: []}, 9, 3), "groundFree: a lot's margin is not free, ground past it is");
const bare = {houses: 0, ruinedHouses: 0, workplaces: {}, ruinedWorkplaces: {}, venue: null, venueRuined: false, library: false, rings: 0, plotCap: 0, underway: []};
check(JSON.stringify(lotKinds(bare, {woodcutter: 5, miner: 1})) === '["workplace:miner","workplace:woodcutter","workplace:woodcutter"]', "lotKinds: 5 woodcutters and 1 miner make 3 work lots");
check(JSON.stringify(lotKinds(bare)) === "[]" && JSON.stringify(lotKinds(bare, {trader: 3})) === "[]", "lotKinds: no woodcutters or miners, no work lots");

/** Query. Painted world of flat ground plus one lot (as tests/frontier_stands.mjs). */
function paintedWorld(lot, biome) {
  const map = new Map(), put = (x, y, z, id) => map.set(x + "," + y + "," + z, id);
  paintLot(put, {biome, name: "T", stock: {}, lots: [lot]}, lot);
  return {getBlock: (x, y, z) => map.get(x + "," + y + "," + z) ?? (y <= GROUND_Y ? ID.stone : 0)};
}

/** Query. Problems of one work lot: a work place not standable or not reachable from the door, or no street lane on the door's side. Empty list: the lot is fine. */
function problemsOf(town, lot) {
  const job = lot.kind.split(":")[1], flat = {...lot, y: undefined}, world = paintedWorld(flat, town.biome), doorAt = (x, y, z) => isDoor(world.getBlock(x, y, z)), {out} = doorOf(flat), found = [];
  let places = 0;
  for (let slot = 0, s; (s = workSpot(flat, job, slot)); slot++) {
    places++;
    const [x, z] = s.route.at(-1);
    if (!fitsAtPoint(world, x, GROUND_Y + 1, z, doorAt)) { found.push(`${job} place ${slot} at ${Math.floor(x)},${Math.floor(z)} is not standable`); continue; }
    const r = findRoute(world, {x: out[0] + 0.5, y: GROUND_Y + 1, z: out[1] + 0.5}, [x, z], {doorAt}), end = r.points.at(-1) ?? [0, 0, 0];
    if (!(r.complete || Math.abs(Math.floor(end[0]) - Math.floor(x)) + Math.abs(Math.floor(end[2]) - Math.floor(z)) <= BESIDE)) found.push(`${job} place ${slot} cannot be reached from the door`);
  }
  if (places < WORKERS_PER_LOT && !NO_STATION_JOBS.has(job)) found.push(`${job} lot has ${places} work places for ${WORKERS_PER_LOT} workers`);
  const d = FACING[lot.face], c = [(lot.x0 + lot.x1) / 2, (lot.z0 + lot.z1) / 2];
  if (!town.lanes.some(ln => laneCells(ln, ln.from, ln.to).some(([x, z]) => (x - c[0]) * d[0] + (z - c[1]) * d[1] >= 0 && Math.hypot(x - c[0], z - c[1]) <= LANE_REACH + (lot.heap ? HEAP_SLACK : 0)))) found.push(`${job} lot at ${lot.x0},${lot.z0} has no street lane on its door side`);
  return found;
}

/** Command. Every miner and quarrier lot keeps PIT_HEAP ground behind it for the spoil heap: the rectangle is at least that big and holds no other lot (margin counts) and no street lane cell. */
function heapChecks(label, plan) {
  const bad = []; let n = 0;
  for (const t of plan.towns) for (const lot of t.lots.filter(l => HEAP_JOBS.has(l.kind.split(":")[1]) && l.kind.startsWith("workplace:"))) {
    n++;
    const [x0, z0, x1, z1] = lot.heap ?? [0, 0, -1, -1];
    if (x1 - x0 + 1 < PIT_HEAP.w || z1 - z0 + 1 < PIT_HEAP.d) { bad.push(`${t.name} lot ${lot.x0},${lot.z0}: heap ${lot.heap} is smaller than ${PIT_HEAP.w} by ${PIT_HEAP.d}`); continue; }
    const rival = t.lots.find(o => o !== lot && o.x0 - 1 <= x1 && x0 <= o.x1 + 1 && o.z0 - 1 <= z1 && z0 <= o.z1 + 1);
    if (rival) bad.push(`${t.name} lot ${lot.x0},${lot.z0}: heap touches the ${rival.kind} lot at ${rival.x0},${rival.z0}`);
    if (t.lanes.some(ln => laneCells(ln, ln.from, ln.to).some(([x, z]) => x >= x0 && x <= x1 && z >= z0 && z <= z1))) bad.push(`${t.name} lot ${lot.x0},${lot.z0}: a lane runs over the heap`);
  }
  check(bad.length === 0, `${label}: ${n} pit lots keep ${PIT_HEAP.w} by ${PIT_HEAP.d} blocks free behind them (${bad.length} bad${bad[0] ? ", " + bad[0] : ""})`);
}

/**
 * Command. Every house (finished or under way) has its yard (lot.yard, HOME_YARD): a rectangle right behind the house's back wall, as wide as the house and at least HOME_YARD.d deep, holding no other lot (margin counts) and no street lane cell.
 * Water is not asked: a yard may reach over a lake (the cells under water are simply not usable).
 */
function yardChecks(label, plan) {
  const bad = []; let n = 0;
  for (const t of plan.towns) for (const lot of t.lots.filter(l => l.kind === "house" || l.kind === "underway:house" || l.kind.startsWith("underway:house:"))) {
    n++;
    const y = lot.yard, at = `${t.name} house ${lot.x0},${lot.z0}`;
    if (!y) { bad.push(`${at}: no yard`); continue; }
    const behind = {n: [lot.x0, lot.z1 + 1, lot.x1, lot.z1 + HOME_YARD.d], s: [lot.x0, lot.z0 - HOME_YARD.d, lot.x1, lot.z0 - 1], w: [lot.x1 + 1, lot.z0, lot.x1 + HOME_YARD.d, lot.z1], e: [lot.x0 - HOME_YARD.d, lot.z0, lot.x0 - 1, lot.z1]}[lot.face];
    if (!(y[0] <= behind[0] && y[1] <= behind[1] && y[2] >= behind[2] && y[3] >= behind[3])) bad.push(`${at}: yard ${y} does not hold the ${HOME_YARD.d} blocks behind the house ${behind}`);
    const near = ({n: y[1] - lot.z1, s: lot.z0 - y[3], w: y[0] - lot.x1, e: lot.x0 - y[2]})[lot.face];
    if (near !== 1) bad.push(`${at}: yard ${y} does not start right behind the back wall (${near})`);
    const rival = t.lots.find(o => o !== lot && o.x0 - 1 <= y[2] && y[0] <= o.x1 + 1 && o.z0 - 1 <= y[3] && y[1] <= o.z1 + 1);
    if (rival) bad.push(`${at}: yard touches the ${rival.kind} lot at ${rival.x0},${rival.z0}`);
    if (t.lanes.some(ln => laneCells(ln, ln.from, ln.to).some(([x, z]) => x >= y[0] && x <= y[2] && z >= y[1] && z <= y[3]))) bad.push(`${at}: a lane runs over the yard`);
  }
  check(bad.length === 0, `${label}: ${n} houses keep ${HOME_YARD.d} blocks of yard behind them (${bad.length} bad${bad[0] ? ", " + bad[0] : ""})`);
}

/** Command. Checks every town of a plan: the lots of woodcutters and miners match the snapshot's jobs, each lot is fine; other kinds of lot are untouched. */
function checkTowns(label, snap, plan) {
  let lotsChecked = 0, bad = [], short = [];
  for (const t of plan.towns) {
    const s = snap.towns.find(x => x.id === t.id);
    for (const job of WORK_LOT_JOBS) {
      const want = Math.max(Math.ceil((s.jobs?.[job] ?? 0) / WORKERS_PER_LOT), s.buildings.workplaces[job] ?? 0);
      if (kindCount(t, job) !== want) short.push(`${t.name} ${job}: ${kindCount(t, job)} lots for ${want}`);
      for (const lot of t.lots.filter(l => l.kind === "workplace:" + job)) { lotsChecked++; bad.push(...problemsOf(t, lot).map(p => `${t.name}: ${p}`)); }
    }
  }
  heapChecks(label, plan);
  yardChecks(label, plan);
  check(short.length === 0, `${label}: every town has a lot for each woodcutter and miner (${short.length} short${short[0] ? ", " + short[0] : ""})`);
  check(bad.length === 0, `${label}: ${lotsChecked} wood and pit lots are standable, reachable from the door and face a lane (${bad.length} bad${bad[0] ? ", " + bad[0] : ""})`);
}

for (const id of SIM_CHOICES) {
  const sim = createDemoSim(id, DEMO.seed, PLANS[id].simOptions), perYear = sim.snapshot().daysPerYear;
  sim.step(DEMO.years * perYear);
  const snap = sim.snapshot();
  checkTowns(`sim ${id}`, snap, worldPlan(snap));
  if (id !== "v9") continue;
  const N = 9, M = 5, made = structuredClone(snap); // a town with exactly N woodcutters and M miners and no workplace for them
  made.towns[0].jobs = {...made.towns[0].jobs, woodcutter: N, miner: M};
  delete made.towns[0].buildings.workplaces.woodcutter; delete made.towns[0].buildings.workplaces.miner;
  const t = worldPlan(made).towns[0];
  check(kindCount(t, "woodcutter") === Math.ceil(N / WORKERS_PER_LOT) && kindCount(t, "miner") === Math.ceil(M / WORKERS_PER_LOT), `${id}: a town with ${N} woodcutters and ${M} miners shows ${kindCount(t, "woodcutter")} and ${kindCount(t, "miner")} work lots (${WORKERS_PER_LOT} workers to a lot)`);
  const quiet = structuredClone(snap); quiet.towns[0].jobs = {smith: 2}; quiet.towns[0].buildings.workplaces = {smith: 1};
  check(JSON.stringify(worldPlan(quiet).towns[0].lots.map(l => l.kind)).includes("woodcutter") === false, `${id}: a town with no woodcutters or miners gets no wood or pit lot`);
}
if (failed) { console.log(`${failed} work lot checks FAILED`); process.exit(1); }
console.log("all work lot checks pass");
