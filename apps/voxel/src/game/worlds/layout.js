/**
 * How a world is written as files: the same layout in a storage folder and inside a zip.
 *
 *   world.json            the record (`meta`, record.js) with the format name and version; written LAST, so a crash in the middle leaves the older record
 *   state.json            the world's save file without its edits
 *   edits/<rx>_<rz>.json  the edits of one square of REGION_COLUMNS x REGION_COLUMNS columns, [[columnKey, [index, id, ...]], ...]
 *
 * The edits are split by square so that a save rewrites only the files whose text changed (folder.js compares text) instead of one file that grows with the world.
 * Pure functions only; the zip functions use fflate.
 */
import {zipSync, unzipSync, strToU8, strFromU8} from "fflate";
import {columnFromKey} from "../world.js";
import {SAVE_FORMAT} from "../save.js";

export const FOLDER_FORMAT = "penguin-voxel-world-folder";
export const FOLDER_VERSION = 1;
/** Columns (16 blocks each) along one side of the square an edits file holds. A tuning value, not a limit: smaller squares make more, smaller files; the worlds measured so far are tens of KB. */
export const REGION_COLUMNS = 32;
const WORLD_FILE = "world.json", STATE_FILE = "state.json", EDITS_DIR = "edits/";
const EDITS_FILE = /^edits\/(-?\d+)_(-?\d+)\.json$/;

/**
 * Pure function. The name of the edits file that holds a column.
 *
 * @param {number} key - a column key (world.js columnKey)
 * @returns {string}
 *
 * @example editsPath(0) // "edits/0_0.json"
 * @example editsPath(-1) // "edits/0_-1.json"
 * @example editsPath(33 * 65536) // "edits/1_0.json"
 */
export function editsPath(key) {
  const [cx, cz] = columnFromKey(key);
  return `${EDITS_DIR}${Math.floor(cx / REGION_COLUMNS)}_${Math.floor(cz / REGION_COLUMNS)}.json`;
}

/**
 * Pure function. A world as files.
 *
 * @param {object} meta - record.js meta
 * @param {string} text - the save file's text (game/save.js, `toSaveObject` as JSON)
 * @returns {Map<string, string>} path inside the world's folder -> file text; `world.json` is the last entry
 *
 * @example [...toFiles({id: "a", name: "H"}, JSON.stringify({format: "penguin-voxel-world", edits: [[0, [1, 2]]]})).keys()] // ["state.json", "edits/0_0.json", "world.json"]
 */
export function toFiles(meta, text) {
  const {edits = [], ...state} = JSON.parse(text);
  const squares = new Map();
  for (const entry of edits) {
    const path = editsPath(entry[0]);
    if (!squares.has(path)) squares.set(path, []);
    squares.get(path).push(entry);
  }
  const files = new Map([[STATE_FILE, JSON.stringify(state)]]);
  for (const [path, list] of [...squares].sort(([a], [b]) => a.localeCompare(b))) files.set(path, JSON.stringify(list));
  files.set(WORLD_FILE, JSON.stringify({format: FOLDER_FORMAT, version: FOLDER_VERSION, ...meta}, null, 1));
  return files;
}

/**
 * Pure function. Inverse of toFiles. Throws, saying what is wrong, when the files are not a world.
 *
 * @param {Map<string, string>|Record<string, string>} files - path -> text
 * @returns {{meta: object, text: string}}
 *
 * @example fromFiles(toFiles({id: "a", name: "H"}, '{"format":"penguin-voxel-world","edits":[[0,[1,2]]]}')).text // '{"format":"penguin-voxel-world","edits":[[0,[1,2]]]}'
 */
export function fromFiles(files) {
  const get = path => files instanceof Map ? files.get(path) : files[path];
  const paths = files instanceof Map ? [...files.keys()] : Object.keys(files);
  const world = get(WORLD_FILE);
  if (world === undefined) throw new Error("This folder has no world.json: it is not a world.");
  const {format, version, ...meta} = JSON.parse(world);
  if (format !== FOLDER_FORMAT) throw new Error(`world.json is not a Penguin Voxel world folder (format ${JSON.stringify(format)}).`);
  if (version > FOLDER_VERSION) throw new Error(`This world folder was written by a newer version (${version}).`);
  const stateText = get(STATE_FILE);
  if (stateText === undefined) throw new Error(`The world "${meta.name}" has no state.json.`);
  const state = JSON.parse(stateText);
  if (state.format !== SAVE_FORMAT) throw new Error(`state.json of "${meta.name}" is not a Penguin Voxel save.`);
  const edits = paths.filter(p => EDITS_FILE.test(p)).sort().flatMap(p => JSON.parse(get(p)));
  return {meta, text: JSON.stringify({...state, edits})};
}

/**
 * Pure function. A world as a zip: one folder named after the world holding the files above. The invite link is left out: a zip is for giving to someone, and the link is the key to
 * the room of a world that is hosted now.
 *
 * @param {object} meta @param {string} text
 * @param {string} folderName - the folder inside the zip
 * @returns {Uint8Array} zip bytes
 *
 * @example unzipWorlds(zipWorld({id: "a", name: "H", inviteId: "secret"}, '{"format":"penguin-voxel-world","edits":[]}', "h-a"))[0].meta.inviteId // undefined
 */
export function zipWorld(meta, text, folderName) {
  const {inviteId, ...shared} = meta;
  const entries = {};
  for (const [path, content] of toFiles(shared, text)) entries[`${folderName}/${path}`] = strToU8(content);
  return zipSync(entries);
}

/**
 * Pure function. The worlds in a zip: every folder that holds a world.json. Throws when the zip holds none.
 *
 * @param {Uint8Array} bytes
 * @returns {Array<{meta: object, text: string}>}
 *
 * @example unzipWorlds(zipWorld({id: "a", name: "H"}, '{"format":"penguin-voxel-world","edits":[]}', "h-a")).map(w => w.meta.name) // ["H"]
 */
export function unzipWorlds(bytes) {
  const all = unzipSync(bytes), folders = new Map();
  for (const [path, data] of Object.entries(all)) {
    const cut = path.indexOf("/");
    if (cut < 0 || path.endsWith("/")) continue;
    const folder = path.slice(0, cut);
    if (!folders.has(folder)) folders.set(folder, {});
    folders.get(folder)[path.slice(cut + 1)] = strFromU8(data);
  }
  const worlds = [...folders.values()].filter(files => files[WORLD_FILE] !== undefined).map(fromFiles);
  if (!worlds.length) throw new Error("This zip holds no world (a world folder has a world.json).");
  return worlds;
}

/**
 * Pure function. Whether bytes start like a zip file ("PK").
 *
 * @example looksLikeZip(Uint8Array.of(0x50, 0x4b, 3, 4)) // true
 * @example looksLikeZip(new TextEncoder().encode("{}")) // false
 */
export const looksLikeZip = bytes => bytes[0] === 0x50 && bytes[1] === 0x4b;
