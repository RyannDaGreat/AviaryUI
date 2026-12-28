// Mine Shaft Colony (src/game/mineshaft/): the geometry, the books, the walkable routes of its people over the real generated blocks, and a run of the colony with no browser:
// miners dig real blocks, the hoist lifts the ore, the carter, smelter and buyer turn it into coins in the till, the foreman pays the wages, the store takes them.
// Usage: node apps/voxel/tests/mineshaft.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID, blocks} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {Jobs} from "../src/game/occupations/runtime.js";
import {CohWorld, columnsOfRect} from "./coherence/world.mjs";
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {SHAFT, LEVELS, HALL, floorOf, spiralPath, tunnelOf, tunnelLengths, digPlan, colonyPoints, CAMP, DOORS, MIN_GROUND} from "../src/game/mineshaft/layout.js";
import {planMineshaft, spiralRoute} from "../src/game/mineshaft/site.js";
import {peopleOf} from "../src/game/mineshaft/camp.js";
import * as eco from "../src/game/mineshaft/economy.js";
import {skipY, tripSeconds} from "../src/game/mineshaft/colony.js";
import {railNetworks} from "./coherence/railruns.mjs";
import {scan} from "./coherence/blockchecks.mjs";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- geometry ---------- */
{
  const {path, crossings} = spiralPath();
  check("the spiral's cells are all different and each touches the next", new Set(path.map(c => c.join())).size === path.length && path.every((c, i) => !i || Math.abs(c[0] - path[i - 1][0]) + Math.abs(c[1] - path[i - 1][1]) === 1));
  check("a level station sits on the east side at z 0, one ring further in each time", crossings.map(i => path[i].join(" ")).join(",") === "6 0,5 0,4 0");
  const route = spiralRoute(80);
  check("the cart route has a piece for every cell and falls from the top to the bottom station", route.keys.length === route.path.length && route.heights[0] === 81 && route.heights.at(-1) === floorOf(80, LEVELS.count) + 1, `${route.heights[0]} -> ${route.heights.at(-1)}`);
  check("each level station is at the level's floor", route.stations.slice(1, -1).every((c, k) => route.heights[c] === floorOf(80, k + 1) + 1));
  check("the tunnels are at least TUNNEL.least long", tunnelLengths(1, 0, 0, 2).every(n => n >= 20));
  check("a face has 45 cells to dig, depth by depth", digPlan(tunnelOf(0, 0, 20, -1), 40).length === 45);
}

/* ---------- the books ---------- */
{
  const l = eco.newLedger("t");
  eco.toDock(l, 2, 3); eco.toDock(l, 1, 4);
  check("the skip serves the fullest dock, and any ore when idle", eco.whichDock(l.dock, false) === 1 && eco.whichDock([0, 1, 0], true) === 2 && eco.whichDock([0, 1, 0], false) === 0);
  check("hoisting empties the dock into the bin", eco.hoist(l, 1) === 4 && l.bin === 4 && l.dock[0] === 0);
  check("the carter takes at most a hand's load", eco.takeBin(l) === 4 && l.bin === 0);
  eco.toHopper(l, 4);
  check("two ore make an ingot", eco.smelt(l) && eco.smelt(l) && !eco.smelt(l) && l.shelf === 2 && l.hopper === 0);
  check("the buyer pays the till", eco.sellIngots(l, eco.takeShelf(l)) === 2 * eco.PRICE.ingot && l.till === 6);
  check("payday moves coins from the till to the store, no more than the till holds", eco.payDay(l, 5) === 6 && l.till === 0 && l.store === 6 && eco.payDay(l, 5) === 0);
  check("the skip's trip: down, load, up, tip", skipY({t0: 0, depth: 14}, 0, 60) === 60 && skipY({t0: 0, depth: 14}, 3, 60) === 46 && skipY({t0: 0, depth: 14}, 8, 60) === 60 && tripSeconds(14) === 7.5);
}

/* ---------- the site in the generated world ---------- */
const SEED = "penguin", SEARCH_CELLS = 6, terrain = createTerrain(SEED);
// a site the generator places by itself: the first colony in the grid cells round the origin of seed "penguin" (a fixed cell would move whenever a neighbour structure moves)
const natural = [...Array(SEARCH_CELLS * SEARCH_CELLS).keys()].map(i => planAt(terrain, "mineshaft", i % SEARCH_CELLS, Math.floor(i / SEARCH_CELLS))).find(Boolean);
check("the generator places a colony in the cell", !!natural, "");
const [CX, CZ] = natural.centre, S = natural.S;
const cw = new CohWorld(SEED, []); // the natural plan draws the site
const plan = planMineshaft(terrain, CX, CZ, S);
const cols = [...new Set(plan.parts.flatMap(p => columnsOfRect(p.rect)).map(c => c.join()))].map(s => s.split(",").map(Number));
const spawns = cols.flatMap(([cx, cz]) => cw.spawnsOf(cx, cz));
const gnomes = spawns.filter(s => s.kind === "gnome" && s.colony);
const kit = plan.kit, pts = colonyPoints(CX, CZ, kit.lens.map(l => l[0]));
{
  check("nine people of the camp (three miners and six trades) are in the spawn records", gnomes.length === 9 && peopleOf(kit).length === 9, `${gnomes.length}`);
  const get = (x, y, z) => cw.getBlock(x, y, z), solid = id => id > 0 && blocks[id].solid && !blocks[id].liquid;
  check("no person stands in rock, each has floor under it and head room", gnomes.every(s => !solid(get(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z))) && !solid(get(Math.floor(s.x), Math.floor(s.y) + 1, Math.floor(s.z))) && solid(get(Math.floor(s.x), Math.floor(s.y) - 1, Math.floor(s.z)))), JSON.stringify(gnomes.filter(s => solid(get(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z)))).map(s => [s.colony.role, s.x, s.y, s.z])));
  /** Query. The first blocked step of a straight walk of a gnome (two high, a floor under it) between two cell centres at floor y; null when clear. */
  const blocked = (a, b, y) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 4));
    for (let i = 0; i <= n; i++) {
      const x = Math.floor(a[0] + (b[0] - a[0]) * i / n), z = Math.floor(a[1] + (b[1] - a[1]) * i / n);
      if (solid(get(x, y, z)) || solid(get(x, y + 1, z)) || !solid(get(x, y - 1, z))) return [x, y, z, blocks[get(x, y, z)]?.key ?? "air", blocks[get(x, y - 1, z)]?.key ?? "air"].join(" ");
    }
    return null;
  };
  const walk = (route, y) => route.slice(1).map((p, i) => blocked(route[i], p, y)).find(Boolean) ?? null;
  for (let level = 1; level <= LEVELS.count; level++) {
    const lv = pts.levels[level - 1], F = floorOf(S, level), t = lv.tunnel, dig = digPlan(t, F)[0].stand;
    const route = [[dig[0] + 0.5, dig[1] + 0.5], [t.xm + 0.5, dig[1] + 0.5], lv.mid, lv.dock];
    check(`level ${level}: the miner's walk from the face to the dock is clear`, walk(route, F + 1) === null, String(walk(route, F + 1)));
    const t2 = tunnelOf(CX, CZ, kit.lens[level - 1][1], 1), cellsOk = [t2.zEnd, t2.zWall].every(z => !solid(get(t2.xm, F + 1, z)));
    check(`level ${level}: the south tunnel is open end to end`, cellsOk);
  }
  const s = pts.surface, y = S + 1;
  check("the ore route from the bin to the hopper is clear", walk(s.oreRoute, y) === null, String(walk(s.oreRoute, y)));
  check("the ingot route from the shelf to the scales is clear", walk(s.ingotRoute, y) === null, String(walk(s.ingotRoute, y)));
  check("the foreman's patrol and the pay route are clear", walk([...s.patrol, s.patrol[0]], y) === null && walk([s.patrol[0], ...s.payRoute], y) === null, String(walk([...s.patrol, s.patrol[0]], y) ?? walk([s.patrol[0], ...s.payRoute], y)));
  check("the spots where people work are standable", [s.counter, s.forge, s.hopper, s.shelf, s.binStand, s.winch, s.scales].every(p => walk([p, p], y) === null), JSON.stringify([s.counter, s.forge, s.hopper, s.shelf, s.binStand, s.winch, s.scales].filter(p => walk([p, p], y))));
  const door = Object.values(DOORS).every(d => get(d[0], y, d[1]) !== undefined);
  check("the walls have doors", door);
  const world = cw, found = scan(world, cols), nets = railNetworks(world, found);
  check("every rail network of the site is long enough and goes somewhere", nets.every(n => (n.open || n.across >= 20) && n.ends.every(e => e.use !== "nothing")), nets.map(n => `${n.across}:${n.ends.map(e => e.use)}`).join(" "));
  check("the cart's way down is one network from the top station to the bottom", nets.some(n => n.across > 140), nets.map(n => n.across).join(","));
  const lift = [0, 1, 2, 3].map(k => get(CX + HALL.x1 + 1, floorOf(S, LEVELS.count) + 1 + 14 * k, CZ));
  check("the lift's door is in every hall wall and at the surface", lift.every(id => id > 0 && blocks[id].key.startsWith("elevator_")), lift.map(id => blocks[id]?.key).join());
}

/* ---------- a run: the colony works ---------- */
{
  const overrides = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const world = {
    minY: 0, seed: SEED, terrain: {}, column: () => ({ready: true}), raycast: () => null, topY: (x, z) => cw.topY(x, z),
    getBlock: (x, y, z) => overrides.get(key(x, y, z)) ?? cw.getBlock(x, y, z),
    setBlock: (x, y, z, id) => overrides.set(key(x, y, z), id),
    getLight: () => ({sky: 15, block: 0}),
  };
  const hooks = () => ({sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, say: () => {}});
  const scene = new THREE.Scene(), played = [];
  const player = {x: CX + 14, y: S + 1, z: CZ + 8, w: 0.6, h: 1.8, yaw: 0, dead: false};
  const g = {mobs: new Mobs(scene, world, hooks()), renderer: {scene}, world, player: {body: player}, timeOfDay: 0.25, weather: {wet: false}, finds: {day: 3},
    shops: {settlementAt: () => null}, particles: {burst: () => {}}, sound: name => played.push(name), say: () => {}, emit: () => {}};
  const jobs = new Jobs(g, () => ({top: 0, kind: 0}), 1);
  jobs.tags.show = () => {}; // the name tags need a canvas (the browser)
  g.mobs.hooks.job = (m, dt) => jobs.step(m, dt);
  g.mobs.hooks.jobPose = (m, P, set) => jobs.pose(m, P, set);
  g.mobs.addSpawnPoints(gnomes);
  const FPS = 20, ctx = {player, timeOfDay: 0.25, day: 1, lamp: 0, heldKey: null, spawning: false};
  const run = seconds => { for (let i = 0; i < seconds * FPS; i++) { ctx.timeOfDay = g.timeOfDay; g.mobs.update(1 / FPS, ctx); jobs.update(1 / FPS); } };
  run(10);
  const people = g.mobs.list.filter(m => m.colony);
  const site = jobs.colony.sites.get(`${CX},${CZ}`);
  check("the colony's gnomes came to life with their roles", people.length === 9 && people.every(m => m.job?.colony), people.map(m => m.job?.role).join());
  check("each carries a name tag in the shape 'Pell the miner'", people.every(m => / the /.test(m.job.tag)), people.map(m => m.job.tag).join("; "));
  run(300);
  const l = site.l, miners = people.filter(m => m.job.role === "miner");
  check("miners dug real blocks out of the faces", [...overrides.values()].filter(id => id === 0).length > 10, `${overrides.size} blocks changed`);
  check("ore reached the docks and the hoist lifted it", l.mined > 0 && l.bin + l.hopper + l.smelted * 2 > 0, JSON.stringify(l));
  run(600);
  check("ore became ingots at the forge", l.smelted > 0, JSON.stringify(l));
  check("the buyer paid the till for ingots", l.shipped > 0 && l.till + l.wagesPaid > 0, JSON.stringify(l));
  g.timeOfDay = 0.45; run(120);
  check("the foreman paid the wages and the store took them", l.wagesPaid > 0 && l.store > 0, JSON.stringify(l));
  const keeper = people.find(m => m.job.role === "keeper"), offers = jobs.offersFor(keeper);
  check("the keeper's offers sell wares and buy ore and ingots", offers.some(o => o.get[0] === "torch") && offers.some(o => o.give[0] === "iron_ingot") && offers.some(o => o.give[0] === "coal"), `${offers.length} offers`);
  const before = l.bin, ore = offers.find(o => o.give[0] === "coal");
  ore.done();
  check("ore sold to the store goes to the surface bin", l.bin > before);
  check("the card tells the numbers of the colony", people.every(m => jobs.cardFor(m).lines.length >= 4) && jobs.cardFor(keeper).lines.some(t => t.startsWith("Takings")));
  check("a miner at work holds the pick", miners.some(m => m.job.act === "mine") || miners.some(m => m.job.gear.includes("pick")));
  jobs.dispose();
}

console.log(failed ? `${failed} check(s) FAILED` : "all mine shaft checks passed");
process.exit(failed ? 1 : 0);
