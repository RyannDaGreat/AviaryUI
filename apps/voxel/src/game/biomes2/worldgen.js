/**
 * World generation of the new biomes, as small functions terrain.js calls: the Moonspore Fen (ground cover and giant glowing
 * mushrooms), crystal caves (large multi-colour clusters, geodes, lake-bed crystals), lush, ice and magma cave decoration.
 * The functions write into a chunk column (`out`, a flat Uint16Array of CS * CS ids per layer from y = 0, as tall as the column) and never reach outside it.
 *
 * Palettes (each region uses its own small set, never the others):
 * - Moonspore Fen and fungus caves: moonturf, lumstem, lumcap blue / violet / pink, lumgill, sporegrass, lumbell (one accent: toadcap).
 * - Crystal caves: stone, one main crystal colour per 24 block zone plus one accent colour (six colours in all), geode shell.
 * - Lush caves: lushmoss, mossstone, berry vine, fern, bracken, moss patch.
 * - Ice caves: frostrock, ice, packed snow, icicles, azure crystal.
 * - Magma caves (the old ember region): basalt, magmarock accents, ember lilies.
 */
import {ID} from "../blocks.js";
import {CS, colIndex, flatHeight} from "../constants.js";
import {growFloor, growCeiling, growWall, lineCell, touchesRock, BIG_FORMATION_MARGIN} from "./xtalgen.js";

const AIR = 0;

/** Region flags of the underground added by this module (terrain.js `region`). The old ones: 1 crystal, 2 fungus, 4 drip, 8 ember. */
export const REGION = {LUSH: 16, ICE: 32};

/** The six crystal colours (hue index order), the zone width and the hue pickers live with the crystal models; re-exported for terrain.js. */
export {HUES, HUE_ZONE, zoneHues, pickHue} from "./xtalmodels.js";

/** Writes `id` at local (x, y, z) when it lies in the column and the cell is air (or a plant). Returns whether it wrote. */
function putAir(out, x, y, z, id) {
  if (x < 0 || x >= CS || z < 0 || z >= CS || y < 1 || y >= flatHeight(out) - 1) return false;
  const i = colIndex(x, y, z);
  if (out[i] !== AIR) return false;
  out[i] = id;
  return true;
}

/* ====================== Moonspore Fen ====================== */

/** Cumulative shares of the fen's ground: sporegrass, then lumbells, then small caps; the rest is bare moonturf. */
const COVER = {grass: 0.4, bell: 0.45, cap: 0.48};

/**
 * Pure function. Ground cover of the Moonspore Fen: a block id, or 0 for none.
 *
 * @param {number} r @param {number} r2 - rolls in [0, 1)
 * @example moonCover(0.1, 0.5) === ID.sporegrass // true
 */
export function moonCover(r, r2) {
  if (r < COVER.grass) return ID.sporegrass;
  if (r < COVER.bell) return ID.lumbell;
  if (r < COVER.cap) return r2 < 0.6 ? ID.glowcap : ID.toadcap;
  return 0;
}

/** Cap block ids by colour name. */
const CAPS = {blue: ID.lumcap_blue, violet: ID.lumcap_violet, pink: ID.lumcap_pink};
const CAP_NAMES = Object.keys(CAPS);

/** Command-free helper. Cells of a round cap: a stack of discs of shrinking radius, `leaf` = true so it never replaces solid blocks. */
function capCells(cells, cx, cy, cz, radii, id, gillsAt) {
  radii.forEach((R, layer) => {
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dz * dz > R * R + R * 0.4) continue;
      cells.push([cx + dx, cy + layer, cz + dz, id, true]);
    }
  });
  if (gillsAt !== undefined) { // glowing gills under the cap, a ring that leaves the stem free
    const R = radii[0] - 1;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if ((dx || dz) && dx * dx + dz * dz <= R * R) cells.push([cx + dx, cy - 1, cz + dz, ID.lumgill, true]);
  }
}

/**
 * Pure function of the rolls. Cells `[dx, dy, dz, id, leaf]` of one giant glowing mushroom with its foot at (0, 0, 0).
 *
 * @param {"moon_tall"|"moon_bulb"|"moon_twin"|"moon_small"} kind
 * @param {() => number} rnd - random float in [0, 1)
 * @returns {Array<Array>} cells; the widest reach is 6 blocks
 *
 * @example mushroomTree("moon_small", () => 0.5).length > 3 // true
 */
export function mushroomTree(kind, rnd) {
  const cells = [], cap = CAPS[CAP_NAMES[Math.floor(rnd() * CAP_NAMES.length)]];
  const stem = (x, z, h) => { for (let y = 0; y < h; y++) cells.push([x, y, z, ID.lumstem, false]); };
  switch (kind) {
    case "moon_tall": {
      const h = 7 + Math.floor(rnd() * 7), R = 3 + Math.floor(rnd() * 3);
      stem(0, 0, h);
      if (h >= 10) for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) stem(x, z, 2);
      capCells(cells, 0, h, 0, [R, R - 1, Math.max(1, R - 2)], cap, 0);
      break;
    }
    case "moon_bulb": {
      const h = 3 + Math.floor(rnd() * 3), R = 4 + Math.floor(rnd() * 3);
      stem(0, 0, h);
      capCells(cells, 0, h, 0, [R - 1, R, R, R - 1, Math.max(1, R - 3)], cap, 0);
      break;
    }
    case "moon_twin": {
      const h1 = 5 + Math.floor(rnd() * 4), h2 = 3 + Math.floor(rnd() * 3);
      stem(0, 0, h1); stem(3, 1, h2);
      capCells(cells, 0, h1, 0, [3, 2, 1], cap, 0);
      capCells(cells, 3, h2, 1, [2, 1], CAPS[CAP_NAMES[Math.floor(rnd() * CAP_NAMES.length)]], 0);
      break;
    }
    default: {
      const h = 1 + Math.floor(rnd() * 2);
      stem(0, 0, h);
      capCells(cells, 0, h, 0, [1 + Math.floor(rnd() * 2), 1], cap);
    }
  }
  return cells;
}

/** Pure function. The mushroom tree kind for a roll in [0, 1). @example moonTreeKind(0.9) // "moon_small" */
export const moonTreeKind = r => r < 0.3 ? "moon_tall" : r < 0.55 ? "moon_bulb" : r < 0.7 ? "moon_twin" : "moon_small";

/** Share of tree attempts of the Moonspore Fen that plant a mushroom (the fen is a mushroom forest, with clearings). */
export const MOON_TREE_DENSITY = 0.3;
/** Widest reach (blocks) of a mushroom tree from its foot: the cap radius of the biggest kind plus the offset of a twin. */
export const MOON_REACH = 6;

/** Heights (y) of the lush caves (warm mid depth) and the lowest y of ice caves (high, cold). */
export const LUSH_Y = [18, 62], ICE_Y = 40;

/* ====================== caves ====================== */

/**
 * Pure function of the rolls. Material of an exposed cave wall, floor or ceiling cell of a lush or ice region (or an ember region
 * for magma accents). Returns `id` itself when nothing changes.
 *
 * @example caveSurface2(ID.stone, REGION.ICE, 0.1, true) === ID.frostrock // true
 */
export function caveSurface2(id, rf, r, floorOpen) {
  if (rf & REGION.ICE) return r < 0.6 ? ID.frostrock : r < 0.8 ? ID.ice : r < 0.9 && floorOpen ? ID.packedsnow : ID.frostrock;
  if (rf & REGION.LUSH) return floorOpen ? (r < 0.75 ? ID.lushmoss : ID.mossstone) : r < 0.15 ? ID.mossstone : id;
  if (rf & 8) return r < 0.14 ? ID.magmarock : id; // ember region: glowing cracked rock among the basalt
  return id;
}

/**
 * Command. One cave cell of a lush or ice region: hanging plants and icicles from the ceiling, ground cover on the floor.
 * Returns true when the cell was used (the caller moves on).
 *
 * @param {number} x @param {number} y @param {number} z - local cell (air) with a floor below or a ceiling above
 * @param {number} r @param {number} r2 - rolls in [0, 1)
 */
export function decorateCaveCell(out, x, y, z, rf, floor, ceil, r, r2) {
  if (rf & REGION.LUSH) {
    if (ceil && r < 0.14) { hangDown(out, x, y, z, ID.berry_vine, 1 + Math.floor(r2 * r2 * 5)); return true; }
    if (floor) {
      const id = r < 0.2 ? ID.fern : r < 0.27 ? ID.bracken : r < 0.32 ? ID.moss_patch : r < 0.34 ? ID.glowcap : 0;
      if (id) { out[colIndex(x, y, z)] = id; return true; }
    }
  } else if (rf & REGION.ICE) {
    if (ceil && r < 0.16) { hangDown(out, x, y, z, ID.icicle, 1 + Math.floor(r2 * 2)); return true; }
    if (floor && r < 0.05) { out[colIndex(x, y, z)] = ID.xtal_azure_bud; return true; }
  }
  return false;
}

/** Command. A hanging strip of `id` from (x, y, z) down through air, `n` long at most. */
function hangDown(out, x, y, z, id, n) {
  for (let k = 0; k < n && out[colIndex(x, y - k, z)] === AIR && y - k > 1; k++) out[colIndex(x, y - k, z)] = id;
}

/**
 * Command. One water cell of a cave lake whose floor is solid: seaweed, and in a crystal region glowing teal crystals on the lake bed.
 * Returns true when it placed something.
 */
export function decorateLakeBed(out, x, y, z, rf, r) {
  const i = colIndex(x, y, z);
  if (rf & 1) { if (r < 0.1) { out[i] = ID["xtal_teal_bud~wet"]; return true; } return false; } // the shard stands in water: its waterlogged twin (blocks.js)
  if (r < 0.07) { out[i] = ID.seaweed; return true; }
  return false;
}


/* ====================== crystal formations ====================== */

/**
 * Chances per cell of a crystal region, as shares of one roll in [0, 1): the low end of the roll picks floor formations (a big one,
 * then a mid one, then a single shard, cumulative), the high end hangs a spire from a ceiling. A cell with a wall beside it and neither
 * floor nor ceiling rolls WALL on its own.
 */
const CRYSTAL = {big: 0.012, mid: 0.02, floor: 0.12, ceiling: 0.06, wall: 0.045};

/** Pure function. Whether a column cell (x, z) leaves room for a big formation. @example roomForBig(8, 8) // true @example roomForBig(1, 8) // false */
export const roomForBig = (x, z) => Math.min(x, z, CS - 1 - x, CS - 1 - z) >= BIG_FORMATION_MARGIN;

/**
 * Command. One floor or ceiling cell of a crystal region: grows a formation (see biomes2/xtalgen.js) when the roll hits. Floor and ceiling
 * use the two ends of the roll, so a cell between both can get either.
 *
 * @param {Uint16Array} out - column blocks
 * @param {number} x @param {number} y @param {number} z - local air cell
 * @param {boolean} floor - rock below @param {boolean} ceil - rock above
 * @param {number} r - roll in [0, 1)
 * @param {{rnd: (y: number) => () => number, hues: () => number[], inner: boolean}} cc - per column: a seeded rng for the cell, the zone hue pair, and whether the column is clear of the edge (room for a big formation)
 * @returns {boolean} whether something grew
 */
export function decorateCrystalCell(out, x, y, z, floor, ceil, r, cc) {
  if (floor && r < CRYSTAL.floor) {
    growFloor(out, x, y, z, cc.rnd(y), cc.hues(), r < CRYSTAL.big && cc.inner ? "big" : r < CRYSTAL.mid ? "mid" : "small");
    return true;
  }
  if (ceil && r >= 1 - CRYSTAL.ceiling) { growCeiling(out, x, y, z, cc.rnd(y), cc.hues()); return true; }
  return false;
}

/**
 * Command. One air cell of a crystal region with no floor or ceiling beside it: a shard out of a wall when the roll hits and rock is beside it.
 *
 * @param {(y: number) => number} cc.roll - roll in [0, 1) for this column and y
 * @param {(x: number, y: number, z: number) => number} regionAt - local region flags
 * @returns {boolean} whether one grew
 */
export function decorateCrystalWall(out, x, y, z, regionAt, cc) {
  if (!touchesRock(out, x, y, z) || cc.roll(y) >= CRYSTAL.wall || !(regionAt(x, y, z) & 1)) return false;
  return growWall(out, x, y, z, cc.rnd(y), cc.hues());
}

/**
 * Radius (blocks) range of a geode (a rough sphere of rock with a hollow), the shell thickness, the share of geodes a chunk column holds,
 * the lowest and highest y of a centre, and the share of hollow cells that touching rock gets a crystal.
 * The column is 16 wide, so a geode of radius R needs R + 1 blocks of room on every side: its centre is placed with that margin.
 */
const GEODE = {rMin: 4, rMax: 6, shell: 1.1, y: [10, 46], chance: 0.4, lining: 0.6};

/**
 * Command. Hides a geode in the rock of a crystal region: a shell of agate rock around a hollow lined with small crystals (spires, shards,
 * hanging points, shards out of the walls) in the zone's colours. A geode that meets a cave stays cracked open: the shell is broken
 * where the cave is and its crystals show from outside. One that touches water or lava is not placed. Cracking a shell gives agate chips.
 *
 * @param {Uint16Array} out - column blocks
 * @param {() => number} rnd
 * @param {(x: number, y: number, z: number) => number} regionAt - local region flags
 * @param {number[]} hues - zone hue pair
 * @param {number} ceilingY - highest y the geode's top may reach (below the ground)
 * @returns {boolean} whether one was placed
 */
export function placeGeode(out, rnd, regionAt, hues, ceilingY) {
  if (rnd() > GEODE.chance) return false;
  const R = GEODE.rMin + Math.floor(rnd() * (GEODE.rMax - GEODE.rMin + 1)), margin = R + 1;
  const x = margin + Math.floor(rnd() * (CS - 2 * margin)), z = margin + Math.floor(rnd() * (CS - 2 * margin));
  const y = GEODE.y[0] + Math.floor(rnd() * (GEODE.y[1] - GEODE.y[0]));
  if (y + R + 1 > ceilingY || !(regionAt(x, y, z) & 1)) return false;
  const reach = R + 1, wet = new Set([ID.water_8, ID.lava_8]), hollow = [];
  for (let dy = -reach; dy <= reach; dy++) for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
    if (wet.has(out[colIndex(x + dx, y + dy, z + dz)]) && dx * dx + dy * dy + dz * dz <= reach * reach) return false; // never open into a lake or lava
  }
  for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    const d = Math.sqrt(dx * dx + dy * dy * 1.2 + dz * dz), i = colIndex(x + dx, y + dy, z + dz);
    if (d > R) continue;
    if (d > R - GEODE.shell) { if (out[i] !== AIR) out[i] = ID.geode_shell; } // a cave that cuts the shell stays open
    else { out[i] = AIR; hollow.push([x + dx, y + dy, z + dz]); }
  }
  for (const [hx, hy, hz] of hollow) lineCell(out, hx, hy, hz, rnd, hues, GEODE.lining);
  return true;
}
