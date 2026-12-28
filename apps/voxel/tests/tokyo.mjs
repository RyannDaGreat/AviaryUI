// Tokyo (src/game/tokyo/): the district's numbers, era gating, its place beside Kyoto, the demo start, and one generated district: crowd, neon, vending machines, a konbini, a rail line with
// trains, a tower with a ladder, a shrine and a lantern alley. Run: node tests/tokyo.mjs     Exit code 1 on a failure. Generating one district takes about half a minute.
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {GenWorld} from "../src/game/genworld.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ERA_TOKYO, ERA_KYOTO, CURRENT_ERA} from "../src/game/world/era.js";
import {HALF, TALLEST, TOWER_H, TOWER_AT, BLOCK_SPANS, AXIS, axisOf, cellKind, MAX_STOREYS, viewOf} from "../src/game/tokyo/layout.js";
import {paintCell, furnitureAt} from "../src/game/tokyo/streets.js";
import {lotsOf, roofHeight, faceCells, SIDES, vendingSpots} from "../src/game/tokyo/buildings.js";
import {towerHalf, BASE_HALF} from "../src/game/tokyo/tower.js";
import {pierCells, CARS, CAR_LEN} from "../src/game/tokyo/station.js";
import {crowdSpots, CROSSING_PEOPLE} from "../src/game/tokyo/folk.js";
import {TOKYO_DEMOS} from "../src/game/tokyo/demos.js";
import {T} from "../src/game/tokyo/palette.js";
import {rotateOffset} from "../src/game/structures/kit.js";
import {checkDemoStart} from "../src/game/arrival.js";
import {PLAYER} from "../src/game/player.js";
import {LiteWorld, landY} from "./lite_world.mjs";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

/** The cells of the survey, as the planner indexes them. */
const CELLS = Array.from({length: 64}, (_, i) => [(i % 8) - 4, Math.floor(i / 8) - 4]);
const SEED = "penguin";
/** A Tokyo is planned this far from its Kyoto's middle at least, and at most (plan.js: the two radii and a gap, then a band): generous test bounds. */
const NEAR_MIN = 250, NEAR_MAX = 800;

// layout: the grid, the blocks, the doctest-style examples
check(AXIS.length === 5 && BLOCK_SPANS.length === 6 && BLOCK_SPANS[0][0] === -HALF && BLOCK_SPANS[5][1] === HALF, "layout: five streets each way, six blocks each way");
check(JSON.stringify(BLOCK_SPANS) === "[[-100,-82],[-70,-46],[-34,-9],[9,34],[46,70],[82,100]]", "layout: the block spans");
check(cellKind(0, 0) === "road" && cellKind(8, 30) === "walk" && cellKind(20, 20) === "block" && cellKind(20, 0) === "road", "layout: cell kinds");
check(axisOf(-37).kind === "road" && axisOf(-36).kind === "walk" && axisOf(9).kind === "block" && axisOf(8).kind === "walk", "layout: lane and avenue widths");
check(towerHalf(0) === BASE_HALF && towerHalf(34) === 1 && towerHalf(50) === 1 && towerHalf(16) === 4, "tower: half width profile");
check(paintCell(20, 20) === T.paving && paintCell(1, 1) === T.line && paintCell(2, -7) === T.line && paintCell(3, -7) === T.asphalt && paintCell(9, 3) === T.asphalt, "streets: paint of paving, scramble diagonal and crosswalk");
check(furnitureAt(8, 8, 1) === "signal" && furnitureAt(0, 0, 1) === null, "streets: furniture");
check(roofHeight(1) === 5 && roofHeight(MAX_STOREYS) + 1 + 6 + 2 <= TALLEST, `buildings: the tallest roof gear (${roofHeight(MAX_STOREYS) + 7}) stays under the tower's ${TALLEST}`);
const viewA = viewOf(100, 200, 0, 50), viewB = viewOf(100, 200, 1, 50);
check(viewA.x === 100.5 && viewA.z === 230.5 && viewA.yaw === 0 && viewB.x === 70.5, "layout: the arrival, turned with the district");

// lots: the special blocks and the lot rules
const seedOf = 12345;
const all = BLOCK_SPANS.flatMap((_, i) => BLOCK_SPANS.map((__, j) => lotsOf(i, j, seedOf)));
const lots = all.flat();
check(all.filter(l => l.length === 0).length === 2, "lots: two blocks hold no lots (the tower park and the lantern alley)");
check(lots.filter(l => l.konbini).length === 1, "lots: one konbini lot");
check(lots.filter(l => l.screen.length === 2).length === 4, "lots: four crossing-corner lots carry screens");
check(lots.every(l => l.storeys >= 1 && l.storeys <= MAX_STOREYS && l.u1 - l.u0 >= 6 && l.v1 - l.v0 >= 6), "lots: every lot is at least 7 blocks each way and at most MAX_STOREYS tall");
const overlap = lots.some((a, i) => lots.some((b, j) => i < j && a.u0 <= b.u1 && b.u0 <= a.u1 && a.v0 <= b.v1 && b.v0 <= a.v1));
check(!overlap, "lots: no two lots overlap");
check(lots.every(l => SIDES.every(s => faceCells(l, s).length >= 7)), "lots: every face has at least 7 cells");
check(all.every(ls => vendingSpots(...[ls[0] ?? {u0: 0, v0: 0, u1: 9, v1: 9, seed: 1}, ls]).every(s => cellKind(s.u, s.v) === "walk")), "lots: vending machines stand only on sidewalk cells");
check(pierCells().every(([u, v]) => cellKind(u, v) === "walk"), "station: every pier stands on a sidewalk cell");

// the crowd, as numbers
const spots = crowdSpots(114647032, all);
check(spots.length > 400 && spots.length < 900, `folk: ${spots.length} people planned`);
check(new Set(spots.map(s => `${s.u},${s.v}`)).size === spots.length, "folk: no two people share a cell");
check(spots.filter(s => s.zone === "crossing").length === CROSSING_PEOPLE, `folk: ${CROSSING_PEOPLE} on the crossing`);
check(spots.every(s => !furnitureAt(s.u, s.v, 114647032)) && spots.every(s => Math.abs(s.u) <= HALF && Math.abs(s.v) <= HALF), "folk: nobody inside a pole or a tree, all inside the district");
const near = r => spots.filter(s => Math.hypot(s.u, s.v) <= r).length;
console.log(`folk: ${near(40)} people within 40 blocks of the middle of the crossing (the radius at which they become real), ${near(72)} within 72`);

// era gating, and Tokyo beside Kyoto
const old = createTerrain(SEED, ERA_TOKYO - 1), now = createTerrain(SEED, ERA_TOKYO);
check(CELLS.every(([ix, iz]) => planAt(old, "tokyo", ix, iz) === null), "era: no Tokyo plan in any of 64 cells of an era before Tokyo");
check(CURRENT_ERA >= ERA_TOKYO && ERA_TOKYO > ERA_KYOTO, "era: a new world is a Tokyo world, after Kyoto's era");
const plans = CELLS.map(([ix, iz]) => [ix, iz, planAt(now, "tokyo", ix, iz)]).filter(p => p[2]);
check(plans.length > 0, `era: ${plans.length} Tokyo plans in 64 cells of an era ${ERA_TOKYO} world`);
const beside = plans.every(([ix, iz, p]) => { const k = planAt(now, "kyoto", ix, iz); const d = k && Math.hypot(p.spec.x - k.centre[0], p.spec.z - k.centre[1]); return k && d >= NEAR_MIN && d <= NEAR_MAX; });
check(beside, "place: every Tokyo is in a cell with a Kyoto, between 250 and 800 blocks from it");
check(CELLS.filter(([ix, iz]) => !planAt(now, "kyoto", ix, iz)).every(([ix, iz]) => planAt(now, "tokyo", ix, iz) === null), "place: a cell with no Kyoto has no Tokyo");
const rects = plans.flatMap(([ix, iz, p]) => [p.rect, planAt(now, "kyoto", ix, iz).rect]);
const touching = rects.some((a, i) => rects.some((b, j) => i < j && a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]));
check(!touching, "place: no Tokyo touches a Kyoto or another Tokyo");
const again = planAt(createTerrain(SEED, ERA_TOKYO), "tokyo", plans[0][0], plans[0][1]);
check(JSON.stringify(again.spec) === JSON.stringify(plans[0][2].spec), "era: the plan is the same on a second run");

// the demo's site is a real plan, and its start passes the start checker
const demo = TOKYO_DEMOS[0], p = demo.spec.player;
const site = plans.map(x => x[2]).find(pl => Math.abs(pl.view.x - p.x) < 1 && Math.abs(pl.view.z - p.z) < 1);
check(!!site && site.L === p.y - 1 && site.rot === 3, "demo: a plan stands at the demo's site with its ground height and turn");
if (site) {
  const world = new LiteWorld(demo.spec.seed, [], demo.spec.era);
  const ground = landY(world, p.x, p.y, p.z);
  const r = checkDemoStart({getBlock: (a, b, c) => world.getBlock(a, b, c), blocks, feet: [p.x, ground, p.z], eyeHeight: PLAYER.eye, yaw: p.yaw, pitch: p.pitch, flying: false, subject: demo.subject, fov: 75, aspect: 1280 / 720});
  check(r.problems.length === 0 && Math.abs(ground - p.y) <= 1.5, `demo: start is clean (${r.problems.join("; ") || "no problems"}), ground ${ground}`);
}

// one generated district
const plan = site ?? plans[0][2], {x, z, rot, L} = plan.spec;
const gen = createTerrain(SEED, ERA_TOKYO), w = new GenWorld(gen, []);
const t0 = Date.now(), spawnList = [], columnMs = [];
for (let cx = plan.rect[0] >> 4; cx <= plan.rect[2] >> 4; cx++) for (let cz = plan.rect[1] >> 4; cz <= plan.rect[3] >> 4; cz++) {
  const t = performance.now();
  const col = gen.generateColumn(cx, cz, []);
  columnMs.push(performance.now() - t);
  w.columns.set(`${cx},${cz}`, col.blocks); spawnList.push(...col.spawns);
}
columnMs.sort((a, b) => a - b);
console.log(`generated the district in ${Date.now() - t0} ms (${columnMs.length} columns, median ${columnMs[columnMs.length >> 1].toFixed(0)} ms, slowest ${columnMs.at(-1).toFixed(0)} ms)`);
/** Query. The block at a local cell and height above the plateau. */
const at = (u, dy, v) => { const [du, dv] = rotateOffset(u, v, rot); return w.getBlock(x + du, L + dy, z + dv); };
const people = spawnList.filter(s => s.kind === "gnome");
check(people.length >= spots.length, `district: ${people.length} gnome spawn points (${spots.length} in the crowd, the rest in shops, bars and the shrine)`);
const feet = people.filter(s => { const g = w.getBlock(Math.floor(s.x), Math.floor(s.y) - 1, Math.floor(s.z)); return g !== 0 && blocks[g].solid; });
check(feet.length === people.length, `district: all ${people.length} people stand on a solid block (${feet.length})`);
const headroom = people.filter(s => w.getBlock(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z)) === 0 && w.getBlock(Math.floor(s.x), Math.floor(s.y) + 1, Math.floor(s.z)) === 0);
check(headroom.length === people.length, `district: all ${people.length} people have two free blocks to stand in (${headroom.length})`);
check(at(0, 0, 0) === T.line || at(0, 0, 0) === T.asphalt, "district: the crossing is paved");
let neon = 0, vend = 0, ladders = 0, tracks = 0, lit = 0, top = 0, fridge = 0;
const NEON_SET = new Set([ID.crystal_rose, ID.crystal_teal, ID.crystal_violet, ID.crystal_azure, ID.crystal_jade, ID.crystal_amber, ID.siren_red, ID.siren_blue]);
for (let u = -HALF; u <= HALF; u++) for (let v = -HALF; v <= HALF; v++) {
  const [du, dv] = rotateOffset(u, v, rot);
  for (let y = L + 1; y <= L + TALLEST + 6; y++) {
    const b = w.getBlock(x + du, y, z + dv);
    if (b === 0) continue;
    if (y > top) top = y;
    if (NEON_SET.has(b)) neon++; else if (b === ID.window_lit) lit++;
    else if (b >= ID.lim_vending_lo_n && b <= ID.lim_vending_hi_w) vend++;
    else if (b >= ID.ladder_n && b <= ID.ladder_w) ladders++;
    else if (b === T.track) tracks++;
    else if (b === T.fridge) fridge++;
  }
}
check(neon > 1500, `district: ${neon} neon blocks (signs, screens, lights)`);
check(lit > 3000, `district: ${lit} lit window blocks`);
check(vend >= 20 && vend % 2 === 0, `district: ${vend} vending machine blocks (two high)`);
const trainCells = 2 * CARS * CAR_LEN;
check(tracks === 2 * (2 * HALF + 1) - trainCells, `district: ${tracks} track blocks (two lines the width of the district, less the ${trainCells} cells the two trains stand on)`);
check(fridge >= 8, `district: the konbini fridge wall (${fridge} blocks)`);
check(ladders > 100, `district: ${ladders} ladder blocks (the towers' shafts and the lattice tower)`);
check(top - L <= TALLEST + 1 && top - L >= TALLEST - 1, `district: the highest block is ${top - L} above the plateau (the antenna light, ${TALLEST})`);
const [tu, tv] = TOWER_AT;
check(at(tu, TOWER_H + 2, tv) === ID.siren_red && at(tu, 30, tv) !== 0, "district: the lattice tower's red light on top and its mast below");
check(at(tu, 1, tv + 1) >= ID.ladder_n && at(tu, 1, tv + 1) <= ID.ladder_w, "district: the lattice tower's ladder starts in the foot hall");
const [su] = [-58];
check(at(su, 1, 60) === T.flag || at(su, 0, 60) === T.flag, "district: the shrine's path");
console.log(failed ? `${failed} failed` : "tokyo: ok");
process.exit(failed ? 1 : 0);
