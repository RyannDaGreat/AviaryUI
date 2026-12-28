/**
 * What the Buried Halls (halls.js) share between its layout (halls_layout.js) and its builder: the materials, the special blocks and the props a column
 * of the city names by number (plans are typed arrays, so a column holds small integers, never block ids), and the turn of the city's own frame.
 *
 * THE FRAME: the city is drawn once, in its own coordinates (u across, v along; the great gate is at the low end of v, the throne at the high end). A
 * lens turns it by `rot` quarter turns (a hash of the lens middle), so no two cities face alike. Anything that has a direction in the world (a dart wall's
 * face, a blade's axis) is written in the city's frame and turned here. A leaf file: it imports blocks, nothing of the generator.
 */
import {ID} from "../../blocks.js";

/** Materials a column names: ground, wall and top surface. Appended in this order only: a number is stored in plans, never saved. */
export const M = {PAVE: 1, AVENUE: 2, FORECOURT: 3, KEEP: 4, CHALK: 5, ROOF: 6, POLISH: 7, PLANK: 8, IRON: 9, BASALT: 10, GOLD: 11, STONE: 12, TRIM: 13, VAULT: 14};

/** Special blocks a column names, painted over its wall at the cells `sq` .. `sq + sn - 1`. Darts and boulders come in four facings: DART + local facing. */
export const S = {NONE: 0, PLATE: 1, CRUMBLE: 2, LAMP: 3, KEYDOOR: 4, SEAL: 5, GOLD: 6, EMBER: 7, DART: 8, BOULDER: 12, BLADE: 16, PILLAR_LAMP: 17, TRIM: 18};
/** Block keys of the specials, by code (DART and BOULDER take the facing letter; BLADE is turned to its world axis by `specialKey`). */
const SPECIAL_KEYS = [null, "dg_anvil_plate", "dg_anvil_crumble", "dg_anvil_lamp", "dg_anvil_keydoor", "seal_vault", "gold_plate", "emberlamp", null, null, null, null, null, null, null, null, null, "pillar_lantern", "keep_trim"];
const LETTERS = "nesw";

/** Props: a stack of `[height over the prop's cell, block key]` put on the floor cell the column names (`ph`). */
export const P = {LANTERN: 1, HANG: 2, TABLE: 3, BARREL: 4, CRATE: 5, SHELF: 6, FIRE: 7, RUBBLE: 8, CHEST: 9, ANVIL: 10, FORGE: 11, STATUE: 12, BONES: 13, SKULL: 14,
  GILDED: 15, RELIC: 16, KEY: 17, OLD_CHEST: 18, IDOL: 19, SPIKES: 20, CARPET: 21, WEB: 22, BELL: 23, TOMES: 24, TABLE_LIT: 25};
export const PROPS = [null, [[0, "lantern"]], [[0, "hang_lantern"]], [[0, "table_dining_oak"]], [[0, "barrel"]], [[0, "crate"]], [[0, "bookshelf"], [1, "bookshelf"]], [[0, "campfire"]],
  [[0, "rubble"]], [[0, "keep_chest"]], [[0, "anvil"]], [[0, "forge"]], [[0, "statue"]], [[0, "dg_bones"]], [[0, "dg_skull"]], [[0, "dg_chest_gilded"]], [[0, "dg_chest_relic"]],
  [[0, "dg_chest_key"]], [[0, "dg_chest_old"]], [[0, "dg_anvil_plinth_idol"]], [[0, "dg_spikes_old"]], [[0, "carpet_red"]], [[0, "web"]], [[0, "bell"]], [[0, "tome_shelf"], [1, "tome_shelf"]], [[0, "table_dining_oak"], [4, "hang_lantern"]]];

/** Spawn kinds a column names (halls.js reports them as spawn records). */
export const SP = {ARMOUR: 1, MIMIC: 2, GHOST: 3, IMP: 4, KING: 5};
export const SPAWN_KINDS = [null, "hollowarmor", "chestmimic", "cellghost", "wickimp", "hollow_king"];

/** Pure function. Whether a point lies in a box, edges included. @example inBox(3, 4, 0, 5, 0, 5) // true @example inBox(6, 4, 0, 5, 0, 5) // false */
export const inBox = (u, v, u0, u1, v0, v1) => u >= u0 && u <= u1 && v >= v0 && v <= v1;

/**
 * Pure function. A world offset from the city's middle, in the city's frame: the quarter turn `rot` takes (dx, dz) to (u, v).
 *
 * @param {number} rot - 0..3 @param {number} dx @param {number} dz
 * @returns {number[]} [u, v]
 * @example toFrame(0, 3, 5) // [3, 5]
 * @example toFrame(1, 3, 5) // [5, -3]
 * @example toFrame(2, 3, 5) // [-3, -5]
 */
export const toFrame = (rot, dx, dz) => [[dx, dz], [dz, -dx], [-dx, -dz], [-dz, dx]][rot];

/**
 * Pure function. The inverse of toFrame: the world offset (dx, dz) of a point (u, v) of the city's frame, after the quarter turn `rot`.
 *
 * @example fromFrame(1, 3, 5) // [-5, 3]
 * @example toFrame(1, ...fromFrame(1, 3, 5)) // [3, 5]
 */
export const fromFrame = (rot, u, v) => [[u, v], [-v, u], [-u, -v], [v, -u]][rot];

/**
 * Pure function. The world facing (0 north -z, 1 east +x, 2 south +z, 3 west -x: dungeons/geometry.js FACINGS) of a facing written in the city's frame (the same
 * numbering over u and v), after the turn `rot`.
 *
 * @example worldFacing(0, 1) // 1 (a dart wall that fires along +u fires east in an unturned city)
 * @example worldFacing(1, 1) // 2 (turned a quarter: +u is south)
 * @example worldFacing(3, 0) // 3
 */
export const worldFacing = (rot, facing) => (facing + rot) & 3;

/**
 * Pure function. The block key of a special in a city turned by `rot`.
 *
 * @param {number} code - S.* @param {number} facing - the facing in the city's frame (darts, boulders; for BLADE any value: the blade swings across the city's u axis) @param {number} rot
 * @returns {string|null}
 * @example specialKey(S.PLATE, 0, 0) // "dg_anvil_plate"
 * @example specialKey(S.DART, 3, 1) // "dg_anvil_dart_n" (a dart facing -u, in a city turned a quarter, faces north)
 * @example specialKey(S.BLADE, 0, 0) // "dg_anvil_blade_x"
 * @example specialKey(S.BLADE, 0, 1) // "dg_anvil_blade_z"
 */
export function specialKey(code, facing, rot) {
  if (code >= S.DART && code < S.DART + 4) return `dg_anvil_dart_${LETTERS[worldFacing(rot, facing)]}`;
  if (code >= S.BOULDER && code < S.BOULDER + 4) return `dg_anvil_boulder_${LETTERS[worldFacing(rot, facing)]}`;
  if (code === S.BLADE) return rot & 1 ? "dg_anvil_blade_z" : "dg_anvil_blade_x";
  return SPECIAL_KEYS[code];
}

/**
 * Pure function. The block id of a special, a prop or a key; throws for an unknown key so a typo cannot paint air.
 *
 * @example blockOf("keep_brick") === ID.keep_brick // true
 */
export function blockOf(key) {
  if (ID[key] === undefined) throw new Error(`deep/biomes/halls_kit.js: unknown block ${key}`);
  return ID[key];
}

/**
 * Pure function. The block of a material at a cell: `r` is the cell's roll (0..1), `q` its height over the floor, (x, z) the world column.
 *
 * @param {number} m - M.* @param {number} r @param {number} q @param {number} x @param {number} z
 * @returns {number} block id
 * @example matBlock(M.KEEP, 0.5, 3, 0, 0) === ID.keep_brick // true
 * @example matBlock(M.GOLD, 0.5, 3, 0, 0) === ID.gold_plate // true
 * @example matBlock(M.FORECOURT, 0.5, -1, 0, 0) !== matBlock(M.FORECOURT, 0.5, -1, 2, 0) // true (a chequer of two tiles)
 */
export function matBlock(m, r, q, x, z) {
  switch (m) {
    case M.PAVE: return r < 0.12 ? ID.mossy_brick : r < 0.2 ? ID.rubble_brick : ID.deep_brick;
    case M.AVENUE: return ID.keep_tile;
    case M.FORECOURT: return ((x >> 1) + (z >> 1)) & 1 ? ID.slate_tile : ID.polished;
    case M.KEEP: return q % 7 === 6 ? ID.keep_trim : ID.keep_brick;
    case M.CHALK: return r < 0.1 ? ID.mossy_brick : ID.chalk_brick;
    case M.ROOF: return ID.basalt_brick;
    case M.POLISH: return r < 0.06 ? ID.stone_brick : ID.polished;
    case M.PLANK: return ID.oak_planks;
    case M.IRON: return r < 0.08 ? ID.basalt_brick : ID.iron_plate;
    case M.BASALT: return q % 5 === 4 ? ID.iron_plate : ID.basalt_brick;
    case M.GOLD: return ID.gold_plate;
    case M.STONE: return r < 0.15 ? ID.mossy_brick : r < 0.22 ? ID.rubble_brick : ID.stone_brick;
    case M.TRIM: return ID.keep_trim;
    case M.VAULT: return r < 0.1 ? ID.mossy_brick : ID.deep_brick;
    default: return 0;
  }
}

/** The blocks a column of the city is made of, as keys, for the layers palette (layers.js BIOME_PALETTE) and the palette test (tests/deep.mjs). */
export const CITY_KEYS = [...new Set([
  "keep_tile", "slate_tile", "polished", "keep_brick", "keep_trim", "chalk_brick", "mossy_brick", "basalt_brick", "oak_planks", "iron_plate", "gold_plate", "stone_brick", "deep_brick", "rubble_brick",
  ...SPECIAL_KEYS.filter(Boolean), ...LETTERS.split("").flatMap(l => [`dg_anvil_dart_${l}`, `dg_anvil_boulder_${l}`]), "dg_anvil_blade_x", "dg_anvil_blade_z",
  ...PROPS.filter(Boolean).flatMap(s => s.map(([, k]) => k)), "lava_8", "dg_anvil_plinth",
])];
