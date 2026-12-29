/**
 * Painter of the Frontier demo world: turns a plan (layout.js worldPlan) into blocks. The ground (hills, biomes, coast lakes, roads,
 * trees) is a fixed function of the year-100 plan; towns are drawn lot by lot with `put(x, y, z, id)` so the same code paints a
 * generated column (terrain.js, put clipped to the column) and repaints a lot, a road stretch or a stock pile live when the sim
 * changes it (runtime.js, put = a world edit). Runs in the world workers and on the main thread: no DOM, no three.js.
 * Every shape, block choice and number here is invented and not approved by owner.
 */
import {ID} from "../../blocks.js";
import {JOB_GOOD} from "./goods.js";
import {BIOME} from "../../biomes.js";
import {makeNoise, fbm2, hash3, rand01, smoothstep, seedToInt} from "../../noise.js";
import {paintHome, lotDesign, homeFrame} from "./homepaint.js";
import {paintUnderway} from "./underway.js";
import {paintWall} from "./walls.js";
import {laneCells} from "./streets.js";
import {lakesOf, depthAt, shoreNoise} from "./lakes.js";
import {paletteOf} from "./palette.js";
import {paintBuilding, paintTradeMarks, HALL_H, LIBRARY_H} from "./buildings.js";
import {grovesOf, groveCovers} from "./woods.js";

/** The flat level (y of the top block) every town stands on; hills rise from it away from the towns. */
export const GROUND_Y = 40;
/** The surface of the coast lakes: one block under the town level, so a shore is a one-block step. */
const WATER_Y = GROUND_Y - 1;
/** Hill height (blocks) per sim biome, at full noise. */
const HILL_AMP = {plains: 3, forest: 5, hills: 12, desert: 4, snow: 8, coast: 2};
/** Hill noise: blocks per noise unit and octaves. */
const HILL_SCALE = 70, HILL_OCTAVES = 3;
/** Flat ground past a town's reach (blocks) before the hills start, and the distance over which they fade in. */
const FLAT_MARGIN = 10, HILL_FADE = 40;
/** How far (blocks) a biome border wanders from the straight midline between two towns, and the scale of its wobble. */
const BORDER_WOBBLE = 30, BORDER_SCALE = 90;
/** A road is 2 * ROAD_HALF + 1 blocks wide; it stops ROAD_STOP blocks short of a town's reach (the lanes lead in from there). */
const ROAD_HALF = 1;
export const ROAD_STOP = 2;
/** A staked (planned, not yet built) road stretch has a fence post every STAKE_EVERY blocks along its middle. */
const STAKE_EVERY = 6;
/** Soil blocks under the top block before stone. */
const SOIL = 3;
/** Trees: one candidate per TREE_GRID square, the chance it grows per biome, kept TREE_CLEAR blocks off towns, trunk height range. */
const TREE_GRID = 7, TREE_CLEAR = 6, TRUNK = [4, 6], LEAF_R = 2;
const TREE_CHANCE = {forest: 0.75, plains: 0.06, hills: 0.12, snow: 0.35, coast: 0.05, desert: 0};
/** Desert cactus chance per TREE_GRID square. */
const CACTUS_CHANCE = 0.25;
/** Height (blocks over the ground) a lot repaint clears: the tallest building (the guard tower) and its roof fit under it. */
export const LOT_TOP = 12;
/** Wall height (blocks), the height of a wall still being built, and scaffold spacing along it. */
const WALL_H = 3, WALL_UNDERWAY_H = 1, WALL_SCAFFOLD_EVERY = 8;
/** Stock pile height: PILE_PER_DECADE blocks per factor of ten units (14 856 stone is a 9-block pile, 10 grain a 3-block one). */
const PILE_PER_DECADE = 2;
/** Salt of every hash in this file (a fixed world: the demo has one sim seed). */
const SALT = seedToInt("frontier-world");

/** The home biome row each sim biome borrows (no new biome rows): its grass tint, music and the HUD's biome name. */
export const SIM_BIOME = {plains: BIOME.FLATS, forest: BIOME.WOODS, desert: BIOME.DUNES, snow: BIOME.FROST, hills: BIOME.SAVANNA, coast: BIOME.FLATS};

/** Block under each good's stock on a town square: one plank plinth; the good itself is drawn on it as models (goodsshow.js), as many as the stock says. */
const PLINTH_BLOCK = "oak_planks";
/** House materials per biome: wall, roof, and roof shape ("peak": stepped pyramid; "flat": one layer). */
const STYLE = {
  plains: {wall: "oak_planks", roof: "thatch", shape: "peak"}, forest: {wall: "logwall_oak", roof: "shingle_green", shape: "peak"},
  hills: {wall: "cobble", roof: "shingle_red", shape: "peak"}, coast: {wall: "oak_planks", roof: "shingle_blue", shape: "peak"},
  desert: {wall: "sandstone_brick", roof: "sandstone", shape: "flat"}, snow: {wall: "logwall_pine", roof: "shingle_blue", shape: "peak"},
};
/** Top and soil block per biome. */
const GROUND = {plains: ["grass", "dirt"], forest: ["grass", "dirt"], hills: ["grass", "dirt"], coast: ["sand", "sand"], desert: ["sand", "sandstone"], snow: ["snowdirt", "dirt"]};
/**
 * Workshops by job: wall and roof override the biome style, `yard` blocks stack by the door (what the trade makes), `chimney` puts a
 * smoking block on the roof, `kind` picks a special shape (field, shed, pit, tower). Every v3 job has a row: an unknown job throws.
 */
export const WORKSHOP = {
  farmer: {kind: "field", yard: "hay_bale"}, fisher: {kind: "shed", yard: "barrel", props: [{u: 1, v: 3, key: "barrel"}, {u: 2, v: 3, key: "barrel"}, {u: 4, v: 3, key: "crate"}, {u: 5, v: 3, key: "crate"}]}, baker: {wall: "stone_brick", roof: "shingle_red", yard: "crate", chimney: "campfire", station: {key: "kiln"}},
  woodcutter: {kind: "shed", yard: "oak_log", station: {key: "oak_log", h: 2}}, sawyer: {kind: "shed", yard: "oak_planks", station: {key: "workbench"}},
  quarrier: {kind: "pit", yard: "cobble", station: {key: "stone", h: 3}}, miner: {kind: "pit", yard: "iron_ore", station: {key: "iron_ore", h: 3}},
  smith: {wall: "stone_brick", roof: "shingle_red", yard: "anvil", chimney: "smokestack", station: {key: "anvil"}}, papermaker: {roof: "thatch", yard: "crate", station: {key: "workbench"}},
  scribe: {yard: "bookshelf", station: {key: "desk_oak"}}, pyrotechnist: {wall: "sandstone_brick", yard: "lantern_paper_red", station: {key: "tinker_table"}}, builder: {yard: "scaffold", station: {key: "fletch_bench"}},
  trader: {yard: "crate", station: {key: "counter_oak"}}, guard: {kind: "tower", yard: "cobble"},
  musician: {yard: "bell"}, idle: {},
};

let resolved = null;
/** Query. Block id by key, resolved once (the registry is complete by the first column); throws on an unknown key so a typo fails at generation time. */
export function idOf(key) {
  resolved ??= new Map();
  if (!resolved.has(key)) {
    const id = ID[key];
    if (id === undefined) throw new Error(`frontier paint: unknown block "${key}"`);
    resolved.set(key, id);
  }
  return resolved.get(key);
}

/** Command. Fills an inclusive box through `put`. */
function box(put, x0, y0, z0, x1, y1, z1, id) {
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, id);
}
/** Command. The four walls of an inclusive box through `put`. */
function shell(put, x0, y0, z0, x1, y1, z1, id) {
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || z === z0 || z === z1) put(x, y, z, id);
}

/**
 * Pure function. The middle cell of a lot's side `face` (the door) and the cell just outside it, [x, z] each.
 * @example doorOf({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}) // {door: [3, 6], out: [3, 7]}
 */
export function doorOf(lot) {
  const mx = (lot.x0 + lot.x1) >> 1, mz = (lot.z0 + lot.z1) >> 1;
  const at = {n: [[mx, lot.z0], [mx, lot.z0 - 1]], s: [[mx, lot.z1], [mx, lot.z1 + 1]], e: [[lot.x1, mz], [lot.x1 + 1, mz]], w: [[lot.x0, mz], [lot.x0 - 1, mz]]}[lot.face];
  return {door: at[0], out: at[1]};
}

/**
 * Pure function. A lot in the door's own terms: u runs along the door's wall (0 to w-1, left to right as one stands in the doorway looking in), v runs inward from the door's wall (0 = the wall row,
 * 1 = the first cell inside). Workshop objects are placed in these terms, so they stand at the back of the room whichever way the door faces.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot
 * @returns {{w: number, d: number, at: (u: number, v: number) => number[]}} w = cells along the wall, d = cells deep, at(u, v) = block cell [x, z]
 * @example lotFrame({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}).at(3, 0) // [3, 6] (the door cell, as doorOf)
 * @example lotFrame({x0: 0, z0: 0, x1: 6, z1: 6, face: "w"}).at(1, 2) // [2, 1]
 */
export function lotFrame({x0, z0, x1, z1, face}) {
  const alongZ = face === "n" || face === "s", at = {s: (u, v) => [x0 + u, z1 - v], n: (u, v) => [x0 + u, z0 + v], e: (u, v) => [x1 - v, z0 + u], w: (u, v) => [x0 + v, z0 + u]}[face];
  return {w: (alongZ ? x1 - x0 : z1 - z0) + 1, d: (alongZ ? z1 - z0 : x1 - x0) + 1, at};
}

/**
 * Pure function. The objects of a workshop room and the places to work at them, in door terms (lotFrame): a bench-type room (a house with a station) has its objects along the back wall,
 * a shed a row of work objects with its pile behind, a pit a rock face along the back. A fisher's shed has no work object: the fishers work on the shore of the lake (sites.js). One work place per cell along the row: the worker stands on the cell
 * in front and faces the object.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {string} job
 * @returns {{blocks: Array<{cell: number[], y: number, h: number, key: string}>, spots: Array<{stand: number[], target: number[]}>}} blocks: y = height above the floor level, h = how many blocks high;
 *   spots: block cells [x, z]. Empty for a job with no work object (farmers have a field, guards a tower door).
 * @example stationsOf({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, "smith").spots[0] // {stand: [1, 2], target: [1, 1]}
 * @example stationsOf({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, "farmer").spots // []
 */
export function stationsOf(lot, job) {
  const w = WORKSHOP[job], station = w?.station, f = lotFrame(lot), cols = Array.from({length: f.w - 2}, (_, i) => i + 1);
  if (!station) return {blocks: [], spots: []};
  const row = (v, key, h = 1, y = 1) => cols.map(u => ({cell: f.at(u, v), y, h, key})), spot = (stand, target) => cols.map(u => ({stand: f.at(u, stand), target: f.at(u, target)}));
  switch (w.kind ?? "house") {
    case "shed": return {blocks: [...row(3, station.key, station.h), ...row(4, w.yard, 2)], spots: spot(2, 3)};
    case "pit": return {blocks: row(f.d - 2, station.key, station.h), spots: spot(f.d - 3, f.d - 2)};
    default: return {blocks: row(f.d - 2, station.key, station.h), spots: spot(f.d - 3, f.d - 2)};
  }
}

/** Beds the sim gives a house (v7 HOUSE_BEDS): bedSlots always answers this many places to lie down, indexed by the sim's bed slot. */
export const HOUSE_BED_SLOTS = 5;

/**
 * Query. Where each of a house's sim bed slots lies down: the design of the house (homes.js) for its household, mapped to the lot. Slot k is the bed the sim gave the resident with
 * `home.bed` k; a slot nobody has lies at the first bed.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string, home?: object}} lot - a house lot (the door is in the middle of the `face` wall)
 * @returns {Array<{lie: number[], lift: number}>} HOUSE_BED_SLOTS entries: lie = block-space [x, z] of the sleeper, lift = blocks above the floor (an upper bunk)
 * @example bedSlots({x0: 0, z0: 0, x1: 8, z1: 8, face: "s"}).length // 5
 */
export function bedSlots(lot) {
  const d = lotDesign(lot), fr = homeFrame(lot, d.W, d.D);
  return Array.from({length: HOUSE_BED_SLOTS}, (_, k) => { const s = d.slots[k] ?? d.slots.find(Boolean); return {lie: fr.world(s.lie[0], s.lie[1]), lift: s.lift}; });
}

/**
 * Pure function. Height of a stock pile for an amount of a good.
 * @example pileHeight(0) // 0
 * @example pileHeight(10) // 3
 * @example pileHeight(14856) // 9
 */
export const pileHeight = units => (units <= 0 ? 0 : Math.ceil(Math.log10(1 + units) * PILE_PER_DECADE));

/**
 * Pure function. The benches of a town square: a row along its east edge, facing west into the square (where the elders sit).
 * @param {number} cx @param {number} cz @returns {Array<{at: number[], face: string}>} cells [x, z]
 * @example benchesOf(100, 200)[0] // {at: [105, 196], face: "w"}
 */
export const benchesOf = (cx, cz) => [-4, -2, 0, 2].map(dz => ({at: [cx + 5, cz + dz], face: "w"}));

/** Cells (counter blocks) each market stall is wide, and so how many sellers stand behind it. */
const STALL_WIDTH = 2;

/**
 * Pure function. The market stalls of a town square: one counter of STALL_WIDTH blocks for each good a trade sells (JOB_GOOD order), in two rows of counters along the middle of the square's
 * north and south sides, a seller's cell behind each counter block (towards the nearer edge) and the cell they face.
 *
 * @param {number} cx @param {number} cz - the town's centre
 * @returns {Array<{job: string, counter: number[][], stand: number[][], target: number[][]}>} cells [x, z]; stand[i] faces target[i] (the counter block in front)
 * @example stallsOf(100, 200)[0] // {job: "farmer", counter: [[94, 195], [95, 195]], stand: [[94, 194], [95, 194]], target: [[94, 195], [95, 195]]}
 * @example stallsOf(100, 200)[5].stand[0] // [94, 204]
 */
export function stallsOf(cx, cz) {
  const jobs = Object.keys(JOB_GOOD), perRow = Math.ceil(jobs.length / 2);
  return jobs.map((job, i) => {
    const south = i >= perRow, z = south ? cz + 3 : cz - 5, behind = south ? z + 1 : z - 1, xs = Array.from({length: STALL_WIDTH}, (_, k) => cx - 6 + (i % perRow) * STALL_WIDTH + k);
    return {job, counter: xs.map(x => [x, z]), stand: xs.map(x => [x, behind]), target: xs.map(x => [x, z])};
  });
}

/**
 * Pure function. Where a town's square puts its things: the town sign, the bounty board, the fire, the lamps, and one stock pile (with
 * its sign) per good. Piles stand along the square's north and west edges, each sign on the open side.
 *
 * @param {object} town - town plan (layout.js townPlan)
 * @param {string[]} goods - the sim's goods in order
 * @returns {{sign: number[], board: number[], fire: number[], lamps: number[][], piles: Array<{good: string, at: number[], sign: number[], face: string}>}}
 * @example squareSpots({cx: 100, cz: 200}, ["grain"]).piles[0] // {good: "grain", at: [92, 192], sign: [92, 193], face: "s"}
 */
export function squareSpots(town, goods) {
  const {cx, cz} = town, stalls = stallsOf(cx, cz), benches = benchesOf(cx, cz);
  const north = [-8, -6, -4, -2, 0, 2, 4].map(dx => ({at: [cx + dx, cz - 8], sign: [cx + dx, cz - 7], face: "s"}));
  const west = [-6, -4, -2, 0, 2].map(dz => ({at: [cx - 8, cz + dz], sign: [cx - 7, cz + dz], face: "e"}));
  const spots = [...north, ...west];
  if (goods.length > spots.length) throw new Error(`frontier paint: ${goods.length} goods but only ${spots.length} pile spots on a square`);
  return {stalls, benches, sign: [cx + 4, cz + 6], board: [cx + 1, cz + 6], fire: [cx - 1, cz - 1], lamps: [[cx - 9, cz - 9], [cx + 6, cz - 9], [cx - 9, cz + 6], [cx + 6, cz + 6]],
    piles: goods.map((good, i) => ({good, ...spots[i]}))};
}

/**
 * Pure function. Text of a town sign.
 * @example townSignLines({name: "Coldfield", stage: "city", pop: 99, treasury: 1234}) // ["COLDFIELD", "CITY, 99 PEOPLE", "TREASURY 1234"]
 */
export const townSignLines = t => [t.name.toUpperCase(), `${t.stage.toUpperCase()}, ${t.pop} PEOPLE`, `TREASURY ${Math.round(t.treasury)}`];

/**
 * Pure function. Text of a bounty board.
 * @example boardLines([{text: "Bring 20 stone", reward: 40}]) // ["BOUNTY BOARD", "BRING 20 STONE: 40"]
 * @example boardLines([]) // ["BOUNTY BOARD", "NO BOUNTIES"]
 */
export const boardLines = bounties => ["BOUNTY BOARD", ...(bounties.length ? bounties.map(b => `${b.text.toUpperCase()}: ${Math.round(b.reward)}`) : ["NO BOUNTIES"])];

/**
 * Pure function. Text of a stock pile's sign.
 * @example pileLines("stone", 14856.4, 1.2) // ["STONE", "14856", "1.20 COIN"]
 */
export const pileLines = (good, units, price) => [good.toUpperCase(), String(Math.floor(units)), `${price.toFixed(2)} COIN`];

/**
 * Pure function (returns closures over tables built once). The ground of a plan: height, biome, water and road cells. Everything the
 * columns and the live repaints need to agree on comes from here, so it is built from the year-100 plan only (later plans keep it).
 *
 * @param {{towns: object[], roads: object[]}} plan
 * @returns {{heightAt: Function, naturalHeightAt: Function, addPad: Function, addRoad: Function, biomeAt: Function, waterAt: Function, road: Function, segCells: Function, nearTown: Function, nearTownWithin: Function, lakes: object[]}}
 * @example makeGround(plan).heightAt(541, 450) // 40 (a town square is flat)
 */
export function makeGround(plan) {
  const hill = makeNoise(SALT, "hills").n2, wobX = makeNoise(SALT, "border-x").n2, wobZ = makeNoise(SALT, "border-z").n2;
  const towns = plan.towns;
  // every town has natural water out in the landscape (lakes.js): a coast town's big lake, any other town's pond
  const lakes = lakesOf(plan, SALT), wobble = shoreNoise(SALT);
  /** Query. The town whose reach is nearest, and how far outside its reach the cell lies (negative inside). */
  const nearTown = (x, z) => {
    let best = null, bd = Infinity;
    for (const t of towns) { const d = Math.hypot(x - t.cx, z - t.cz) - t.reach; if (d < bd) { bd = d; best = t; } }
    return {town: best, out: bd};
  };
  /** Query. Whether (x, z) lies within `margin` blocks of some town's reach (same test as nearTown(x, z).out < margin, without the square roots). */
  const nearTownWithin = (x, z, margin) => towns.some(t => (x - t.cx) ** 2 + (z - t.cz) ** 2 < (t.reach + margin) ** 2);
  const biomeAt = (x, z) => {
    const qx = x + wobX(x / BORDER_SCALE, z / BORDER_SCALE) * BORDER_WOBBLE, qz = z + wobZ(x / BORDER_SCALE, z / BORDER_SCALE) * BORDER_WOBBLE;
    let best = towns[0], bd = Infinity;
    for (const t of towns) { const d = Math.hypot(qx - t.cx, qz - t.cz); if (d < bd) { bd = d; best = t; } }
    return best.biome;
  };
  const lakeDepth = (x, z) => depthAt(lakes, x, z, wobble);
  const naturalHeightAt = (x, z) => {
    const depth = lakeDepth(x, z);
    if (depth > 0) return WATER_Y - depth;
    const {out} = nearTown(x, z), fade = smoothstep(FLAT_MARGIN, FLAT_MARGIN + HILL_FADE, out);
    if (fade <= 0) return GROUND_Y;
    return GROUND_Y + Math.round(fade * HILL_AMP[biomeAt(x, z)] * Math.max(0, fbm2(hill, x / HILL_SCALE, z / HILL_SCALE, HILL_OCTAVES) + 0.3));
  };
  const waterAt = (x, z) => lakeDepth(x, z) > 0;
  // pads: flat ground made later for a town founded after the plan (live.js): [x0, z0, x1, z1] rectangles, flat at GROUND_Y over the natural land
  const pads = [], onPad = (x, z) => pads.some(p => x >= p[0] && x <= p[2] && z >= p[1] && z <= p[3]);
  const heightAt = (x, z) => (onPad(x, z) ? GROUND_Y : naturalHeightAt(x, z));
  /** Command. Makes the rectangle [x0, z0, x1, z1] flat ground (heightAt answers GROUND_Y there from now on). */
  const addPad = rect => { pads.push(rect); };

  // roads: cells within ROAD_HALF of each segment's line, outside every town's reach (+ ROAD_STOP); built if any road there is built
  const cells = new Map(), segs = new Map();
  const key = (x, z) => `${x},${z}`;
  const roadBounds = [Infinity, Infinity, -Infinity, -Infinity]; // [x0, z0, x1, z1] of every road cell: `road` skips the string key for land beyond it (the far view asks for millions of columns)
  /** Command. Makes the cells of road `r` (index `ri`; its segments are ri:0, ri:1, ...) except round the towns of `around` (the plan's own towns unless a founded town's road is added). */
  const addRoad = (r, ri, around = towns) => r.segs.forEach((s, si) => {
    const list = [], len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0), steps = Math.max(1, Math.ceil(len * 2));
    for (let k = 0; k <= steps; k++) {
      const px = s.x0 + (s.x1 - s.x0) * k / steps, pz = s.z0 + (s.z1 - s.z0) * k / steps;
      const along = Math.hypot(px - r.segs[0].x0, pz - r.segs[0].z0), stakeHere = Math.floor(along) % STAKE_EVERY === 0;
      for (let dz = -ROAD_HALF; dz <= ROAD_HALF; dz++) for (let dx = -ROAD_HALF; dx <= ROAD_HALF; dx++) {
        const x = Math.round(px) + dx, z = Math.round(pz) + dz;
        if (around.some(t => Math.hypot(x - t.cx, z - t.cz) < t.reach + ROAD_STOP)) continue;
        const k2 = key(x, z), old = cells.get(k2), stake = stakeHere && dx === 0 && dz === 0;
        roadBounds[0] = Math.min(roadBounds[0], x); roadBounds[1] = Math.min(roadBounds[1], z); roadBounds[2] = Math.max(roadBounds[2], x); roadBounds[3] = Math.max(roadBounds[3], z);
        cells.set(k2, {x, z, built: Math.max(old?.built ?? 0, s.built), stake: !!(old?.stake || stake), roads: [...(old?.roads ?? []), [ri, si]]});
        list.push(k2);
      }
    }
    segs.set(`${ri}:${si}`, [...new Set(list)]);
  });
  plan.roads.forEach((r, ri) => addRoad(r, ri));
  /** Query. The road cell at (x, z) or undefined. */
  const road = (x, z) => (x < roadBounds[0] || x > roadBounds[2] || z < roadBounds[1] || z > roadBounds[3] ? undefined : cells.get(key(x, z)));
  /** Query. Road cells of segment si of road ri: [{x, z, built, stake, roads}]. */
  const segCells = (ri, si) => (segs.get(`${ri}:${si}`) ?? []).map(k => cells.get(k));
  const ground = {heightAt, naturalHeightAt, addPad, addRoad, biomeAt, waterAt, road, segCells, nearTown, nearTownWithin, lakes, shoreWobble: wobble};
  ground.groves = grovesOf(plan, ground, SALT); // the woods of each town (woods.js), out in the landscape
  return ground;
}

/** The four cells beside a cell. */
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Blocks above the pad's ground that are cleared where the land was higher: the tallest tree (trunk and leaves) there can be. */
const TREE_ROOM = TRUNK[1] + 2 * LEAF_R + 2;

/**
 * Command. Makes one column flat ground at GROUND_Y: fills a dip with soil, cuts a rise (and the trees on it) away, and puts the biome's top block and soil on top. Water is left alone.
 * @param {Function} put - (x, y, z, id) @param {object} ground - makeGround result (naturalHeightAt) @param {number} x @param {number} z @param {string} biome - the town's biome (its ground blocks)
 */
export function paintPadColumn(put, ground, x, z, biome) {
  if (ground.waterAt(x, z)) return;
  const n = ground.naturalHeightAt(x, z), [top, soil] = GROUND[biome];
  for (let y = Math.max(n, GROUND_Y) + TREE_ROOM; y > GROUND_Y; y--) put(x, y, z, 0);
  put(x, GROUND_Y, z, idOf(top));
  for (let y = Math.min(n + 1, GROUND_Y - SOIL); y < GROUND_Y; y++) put(x, y, z, idOf(soil));
}

/**
 * Command. Paints one road cell through `put`: built = a path (a plank deck over water), planned = the biome's ground with a fence
 * stake on the line every STAKE_EVERY blocks.
 *
 * @param {Function} put - (x, y, z, id)
 * @param {object} ground - makeGround result
 * @param {{x: number, z: number, stake: boolean}} cell
 * @param {number} built - 1 built, 0 planned
 * @param {string|null} [work] - a crew's stage on an unbuilt cell: "cleared" (the stake and growth gone), "levelled" (the soil under the biome's top bare)
 */
export function paintRoadCell(put, ground, cell, built, work = null) {
  const {x, z} = cell, h = ground.heightAt(x, z), water = ground.waterAt(x, z), [top, soil] = GROUND[ground.biomeAt(x, z)];
  if (water) { put(x, WATER_Y, z, built ? idOf("oak_planks") : idOf("water_8")); put(x, WATER_Y + 1, z, 0); return; }
  put(x, h, z, built ? idOf("path") : work === "levelled" ? idOf(soil) : idOf(top));
  put(x, h + 1, z, !built && !work && cell.stake ? idOf("fence") : 0);
}

/**
 * Command. Builds one generated column of the world (the ground, water, roads, trees and cacti; towns come after, in terrain.js).
 *
 * @param {object} c - ages/kit.js makeColumn
 * @param {object} ground - makeGround result
 */
export function paintGround(c, ground) {
  const bedrock = idOf("bedrock"), stone = idOf("stone"), water = idOf("water_8");
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    const h = ground.heightAt(x, z), biome = ground.biomeAt(x, z), [biomeTop, soil] = GROUND[biome], water0 = ground.waterAt(x, z);
    const top = !water0 && NEIGHBOURS.some(([dx, dz]) => ground.waterAt(x + dx, z + dz)) ? "sand" : biomeTop; // a beach: the dry cells touching water
    c.biomes[(z - c.z0) * (c.x1 - c.x0 + 1) + (x - c.x0)] = SIM_BIOME[biome];
    c.set(x, 0, z, bedrock);
    c.layers(x, z, 1, h, [[idOf(top), 1], [idOf(soil), SOIL], [stone, 999]]);
    if (h < WATER_Y) c.box(x, h + 1, z, x, WATER_Y, z, water);
    const cell = ground.road(x, z);
    if (cell) paintRoadCell(c.set, ground, cell, cell.built);
  }
  // trees and cacti: one jittered candidate per TREE_GRID square; the leaves reach LEAF_R into the next column, so look one square further
  const g0x = Math.floor((c.x0 - LEAF_R) / TREE_GRID), g1x = Math.floor((c.x1 + LEAF_R) / TREE_GRID);
  const g0z = Math.floor((c.z0 - LEAF_R) / TREE_GRID), g1z = Math.floor((c.z1 + LEAF_R) / TREE_GRID);
  for (let gz = g0z; gz <= g1z; gz++) for (let gx = g0x; gx <= g1x; gx++) {
    const h0 = hash3(SALT, gx, 1, gz), x = gx * TREE_GRID + (h0 % TREE_GRID), z = gz * TREE_GRID + ((h0 >>> 8) % TREE_GRID);
    const biome = ground.biomeAt(x, z), roll = rand01(hash3(SALT, gx, 2, gz));
    if (ground.nearTown(x, z).out < TREE_CLEAR || ground.waterAt(x, z) || ground.road(x, z) || groveCovers(ground.groves, x, z)) continue;
    const h = ground.heightAt(x, z);
    if (biome === "desert") { if (roll < CACTUS_CHANCE) c.set(x, h + 1, z, idOf("cactus_barrel")); continue; }
    if (roll >= TREE_CHANCE[biome]) continue;
    const trunk = TRUNK[0] + (hash3(SALT, gx, 3, gz) % (TRUNK[1] - TRUNK[0] + 1)), leaves = idOf(biome === "snow" ? "oak_leaves_deep" : "oak_leaves");
    c.ball(x, h + trunk, z, LEAF_R + 0.5, leaves);
    c.box(x, h + 1, z, x, h + trunk, z, idOf("oak_log"));
  }
}

/** The far land's water surface sits this far under the top of the water block (lod/mesh.js WATER_TOP: the same 0.9 as the home world's sea). */
const FAR_WATER_TOP = 0.9;
/** Share of a TREE_GRID square a crown covers seen from above, and the height of a tree's top over the ground: what the far land shows of the trees. */
const CROWN_COVER = Math.PI * (LEAF_R + 0.5) ** 2 / TREE_GRID ** 2, TREE_HEIGHT = (TRUNK[0] + TRUNK[1]) / 2 + LEAF_R;

/**
 * Query (shared result object). What the land at (x, z) looks like from above, for the far view (lod/sample.js `lodPoint`): the ground block's colour,
 * the lakes as water, built roads as path, trees as a share of leaf colour, and what a town's painter draws (farland.js: building masses, square, wall ring).
 *
 * @param {object} ground - makeGround result
 * @param {{top: Float32Array, side: Float32Array, water: number[], ice: number[]}} palette - lod/palette.js (linear colours per block id)
 * @param {number} x @param {number} z - block column
 * @param {{at: Function}} towns - farland.js makeFarTowns result
 * @param {{top: number, ground: number, rgb: number[], side: number[], water: boolean, frozen: boolean, cover: number}} out - written and returned
 * @returns {object} out
 * @example // farPoint(makeGround(PLANS.v3), palette, 541, 450, towns, out).top // 41 (a town square is flat at GROUND_Y 40: the top face is at 41)
 */
export function farPoint(ground, palette, x, z, towns, out) {
  const h = ground.heightAt(x, z), biome = ground.biomeAt(x, z);
  out.frozen = false; out.cover = 0;
  if (h < WATER_Y) { // a coast lake over a sunken cell
    out.water = true; out.top = out.ground = WATER_Y + FAR_WATER_TOP;
    for (let k = 0; k < 3; k++) out.rgb[k] = out.side[k] = palette.water[k];
    return out;
  }
  out.water = false;
  const built = towns.at(x, z);
  if (built) { // what the town painter draws here: a floor, a wall, a roof
    for (let k = 0; k < 3; k++) out.rgb[k] = out.side[k] = palette.top[built.id * 3 + k];
    out.ground = out.top = built.y + 1;
    return out;
  }
  const road = ground.road(x, z), id = idOf(road?.built ? "path" : GROUND[biome][0]), soil = idOf(GROUND[biome][1]);
  for (let k = 0; k < 3; k++) { out.rgb[k] = palette.top[id * 3 + k]; out.side[k] = palette.side[soil * 3 + k]; }
  out.ground = out.top = h + 1;
  const chance = road ? 0 : TREE_CHANCE[biome]; // the painter keeps trees off roads and (TREE_CLEAR) away from towns
  if (chance > 0 && !ground.nearTownWithin(x, z, TREE_CLEAR)) {
    out.cover = Math.min(1, chance * CROWN_COVER);
    const leaf = idOf(biome === "snow" ? "oak_leaves_deep" : "oak_leaves");
    for (let k = 0; k < 3; k++) { out.rgb[k] = out.rgb[k] * (1 - out.cover) + palette.top[leaf * 3 + k] * out.cover; out.side[k] = out.rgb[k]; }
    out.top += out.cover * TREE_HEIGHT;
  }
  return out;
}

/** Command. A house shell with a door, windows and a roof, in `wall` and `roof` blocks, over the lot's floor at GROUND_Y. */
function house(put, lot, wall, roof, shape, height = 3) {
  const G = GROUND_Y, {x0, z0, x1, z1} = lot;
  box(put, x0 + 1, G, z0 + 1, x1 - 1, G, z1 - 1, idOf("oak_planks"));
  shell(put, x0, G + 1, z0, x1, G + height, z1, idOf(wall));
  const mx = (x0 + x1) >> 1, mz = (z0 + z1) >> 1;
  for (const [x, z] of [[mx, z0], [mx, z1], [x0, mz], [x1, mz]]) put(x, G + 2, z, idOf("glass"));
  const {door} = doorOf(lot);
  put(door[0], G + 1, door[1], 0); put(door[0], G + 2, door[1], 0);
  const top = G + height + 1;
  if (shape === "flat") { box(put, x0, top, z0, x1, top, z1, idOf(roof)); return top; }
  for (let k = 0; x0 + k <= x1 - k && z0 + k <= z1 - k; k++) box(put, x0 + k, top + k, z0 + k, x1 - k, top + k, z1 - k, idOf(roof));
  return top + ((Math.min(x1 - x0, z1 - z0)) >> 1);
}

/** Command. A small stack of `key` blocks just outside the lot's door, to one side (what the place makes or keeps). */
function yard(put, lot, key) {
  const [x, z] = yardCell(lot);
  put(x, GROUND_Y + 1, z, idOf(key));
}

/**
 * Pure function. The cell of a lot's yard stack: outside the door, two blocks to one side.
 *
 * @param {{face: string, x0: number, z0: number, x1: number, z1: number}} lot
 * @returns {number[]} [x, z]
 * @example yardCell({x0: 10, z0: 10, x1: 15, z1: 15, face: "s"}) // [x, z] two blocks beside the door's doorstep
 */
export function yardCell(lot) {
  const {out} = doorOf(lot), side = lot.face === "n" || lot.face === "s" ? [2, 0] : [0, 2];
  return [out[0] + side[0], out[1] + side[1]];
}

/** Command. A workshop of `job` on its lot (see WORKSHOP). */
function workshop(put, lot, style, job) {
  const w = WORKSHOP[job];
  if (!w) throw new Error(`frontier paint: no workshop drawing for job "${job}"`);
  const G = GROUND_Y, {x0, z0, x1, z1} = lot;
  if (w.kind === "field") {
    shell(put, x0, G + 1, z0, x1, G + 1, z1, idOf("fence"));
    for (let z = z0 + 1; z < z1; z++) box(put, x0 + 1, G, z, x1 - 1, G, z, idOf((z - z0) % 2 ? "dirt" : "grass"));
    for (let z = z0 + 2; z < z1; z += 2) box(put, x0 + 1, G + 1, z, x1 - 1, G + 1, z, idOf("grass_tall"));
    const {door} = doorOf(lot);
    put(door[0], G + 1, door[1], 0);
    put(x0 + 1, G + 1, z0 + 1, idOf(w.yard)); put(x0 + 1, G + 2, z0 + 1, idOf(w.yard));
    return;
  }
  if (w.kind === "shed") {
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) box(put, x, G + 1, z, x, G + 3, z, idOf("oak_log"));
    box(put, x0, G + 4, z0, x1, G + 4, z1, idOf("oak_planks_slab"));
    stationBlocks(put, lot, job);
    paintTradeMarks(put, lot, job);
    const f = lotFrame(lot);
    for (const p of w.props ?? []) { const [x, z] = f.at(p.u, f.d - 1 - p.v); put(x, G + 1, z, idOf(p.key)); } // what the trade keeps in its shed, along the back
    return;
  }
  if (w.kind === "pit") {
    box(put, x0, G, z0, x1, G, z1, idOf("gravel"));
    shell(put, x0, G + 1, z0, x1, G + 1, z1, idOf("cobble"));
    const {door} = doorOf(lot);
    put(door[0], G + 1, door[1], 0);
    stationBlocks(put, lot, job);
    return;
  }
  if (w.kind === "tower") {
    house(put, {...lot, x0: x0 + 1, z0: z0 + 1, x1: x1 - 1, z1: z1 - 1}, "cobble", "stone_brick", "flat", 7);
    for (const [x, z] of [[x0 + 1, z0 + 1], [x1 - 1, z0 + 1], [x0 + 1, z1 - 1], [x1 - 1, z1 - 1]]) put(x, G + 9, z, idOf("stone_brick"));
    put((x0 + x1) >> 1, G + 9, (z0 + z1) >> 1, idOf("torch"));
    return;
  }
  paintBuilding(put, lot, {...style, wall: w.wall ?? style.wall}, {chimney: w.chimney ?? null, wideChimney: job === "smith", openFront: job === "smith", bulge: job === "baker"});
  stationBlocks(put, lot, job);
  paintTradeMarks(put, lot, job); // what the trade does shows at its door (buildings.js)
  yard(put, lot, JOB_GOOD[job] ? PLINTH_BLOCK : w.yard ?? "crate"); // a trade that makes a good shows it on a plinth in its yard (goodsshow.js)
}

/** Command. Puts the work objects of a workshop room (stationsOf) on its floor. */
function stationBlocks(put, lot, job) {
  for (const {cell, y, h, key} of stationsOf(lot, job).blocks) for (let k = 0; k < h; k++) put(cell[0], GROUND_Y + y + k, cell[1], idOf(key));
}

/** Command. A ruin: broken stumps of wall (some blocks kept, one or two high), rubble on the floor, no roof. */
function ruin(put, lot) {
  const G = GROUND_Y, {x0, z0, x1, z1} = lot;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const edge = x === x0 || x === x1 || z === z0 || z === z1, h = hash3(SALT, x, 7, z);
    if (edge && rand01(h) < 0.55) box(put, x, G + 1, z, x, G + 1 + (h >>> 20) % 2, z, idOf("cobble"));
    else if (!edge && rand01(h) < 0.15) put(x, G + 1, z, idOf("gravel"));
  }
}

/**
 * Command. Clears a lot and draws what stands on it (see layout.js lotKinds for the kinds).
 *
 * @param {Function} put - (x, y, z, id)
 * @param {object} town - town plan (its biome picks the style)
 * @param {{kind: string, x0: number, z0: number, x1: number, z1: number, face: string}} lot
 * @throws {Error} for a lot kind or workshop job with no drawing
 */
export function paintLot(put, town, lot) {
  const G = GROUND_Y, {x0, z0, x1, z1} = lot, style = STYLE[town.biome], [kind, what, stage] = lot.kind.split(":");
  const pal = paletteOf({name: town.name ?? "the town", biome: town.biome, stock: town.stock, lots: town.lots}, {tier: 1, distance: Infinity, kind: lot.kind}); // the town's own palette for its public buildings and workshops
  box(put, x0 - 1, G + 1, z0 - 1, x1 + 1, G + LOT_TOP, z1 + 1, 0); // the margin holds the yard stack (yard): lanes are two wide, so a neighbour's margin never overlaps
  box(put, x0 - 1, G, z0 - 1, x1 + 1, G, z1 + 1, idOf(GROUND[town.biome][0]));
  if (kind !== "plot" && kind !== "ruin") { const [ox, oz] = doorOf(lot).out; put(ox, G, oz, idOf("path")); } // the doorstep
  if (kind === "plot") return; // a free plot is open ground: nobody made anything there, so nothing is drawn (a project staked on it is an "underway" lot)
  if (kind === "house") { paintHome(put, paletteOf({name: town.name ?? "the town", biome: town.biome, stock: town.stock, lots: town.lots}, {tier: lot.home?.tier ?? 1, residents: lot.home?.people.length, distance: town.cx === undefined ? Infinity : Math.hypot((lot.x0 + lot.x1) / 2 - town.cx, (lot.z0 + lot.z1) / 2 - town.cz)}), lot); return; }
  if (kind === "ruin") { ruin(put, lot); return; }
  if (kind === "underway") { paintUnderway(put, town, lot, what, Number(stage ?? 0)); return; }
  if (kind === "workplace") { workshop(put, lot, pal, what); return; }
  if (kind === "library") { paintBuilding(put, lot, {...pal, wall: "stone_brick", roof: "stone_brick", footing: null}, {height: LIBRARY_H, tallWindows: true}); box(put, x0 + 1, G + 1, z0 + 1, x0 + 1, G + 2, z1 - 1, idOf("bookshelf")); return; }
  if (kind === "venue") {
    const hall = what === "hall";
    paintBuilding(put, lot, hall ? {...pal, wall: "stone_brick", footing: null} : pal, hall ? {height: HALL_H, bell: true, banners: true} : {sign: true, benches: true, chimney: "smokestack"});
    return;
  }
  throw new Error(`frontier paint: unknown lot kind "${lot.kind}"`);
}

/**
 * Command. Paints the plinth of one stock pile (the models on it follow the stock: goodsshow.js), clearing blocks above it up to `clearTo` high (old block piles).
 * @param {Function} put @param {{good: string, at: number[]}} spot @param {number} units - unused here: the amount is shown by goodsshow.js @param {number} [clearTo]
 */
export function paintPile(put, spot, units, clearTo = 0) {
  const [x, z] = spot.at;
  put(x, GROUND_Y + 1, z, idOf(PLINTH_BLOCK));
  for (let y = 2; y <= clearTo; y++) put(x, GROUND_Y + y, z, 0); // the old tall piles of blocks (before the plinth) are cleared
}

/** Longest door path (blocks) from a doorstep out to its lane: a door further from every lane than this gets none (the lane layout keeps doors within a few blocks). */
const DOOR_PATH_MAX = 8;

/**
 * Command. Paints a footpath from each built lot's doorstep straight out to the nearest lane cell in the direction the door faces, so every door reaches a lane.
 * @param {Function} put @param {object} town - plan town (lots, lanes) @param {Function} hits - (x0, z0, x1, z1) whether a rectangle is being painted
 */
function doorPaths(put, town, hits) {
  const lane = new Set((town.lanes ?? []).flatMap(l => laneCells(l, l.from, l.to).map(([x, z]) => x + "," + z))), STEP = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]};
  for (const lot of town.lots) {
    if (lot.kind === "plot" || lot.kind === "ruin") continue;
    const [dx, dz] = STEP[lot.face], [x0, z0] = doorOf(lot).out, cells = [];
    for (let k = 1; k <= DOOR_PATH_MAX; k++) { const x = x0 + dx * k, z = z0 + dz * k; if (lane.has(x + "," + z)) { for (const [px, pz] of cells) if (hits(px, pz, px, pz)) put(px, GROUND_Y, pz, idOf("path")); break; } cells.push([x, z]); }
  }
}

/**
 * Command. Paints a whole town: square, signs, lamps, fire, stock piles, lots, wall. Sign texts go to `sign(x, y, z, lines)`.
 *
 * @param {Function} put - (x, y, z, id)
 * @param {Function} sign - (x, y, z, lines)
 * @param {object} town - town plan with stock, price, bounties
 * @param {object} ground
 * @param {(x0: number, z0: number, x1: number, z1: number) => boolean} hits - whether a rectangle touches the area being painted
 */
export function paintTown(put, sign, town, ground, hits) {
  const G = GROUND_Y, [sx0, sz0, sx1, sz1] = town.square, spots = squareSpots(town, Object.keys(town.stock));
  if (hits(sx0, sz0, sx1, sz1)) {
    box(put, sx0, G, sz0, sx1, G, sz1, idOf("flagstone"));
    put(...spotY(spots.sign, G + 1), idOf("sign_post_s")); sign(...spotY(spots.sign, G + 1), townSignLines(town));
    put(...spotY(spots.board, G + 1), idOf("sign_post_s")); sign(...spotY(spots.board, G + 1), boardLines(town.bounties));
    put(...spotY(spots.fire, G + 1), idOf("campfire"));
    for (const l of spots.lamps) { put(...spotY(l, G + 1), idOf("fence")); put(...spotY(l, G + 2), idOf("lantern")); }
    for (const s of spots.stalls) for (const c of s.counter) put(...spotY(c, G + 1), idOf("counter_oak"));
    for (const p of spots.piles) {
      paintPile(put, p, town.stock[p.good]);
      put(...spotY(p.sign, G + 1), idOf("sign_post_" + p.face)); sign(...spotY(p.sign, G + 1), pileLines(p.good, town.stock[p.good], town.price[p.good]));
    }
  }
  for (const lane of town.lanes ?? []) for (const [x, z] of laneCells(lane, lane.from, lane.to)) if (hits(x, z, x, z)) put(x, G, z, idOf("path")); // the footpaths first: lots and the square paint over their margins
  for (const b of benchesOf(town.cx, town.cz)) if (hits(b.at[0], b.at[1], b.at[0], b.at[1])) put(...spotY(b.at, G + 1), idOf("bench_oak"));
  for (const lot of town.lots) if (hits(lot.x0 - 1, lot.z0 - 1, lot.x1 + 1, lot.z1 + 1)) paintLot(put, town, lot);
  doorPaths(put, town, hits);
  if (town.wall && hits(town.cx - town.wall, town.cz - town.wall, town.cx + town.wall, town.cz + town.wall)) paintWall(put, town, ground);
}

/** Pure function. [x, z] and a height to [x, y, z]. @example spotY([3, 4], 41) // [3, 41, 4] */
export const spotY = ([x, z], y) => [x, y, z];

/**
 * Command. Paints the fishing place of a town on its lake (sites.js fishSite): the bait patch of dug earth, and a jetty of planks on log piles out over the water with a
 * post, a lantern and a barrel and crate at its root. Everything stands on the ground or on the log piles under the planks.
 *
 * @param {Function} put - (x, y, z, id) @param {{bait: {cells: number[][]}, jetty: number[][]}|null} site @param {{heightAt: Function}} ground
 */
export function paintFishing(put, site, ground) {
  if (!site) return;
  const G = GROUND_Y;
  for (const [x, z] of site.bait.cells) { const h = ground.heightAt(x, z); put(x, h, z, idOf("dirt")); put(x, h + 1, z, 0); }
  site.jetty.forEach(([x, z], i) => {
    put(x, G, z, idOf("oak_planks"));
    const bed = ground.heightAt(x, z);
    if (bed < G - 1 && i % 2 === 1) for (let y = bed + 1; y < G; y++) put(x, y, z, idOf("oak_log")); // log piles under every other plank, down to the lake bed
  });
  const [ex, ez] = site.jetty.at(-1), [rx, rz] = site.jetty[0];
  const bed = ground.heightAt(ex, ez);
  for (let y = bed + 1; y < G; y++) put(ex, y, ez, idOf("oak_log"));
  put(ex, G + 1, ez, idOf("fence")); put(ex, G + 2, ez, idOf("lantern"));
  const along = Math.abs(ex - rx) >= Math.abs(ez - rz) ? [Math.sign(rx - ex), 0] : [0, Math.sign(rz - ez)]; // from the water to the land
  const side = [Math.abs(along[1]), Math.abs(along[0])]; // across the jetty
  const stack = (x, z, id) => { if (!ground.waterAt(x, z)) put(x, ground.heightAt(x, z) + 1, z, idOf(id)); }; // only on dry ground, so it stands on something
  stack(rx + along[0] + side[0], rz + along[1] + side[1], "barrel"); stack(rx + along[0] - side[0], rz + along[1] - side[1], "crate");
}
