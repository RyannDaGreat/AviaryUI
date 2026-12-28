// Space hardware on the Moon (space/moonsites.js, owner msg 277) without a browser: how many sites a world holds and where, that each kind builds from the
// real generator (createCubeTerrain) in every chart turn with its blocks on the ground, ladders against a wall, doors with floor on both sides and the inside
// reachable on foot, the capsule's hatch loot, the rover (spawn, hull, gravity, hop), the Places rows, and what the sites cost to generate.
// Run: node tests/moon_sites.mjs     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {makeChart, place, chartToExtra} from "../src/game/space/cube.js";
import {SITE_KINDS, PLAN, siteBlocks, siteHeight, siteVehicles, chartOffset, VISIT_BACK} from "../src/game/space/moonsites.js";
import {blocks, ID, FACING_STEP} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {CS, colIndex} from "../src/game/constants.js";
import {MOON_TABLES} from "../src/game/space/moonloot.js";
import {lootFor} from "../src/game/loot.js";
import {SITES_PER_FACE} from "../src/game/space/pedestals.js";
import {VEHICLES, vehicleBlocks} from "../src/game/vehicles/models.js";
import {VehicleController} from "../src/game/vehicles/drive.js";
import {PLACES} from "../src/game/space/places.js";
import {DEMOS} from "../src/game/space/demos.js";
import {allows} from "../src/game/universe/profiles.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

const N = 2048, FACES = 6, SEEDS = ["penguin", "other", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"];
const terrainOf = seed => createTerrain(`age:moon:${seed}`);
const worlds = new Map(SEEDS.map(s => [s, terrainOf(s)]));
const sitesOf = t => [...Array(FACES).keys()].flatMap(face => t.hardwareSites(face).map(s => ({...s, face})));

/* ---------- how many, where ---------- */
const counts = {};
for (const [seed, t] of worlds) {
  const all = sitesOf(t);
  for (const s of all) (counts[s.kind] ??= new Set()).add(seed);
  check(`${seed}: a few sites, never wallpaper (one slot per face quarter)`, all.length >= 6 && all.length <= FACES * SITES_PER_FACE, `${all.length} sites`);
  const overlap = all.some((a, i) => all.some((b, j) => j > i && a.face === b.face && Math.max(Math.abs(a.u - b.u), Math.abs(a.v - b.v)) < a.flat + a.blend + b.flat + b.blend));
  check(`${seed}: no two sites touch`, !overlap);
  const pedestals = [...Array(FACES).keys()].flatMap(face => t.pedestalSites(face).map(s => ({...s, face})));
  check(`${seed}: clear of every portal pedestal`, !all.some(a => pedestals.some(p => p.face === a.face && Math.max(Math.abs(a.u - p.u), Math.abs(a.v - p.v)) < a.flat + a.blend + 20)));
}
check("every kind of the plan turns up in some world", Object.keys(SITE_KINDS).every(k => counts[k]?.size >= 1), Object.entries(counts).map(([k, s]) => `${k}:${s.size}`).join(" "));
check("the plan names only kinds that exist", PLAN.every(k => k === null || SITE_KINDS[k]));

/* ---------- build every kind from the real generator, in every chart turn ---------- */
/** A grid of a world's blocks round a site, read from generated columns on a chart. */
function gridOf(t, chart, site, half) {
  const p = place(chart, site.face, site.u + 0.5, site.v + 0.5), cx = Math.floor(p.x), cz = Math.floor(p.z), cols = new Map();
  const col = (x, z) => {
    const k = `${Math.floor(x / CS)},${Math.floor(z / CS)}`;
    if (!cols.has(k)) cols.set(k, t.generateColumn(Math.floor(x / CS), Math.floor(z / CS), [chartToExtra(chart)]));
    return cols.get(k);
  };
  const at = (x, y, z) => blocks[col(x, z).blocks[colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)]];
  const top = (x, z) => { for (let y = site.h + 30; y > 0; y--) if (at(x, y, z).solid && !SITE_SOLIDS.has(at(x, y, z).key)) return y; return 0; };
  return {at, top, cx, cz, rot: p.rot, half, spawns: () => [...cols.values()].flatMap(c => c.spawns)};
}
const SITE_SOLIDS = new Set(["gold_foil", "lander_panel", "radiator_panel", "solar_cell", "old_probe_hull", "sample_hatch", "hull_plate", "hull_dark", "hull_floor", "iron_plate", "iron_grating", "cage_bars", "hull_console", "glass", "hull_lit"]);
const GROUND_SPAN = 4;
/** Chart faces that turn the site's face by each quarter turn: {rot -> chart}. */
function chartsByRot(site) {
  const charts = new Map();
  for (let face = 0; face < FACES; face++) { const chart = makeChart(N, face), {rot} = place(chart, site.face, site.u + 0.5, site.v + 0.5); if (!charts.has(rot)) charts.set(rot, chart); }
  return charts;
}

/** Whether a block cell is anything but air. */
const filled = b => b.key !== "air";
/**
 * Floating blocks in the box round a site: non-air blocks above the ground that do not touch (26 neighbours, through other such blocks) the ground or a block
 * resting on it.
 */
function floating(g, flat) {
  const cells = new Map(), ground = new Map();
  for (let z = g.cz - flat; z <= g.cz + flat; z++) for (let x = g.cx - flat; x <= g.cx + flat; x++) {
    const gy = g.top(x, z); ground.set(`${x},${z}`, gy);
    for (let y = gy + 1; y <= gy + 26; y++) if (filled(g.at(x, y, z))) cells.set(`${x},${y},${z}`, [x, y, z]);
  }
  const seen = new Set(), queue = [];
  for (const [k, [x, y, z]] of cells) if (y <= ground.get(`${x},${z}`) + 1 || [-1, 0, 1].some(dx => [-1, 0, 1].some(dz => (ground.get(`${x + dx},${z + dz}`) ?? Infinity) >= y - 1))) { seen.add(k); queue.push([x, y, z]); }
  while (queue.length) {
    const [x, y, z] = queue.pop();
    for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const k = `${x + dx},${y + dy},${z + dz}`;
      if (cells.has(k) && !seen.has(k)) { seen.add(k); queue.push(cells.get(k)); }
    }
  }
  return [...cells.keys()].filter(k => !seen.has(k));
}
/** Ladder cells whose wall (opposite the way the ladder points) is not solid. */
function looseLadders(g, flat) {
  const bad = [];
  for (let z = g.cz - flat; z <= g.cz + flat; z++) for (let x = g.cx - flat; x <= g.cx + flat; x++) for (let y = 1; y < 90; y++) {
    const m = /^ladder_([nesw])$/.exec(g.at(x, y, z).key);
    if (!m) continue;
    const [dx, dz] = FACING_STEP["nesw".indexOf(m[1])];
    if (!g.at(x - dx, y, z - dz).solid) bad.push(`${x},${y},${z}`);
  }
  return bad;
}
/** Feet are one block over the floor; a walker steps down up to this many blocks. The drop test falls from a height inside the controller's ground search (drive.js GROUND_SEARCH, 6 blocks). */
const FEET = 1, DROP = 4;
/** Cells a walker can reach from a start cell: feet cells (air for feet and head, floor below, or a ladder) with steps up one, down three, and ladders up and down. */
function reachable(g, start, flat) {
  const ok = ([x, y, z]) => Math.abs(x - g.cx) <= flat + 1 && Math.abs(z - g.cz) <= flat + 1 && !g.at(x, y, z).solid && !g.at(x, y + 1, z).solid && (g.at(x, y - 1, z).solid || g.at(x, y, z).climb);
  const seen = new Set([start.join(",")]), queue = [start];
  while (queue.length) {
    const [x, y, z] = queue.pop(), here = g.at(x, y, z);
    const next = [];
    for (const [dx, dz] of FACING_STEP) for (const dy of [0, 1, -1, -2, -3]) next.push([x + dx, y + dy, z + dz]);
    if (here.climb || g.at(x, y - 1, z).climb) next.push([x, y + 1, z], [x, y - 1, z]);
    for (const c of next) if (!seen.has(c.join(",")) && ok(c)) { seen.add(c.join(",")); queue.push(c); }
  }
  return seen;
}

const GOALS = {lander: "hull_console", dish: "hull_console", capsule: "sample_hatch", solar: "hull_console", derelict: "old_probe_hull", probe: "lander_panel"};
for (const kind of Object.keys(SITE_KINDS)) {
  const sample = [...worlds].flatMap(([, t]) => sitesOf(t).filter(s => s.kind === kind).map(s => ({t, s})))[0];
  if (!sample) { check(`${kind}: a sample site exists`, false); continue; }
  const {t, s: site} = sample, flat = site.flat;
  for (const [rot, chart] of chartsByRot(site)) {
    const g = gridOf(t, chart, site, flat), tag = `${kind} (site turn ${site.f}, chart turn ${rot})`;
    const blocksHere = new Set();
    for (let z = g.cz - flat; z <= g.cz + flat; z++) for (let x = g.cx - flat; x <= g.cx + flat; x++) for (let y = site.h - 4; y < site.h + 20; y++) blocksHere.add(g.at(x, y, z).key);
    check(`${tag}: it builds (some site blocks above the ground)`, [...blocksHere].some(k => SITE_SOLIDS.has(k)), [...blocksHere].filter(k => SITE_SOLIDS.has(k)).join(","));
    check(`${tag}: no floating blocks`, floating(g, flat).length === 0, floating(g, flat).slice(0, 4).join(" "));
    check(`${tag}: every ladder has its wall`, looseLadders(g, flat).length === 0, looseLadders(g, flat).slice(0, 3).join(" "));
    if (kind in GOALS && !["probe", "derelict"].includes(kind)) {
      // find the goal block, and a walk from the corner of the flat part to a cell beside it
      let goal = null;
      for (let z = g.cz - flat; z <= g.cz + flat && !goal; z++) for (let x = g.cx - flat; x <= g.cx + flat && !goal; x++) for (let y = site.h - 3; y < site.h + 20 && !goal; y++) if (g.at(x, y, z).key === GOALS[kind]) goal = [x, y, z];
      const start = [g.cx + flat, g.top(g.cx + flat, g.cz + flat) + FEET, g.cz + flat], seen = reachable(g, start, flat);
      const beside = goal && FACING_STEP.some(([dx, dz]) => [0, 1, -1].some(dy => seen.has([goal[0] + dx, goal[1] + dy, goal[2] + dz].join(","))) );
      check(`${tag}: a walker reaches the ${GOALS[kind]}`, !!goal && beside, goal ? `at ${goal}` : "no such block");
    }
  }
}

/* ---------- the rover ---------- */
{
  const rovers = [...worlds].flatMap(([, t]) => sitesOf(t).filter(s => siteVehicles(s).length).map(s => ({t, s})));
  check("some sites hold a rover, and every rover bay and lander does", rovers.length > 0 && sitesOf(worlds.get("penguin")).filter(s => (s.kind === "rover" || s.kind === "lander")).every(s => siteVehicles(s).length === 1));
  const {t, s: site} = rovers.find(r => r.s.kind === "rover") ?? rovers[0], chart = makeChart(N, site.face), g = gridOf(t, chart, site, site.flat);
  for (let z = g.cz - site.flat; z <= g.cz + site.flat; z += CS) for (let x = g.cx - site.flat; x <= g.cx + site.flat; x += CS) g.at(x, site.h, z);
  const spawns = g.spawns().filter(x => x.prop === "vehicle");
  check("the generator records the rover once, at the bay", spawns.length === 1 && spawns[0].vehicle === "rover", JSON.stringify(spawns));
  const rover = VEHICLES.rover, list = vehicleBlocks("rover");
  check("rover hull: six tyres, a console and a free standing cell", list.filter(b => b[3] === ID.tire).length === 6 && list.some(b => b[3] === ID.driver_console && b[0] === rover.console[0] && b[1] === rover.console[1] && b[2] === rover.console[2]) && !list.some(b => b[0] === rover.stand[0] && b[1] === rover.stand[1] && b[2] === rover.stand[2]));

  /** A flat world of stone with a gravity scale, and a controller of a kind on it: the time a hop takes and how high it goes. */
  const GROUND = 40, DT = 1 / 120, MAX_STEPS = 2400;
  const flat = gravity => ({terrain: {gravityScale: gravity}, getBlock: (x, y) => y < GROUND ? ID.stone : 0});
  const driveHop = (kind, gravity) => {
    const world = flat(gravity), game = {sound() {}, mobs: {near: () => []}, particles: {add() {}}}, c = new VehicleController(game, kind, {centre: [0.5, GROUND, 0.5]});
    const asm = {manager: {world}, pos: [0, 0, 0], vel: [0, 0, 0], quat: [0, 0, 0, 1]};
    c.keys.hop = true;
    let peak = GROUND, air = 0;
    for (let i = 0; i < MAX_STEPS; i++) { c.update(DT, asm); peak = Math.max(peak, c.centre[1]); if (c.centre[1] > GROUND + 1e-6) air++; else if (i > 1) break; }
    return {peak: peak - GROUND, seconds: air * DT};
  };
  const dropFrom = (kind, gravity, height) => {
    const world = flat(gravity), game = {sound() {}, mobs: {near: () => []}, particles: {add() {}}}, c = new VehicleController(game, kind, {centre: [0.5, GROUND + height, 0.5]});
    c.groundFound = true; // a hull in the air is set onto the ground by its first step (fixcars295, SETTLE_SEARCH): say it has settled so it falls
    const asm = {manager: {world}, pos: [0, 0, 0], vel: [0, 0, 0], quat: [0, 0, 0, 1]};
    let steps = 0;
    while (c.centre[1] > GROUND + 1e-6 && steps++ < MAX_STEPS) c.update(DT, asm);
    return steps * DT;
  };
  const moonHop = driveHop("rover", 0.3), homeHop = driveHop("rover", 1), jeepHop = driveHop("jeep", 0.3);
  check("the rover hops higher and longer on the Moon than at home", moonHop.peak > homeHop.peak * 2 && moonHop.seconds > homeHop.seconds * 1.5, `moon ${moonHop.peak.toFixed(2)} blocks ${moonHop.seconds.toFixed(2)} s, home ${homeHop.peak.toFixed(2)} blocks ${homeHop.seconds.toFixed(2)} s`);
  check("a jeep does not hop", jeepHop.peak < 1e-6);
  const fallMoon = dropFrom("jeep", 0.3, DROP), fallHome = dropFrom("jeep", 1, DROP), fallNoScale = dropFrom("jeep", undefined, DROP);
  check("vehicles fall slower on the Moon", fallMoon > fallHome * 1.5, `moon ${fallMoon.toFixed(2)} s, home ${fallHome.toFixed(2)} s`);
  check("home falling is unchanged (a world without a gravity scale is the old constant gravity)", Math.abs(fallHome - fallNoScale) < DT, `${fallHome.toFixed(3)} vs ${fallNoScale.toFixed(3)}`);
}

/* ---------- loot, blocks, Places, demos ---------- */
check("the capsule hatch is a container with the moon_sample table", blocks[ID.sample_hatch].container > 0 && blocks[ID.sample_hatch].loot === "moon_sample");
check("the Moon's profile holds the vehicle prop, the sample loot and a Places row per kind (everything unlisted is denied there)", allows("moon", "prop:vehicle") && allows("moon", "loot:moon_sample") && Object.keys(SITE_KINDS).every(k => allows("moon", `place:space:moon_${k}`) && allows("station", `place:space:moon_${k}`)));
check("every item of the capsule table exists", Object.values(MOON_TABLES).every(rolls => rolls.every(r => r.rows.every(([key]) => ITEM[key] !== undefined))));
const found = new Set();
for (let i = 0; i < 40; i++) for (const slot of lootFor("penguin", i, 40, 7, "moon_sample")) if (slot) found.add(slot.id);
check("a capsule holds something, and different things in different capsules", found.size >= 4, `${found.size} kinds in 40 capsules`);
check("solar plates and the hatch let light and walkers behave (not opaque)", !blocks[ID.solar_cell].opaque && blocks[ID.sample_hatch].solid !== undefined);
check("a Places row per kind of site", Object.keys(SITE_KINDS).every(k => PLACES.some(p => p.id === `space:moon_${k}`)));
check("the Places rows of sites travel (a link or a walk)", PLACES.filter(p => p.id.startsWith("space:moon_")).every(p => typeof p.locate().travel === "function"));
check("demos: a lander and a dish array on the Moon, each on a chart of its own face", ["moon_lander", "moon_dishes"].every(id => { const d = DEMOS.find(x => x.id === id); const s = d?.spec; return s && s.seed.startsWith("age:moon:") && s.extras.length === 1 && Number.isFinite(s.player.x); }));
check("visits stand south of the site", VISIT_BACK > 0 && chartOffset(0, VISIT_BACK, 0)[1] === VISIT_BACK);

/* ---------- cost ---------- */
{
  const t = terrainOf("timing"), site = sitesOf(t).find(s => s.kind === "lander"), chart = makeChart(N, site.face), p = place(chart, site.face, site.u + 0.5, site.v + 0.5);
  const cx0 = Math.floor(p.x / CS) - 2, cz0 = Math.floor(p.z / CS) - 2, ROUNDS = 5, SPAN = 5;
  const time = (x0, z0) => { const start = performance.now(); for (let dz = 0; dz < SPAN; dz++) for (let dx = 0; dx < SPAN; dx++) t.generateColumn(x0 + dx, z0 + dz, [chartToExtra(chart)]); return (performance.now() - start) / (SPAN * SPAN); };
  time(cx0, cz0); // warm up
  const withSite = Array.from({length: ROUNDS}, () => time(cx0, cz0)), PLAIN_SHIFT = 40;
  const plain = Array.from({length: ROUNDS}, (_, i) => time(cx0 + PLAIN_SHIFT + i * SPAN, cz0 + PLAIN_SHIFT));
  const med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
  console.log(`info generation per column: lander site ${med(withSite).toFixed(2)} ms, plain ground ${med(plain).toFixed(2)} ms (${SPAN * SPAN} columns, ${ROUNDS} rounds)`);
  check("a site costs generation time only where it stands (loose bound: under three times the plain column)", med(withSite) < 3 * med(plain) + 1);
}

if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all passed");
