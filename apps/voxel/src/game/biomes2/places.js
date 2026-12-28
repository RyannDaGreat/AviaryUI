/**
 * Places registry: every feature of the game that has a fixed look can be visited. A place knows how to find its nearest real
 * instance in the world of the current seed, so `/place keep` teleports to an actual castle and the demos use the same finders.
 * `src/game/places.js` registers every row (menu and `/places`); other agents add rows to `PLACES`.
 *
 * A finder is `find(gen, fromX, fromZ)` and returns `{x, y, z, yaw}` (y is the feet height, yaw 0 looks toward -z) or null.
 * `gen` is the terrain object (`game.world.terrain`, or `createTerrain(seed)` in a node script).
 */
import {BIOME} from "../biomes.js";
import {CS, colIndex} from "../constants.js";
import {isLiquid} from "../blocks.js";
import {planAt} from "../structures.js";
import {REGION} from "./worldgen.js";
import {LATTICE_FLOOR} from "./lattice.js";
import {DEEP_PLACES} from "../deep/places.js";

/** Step between probes on a search ring (blocks), and how far a search goes before it gives up (blocks). A search has to end somewhere. */
const BIOME_STEP = 48, CAVE_STEP = 16, SEARCH_RADIUS = 6000;
/** A Moonspore Fen counts as found when also these neighbours (blocks away on each axis) are Moonspore Fen: the middle of a patch, not an edge. */
const MOON_MARGIN = 40;
/** The other vivid biomes are smaller regions (medium blobs are 76 to 170 blocks across): their middle is this far (blocks) from the edge on each axis. */
export const VIVID_MARGIN = 24;
/** Feet clearance above the ground when arriving on the surface (blocks). */
const ARRIVE_LIFT = 3;
/** Cave probes: lowest and highest floor height tried, and the step between them. */
const CAVE_Y = [12, 58], CAVE_Y_STEP = 2;
/** Free air a cave arrival spot needs above the floor, and how far the floor may lie below the probe (blocks). */
const CAVE_HEADROOM = 3, CAVE_DROP = 6;
/** A cave worth visiting is a room: this much free air above the spot, this far (blocks) open on this many of the 8 sides at head height, and this much rock over the roof so it is not a shallow tunnel under the soil. */
const ROOM_HEIGHT = 6, ROOM_REACH = 6, ROOM_OPEN_SIDES = 6, ROOF_DEPTH = 14;
/**
 * The keep: grid cell size (as natural.js); the gate faces +z and lies at dz 27..29, so the visitor stands further out.
 * SEMANTIC BINDING: keep-geometry (see agents/.scratchpad/voxel2/changes2.md)
 */
const KEEP_CELL = 520, KEEP_GATE_DISTANCE = 48;
/**
 * The mine: grid cell size (as natural.js) and the distance south of the shaft where the visitor arrives. The lattice: cell size and the distance west of the reactor.
 * SEMANTIC BINDING: lattice-geometry (see agents/.scratchpad/voxel2/changes2.md)
 */
/** The Mine Shaft Colony: grid cell size (mineshaft/site.js GRID.cell), and where a visitor stands on its levelled pad (offsets from the shaft) to face the headframe: the south-east corner, clear of the store and the lamps. */
const SHAFT_CELL = 1200, SHAFT_STAND = [16, 16], SHAFT_YAW = Math.PI / 4;
/** The Deep Mine: grid cell size (deepmine/site.js GRID.cell), where a visitor stands on its levelled pad to face the headframe (offsets from the shaft), and the yaw that looks at it. */
const DEEPMINE_CELL = 900, DEEPMINE_STAND = [6, 10], DEEPMINE_YAW = Math.atan2(DEEPMINE_STAND[0], DEEPMINE_STAND[1]);
const MINE_CELL = 480, MINE_HEADFRAME_DISTANCE = 12, LATTICE_CELL = 640, LATTICE_REACTOR_DISTANCE = 15;

/**
 * Pure function. Points on the square ring of Chebyshev radius r around (cx, cz), `step` apart.
 *
 * @param {number} cx @param {number} cz @param {number} r @param {number} step
 * @returns {number[][]} [[x, z], ...]
 * @example ringPoints(0, 0, 2, 2) // [[-2,-2],[-2,2],[0,-2],[0,2],[2,-2],[2,2],[-2,0],[2,0]]
 * @example ringPoints(5, 5, 0, 8) // [[5,5]]
 */
export function ringPoints(cx, cz, r, step) {
  if (r === 0) return [[cx, cz]];
  const out = [];
  for (let i = -r; i <= r; i += step) out.push([cx + i, cz - r], [cx + i, cz + r]);
  for (let i = -r + step; i < r; i += step) out.push([cx - r, cz + i], [cx + r, cz + i]);
  return out;
}

/**
 * Pure function. First ring point (searching outward) that the test accepts: the nearest accepted point in Chebyshev distance.
 *
 * @param {number} cx @param {number} cz @param {number} step
 * @param {(x: number, z: number) => object | null} test - returns a result or null
 * @returns {object | null}
 * @example nearest(0, 0, 4, (x, z) => x === 8 ? {x, z} : null) // {x: 8, z: -8}
 */
export function nearest(cx, cz, step, test) {
  for (let r = 0; r <= SEARCH_RADIUS; r += step) for (const [x, z] of ringPoints(cx, cz, r, step)) { const hit = test(x, z); if (hit) return hit; }
  return null;
}

/**
 * Query. Standing spot in the middle of the nearest region of a surface biome: the spot and the four points `margin` blocks away on each axis all hold that biome.
 * The vivid biomes are rare (regions.js BLOB_RARITY), so each has a Places row that finds one.
 */
export function findBiomeHeart(gen, biome, margin, fromX, fromZ) {
  const isBiome = (x, z) => gen.biomeAt(x, z) === biome;
  return nearest(fromX, fromZ, BIOME_STEP, (x, z) => {
    if (![[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin]].every(([dx, dz]) => isBiome(x + dx, z + dz))) return null;
    return {x: x + 0.5, y: gen.surfaceY(x, z) + ARRIVE_LIFT, z: z + 0.5, yaw: 0};
  });
}

/** Query. Standing spot in the middle of the nearest Moonspore Fen, on its glowing turf. */
export const findMushroomHollow = (gen, fromX, fromZ) => findBiomeHeart(gen, BIOME.MOONSPORE, MOON_MARGIN, fromX, fromZ);

/** Region flags of the cave biomes (crystal 1, fungus 2, drip 4, ember 8, lush 16, ice 32) and how far (blocks) around a spot the region must stay the same one. */
const CAVE_FLAGS = 63, PURE_REACH = 12, PURE_HEIGHT = 5;

/**
 * Query. Whether a visitor can stand at (x, y, z): the cell and the one above are air (not a cave lake) and the cell below is solid rock.
 * Reads the generated column, which the cave tests above cannot see (lakes are filled when the column is generated).
 */
function standsClear(gen, x, y, z) {
  const {blocks: col} = gen.generateColumn(Math.floor(x / CS), Math.floor(z / CS), []), lx = ((x % CS) + CS) % CS, lz = ((z % CS) + CS) % CS;
  return col[colIndex(lx, y, lz)] === 0 && col[colIndex(lx, y + 1, lz)] === 0 && col[colIndex(lx, y - 1, lz)] !== 0 && !isLiquid(col[colIndex(lx, y - 1, lz)]);
}

/**
 * Query. Whether the spot (x, y, z) stands in a room: ROOM_HEIGHT blocks of air above it, and open air to the ROOM_REACH on at least
 * ROOM_OPEN_SIDES of the 8 compass sides at head height.
 */
function isRoom(gen, x, y, z) {
  const open = (px, py, pz) => !gen.solidTerrain(px, py, pz, gen.profile(px, pz));
  if (![...Array(ROOM_HEIGHT).keys()].every(k => open(x, y + k, z))) return false;
  const sides = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  return sides.filter(([dx, dz]) => [...Array(ROOM_REACH).keys()].every(k => open(x + dx * (k + 1), y + 1, z + dz * (k + 1)))).length >= ROOM_OPEN_SIDES;
}

/**
 * Query. Whether a spot lies in the cave biome `flag` and no other cave biome, at its middle and at six points PURE_REACH blocks away sideways
 * (so the place shows one palette, not a crystal cave next to a lava lake) and PURE_HEIGHT blocks above and below.
 */
function pureRegion(gen, x, y, z, flag) {
  return [[0, 0, 0], [PURE_REACH, 0, 0], [-PURE_REACH, 0, 0], [0, 0, PURE_REACH], [0, 0, -PURE_REACH], [0, PURE_HEIGHT, 0], [0, -PURE_HEIGHT, 0]].every(([dx, dy, dz]) => {
    const r = gen.region(x + dx, y + dy, z + dz) & CAVE_FLAGS;
    return (r & flag) !== 0 && (r & ~flag) === 0;
  });
}

/**
 * Query. Standing spot on the floor of the nearest open cave whose underground region has `flag` (terrain `region()` bit).
 * The spot is open air with headroom, with ground not far below, inside the flagged region.
 *
 * @param {object} gen @param {number} fromX @param {number} fromZ
 * @param {number} flag - 1 crystal, 2 fungus, 16 lush, 32 ice, 8 ember
 * @param {boolean} [pure] - require that no other cave biome is within reach (the ember region mixes with the others too often for that)
 */
export function findCave(gen, fromX, fromZ, flag, pure = true) {
  return nearest(fromX, fromZ, CAVE_STEP, (x, z) => {
    const p = gen.profile(x, z);
    for (let y = CAVE_Y[0]; y <= CAVE_Y[1]; y += CAVE_Y_STEP) {
      if (!(pure ? pureRegion(gen, x, y, z, flag) : gen.region(x, y, z) & flag) || gen.solidTerrain(x, y, z, p)) continue;
      let air = 0;
      while (air < CAVE_HEADROOM && !gen.solidTerrain(x, y + air, z, p)) air++;
      if (air < CAVE_HEADROOM) continue;
      let drop = 0;
      while (drop <= CAVE_DROP && !gen.solidTerrain(x, y - drop - 1, z, p)) drop++;
      if (drop > CAVE_DROP || y - drop - 1 <= 0) continue;
      if (p.h - y < ROOF_DEPTH + ROOM_HEIGHT || !isRoom(gen, x, y - drop, z) || !standsClear(gen, x, y - drop, z)) continue;
      return {x: x + 0.5, y: y - drop, z: z + 0.5, yaw: 0};
    }
    return null;
  });
}

/**
 * Query. Middle of the nearest planned structure of a natural kind, searching grid cells outward. Plans come from the structure cache,
 * so this is a real instance that the world generates.
 *
 * @param {object} gen @param {string} kind - natural kind name @param {number} cell - its grid cell size
 * @returns {{centre: number[], plan: object} | null}
 */
export function nearestPlan(gen, kind, cell, fromX, fromZ) {
  const cellX = Math.floor(fromX / cell), cellZ = Math.floor(fromZ / cell), reach = Math.ceil(SEARCH_RADIUS / cell);
  let best = null;
  for (let r = 0; r <= reach && !(best && best.d < (r - 1) * cell); r++) {
    for (let iz = cellZ - r; iz <= cellZ + r; iz++) for (let ix = cellX - r; ix <= cellX + r; ix++) {
      if (Math.max(Math.abs(ix - cellX), Math.abs(iz - cellZ)) !== r) continue;
      const plan = planAt(gen, kind, ix, iz);
      if (!plan) continue;
      const d = Math.hypot(plan.centre[0] - fromX, plan.centre[1] - fromZ);
      if (!best || d < best.d) best = {d, centre: plan.centre, plan};
    }
  }
  return best;
}

/** Query. Standing spot on the pad of the nearest Mine Shaft Colony, looking at its headframe (the pad is levelled to the plan's height `S`). */
export function findMineshaft(gen, fromX, fromZ) {
  const found = nearestPlan(gen, "mineshaft", SHAFT_CELL, fromX, fromZ);
  if (!found) return null;
  const [cx, cz] = found.centre, [dx, dz] = SHAFT_STAND;
  return {x: cx + dx + 0.5, y: found.plan.S + ARRIVE_LIFT, z: cz + dz + 0.5, yaw: SHAFT_YAW, centre: found.centre};
}

/** Query. Standing spot on the pad of the nearest Deep Mine, looking at its headframe (the pad is levelled to the plan's height `S`). */
export function findDeepMine(gen, fromX, fromZ) {
  const found = nearestPlan(gen, "deepmine", DEEPMINE_CELL, fromX, fromZ);
  if (!found) return null;
  const [cx, cz] = found.centre, [dx, dz] = DEEPMINE_STAND;
  return {x: cx + dx + 0.5, y: found.plan.S + ARRIVE_LIFT, z: cz + dz + 0.5, yaw: DEEPMINE_YAW, centre: found.centre};
}

/** Query. Standing spot in front of the gate of the nearest Vesper Keep, looking at it. */
export function findKeep(gen, fromX, fromZ) {
  const found = nearestPlan(gen, "keep", KEEP_CELL, fromX, fromZ);
  if (!found) return null;
  const [cx, cz] = found.centre, z = cz + KEEP_GATE_DISTANCE;
  return {x: cx + 0.5, y: gen.surfaceY(cx, z) + ARRIVE_LIFT, z: z + 0.5, yaw: 0, centre: found.centre};
}

/** Query. Standing spot a few blocks from the headframe of the nearest Brightpick Mine, looking at it. */
export function findMine(gen, fromX, fromZ) {
  const found = nearestPlan(gen, "mine", MINE_CELL, fromX, fromZ);
  if (!found) return null;
  const [cx, cz] = found.centre, z = cz + MINE_HEADFRAME_DISTANCE;
  return {x: cx + 0.5, y: gen.surfaceY(cx, z) + ARRIVE_LIFT, z: z + 0.5, yaw: 0, centre: found.centre};
}

/** Query. Standing spot in a corridor of the nearest Halcyon Lattice, 15 blocks from the reactor, looking at it. */
export function findLattice(gen, fromX, fromZ) {
  const found = nearestPlan(gen, "lattice", LATTICE_CELL, fromX, fromZ);
  if (!found) return null;
  const [cx, cz] = found.centre;
  return {x: cx - LATTICE_REACTOR_DISTANCE + 0.5, y: LATTICE_FLOOR + 1, z: cz, yaw: -Math.PI / 2, centre: found.centre};
}

/** The registry. `time` is the hour of day the place looks best at (0..1: 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight). */
export const PLACES = [
  {id: "mushroom_hollow", name: "Mushroom Hollow", kind: "biome", time: 0.75, blurb: "Moonspore Fen: blue-violet turf, giant glowing mushroom trees and spore light, best at night.", find: findMushroomHollow},
  {id: "toadcap_hollow", name: "Toadcap Hollow", kind: "biome", time: 0.75, blurb: "Purple spore turf under giant toadcaps, with a Cap Cutter's hut that sells spore pods. Rare: look for it with this row.", find: (g, x, z) => findBiomeHeart(g, BIOME.HOLLOW, VIVID_MARGIN, x, z)},
  {id: "bloom_meadow", name: "Bloom Meadow", kind: "biome", time: 0.25, blurb: "A meadow of wild flowers and butterflies, with a Beekeeper's hut that sells honey. Rare: look for it with this row.", find: (g, x, z) => findBiomeHeart(g, BIOME.BLOOM, VIVID_MARGIN, x, z)},
  {id: "blossom_dell", name: "Blossom Dell", kind: "biome", time: 0.25, blurb: "Pink blossom trees and orchards, with an Orchard Keeper's hut that sells cider and dye. Rare: look for it with this row.", find: (g, x, z) => findBiomeHeart(g, BIOME.DELL, VIVID_MARGIN, x, z)},
  {id: "rust_mesa", name: "Rust Mesa", kind: "biome", time: 0.5, blurb: "Banded red and orange rock buttes, best at sunset. Rare: look for it with this row.", find: (g, x, z) => findBiomeHeart(g, BIOME.MESA, VIVID_MARGIN, x, z)},
  {id: "mushroom_cavern", name: "Glowcap Cavern", kind: "cave", time: 0.25, blurb: "An underground cave of luminous fungus floor.", find: (g, x, z) => findCave(g, x, z, 2)},
  {id: "crystal_caves", name: "Crystal Caves", kind: "cave", time: 0.25, blurb: "Cave clusters of violet, azure, jade, amber, teal and rose crystal that glow in their own colour.", find: (g, x, z) => findCave(g, x, z, 1)},
  {id: "lush_cave", name: "Lush Grotto", kind: "cave", time: 0.25, blurb: "A warm cave of moss, berry vines and ferns.", find: (g, x, z) => findCave(g, x, z, REGION.LUSH)},
  {id: "ice_cave", name: "Frost Cave", kind: "cave", time: 0.25, blurb: "A cold cave of frostrock and icicles.", find: (g, x, z) => findCave(g, x, z, REGION.ICE)},
  {id: "magma_cave", name: "Magma Cave", kind: "cave", time: 0.25, blurb: "A deep cave of black magmarock and lava.", find: (g, x, z) => findCave(g, x, z, 8, false)},
  {id: "mine", name: "Brightpick Mine", kind: "structure", time: 0.25, blurb: "An old timber mine: a headframe over a shaft, galleries with rails and ore carts, a cutting crossed on trestles, a chest at the end.", find: findMine},
  {id: "deepmine", name: "Coal Mine", kind: "structure", time: 0.25, blurb: "A working coal and ore mine with levels at six depths: a cage lift down the main shaft, a rope-hauled cart slope, a ventilation shaft, and miners filling carts at the face. Shallow coal, wet clay and iron, copper under a flood, hot basalt, a gold reef and a hollow of crystals, each with its own dangers.", find: findDeepMine},
  {id: "mineshaft", name: "Mine Shaft Colony", kind: "structure", time: 0.25, blurb: "A deep vertical shaft with a headframe: ride the minecart rails spiralling down, three levels of tunnels and a lift, and gnome miners who dig the ore, hoist it up, smelt it and sell it at the camp store.", find: findMineshaft},
  {id: "lattice", name: "Underground Station", kind: "structure", time: 0.25, blurb: "A sealed station of graphite hull buried in the rock: lit corridors, trenches, halls, a control room and a round reactor shaft.", find: findLattice},
  {id: "keep", name: "Castle", kind: "structure", time: 0.55, blurb: "A great castle: curtain wall, towers, a great hall and three dungeon floors under it with locks, keys, cells, a library and a boss.", find: findKeep},
  ...DEEP_PLACES, // the depth layers under y 0, a shaft down and the old mine levels (deep/places.js)
];
