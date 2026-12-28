/**
 * Arcade cabinets: which Penguin Suite game each cabinet block opens, its title and its colours. The block is a small cabinet with a glowing screen;
 * a right click opens the game over the world (ui/Cabinet.svelte). The games are the sibling apps of the suite (`docs/<id>/` when hosted), opened by a
 * relative path, so nothing here names a host.
 *
 * Block keys: the root block of a game is `arcade_cab_<id>` (facing north), then `_e`, `_s`, `_w` (the front looks that way, as the Town Board does).
 */

/** Facing letters in block keys: the root block is north, then east, south, west. */
const FACING_LETTERS = "nesw";
/** Every block key of a cabinet starts with this. */
export const KEY_PREFIX = "arcade_cab_";

/**
 * The cabinets: `id` is the folder of the sibling app (`docs/<id>/`), `title` what the cabinet says on its marquee, `body` and `screen` the colourway
 * (RGB, 0..255), `line` what the player is told about it.
 */
export const CABINETS = [
  {id: "pinball", title: "Pinball", body: [168, 40, 56], screen: [255, 214, 92], line: "Six pinball tables with a dot-matrix display."},
  {id: "tanks", title: "Artillery", body: [76, 104, 60], screen: [255, 170, 64], line: "Turn-based artillery. Hills, wind, 50 weapons."},
  {id: "platform", title: "Platformer", body: [48, 92, 168], screen: [120, 222, 255], line: "A platformer with levels you can beat or make."},
  {id: "arcade", title: "Arcade", body: [112, 56, 150], screen: [255, 110, 200], line: "Old Flash games, played as they were published."},
  {id: "retro", title: "Retro", body: [196, 184, 150], screen: [110, 255, 140], line: "Old desktop computers, with programs to run."},
  {id: "dominoes", title: "Dominoes", body: [34, 34, 40], screen: [236, 236, 226], line: "Build a long line of dominoes and push the first."},
];

const BY_ID = new Map(CABINETS.map(c => [c.id, c]));
const ROOT_KEYS = new Map(CABINETS.map(c => [`${KEY_PREFIX}${c.id}`, c]));

/**
 * Pure function. The block key of a cabinet in a facing (0 north, 1 east, 2 south, 3 west).
 *
 * @param {string} id - game id
 * @param {number} facing
 * @returns {string}
 *
 * @example cabinetKey("pinball", 0) // "arcade_cab_pinball"
 * @example cabinetKey("tanks", 2) // "arcade_cab_tanks_s"
 */
export const cabinetKey = (id, facing = 0) => `${KEY_PREFIX}${id}${facing ? `_${FACING_LETTERS[facing]}` : ""}`;

/**
 * Pure function. The cabinet a block key belongs to (any facing), or null when the key is not a cabinet.
 *
 * @param {string} blockKey
 * @returns {object|null} a row of CABINETS
 *
 * @example cabinetOfKey("arcade_cab_retro_w").id // "retro"
 * @example cabinetOfKey("arcade_cab_platform").title // "Platformer"
 * @example cabinetOfKey("oak_planks") // null
 * @example cabinetOfKey("arcade_cab_pinball_x") // null
 */
export function cabinetOfKey(blockKey) {
  const root = ROOT_KEYS.get(blockKey);
  if (root) return root;
  const at = blockKey.length - 2;
  return blockKey[at] === "_" && FACING_LETTERS.includes(blockKey[at + 1]) ? ROOT_KEYS.get(blockKey.slice(0, at)) ?? null : null;
}

/**
 * Pure function. The path of a game from the page of the game (the suite is hosted as `<site>/<id>/`, the game is `<site>/voxel/`).
 *
 * @param {string} id - game id
 * @returns {string} a relative path
 *
 * @example gamePath("pinball") // "../pinball/"
 */
export const gamePath = id => `../${id}/`;

/**
 * Pure function. Row `count` cabinets for one place: distinct games, chosen from the seed, in a fixed order for that seed. At most all of them.
 *
 * @param {number} seed - any integer
 * @param {number} count
 * @returns {object[]} rows of CABINETS
 *
 * @example pickCabinets(7, 4).length // 4
 * @example new Set(pickCabinets(7, 4).map(c => c.id)).size // 4
 * @example pickCabinets(7, 4).map(c => c.id).join() === pickCabinets(7, 4).map(c => c.id).join() // true (the same seed, the same row)
 * @example pickCabinets(1, 99).length // 6
 */
export function pickCabinets(seed, count) {
  const pool = [...CABINETS], row = [];
  let h = seed >>> 0;
  while (row.length < count && pool.length) {
    h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x297a2d39) >>> 0;  // one step of an integer hash per pick
    row.push(...pool.splice(h % pool.length, 1));
  }
  return row;
}

/** Pure function. The cabinet with a game id, or undefined. @example cabinetById("tanks").title // "Artillery" */
export const cabinetById = id => BY_ID.get(id);
