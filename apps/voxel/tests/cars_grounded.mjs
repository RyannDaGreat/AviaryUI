// Cars stand on the ground (owner msg 311: "a lot of these police cars didn't seem to get the memo ... some of them are floating mid-air").
// Every place a vehicle is put in the world is replayed against the game's own generated blocks: the parked vehicles of army camps, police stations, gun shops and
// checkpoints (natural plans, many seeds, and forced plans), and the street traffic of a Lantern City (every lane, every kind of street car). For each vehicle the test lists the
// block cells it occupies and reports three faults:
//   float  - a wheel (a tyre or tread cell of the lowest layer) has no solid ground within WHEEL_REACH blocks below it
//   wall   - a cell of the hull is inside a solid block of the terrain
//   water  - a wheel stands over liquid, or a hull cell is in liquid
// The vehicles come from the same plans the game reads (`plan.vehicles`, vehicles/index.js `load`; `plan.level` + 1 for a street, traffic.js), so a fault found here is a fault
// the player sees. Not covered here: the Front jeeps and tank, the Tank Arena tanks, the carrier deck and the moon buggy. They read the ground from their own generator or loaded world at spawn (front/motorpool.js, tankarena/runtime.js, fleet/runtime.js, space/terrain.js), and drive.js now also drops any hull that starts high above ground.
// Usage (from apps/voxel):  node tests/cars_grounded.mjs [--seeds=N] [--verbose]      (exit code 1 when any fault is found)
import {CohWorld} from "./coherence/world.mjs";
import {planAt} from "../src/game/structures.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {ID, blocks, SOLID} from "../src/game/blocks.js";
import {vehicleBlocks, trafficBlocks, TRAFFIC_KINDS} from "../src/game/vehicles/models.js";
import {assemblyOrigin, turnOffset} from "../src/game/vehicles/drive.js";
import {buildNetwork, yawOf, EXIT_MARGIN} from "../src/game/vehicles/lanes.js";
import {PITCH, RADIUS_BLOCKS} from "../src/game/structures/city.js";

/** A wheel counts as grounded when solid ground lies within this many blocks below the underside of the hull (owner brief). */
const WHEEL_REACH = 0.5;
/** How far down the ground search looks, so a car high in the air reports its true height (blocks). */
const SEARCH_DOWN = 40;
/** Seeds tried by default, and the plan cells scanned each way from the origin for natural places and cities. */
const DEFAULT_SEEDS = 6, CELLS = 8;
/** Seeds in the pool; more than the pool are named `cars0`, `cars1` ... */
const SEED_POOL = ["penguin", "fresh", "river", "dunes", "frost", "harbour", "hills", "ember"];
/** Samples along each lane of a city (blocks apart). */
const LANE_STEP = 6;
/** Plan kinds whose plans carry vehicles (vehicles/index.js PLACE_KINDS). */
const PLACE_KINDS = ["army_camp", "police_station", "gun_shop", "checkpoint"];
/** Cells of the lowest layer made of these ids are the wheels. */
const WHEEL_IDS = new Set([ID.tire, ID.tread]);
/** A snow layer on the paving is a dusting a car ploughs through (it is a fraction of a block high); it is not a wall. */
const SNOW_COVER = /^snow_layer/;
/** Sample lines printed when not verbose. */
const SAMPLE_LINES = 30;

/**
 * Pure function. The world cells a vehicle occupies: each block of the model turned by the heading about the middle of the footprint.
 *
 * @param {number[][]} list - model blocks [x, y, z, id] in the local frame (bow -z, middle of cell (0, y, 0))
 * @param {number[]} centre - [x, y, z] middle of the footprint at floor level
 * @param {number} yaw - heading, radians (0 faces -z)
 * @returns {{x: number, y: number, z: number, id: number, wheel: boolean}[]} world cell (x, z) and the block's layer height above the floor `y`
 *
 * @example occupiedCells([[0, 0, 0, 1]], [10.5, 60, 10.5], 0) // [{x: 10, y: 0, z: 10, id: 1, wheel: false}]
 */
export function occupiedCells(list, centre, yaw) {
  const [ox, , oz] = assemblyOrigin(centre, yaw), lowest = Math.min(...list.map(b => b[1]));
  return list.map(([lx, ly, lz, id]) => {
    const [wx, wz] = turnOffset([lx + 0.5, lz + 0.5], yaw, ox, oz);
    return {x: Math.floor(wx), y: ly, z: Math.floor(wz), id, wheel: ly === lowest && WHEEL_IDS.has(id)};
  });
}

/** Query. Top height of the highest solid block at or under `fromY` in a column, or -Infinity when none lies within SEARCH_DOWN. */
function groundBelow(world, x, z, fromY) {
  for (let y = Math.floor(fromY); y > Math.floor(fromY) - SEARCH_DOWN; y--) if (SOLID[world.getBlock(x, y, z)]) return y + 1;
  return -Infinity;
}

/**
 * Query. The faults of one vehicle at a place, one per kind of fault: [] when it is grounded.
 *
 * @param {object} world - a CohWorld (anything with getBlock)
 * @param {{kind: string, list: number[][], centre: number[], yaw: number}} v
 * @returns {{fault: string, x: number, y: number, z: number, note: string}[]}
 */
export function faultsOf(world, v) {
  const found = new Map(), floor = v.centre[1];
  for (const c of occupiedCells(v.list, v.centre, v.yaw)) {
    const cellY = Math.floor(floor + c.y + 1e-6), id = world.getBlock(c.x, cellY, c.z), d = blocks[id];
    if (c.wheel) {
      const ground = groundBelow(world, c.x, c.z, Math.ceil(floor) - 1), gap = floor - ground;
      if (!(gap <= WHEEL_REACH)) {
        const wet = blocks[world.getBlock(c.x, Math.ceil(floor) - 1, c.z)]?.liquid;
        found.set(wet ? "water" : "float", {fault: wet ? "water" : "float", x: c.x, y: cellY, z: c.z, note: ground === -Infinity ? `no ground within ${SEARCH_DOWN} blocks` : `wheel ${gap.toFixed(1)} blocks above ${blocks[world.getBlock(c.x, ground - 1, c.z)].key}`});
      }
    }
    if (id > 0 && d.liquid) found.set("water", {fault: "water", x: c.x, y: cellY, z: c.z, note: `${blocks[c.id].key} cell in ${d.key}`});
    else if (SOLID[id] && !SNOW_COVER.test(d.key)) found.set("wall", {fault: "wall", x: c.x, y: cellY, z: c.z, note: `${blocks[c.id].key} cell inside ${d.key}`});
  }
  return [...found.values()];
}

/** Query. The vehicles of every plan of the parked kinds (natural cells round the origin). @returns {object[]} */
export function planVehicles(seed, gen) {
  const found = [];
  for (const kind of PLACE_KINDS) for (let iz = -CELLS; iz <= CELLS; iz++) for (let ix = -CELLS; ix <= CELLS; ix++) {
    const plan = planAt(gen, kind, ix, iz);
    for (const [n, p] of (plan?.vehicles ?? []).entries()) {
      found.push({label: `${seed} ${kind}@${plan.centre.map(Math.round)} #${n} ${p.kind}`, group: `${kind} ${p.kind}`, list: vehicleBlocks(p.kind, p.palette), centre: [p.x, p.y, p.z], yaw: p.yaw});
    }
  }
  return found;
}

/** Query. Street cars on every lane of every district round the origin: each kind of car at spaced points of each lane, at the paving height the game uses. @returns {object[]} */
export function trafficVehicles(seed, gen) {
  const found = [], reach = (RADIUS_BLOCKS + 0.5) * PITCH, plans = [];
  for (let iz = -CELLS; iz <= CELLS; iz++) for (let ix = -CELLS; ix <= CELLS; ix++) { const plan = planAt(gen, "city", ix, iz); if (plan) plans.push(plan); }
  if (!plans.length) plans.push(forcedPlan(gen, {kind: "city", x: 0, z: 0}));
  for (const plan of plans) {
    const net = buildNetwork(plan.centre[0], plan.centre[1], reach), y = plan.level + 1;
    for (const line of net.lines) {
      const end = line.half - EXIT_MARGIN;
      for (let s = line.centre - end; s <= line.centre + end; s += LANE_STEP) {
        const x = line.axis === "x" ? s : line.lane, z = line.axis === "x" ? line.lane : s;
        for (const kind of TRAFFIC_KINDS) found.push({label: `${seed} city@${plan.centre.map(Math.round)} lane ${line.axis}${line.c} at ${Math.round(s)} ${kind}`, group: `city ${kind}`, list: trafficBlocks(kind), centre: [x, y, z], yaw: yawOf(line.hx, line.hz)});
      }
    }
  }
  return found;
}

/**
 * Query. The vehicles of one forced place at the origin (what the Places menu and the demos build): the plan comes from `forcedPlan`, and the world that is checked
 * must hold the same request as a structure, or the blocks of the place are not there.
 * @returns {{vehicles: object[], extras: object[]}}
 */
export function forcedVehicles(seed, gen, kind) {
  const req = {kind, x: 0, z: 0, palette: "forest"}, plan = forcedPlan(gen, req);
  return {extras: [req], vehicles: (plan.vehicles ?? []).map((p, n) => ({label: `${seed} forced ${kind} #${n} ${p.kind}`, group: `forced ${kind} ${p.kind}`, list: vehicleBlocks(p.kind, p.palette), centre: [p.x, p.y, p.z], yaw: p.yaw}))};
}

/** Command (prints). Runs every check; returns the tally of faults by group and kind. */
export function run({seeds, verbose = false}) {
  const tally = new Map(), samples = [], checked = new Map();
  const check = (world, v) => {
    checked.set(v.group, (checked.get(v.group) ?? 0) + 1);
    for (const f of faultsOf(world, v)) {
      const key = `${v.group} ${f.fault}`;
      tally.set(key, (tally.get(key) ?? 0) + 1);
      if (verbose || samples.length < SAMPLE_LINES) samples.push(`${v.label}: ${f.fault} at (${f.x}, ${f.y}, ${f.z}) ${f.note}`);
    }
  };
  for (const seed of seeds) {
    const world = new CohWorld(seed, []), gen = world.terrain;
    for (const v of [...planVehicles(seed, gen), ...trafficVehicles(seed, gen)]) check(world, v);
    for (const kind of PLACE_KINDS) {
      const {extras, vehicles} = forcedVehicles(seed, gen, kind), forced = new CohWorld(seed, extras);
      for (const v of vehicles) check(forced, v);
    }
    console.log(`seed ${seed}: ${[...checked.values()].reduce((a, b) => a + b, 0)} vehicles checked, ${[...tally.values()].reduce((a, b) => a + b, 0)} faults so far`);
  }
  for (const line of samples) console.log("  ", line);
  for (const [group, n] of [...checked].sort()) console.log("checked", group, n);
  for (const [key, n] of [...tally].sort()) console.log("FAIL", key, n);
  return tally;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const args = process.argv.slice(2), count = Number(args.find(a => a.startsWith("--seeds="))?.slice("--seeds=".length) ?? DEFAULT_SEEDS);
  const seeds = Array.from({length: count}, (_, i) => SEED_POOL[i] ?? `cars${i}`);
  const tally = run({seeds, verbose: args.includes("--verbose")});
  console.log(tally.size ? `${[...tally.values()].reduce((a, b) => a + b, 0)} faults` : "all vehicles grounded");
  process.exit(tally.size ? 1 : 0);
}
