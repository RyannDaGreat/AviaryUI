/**
 * Column generator of the Front (runs in the world workers and on the main thread): the ground of the corridor (beach, town, gorge, hills, compound, citadel), the sea, the cliffs
 * that shut the road in, then the set pieces (pieces.js) drawn on it. A column is built from the ground of an 18 x 18 square (the column and a ring of one cell), so
 * the cliffs and the surface blocks agree at the seams.
 */
import {makeColumn} from "../ages/kit.js";
import {B} from "../ages/gen/common.js";
import {hash3, rand01, makeNoise, fbm2, smoothstep, lerp} from "../noise.js";
import {padWeight} from "./tank.js";
import {canyonDepth, viaductWeight, VIADUCT_Y, shoreDepth, inShoreBay} from "./act3.js";
import {AIRFIELD} from "./act4.js";
import {SEA_Y, LAND_Y, TOP_Y, WALL_STEP, END_X, SEA_X, BRIDGE, BRIDGE_Y, RIG, DECK_Y, RUNWAY, ACT_THREE_END} from "./age.js";
import {centreZ, halfAt, missionIndexAt, MISSIONS} from "./route.js";
import {piecesBetween, soldiersOf, REACH} from "./pieces.js";
import {beachKeeperRow, actThreeRows, actFourRows} from "./armory.js";
import {drawPiece, drawTree} from "./draw.js";
import {treesIn} from "./trees.js";
import {switchRows} from "./gateswitch.js";

/** The gorge of mission 2 (x range, depth in blocks) and the river's surface under the bridge. */
export const GORGE = {x0: 716, x1: 772, depth: 20, edge: 5};
export const RIVER_Y = LAND_Y - 13;
/** Ground height control points along the road [x, y]: the sea floor, the surf, the beach, the flat inland, the Citadel's hill, and Ironhold's hill that eases down to the flat ground of Act IV. */
const PROFILE = [[SEA_X, 8], [-100, 20], [-40, 33], [-3, SEA_Y - 1], [8, SEA_Y + 2], [44, LAND_Y], [1560, LAND_Y + 2], [1860, LAND_Y + 14], [1900, LAND_Y + 14], [1990, LAND_Y + 1], [2350, LAND_Y], [3620, LAND_Y], [3700, LAND_Y + 10], [3800, LAND_Y + 10], [3900, LAND_Y], [5900, LAND_Y], [6060, LAND_Y + 10], [ACT_THREE_END, LAND_Y + 12], [ACT_THREE_END + 110, LAND_Y], [END_X, LAND_Y]];
/** Ground roughness (blocks of swing) by mission: the beach and the town are almost flat, the tank run rolls. */
const ROUGH = [1.6, 1.0, 2.5, 4.5, 2.0, 2.5, 3.2, 0.8, 1.2, 0.5, 1.6, 1.4, 1.0, 3.0, 1.0, 2.2, 1.8, 2.4, 0.5, 1.2];
/** The topmost ground: cliffs stop climbing here, 12 blocks under the top of the column. There is no roof: the corridor is open to the sky, and a roof leaves the whole world unlit. */
const CLIFF_TOP = TOP_Y - 12;
/** Width (blocks) of the road's gravel strip each side of the middle. */
const ROAD_HALF = 3;
/** Depth of soil under the surface block, and the layers of rock under that. */
const SOIL = 3;

/**
 * Pure function. Linear interpolation along a list of [x, y] control points (flat beyond the ends).
 * @example along([[0, 0], [10, 20]], 5) // 10
 * @example along([[0, 0], [10, 20]], 99) // 20
 */
export function along(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) if (x <= points[i][0]) return lerp(points[i - 1][1], points[i][1], (x - points[i - 1][0]) / (points[i][0] - points[i - 1][0]));
  return points[points.length - 1][1];
}

/**
 * Pure function. How much the bridge's approaches level the ground at a cell: 1 on the road within BRIDGE's x range, fading out over 24 blocks along and 8 across; 0 in the gorge itself
 * (the deck crosses it, the ground does not rise to it).
 * @example bridgeWeight(710, 0) // 1
 * @example bridgeWeight(744, 0) // 0
 * @example bridgeWeight(300, 0) // 0
 */
export const bridgeWeight = (x, off) => (1 - smoothstep(0, 24, Math.max(BRIDGE.x0 - x, x - BRIDGE.x1, 0))) * (1 - smoothstep(8, 16, off)) * (1 - Math.min(1, gorgeDepth(x) / 4));

/**
 * Pure function. How deep the gorge cuts at x: 0 outside, GORGE.depth in the middle, with steep walls (the edge width).
 * @example gorgeDepth(744) // 20
 * @example gorgeDepth(600) // 0
 */
export const gorgeDepth = x => GORGE.depth * smoothstep(GORGE.x0 - GORGE.edge, GORGE.x0, x) * (1 - smoothstep(GORGE.x1, GORGE.x1 + GORGE.edge, x));

/** Half width (blocks) of the rig's causeway, the road over the bay: the deck's plate surface and the rock under it. */
export const CAUSEWAY_HALF = 5;

/**
 * Pure function. How deep the bay of the rig is cut: 0 on land, RIG.depth in the middle, sloping over RIG.edge blocks at each end.
 * @example rigDepth(2500) // 16
 * @example rigDepth(2000) // 0
 */
export const rigDepth = x => RIG.depth * smoothstep(RIG.x0 - RIG.edge, RIG.x0, x) * (1 - smoothstep(RIG.x1, RIG.x1 + RIG.edge, x));

/**
 * Pure function. How much the causeway levels the ground at a cell: 1 on its strip (CAUSEWAY_HALF each side of the road's middle) from a little before the bay to a little after it, easing off at the sides.
 * @param {number} x @param {number} off - distance from the road's middle
 * @example causewayWeight(2500, 0) // 1
 * @example causewayWeight(2500, 20) // 0
 * @example causewayWeight(2000, 0) // 0
 */
export const causewayWeight = (x, off) => smoothstep(RIG.x0 - 24, RIG.x0 - 8, x) * (1 - smoothstep(RIG.x1 + 8, RIG.x1 + 24, x)) * (1 - smoothstep(CAUSEWAY_HALF - 1, CAUSEWAY_HALF + 1, off));

/**
 * Pure function. How much a levelled strip (a runway: {x0, x1, z0, z1, edge}) levels the ground at a cell: 1 inside its rectangle, easing to 0 over `edge` blocks outside it.
 * @example stripWeight({x0: 0, x1: 10, z0: 0, z1: 10, edge: 4}, 5, 5) // 1
 * @example stripWeight({x0: 0, x1: 10, z0: 0, z1: 10, edge: 4}, 14, 5) // 0
 */
export const stripWeight = (s, x, z) => 1 - smoothstep(0, s.edge, Math.max(s.x0 - x, x - s.x1, s.z0 - z, z - s.z1, 0));

/**
 * Pure function. How much the Greystrip runway levels the ground at a cell (stripWeight of RUNWAY).
 * @example runwayWeight(3400, 20) // 1
 * @example runwayWeight(3400, 60) // 0
 * @example runwayWeight(3000, 20) // 0
 */
export const runwayWeight = (x, z) => stripWeight(RUNWAY, x, z);

/**
 * Pure function. How much Kestrel Field's runway levels the ground at a cell (stripWeight of AIRFIELD).
 * @example airfieldWeight(7100, 20) // 1
 * @example airfieldWeight(7100, 60) // 0
 */
export const airfieldWeight = (x, z) => stripWeight(AIRFIELD, x, z);

/**
 * Pure function. The water's surface (y) at a cell, or 0 where there is no water: the sea west of the start, the river under the bridge, the bay of the rig.
 * @example waterLevelAt(-20, 0) === SEA_Y // true
 * @example waterLevelAt(100, 0) // 0
 * @example waterLevelAt(2500, 10) === SEA_Y // true
 */
export function waterLevelAt(x, z) {
  if (x < 0) return SEA_Y;
  if (Math.abs(z - centreZ(x)) > halfAt(x)) return 0;
  if (x >= GORGE.x0 && x <= GORGE.x1) return RIVER_Y;
  return x >= RIG.x0 - RIG.edge && x <= RIG.x1 + RIG.edge || inShoreBay(x) ? SEA_Y : 0;
}

/**
 * Near-pure function (allocates noise tables). The generator of the Front for a seed.
 * @param {number} seed - uint32
 * @returns {{seed: number, column: Function, groundAt: Function, surfaceY: Function, biomeAt: Function, soldiersBetween: Function}}
 */
export function frontGenerator(seed) {
  const noise = makeNoise(seed, "front").n2;
  /** Query. Block ids by name, resolved on the first column (the registry is complete by then; a demo list builds a generator at import time). */
  let resolved = null;
  const blockIds = () => resolved ??= {moss: B("lushmoss"), sand: B("sand"), dirt: B("dirt"), grass: B("grass"), stone: B("stone"), gravel: B("gravel"), bedrock: B("bedrock"), water: B("water_8"), mud: B("mud"), plate: B("iron_plate"), slate: B("slate_tile"), plaster: B("plaster_gray")};

  /** Query. The ground height at a cell: the road's profile, the rough, the gorge, then the cliffs. */
  function groundAt(x, z) {
    const m = missionIndexAt(x), cz = centreZ(x), off = Math.abs(z - cz);
    let h = along(PROFILE, x) + fbm2(noise, x / 38, z / 38, 2) * ROUGH[m] * smoothstep(-20, 30, x) - gorgeDepth(x);
    if (m === 0) h += Math.max(0, 1 - Math.abs(x - 20) / 20) * 1.0; // the dunes at the top of the surf
    h = lerp(h, LAND_Y + 1, padWeight(x, off)); // the flat pad of the waiting tank (tank.js)
    h = lerp(h, BRIDGE_Y, bridgeWeight(x, off)); // the level approaches of the bridge
    h = lerp(h - rigDepth(x), DECK_Y, causewayWeight(x, off)); // the bay of the rig, and the causeway across it
    h = lerp(h, LAND_Y, Math.max(runwayWeight(x, z), airfieldWeight(x, z))); // the runways of Greystrip and Kestrel Field
    h = lerp(h - canyonDepth(x), VIADUCT_Y, viaductWeight(x, off)); // Ironspan canyon, and the level approaches of the viaduct
    h -= shoreDepth(x); // Longshore bay
    const half = halfAt(x);
    if (off > half) h += (off - half) * WALL_STEP;
    if (x > END_X) h += (x - END_X) * WALL_STEP;
    if (x < SEA_X) h += (SEA_X - x) * WALL_STEP;
    return Math.min(CLIFF_TOP, Math.round(h));
  }

  const roadAt = (x, z) => x > 40 && Math.abs(z - centreZ(x)) <= ROAD_HALF;

  /** Pure function. The surface and soil blocks at a cell: sand on the beach, grass inland, gravel on the road, bare rock on the cliffs and the gorge walls. */
  function topAt(ids, x, z, h, slope) {
    const m = missionIndexAt(x), off = Math.abs(z - centreZ(x));
    if (off > halfAt(x) + 1 || slope >= 3) return [ids.stone, ids.stone];
    if (h <= SEA_Y + 1 && x < 40) return [ids.sand, ids.sand];
    if (x < 60 + 10 * (rand01(hash3(seed, x >> 2, 0, z >> 2)) - 0.5) * 2) return [ids.sand, ids.sand];
    if (runwayWeight(x, z) > 0.99 || airfieldWeight(x, z) > 0.99) return [ids.plaster, ids.stone]; // the runways
    if (m === 6) return roadAt(x, z) ? [ids.mud, ids.mud] : [rand01(hash3(seed, x, 4, z)) < 0.45 ? ids.moss : ids.grass, ids.dirt]; // the jungle: a mud track, turf and moss
    if (causewayWeight(x, off) > 0.5) return [ids.plate, ids.stone]; // the causeway's deck
    if ((m === 7 || m === 14) && h < SEA_Y + 1) return [ids.sand, ids.sand]; // the bays' floors and beaches
    if (m === 11) return roadAt(x, z) ? [ids.gravel, ids.dirt] : [ids.sand, ids.sand]; // the Dustroad: sand either side of a gravel road
    if (m === 15 && !roadAt(x, z)) return [rand01(hash3(seed, x, 6, z)) < 0.2 ? ids.dirt : ids.grass, ids.dirt]; // the plains of Skyhammer
    if (roadAt(x, z)) return [ids.gravel, ids.dirt];
    if (m === 1 || m === 4 || m === 5 || m >= 8) return [rand01(hash3(seed, x, 3, z)) < 0.25 ? ids.gravel : ids.dirt, ids.dirt];
    if (m === 2 && h < RIVER_Y + 3) return [ids.mud, ids.mud];
    return [ids.grass, ids.dirt];
  }

  /** The spawn rows that are not soldiers (the Armory keepers, the carrier's crew), made on the first column. */
  let extraRows = null;
  const W = 18, N = W - 2, H = new Int32Array(W * W);

  /** Command. Builds one chunk column. @param {number} cx @param {number} cz */
  function column(cx, cz) {
    const c = makeColumn(cx, cz), I = blockIds();
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) H[j * W + i] = groundAt(c.x0 + i - 1, c.z0 + j - 1);
    for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
      const k = (z - c.z0 + 1) * W + (x - c.x0 + 1), h = H[k], slope = Math.max(Math.abs(h - H[k - 1]), Math.abs(h - H[k + 1]), Math.abs(h - H[k - W]), Math.abs(h - H[k + W]));
      const m = missionIndexAt(x), [top, soil] = topAt(I, x, z, h, slope);
      c.biomes[(z - c.z0) * N + (x - c.x0)] = MISSIONS[m].biome;
      c.set(x, 0, z, I.bedrock);
      c.layers(x, z, 1, h, [[top, 1], [soil, SOIL], [I.stone, 999]]);
      const level = waterLevelAt(x, z);
      if (h < level) c.box(x, h + 1, z, x, level, z, I.water);
    }
    const pieces = piecesBetween(seed, groundAt, c.x0 - REACH, c.x1 + REACH);
    for (const t of treesIn(seed, c.x0, c.z0, c.x1, c.z1)) drawTree(c, t, groundAt(t.x, t.z), B);
    for (const p of pieces) drawPiece(c, p, B);
    extraRows ??= [beachKeeperRow(groundAt), ...actThreeRows(groundAt), ...actFourRows(groundAt), ...switchRows(groundAt)];
    for (const s of [...soldiersOf(seed, pieces), ...extraRows]) if (s.x >= c.x0 && s.x <= c.x1 && s.z >= c.z0 && s.z <= c.z1) c.spawns.push(s); // the Armory keepers and the carrier crew come from armory.js
    return c.finish();
  }

  /** Query. The ground height where the player stands: at least the water's surface on the beach (the sea is walkable depth for spawning purposes). */
  const surfaceY = (x, z) => Math.max(groundAt(x, z), waterLevelAt(x, z) === SEA_Y ? SEA_Y : 0);

  /**
   * Query. The soldier rows of every piece whose anchor is in [xa, xb]: what mobs.js turns into soldiers when you come near. The same rows the columns emit.
   * @returns {{kind: string, x: number, y: number, z: number, radius: number}[]}
   */
  const soldiersBetween = (xa, xb) => soldiersOf(seed, piecesBetween(seed, groundAt, xa, xb));

  /** Query. A cheap sample of the land for far terrain (lod/, the same shape as terrain.js lodSample): the ground height, its top block, the water over it. */
  function lodAt(x, z) {
    const h = groundAt(x, z), level = waterLevelAt(x, z);
    return {h, id: topAt(blockIds(), x, z, h, 0)[0], water: h < level ? level : null, frozen: false, biome: MISSIONS[missionIndexAt(x)].biome};
  }

  return {seed, column, groundAt, surfaceY, lodAt, biomeAt: x => MISSIONS[missionIndexAt(x)].biome, soldiersBetween};
}
