/**
 * Painter of the Frontier demo world: turns a plan (layout.js worldPlan) into blocks. The ground (hills, biomes, coast lakes, roads,
 * trees) is a fixed function of the year-100 plan; towns are drawn lot by lot with `put(x, y, z, id)` so the same code paints a
 * generated column (terrain.js, put clipped to the column) and repaints a lot, a road stretch or a stock pile live when the sim
 * changes it (runtime.js, put = a world edit). Runs in the world workers and on the main thread: no DOM, no three.js.
 * Every shape, block choice and number here is invented and not approved by owner.
 */
import {SEA} from "../../constants.js";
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
import {paintBuilding, paintShed, paintTradeMarks, HALL_H, LIBRARY_H, TAVERN_H, TAVERN_CHIMNEY_RISE, CHIMNEY_RISES} from "./buildings.js";
import {grovesOf, groveCovers} from "./woods.js";
import {workshopPlaces, paintPlaces} from "./places.js";
import {kilnFire} from "../../actor/kilnfire.js";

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
/** The worn edge of a town lane: the four sides a lane cell is edged on, the block, the share (0 to 1) of edge cells that get it and the hash seed. Invented, not approved by owner. */
const VERGE_SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], VERGE_SHARE = 0.55, VERGE_SEED = 7331;
/** A staked (planned, not yet built) road stretch has a fence post every STAKE_EVERY blocks along its middle. */
const STAKE_EVERY = 6;
/** Soil blocks under the top block before stone. */
const SOIL = 3;
/** Trees: one candidate per TREE_GRID square, the chance it grows per biome, kept TREE_CLEAR blocks off towns, trunk height range. */
const TREE_GRID = 7, TREE_CLEAR = 6, TRUNK = [4, 6], LEAF_R = 2;
const TREE_CHANCE = {forest: 0.75, plains: 0.06, hills: 0.12, snow: 0.35, coast: 0.05, desert: 0};
/** Desert cactus chance per TREE_GRID square. */
const CACTUS_CHANCE = 0.25;
/** Height (blocks over the ground) a lot repaint clears: the tallest building (the hall with its belfry, spire and lantern, which tops out about 24 over the ground; tests/frontier_forms.mjs checks it) and its roof fit under it. */
export const LOT_TOP = 26;
/** The roof of the hall (the fired clay tile the wealthiest households buy, here paid by the town) and of the library (slate, split from the stone its walls are cut from): materials a town can make, not paint (invented, not approved by owner). */
const CIVIC_ROOFS = {hall: "red_brick", library: "slate_tile"};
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
  plains: {wall: "oak_planks", roof: "thatch", shape: "peak"}, forest: {wall: "logwall_oak", roof: "pine_planks", shape: "peak"},
  hills: {wall: "cobble", roof: "basalt_brick", shape: "peak"}, coast: {wall: "oak_planks", roof: "pine_planks", shape: "peak"},
  desert: {wall: "sandstone_brick", roof: "sandstone", shape: "flat"}, snow: {wall: "logwall_pine", roof: "pine_planks", shape: "peak"},
};
/** Top and soil block per biome. */
const GROUND = {plains: ["grass", "dirt"], forest: ["grass", "dirt"], hills: ["grass", "dirt"], coast: ["sand", "sand"], desert: ["sand", "sandstone"], snow: ["snowdirt", "dirt"]};
/** Pure function. The top block of a biome's ground ("grass", "sand", "snowdirt"). @example groundTop("desert") // "sand" */
export const groundTop = biome => GROUND[biome][0];
/** Pure function. The wild cover a field left fallow carries on ground that does not grow grass: dry brush in a desert, none elsewhere. @example wildCover("desert") // "dry_brush" @example wildCover("coast") // null */
export const wildCover = biome => (biome === "desert" ? "dry_brush" : null);
/** What feet make of each kind of ground, and the worn edge a lane keeps on it (null: that ground needs none). Invented, not approved by owner: earth packs to the Trodden Path with gravel scattered beside it, sand to trodden sand, snow to packed snow. */
const SURFACE_STEP = {grass: {trodden: "path", verge: "gravel"}, dirt: {trodden: "path", verge: "gravel"}, sand: {trodden: "path_sand", verge: null}, snowdirt: {trodden: "packedsnow", verge: null}};
/**
 * Pure function. What a cell of a ground block becomes where people walk it every day: the path look of that surface (the same block the player makes with a shovel).
 * @param {string} groundKey - block key of the ground ("grass", "dirt", "sand", "snowdirt")
 * @returns {{fresh: string, trodden: string}}
 * @throws {Error} for a ground with no entry
 * @example surfaceStep("sand") // {fresh: "sand", trodden: "path_sand"}
 * @example surfaceStep("grass") // {fresh: "grass", trodden: "path"}
 */
export function surfaceStep(groundKey) {
  const s = SURFACE_STEP[groundKey];
  if (!s) throw new Error(`frontier paint: no trodden look for ground "${groundKey}"`);
  return {fresh: groundKey, trodden: s.trodden};
}
/** Pure function. The path block of a biome's ground. @example trodden("desert") // "path_sand" @example trodden("plains") // "path" */
export const trodden = biome => surfaceStep(groundTop(biome)).trodden;
/** Pure function. The worn-edge block of a biome's lanes, or null. @example vergeOf("plains") // "gravel" @example vergeOf("desert") // null */
export const vergeOf = biome => SURFACE_STEP[groundTop(biome)].verge;
/** Pure function. Whether a block id is one of the trodden path blocks (SURFACE_STEP). @example isTrodden(idOf("path_sand")) // true @example isTrodden(idOf("grass")) // false */
export const isTrodden = id => Object.values(SURFACE_STEP).some(s => idOf(s.trodden) === id);
/**
 * Workshops by job: wall and roof override the biome style, `yard` blocks stack by the door (what the trade makes), `chimney` puts a
 * smoking block on the roof, `kind` picks a special shape (field, shed, pit, tower). Every v3 job has a row: an unknown job throws.
 */
export const WORKSHOP = {
  farmer: {kind: "field", yard: "hay_bale"}, fisher: {kind: "shed", yard: "barrel", props: [{u: 1, v: 3, key: "barrel"}, {u: 2, v: 3, key: "barrel"}, {u: 4, v: 3, key: "crate"}, {u: 5, v: 3, key: "crate"}]}, baker: {wall: "stone_brick", roof: "shingle_red", yard: "crate", chimney: "campfire", station: {key: "kiln"}},
  woodcutter: {kind: "shed", yard: "oak_log", station: {key: "oak_log", h: 2}}, sawyer: {kind: "shed", yard: "oak_planks", station: {key: "oak_planks_slab"}},
  quarrier: {kind: "pit", yard: "cobble", station: {key: "stone", h: 3}}, miner: {kind: "pit", yard: "rubble", station: {key: "stone", h: 3}},
  smith: {wall: "stone_brick", roof: "basalt_brick", yard: "anvil", chimney: "smokestack", station: {key: "stone_brick_slab"}}, papermaker: {roof: "thatch", yard: "crate", station: {key: "cauldron"}},
  scribe: {yard: "bookshelf", station: {key: "desk_oak"}}, pyrotechnist: {wall: "sandstone_brick", yard: "lantern_paper_red", station: {key: "cauldron"}}, builder: {yard: "scaffold", station: {key: "fletch_bench"}},
  trader: {yard: "crate", station: {key: "counter_oak"}}, guard: {kind: "tower", yard: "cobble"},
  hunter: {yard: "crate"}, gatherer: {yard: "hay_bale"}, fletcher: {yard: "crate", station: {key: "fletch_bench"}}, bowyer: {yard: "crate", station: {key: "fletch_bench"}}, pieman: {wall: "stone_brick", roof: "shingle_red", yard: "crate", chimney: "campfire", station: {key: "kiln"}}, // town7: the hunt trades (huntjob1: the v9 hunt switch); a pieman bakes like a baker, a fletcher and a bowyer work at a fletching bench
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

/**
 * Pure function. A put that writes every block `dy` higher: a painter drawn at the flat level, lifted to a lot's own level.
 * @param {Function} put - (x, y, z, id) @param {number} dy
 * @returns {Function} (x, y, z, id)
 * @example shiftPut((x, y, z, id) => console.log(y), 3)(0, 40, 0, 1) // logs 43
 */
export const shiftPut = (put, dy) => (x, y, z, id) => put(x, y + dy, z, id);

/**
 * Pure function. A put for things drawn at the flat level that each stand on their own column's ground (a wall): every block lands (heightAt - GROUND_Y) higher.
 * @param {Function} put - (x, y, z, id) @param {{heightAt: Function}} ground - makeGround result @returns {Function} (x, y, z, id)
 * @example onGround(put, {heightAt: () => 45})(0, 41, 0, 1) // put(0, 46, 0, 1)
 */
export const onGround = (put, ground) => (x, y, z, id) => put(x, y + ground.heightAt(x, z) - GROUND_Y, z, id);

/**
 * Pure function. The y of the ground block a lot or town stands on: its own level on the varied land (levelLots), else the flat GROUND_Y.
 * @param {{y?: number}} thing - a lot or a town @returns {number}
 * @example levelOf({}) // 40 @example levelOf({y: 47}) // 47
 */
export const levelOf = thing => thing.y ?? GROUND_Y;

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

/** Work stations a workshop room has (anvils, benches, cauldrons, desks, counters), spread along its back wall; a trade not listed fills the whole wall as before. A workshop is
 * lived in by a few workers, not by a row of them wall to wall (invented, not approved by owner). */
const STATIONS = {smith: 5, papermaker: 5, pyrotechnist: 5, scribe: 5, builder: 5, trader: 5, sawyer: 5};

/**
 * Pure function. Picks `n` of the columns, evenly spread along the row, so stations stand apart with room to walk between them; all of them when n covers the row.
 * @param {number[]} cols @param {number} n
 * @returns {number[]}
 * @example spreadCols([1, 2, 3, 4, 5, 6, 7, 8, 9], 3) // [2, 5, 8]
 * @example spreadCols([1, 2, 3], 5) // [1, 2, 3]
 */
export const spreadCols = (cols, n) => (n >= cols.length ? cols : Array.from({length: n}, (_, i) => cols[Math.floor((i + 0.5) * cols.length / n)]));

/**
 * Pure function. The objects of a workshop room and the places to work at them, in door terms (lotFrame): a bench-type room (a house with a station) has its objects along the back wall,
 * a shed a row of work objects with its pile behind, a pit a rock face along the back. A fisher's shed has no work object: the fishers work on the shore of the lake (sites.js). One work place per cell along the row: the worker stands on the cell
 * in front and faces the object.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {string} job
 * @returns {{blocks: Array<{cell: number[], y: number, h: number, key: string}>, spots: Array<{stand: number[], target: number[]}>, cols: number[]}} blocks: y = height above the floor level, h = how many blocks high;
 *   spots: block cells [x, z]. Empty for a job with no work object (farmers have a field, guards a tower door).
 * @example stationsOf({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, "smith").spots[0] // {stand: [1, 2], target: [1, 1]}
 * @example stationsOf({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, "farmer").spots // []
 */
export function stationsOf(lot, job) {
  const w = WORKSHOP[job], station = w?.station, f = lotFrame(lot), cols = Array.from({length: f.w - 2}, (_, i) => i + 1);
  if (!station) return {blocks: [], spots: [], cols: []};
  const stationCols = spreadCols(cols, STATIONS[job] ?? Infinity);
  const at = (cs, v, key, h = 1, y = 1) => cs.map(u => ({cell: f.at(u, v), y, h, key})), spot = (stand, target) => stationCols.map(u => ({stand: f.at(u, stand), target: f.at(u, target)}));
  switch (w.kind ?? "house") {
    case "shed": return {blocks: [...at(stationCols, 3, station.key, station.h), ...at(cols, 4, w.yard, 2)], spots: spot(2, 3), cols: stationCols};
    case "pit": return {blocks: at(stationCols, f.d - 2, station.key, station.h), spots: spot(f.d - 3, f.d - 2), cols: stationCols};
    default: return {blocks: at(stationCols, f.d - 2, station.key, station.h), spots: spot(f.d - 3, f.d - 2), cols: stationCols};
  }
}

/**
 * Pure function. The cells along a workshop's street wall (u, as in lotFrame) that stay open so a passer-by on the lane sees the work: the cell in line with each station (the worker stands behind it, facing in) and the doorway.
 * Empty for a trade with no station.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {string} job
 * @returns {Set<number>}
 * @example [...openFrontOf({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, "sawyer")] // [1, 3, 5, 7, 9]
 * @example openFrontOf({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, "farmer").size // 0
 */
export function openFrontOf(lot, job) {
  const {cols} = stationsOf(lot, job);
  return new Set(cols.length ? [...cols, (lotFrame(lot).w - 1) >> 1] : []);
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

/** Blocks the stall poles rise above the counter top (the canopy then sits 4 above the square: a seller 2 high stands under it with room to spare; invented, not approved by owner). */
const STALL_POLE = 2;
/** Awning materials of the stalls in turn: reed thatch and split pine, what a market could afford to roof a counter with (invented, not approved by owner). */
const STALL_AWNINGS = ["thatch_slab", "pine_planks_slab"];

/**
 * Command. Paints one market stall: its counter blocks, a fence pole standing on the first counter block, and an awning of slabs over the counter, the seller's row behind it and the
 * customer's row in front, so the square reads as a market from far away and a stall keeps the sun and rain off its goods.
 *
 * @param {(x: number, y: number, z: number, id: number) => void} put - block setter
 * @param {{counter: number[][], stand: number[][]}} stall - one entry of stallsOf (cells [x, z])
 * @param {number} index - the stall's place in the row (alternates the awning material)
 * @param {number} G - ground y of the square
 * @example paintStall(put, stallsOf(100, 200)[0], 0, 40) // counters at y 41, a pole at (94, 42..43), thatch slabs at y 44 over x 94..95, z 194..196
 */
function paintStall(put, stall, index, G) {
  const [[px, cz]] = stall.counter, behind = stall.stand[0][1], toward = Math.sign(behind - cz), awning = idOf(STALL_AWNINGS[index % STALL_AWNINGS.length]);
  for (const c of stall.counter) put(...spotY(c, G + 1), idOf("counter_oak"));
  for (let y = 0; y < STALL_POLE; y++) put(...spotY([px, cz], G + 2 + y), idOf("fence"));
  for (const [x] of stall.counter) for (const z of [cz - toward, cz, behind]) put(...spotY([x, z], G + 2 + STALL_POLE), awning);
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
  const south = [-8, -6, -4, -2].map(dx => ({at: [cx + dx, cz + 6], sign: [cx + dx, cz + 5], face: "n"})); // the v9 hunt switch makes 16 goods (town7): a fourth row, behind the south stalls' sellers (z + 4), west of the sign and the board
  const spots = [...north, ...west, ...south];
  if (goods.length > spots.length) throw new Error(`frontier paint: ${goods.length} goods but only ${spots.length} pile spots on a square`);
  return {stalls, benches, sign: [cx + 4, cz + 6], board: [cx + 1, cz + 6], fire: [cx - 1, cz - 1], lamps: [[cx - 9, cz - 9], [cx + 6, cz - 9], [cx - 9, cz + 6], [cx + 6, cz + 6]],
    piles: goods.map((good, i) => ({good, ...spots[i]}))};
}

/**
 * Pure function. Text of a town sign.
 * @example townSignLines({name: "Coldfield", stage: "city", pop: 99, treasury: 1234}) // ["COLDFIELD", "CITY, 99 PEOPLE", "TREASURY 1234"]
 * @example townSignLines({name: "Coldfield", stage: "city", pop: 99, treasury: null}) // ["COLDFIELD", "CITY, 99 PEOPLE"] (a sim with no treasury: no third line)
 */
export const townSignLines = t => [t.name.toUpperCase(), `${t.stage.toUpperCase()}, ${t.pop} PEOPLE`, ...(t.treasury == null ? [] : [`TREASURY ${Math.round(t.treasury)}`])];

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
 * @param {object|null} [land] - the varied Frontier's land (land/land.js): its heightAt, waterAt and biomeAt replace the plain hills and coast lakes below (the roads, pads and towns work the same)
 * @returns {{heightAt: Function, naturalHeightAt: Function, addPad: Function, addRoad: Function, biomeAt: Function, waterAt: Function, road: Function, segCells: Function, nearTown: Function, nearTownWithin: Function, lakes: object[]}}
 * @example makeGround(plan).heightAt(541, 450) // 40 (a town square is flat)
 */
export function makeGround(plan, land = null) {
  const hill = makeNoise(SALT, "hills").n2, wobX = makeNoise(SALT, "border-x").n2, wobZ = makeNoise(SALT, "border-z").n2;
  const towns = plan.towns;
  // every town has natural water out in the landscape (lakes.js): a coast town's big lake, any other town's pond
  const lakes = land ? [] : lakesOf(plan, SALT), wobble = shoreNoise(SALT);
  /** Query. The town whose reach is nearest, and how far outside its reach the cell lies (negative inside). */
  const nearTown = (x, z) => {
    let best = null, bd = Infinity;
    for (const t of towns) { const d = Math.hypot(x - t.cx, z - t.cz) - t.reach; if (d < bd) { bd = d; best = t; } }
    return {town: best, out: bd};
  };
  /** Query. Whether (x, z) lies within `margin` blocks of some town's reach (same test as nearTown(x, z).out < margin, without the square roots). */
  const nearTownWithin = (x, z, margin) => towns.some(t => (x - t.cx) ** 2 + (z - t.cz) ** 2 < (t.reach + margin) ** 2);
  const biomeAt = land ? land.biomeAt : (x, z) => {
    const qx = x + wobX(x / BORDER_SCALE, z / BORDER_SCALE) * BORDER_WOBBLE, qz = z + wobZ(x / BORDER_SCALE, z / BORDER_SCALE) * BORDER_WOBBLE;
    let best = towns[0], bd = Infinity;
    for (const t of towns) { const d = Math.hypot(qx - t.cx, qz - t.cz); if (d < bd) { bd = d; best = t; } }
    return best.biome;
  };
  const lakeDepth = (x, z) => depthAt(lakes, x, z, wobble);
  const naturalHeightAt = land ? land.heightAt : (x, z) => {
    const depth = lakeDepth(x, z);
    if (depth > 0) return WATER_Y - depth;
    const {out} = nearTown(x, z), fade = smoothstep(FLAT_MARGIN, FLAT_MARGIN + HILL_FADE, out);
    if (fade <= 0) return GROUND_Y;
    return GROUND_Y + Math.round(fade * HILL_AMP[biomeAt(x, z)] * Math.max(0, fbm2(hill, x / HILL_SCALE, z / HILL_SCALE, HILL_OCTAVES) + 0.3));
  };
  const waterAt = land ? (x, z) => land.waterAt(x, z) !== null || land.heightAt(x, z) < SEA : (x, z) => lakeDepth(x, z) > 0; // land: also the shore blocks the generator fills with sea water (land.waterAt judges by the smoothed profile)
  /** Query. y of the top water block at a wet column (the coast lakes lie at WATER_Y; the varied land's rivers, lakes and sea at their own levels). */
  const waterY = land ? (x, z) => land.waterAt(x, z)?.surface ?? SEA : () => WATER_Y;
  // pads: flat ground made later for a town founded after the plan (live.js): [x0, z0, x1, z1] rectangles, flat at GROUND_Y over the natural land
  const pads = [], onPad = (x, z) => pads.some(p => x >= p[0] && x <= p[2] && z >= p[1] && z <= p[3]);
  const heightAt = (x, z) => (onPad(x, z) ? GROUND_Y : naturalHeightAt(x, z));
  let revision = 0; // counts the changes of roads and heights (addPad, addRoad): a memo of what treeCandidate said (treesquares.js) is good only for the revision it was made at
  /** Command. Makes the rectangle [x0, z0, x1, z1] flat ground (heightAt answers GROUND_Y there from now on). Mutates the pads and `revision`. */
  const addPad = rect => { pads.push(rect); revision++; };

  // roads: cells within ROAD_HALF of each segment's line, outside every town's reach (+ ROAD_STOP); built if any road there is built
  const cells = new Map(), segs = new Map();
  const key = (x, z) => `${x},${z}`;
  const roadBounds = [Infinity, Infinity, -Infinity, -Infinity]; // [x0, z0, x1, z1] of every road cell: `road` skips the string key for land beyond it (the far view asks for millions of columns)
  /** Command. Makes the cells of road `r` (index `ri`; its segments are ri:0, ri:1, ...) except round the towns of `around` (the plan's own towns unless a founded town's road is added). */
  const addRoad = (r, ri, around = towns) => { revision++; r.segs.forEach((s, si) => {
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
  }); };
  plan.roads.forEach((r, ri) => addRoad(r, ri));
  /** Query. The road cell at (x, z) or undefined. */
  const road = (x, z) => (x < roadBounds[0] || x > roadBounds[2] || z < roadBounds[1] || z > roadBounds[3] ? undefined : cells.get(key(x, z)));
  /** Query. Road cells of segment si of road ri: [{x, z, built, stake, roads}]. */
  const segCells = (ri, si) => (segs.get(`${ri}:${si}`) ?? []).map(k => cells.get(k));
  const ground = {heightAt, naturalHeightAt, addPad, addRoad, biomeAt, waterAt, waterY, road, segCells, nearTown, nearTownWithin, lakes, shoreWobble: wobble, land, get revision() { return revision; }}; // land: the varied land (null on the flat Frontier)
  ground.groves = grovesOf(plan, ground, SALT); // the woods of each town (woods.js), out in the landscape
  return ground;
}

/** The four cells beside a cell. */
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Blocks above the pad's ground that are cleared where the land was higher: the tallest tree (trunk and leaves) there can be. */
const TREE_ROOM = TRUNK[1] + 2 * LEAF_R + 2;

/**
 * Command. Makes one column flat ground at `level` (default GROUND_Y): fills a dip with soil, cuts a rise (and the trees on it) away, and puts the biome's top block and soil on top. Water is left alone.
 * Also the footing of a lot on the varied land: the lot's own level, with the soil down to the natural ground under it.
 * @param {Function} put - (x, y, z, id) @param {object} ground - makeGround result (naturalHeightAt) @param {number} x @param {number} z @param {string} biome - the town's biome (its ground blocks) @param {number} [level]
 */
export function paintPadColumn(put, ground, x, z, biome, level = GROUND_Y) {
  if (ground.waterAt(x, z)) return;
  const n = ground.naturalHeightAt(x, z), [top, soil] = GROUND[biome];
  for (let y = Math.max(n, level) + TREE_ROOM; y > level; y--) put(x, y, z, 0);
  put(x, level, z, idOf(top));
  for (let y = Math.min(n + 1, level - SOIL); y < level; y++) put(x, y, z, idOf(soil));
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
  if (water) { const wy = ground.waterY(x, z); put(x, wy, z, built ? idOf("oak_planks") : idOf("water_8")); put(x, wy + 1, z, 0); return; }
  put(x, h, z, built ? idOf(trodden(ground.biomeAt(x, z))) : work === "levelled" ? idOf(soil) : idOf(top));
  put(x, h + 1, z, !built && !work && cell.stake ? idOf("fence") : 0);
}

/**
 * Command. Builds one generated column of the world (the ground, water, roads, trees and cacti; towns come after, in terrain.js).
 *
 * @param {object} c - ages/kit.js makeColumn
 * @param {object} ground - makeGround result
 * @param {{at: Function}|null} [cover] - cover.js makeCover result: the natural ground cover of the open ground (null: bare turf, as before)
 */
export function paintGround(c, ground, cover = null) {
  const bedrock = idOf("bedrock"), stone = idOf("stone"), water = idOf("water_8");
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    const h = ground.heightAt(x, z), biome = ground.biomeAt(x, z), [biomeTop, soil] = GROUND[biome], water0 = ground.waterAt(x, z);
    const top = !water0 && NEIGHBOURS.some(([dx, dz]) => ground.waterAt(x + dx, z + dz)) ? "sand" : biomeTop; // a beach: the dry cells touching water
    const cell = ground.road(x, z), dressed = cover && !water0 && !cell ? cover.at(x, z, SIM_BIOME[biome], idOf(top)) : null; // the ground cover (cover.js): the top block and a plant
    c.biomes[(z - c.z0) * (c.x1 - c.x0 + 1) + (x - c.x0)] = SIM_BIOME[biome];
    c.set(x, 0, z, bedrock);
    c.layers(x, z, 1, h, [[dressed?.top ?? idOf(top), 1], [idOf(soil), SOIL], [stone, 999]]);
    if (h < WATER_Y) c.box(x, h + 1, z, x, WATER_Y, z, water);
    if (cell) paintRoadCell(c.set, ground, cell, cell.built);
    else if (dressed?.plant) c.set(x, h + 1, z, dressed.plant);
  }
  // trees and cacti: one jittered candidate per TREE_GRID square; the leaves reach LEAF_R into the next column, so look one square further
  const g0x = Math.floor((c.x0 - LEAF_R) / TREE_GRID), g1x = Math.floor((c.x1 + LEAF_R) / TREE_GRID);
  const g0z = Math.floor((c.z0 - LEAF_R) / TREE_GRID), g1z = Math.floor((c.z1 + LEAF_R) / TREE_GRID);
  for (let gz = g0z; gz <= g1z; gz++) for (let gx = g0x; gx <= g1x; gx++) {
    const t = treeCandidate(ground, gx, gz);
    if (!t) continue;
    if (t.biome === "desert") { c.set(t.x, t.h + 1, t.z, idOf("cactus_barrel")); continue; }
    c.ball(t.x, t.h + t.trunk, t.z, LEAF_R + 0.5, idOf(t.biome === "snow" ? "oak_leaves_deep" : "oak_leaves"));
    c.box(t.x, t.h + 1, t.z, t.x, t.h + t.trunk, t.z, idOf("oak_log"));
  }
}

/**
 * Query (reads the ground). The tree (or desert cactus) that grows in one TREE_GRID square of the landscape, or null: the one rule the painter and the woodcutter's search share.
 * @param {object} ground - makeGround result @param {number} gx @param {number} gz - square numbers (x / TREE_GRID) @returns {{x: number, z: number, h: number, trunk: number, biome: string}|null} h = ground height under the trunk (the first log is at h + 1)
 * @example treeCandidate(ground, 3, 4) // {x: 23, z: 31, h: 40, trunk: 5, biome: "forest"} or null
 */
export function treeCandidate(ground, gx, gz) {
  const h0 = hash3(SALT, gx, 1, gz), x = gx * TREE_GRID + (h0 % TREE_GRID), z = gz * TREE_GRID + ((h0 >>> 8) % TREE_GRID);
  const biome = ground.biomeAt(x, z), roll = rand01(hash3(SALT, gx, 2, gz));
  if (ground.nearTown(x, z).out < TREE_CLEAR || ground.waterAt(x, z) || ground.road(x, z) || groveCovers(ground.groves, x, z)) return null;
  if (biome === "desert") return roll < CACTUS_CHANCE ? {x, z, h: ground.heightAt(x, z), trunk: 1, biome} : null;
  if (roll >= TREE_CHANCE[biome]) return null;
  return {x, z, h: ground.heightAt(x, z), trunk: TRUNK[0] + (hash3(SALT, gx, 3, gz) % (TRUNK[1] - TRUNK[0] + 1)), biome};
}

/** Size of one square of the landscape's trees (blocks): the woodcutter's search walks these squares outward. */
export const TREE_SQUARE = TREE_GRID;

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
function workshop(put, lot, style, job, biome) {
  const w = WORKSHOP[job];
  if (!w) throw new Error(`frontier paint: no workshop drawing for job "${job}"`);
  const G = GROUND_Y, {x0, z0, x1, z1} = lot;
  if (w.kind === "field") {
    shell(put, x0, G + 1, z0, x1, G + 1, z1, idOf("fence"));
    for (let z = z0 + 1; z < z1; z++) box(put, x0 + 1, G, z, x1 - 1, G, z, idOf((z - z0) % 2 ? "dirt" : groundTop(biome))); // rows of the town's own ground and rows of soil (history: the soil was carried there on sand)
    const cover = groundTop(biome) === "grass" ? "grass_tall" : wildCover(biome);
    if (cover) for (let z = z0 + 2; z < z1; z += 2) box(put, x0 + 1, G + 1, z, x1 - 1, G + 1, z, idOf(cover));
    const {door} = doorOf(lot);
    put(door[0], G + 1, door[1], 0);
    put(x0, G + 1, z0, idOf(w.yard)); put(x0, G + 2, z0, idOf(w.yard)); // the hay stack stands in the fence corner: the first furrow cell inside (x0 + 1, z0 + 1) is a farmer's work place (schedule.js fieldSpot)
    return;
  }
  if (w.kind === "shed") {
    paintShed(put, lot, {roof: "oak_planks", wall: "oak_planks"}, openFrontOf(lot, job)); // posts, beams and a plank gable roof: open at the sides, and no post in line with a station
    stationBlocks(put, lot, job);
    paintTradeMarks(put, lot, job);
    paintPlaces(put, workshopPlaces(lot, job)); // the tool post and the input stack at the door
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
  paintBuilding(put, lot, {...style, wall: w.wall ?? style.wall}, {chimney: w.chimney ?? null, wideChimney: job === "smith", openFront: openFrontOf(lot, job).size ? openFrontOf(lot, job) : undefined, chimneyRise: CHIMNEY_RISES[job], bulge: job === "baker"});
  stationBlocks(put, lot, job);
  paintTradeMarks(put, lot, job); // what the trade does shows at its door (buildings.js)
  paintPlaces(put, workshopPlaces(lot, job)); // the tool post and the input stack at the door
  yard(put, lot, JOB_GOOD[job] ? PLINTH_BLOCK : w.yard ?? "crate"); // a trade that makes a good shows it on a plinth in its yard (goodsshow.js)
}

/**
 * Query (reads the switch kilnFire). The block key painted for a station of a workshop: with the switch on, a bakery's kiln is an oven (the baker bakes batches in it, homebake.js ovenCellOf); else the station's own key. The plan (stationsOf: cells, spots) is the same either way.
 * @param {string} job @param {string} key
 * @example stationKey("baker", "kiln") // "kiln" (switch off); "oven" with kilnFire on
 * @example stationKey("smith", "anvil") // "anvil"
 */
export const stationKey = (job, key) => (kilnFire.enabled && job === "baker" && key === "kiln" ? "oven" : key);

/** Command. Puts the work objects of a workshop room (stationsOf) on its floor. */
function stationBlocks(put, lot, job) {
  for (const {cell, y, h, key} of stationsOf(lot, job).blocks) for (let k = 0; k < h; k++) put(cell[0], GROUND_Y + y + k, cell[1], idOf(stationKey(job, key)));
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
 * @param {{kind: string, x0: number, z0: number, x1: number, z1: number, face: string, y?: number}} lot - y: the lot's own ground level (levelLots); none = the flat GROUND_Y
 * @param {object|null} [ground] - makeGround result: with it, a lot at its own level gets its footing (soil down to the natural ground, the rise cut away) over its margin
 * @param {number} [laid] - for a lot under way: how many blocks of its model the builders have laid (default: the share the lot's own percent says)
 * @throws {Error} for a lot kind or workshop job with no drawing
 */
export function paintLot(put, town, lot, ground = null, laid) {
  if (lot.y !== undefined) { // a lot at its own level is drawn flat at GROUND_Y and lifted: every painter, the scaffold and the build order keep working in the flat frame
    const {y, ...flat} = lot;
    if (ground) for (let z = lot.z0 - 1; z <= lot.z1 + 1; z++) for (let x = lot.x0 - 1; x <= lot.x1 + 1; x++) paintPadColumn(put, ground, x, z, town.biome, y);
    const dy = y - GROUND_Y; // laid as blocks (the builders' order) are in the world's cells: back to the flat frame
    paintLot(y === GROUND_Y ? put : shiftPut(put, dy), town, flat, null, Array.isArray(laid) ? laid.map(b => [b[0], b[1] - dy, b[2], b[3]]) : laid);
    return;
  }
  const G = GROUND_Y, {x0, z0, x1, z1} = lot, style = STYLE[town.biome], [kind, what, stage] = lot.kind.split(":");
  const pal = paletteOf({name: town.name ?? "the town", biome: town.biome, stock: town.stock, lots: town.lots}, {tier: 1, distance: Infinity, kind: lot.kind}); // the town's own palette for its public buildings and workshops
  box(put, x0 - 1, G + 1, z0 - 1, x1 + 1, G + LOT_TOP, z1 + 1, 0); // the margin holds the yard stack (yard): lanes are two wide, so a neighbour's margin never overlaps
  box(put, x0 - 1, G, z0 - 1, x1 + 1, G, z1 + 1, idOf(GROUND[town.biome][0]));
  if (kind !== "plot" && kind !== "ruin") { const [ox, oz] = doorOf(lot).out; put(ox, G, oz, idOf(trodden(town.biome))); } // the doorstep
  if (kind === "plot") return; // a free plot is open ground: nobody made anything there, so nothing is drawn (a project staked on it is an "underway" lot)
  if (kind === "house") { paintHome(put, paletteOf({name: town.name ?? "the town", biome: town.biome, stock: town.stock, lots: town.lots}, {tier: lot.home?.tier ?? 1, residents: lot.home?.people.length, distance: town.cx === undefined ? Infinity : Math.hypot((lot.x0 + lot.x1) / 2 - town.cx, (lot.z0 + lot.z1) / 2 - town.cz)}), lot); return; }
  if (kind === "ruin") { ruin(put, lot); return; }
  if (kind === "underway") { paintUnderway(put, town, lot, what, Number(stage ?? 0), laid); return; }
  if (kind === "workplace") { workshop(put, lot, pal, what, town.biome); return; }
  if (kind === "library") { paintBuilding(put, lot, {...pal, wall: "stone_brick", roof: CIVIC_ROOFS.library, footing: null},{height: LIBRARY_H, tallWindows: true, portico: true}); box(put, x0 + 1, G + 1, z0 + 1, x0 + 1, G + LIBRARY_H - 1, z1 - 1, idOf("bookshelf")); return; }
  if (kind === "venue") {
    const hall = what === "hall";
    const civic = pal.flat || !hall ? pal : {...pal, roof: CIVIC_ROOFS.hall}; // a flat desert roof stays the town's own slabs, and the tavern keeps the town's own roof
    paintBuilding(put, lot, hall ? {...civic, wall: "stone_brick", footing: null} : civic,hall ? {height: HALL_H, bell: true, belfry: true, banners: true, venue: "hall", chimney: "smokestack"} : {sign: true, benches: true, chimney: "smokestack", hangingSign: true, height: TAVERN_H, veranda: true, venue: "tavern", chimneyRise: TAVERN_CHIMNEY_RISE});
    return;
  }
  throw new Error(`frontier paint: unknown lot kind "${lot.kind}"`);
}

/** The half-block step at a plinth's side that whoever brings a piece sets it down on (its top is half a block above the soles: any body reaches it; the plinth's top is a whole block). Not approved by owner. */
const STEP_BLOCK = "oak_planks_slab";

/**
 * Pure function. The cell of the receiving step of a pile: the cell beside its plinth along the row (the next one on, in the gap before the next plinth).
 * @param {{at: number[], face: string}} spot - a pile (squareSpots) @returns {number[]} [x, z]
 * @example stepOf({at: [92, 192], face: "s"}) // [93, 192]
 * @example stepOf({at: [92, 194], face: "e"}) // [92, 195]
 */
export const stepOf = spot => (spot.face === "s" || spot.face === "n" ? [spot.at[0] + 1, spot.at[1]] : [spot.at[0], spot.at[1] + 1]);

/**
 * Command. Paints the plinth of one stock pile (the models on it follow the stock: goodsshow.js), clearing blocks above it up to `clearTo` high (old block piles).
 * @param {Function} put @param {{good: string, at: number[]}} spot @param {number} units - unused here: the amount is shown by goodsshow.js @param {number} [clearTo]
 */
export function paintPile(put, spot, units, clearTo = 0) {
  const [x, z] = spot.at, [sx, sz] = stepOf(spot);
  put(x, GROUND_Y + 1, z, idOf(PLINTH_BLOCK));
  put(sx, GROUND_Y + 1, sz, idOf(STEP_BLOCK));
  for (let y = 2; y <= clearTo; y++) put(x, GROUND_Y + y, z, 0); // the old tall piles of blocks (before the plinth) are cleared
}

/** Longest door path (blocks) from a doorstep out to its lane: a door further from every lane than this gets none (the lane layout keeps doors within a few blocks). */
const DOOR_PATH_MAX = 8;

/**
 * Command. Paints a footpath from each built lot's doorstep straight out to the nearest lane cell in the direction the door faces, so every door reaches a lane.
 * On the varied land (town.y set) the path climbs or falls in even steps from the doorstep's level to the lane's ground, with soil under it and the rise cut away over it.
 * @param {Function} put @param {object} town - plan town (lots, lanes) @param {Function} hits - (x0, z0, x1, z1) whether a rectangle is being painted @param {object|null} ground - makeGround result
 */
function doorPaths(put, town, hits, ground) {
  const leveled = town.y !== undefined, laneSet = laneSetOf(town);
  for (const lot of town.lots) {
    const route = doorRoute(lot, laneSet);
    if (!route) continue;
    const {cells, lane: [x, z]} = route;
    cells.forEach(([px, pz], i) => {
      if (!hits(px, pz, px, pz)) return;
      if (!leveled) { put(px, GROUND_Y, pz, idOf(trodden(town.biome))); return; }
      const from = levelOf(lot), y = from + Math.round((ground.heightAt(x, z) - from) * (i + 1) / (cells.length + 1));
      if (ground.waterAt(px, pz)) return;
      paintPadColumn(put, ground, px, pz, town.biome, y);
      put(px, y, pz, idOf(trodden(town.biome)));
    });
  }
}

/**
 * Query. The cells of a town's lanes as a set of "x,z" keys.
 * @param {{lanes?: object[]}} town @returns {Set<string>}
 */
export const laneSetOf = town => new Set((town.lanes ?? []).flatMap(l => laneCells(l, l.from, l.to).map(([x, z]) => x + "," + z)));

/**
 * Pure function. The footpath of a lot's door: the cells straight out from the doorstep, in the direction the door faces, up to (not including) the first lane cell.
 * @param {object} lot @param {Set<string>} laneSet - laneSetOf(town)
 * @returns {{cells: number[][], lane: number[]}|null} cells [[x, z], ...] and the lane cell [x, z] they reach; null for a plot or ruin (no door) or a door further than DOOR_PATH_MAX from every lane
 * @example doorRoute({kind: "plot"}, new Set()) // null
 */
export function doorRoute(lot, laneSet) {
  if (lot.kind === "plot" || lot.kind === "ruin") return null;
  const [dx, dz] = DOOR_STEP[lot.face], [x0, z0] = doorOf(lot).out, cells = [];
  for (let k = 1; k <= DOOR_PATH_MAX; k++) {
    const x = x0 + dx * k, z = z0 + dz * k;
    if (laneSet.has(x + "," + z)) return {cells, lane: [x, z]};
    cells.push([x, z]);
  }
  return null;
}

/** [dx, dz] one block out from a door, by the side it faces. */
const DOOR_STEP = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]};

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
  const G = GROUND_Y, S = levelOf(town), leveled = town.y !== undefined, [sx0, sz0, sx1, sz1] = town.square, spots = squareSpots(town, Object.keys(town.stock));
  const inSquare = (x, z) => x >= sx0 && x <= sx1 && z >= sz0 && z <= sz1;
  const flat = shiftPut(put, S - G), flatSign = (x, y, z, lines) => sign(x, y + S - G, z, lines); // the square and its things are drawn at the flat level and lifted to the square's own
  if (hits(sx0, sz0, sx1, sz1)) {
    if (leveled) for (let z = sz0; z <= sz1; z++) for (let x = sx0; x <= sx1; x++) paintPadColumn(put, ground, x, z, town.biome, S);
    box(flat, sx0, G, sz0, sx1, G, sz1, idOf("flagstone"));
    flat(...spotY(spots.sign, G + 1), idOf("sign_post_s")); flatSign(...spotY(spots.sign, G + 1), townSignLines(town));
    flat(...spotY(spots.board, G + 1), idOf("sign_post_s")); flatSign(...spotY(spots.board, G + 1), boardLines(town.bounties));
    flat(...spotY(spots.fire, G + 1), idOf("campfire"));
    for (const l of spots.lamps) { flat(...spotY(l, G + 1), idOf("fence")); flat(...spotY(l, G + 2), idOf("lantern")); }
    spots.stalls.forEach((s, i) => paintStall(flat, s, i, G));
    for (const p of spots.piles) {
      paintPile(flat, p, town.stock[p.good]);
      flat(...spotY(p.sign, G + 1), idOf("sign_post_" + p.face)); flatSign(...spotY(p.sign, G + 1), pileLines(p.good, town.stock[p.good], town.price[p.good]));
    }
  }
  const laneSet = laneSetOf(town);
  // the footpaths first: lots and the square paint over their margins. On the varied land a lane follows the ground (the square's own level inside the square).
  for (const lane of town.lanes ?? []) for (const [x, z] of laneCells(lane, lane.from, lane.to)) {
    const onLane = hits(x, z, x, z); // the verge beside a lane cell can fall in a chunk the lane cell itself does not
    if (!onLane && !VERGE_SIDES.some(([dx, dz]) => hits(x + dx, z + dz, x + dx, z + dz))) continue;
    if (onLane && leveled && ground.waterAt(x, z)) { // a lane the layout had to run over water (a town hemmed in by it) is a plank walk at the water's level, on log piles every other cell, as a road crosses water (line 406)
      const wy = ground.waterY(x, z), bed = ground.heightAt(x, z);
      put(x, wy, z, idOf("oak_planks")); put(x, wy + 1, z, 0);
      if ((x + z) % 2 === 0) for (let py = bed + 1; py < wy; py++) put(x, py, z, idOf("oak_log"));
      continue;
    }
    const y = !leveled ? G : inSquare(x, z) ? S : ground.heightAt(x, z);
    if (onLane && leveled) for (let up = 1; up <= TREE_ROOM; up++) put(x, y + up, z, 0); // the trees of the natural ground do not grow in a lane
    if (onLane) put(x, y, z, idOf(trodden(town.biome)));
    for (const [dx, dz] of VERGE_SIDES) { // the worn edge of the lane: gravel on the bare ground beside it, here and there (a ragged verge, not a kerb)
      const nx = x + dx, nz = z + dz;
      if (laneSet.has(nx + "," + nz) || inSquare(nx, nz) || !hits(nx, nz, nx, nz) || rand01(hash3(VERGE_SEED, nx, 0, nz)) >= VERGE_SHARE) continue;
      if (town.lots.some(l => nx >= l.x0 - 1 && nx <= l.x1 + 1 && nz >= l.z0 - 1 && nz <= l.z1 + 1)) continue; // a lot paints its own margin
      const verge = vergeOf(town.biome); if (!verge) continue;
      if (!leveled) { put(nx, G, nz, idOf(verge)); continue; }
      const ny = ground.heightAt(nx, nz);
      if (!ground.waterAt(nx, nz) && Math.abs(ny - y) <= 1) put(nx, ny, nz, idOf(verge)); // not over a cliff edge or into water
    }
  }
  for (const b of benchesOf(town.cx, town.cz)) if (hits(b.at[0], b.at[1], b.at[0], b.at[1])) flat(...spotY(b.at, G + 1), idOf("bench_oak"));
  for (const lot of town.lots) if (hits(lot.x0 - 1, lot.z0 - 1, lot.x1 + 1, lot.z1 + 1)) paintLot(put, town, lot, ground);
  doorPaths(put, town, hits, ground);
  if (town.wall && hits(town.cx - town.wall, town.cz - town.wall, town.cx + town.wall, town.cz + town.wall)) paintWall(leveled ? onGround(put, ground) : put, town, ground, {hits}); // on the varied land each wall column stands on its own ground
}

/**
 * Query. The middle height of a set of columns (the lower middle for an even count): a lot cut into a slope as much as it is built up from it, so the least soil is moved.
 * Columns under water are left out (a lot is not built into a lake); all wet gives the natural height of the first.
 * @param {Array<number[]>} cells - [[x, z], ...] @param {object} ground - makeGround result @returns {number}
 * @example medianHeight([[0, 0], [1, 0], [2, 0]], {naturalHeightAt: (x) => [40, 44, 41][x], waterAt: () => false}) // 41
 */
export function medianHeight(cells, ground) {
  const dry = cells.filter(([x, z]) => !ground.waterAt(x, z)), heights = (dry.length ? dry : cells.slice(0, 1)).map(([x, z]) => ground.naturalHeightAt(x, z)).sort((a, b) => a - b);
  return heights[Math.floor((heights.length - 1) / 2)];
}

/**
 * Query. The y of the ground block a creature stands on at (x, z) in a town: the lot's own level inside a lot (its margin and doorstep too), the square's inside the square, else the
 * ground's height. On the flat Frontier (no levels) that is the ground's height, as it always was.
 * @param {{y?: number, square: number[], lots: Array<{x0: number, z0: number, x1: number, z1: number, y?: number}>}} town @param {{heightAt: Function}} ground @param {number} x @param {number} z
 * @returns {number}
 * @example standLevel({y: 45, square: [0, 0, 9, 9], lots: []}, {heightAt: () => 40}, 3, 3) // 45
 * @example standLevel({square: [0, 0, 9, 9], lots: []}, {heightAt: () => 40}, 30, 30) // 40
 */
export function standLevel(town, ground, x, z) {
  const [sx0, sz0, sx1, sz1] = town.square, cx = Math.floor(x), cz = Math.floor(z);
  if (town.y !== undefined && cx >= sx0 && cx <= sx1 && cz >= sz0 && cz <= sz1) return town.y;
  const lot = town.lots.find(l => l.y !== undefined && cx >= l.x0 - 1 && cx <= l.x1 + 1 && cz >= l.z0 - 1 && cz <= l.z1 + 1);
  return lot ? lot.y : ground.heightAt(cx, cz);
}

/**
 * Pure function. `value` held within `reach` of `centre`.
 * @param {number} value @param {number} centre @param {number} reach @returns {number}
 * @example clampTo(52, 40, 3) // 43 @example clampTo(41, 40, 3) // 41
 */
const clampTo = (value, centre, reach) => Math.min(centre + reach, Math.max(centre - reach, value));

/**
 * Command. Gives every lot and the square of every town of a plan its own ground level on the varied land: sets `lot.y` and `town.y` to the median natural height under them.
 * Safe to run again (it only reads the natural ground). The flat Frontier never runs it: its lots and squares keep no `y` and stand at GROUND_Y, painted exactly as before.
 * @param {{towns: object[]}} plan @param {object} ground - makeGround result of the varied land
 */
export function levelLots(plan, ground) {
  const rect = (x0, z0, x1, z1) => { const cells = []; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) cells.push([x, z]); return cells; };
  for (const town of plan.towns) {
    town.y = medianHeight(rect(...town.square), ground);
    const laneSet = laneSetOf(town);
    for (const lot of town.lots) {
      lot.y = medianHeight(rect(lot.x0, lot.z0, lot.x1, lot.z1), ground);
      const route = doorRoute(lot, laneSet);
      if (route) lot.y = clampTo(lot.y, ground.heightAt(...route.lane), route.cells.length + 1); // a door path rises one block per cell at most: a lot on a cliff stands no further above or below its lane than its path is long
    }
  }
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
  const G = site.lake.level ?? GROUND_Y; // the varied land's lakes lie at their own height (land/fishing.js)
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
