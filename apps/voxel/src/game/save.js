/**
 * World files: a JSON object with the seed, the structure requests and everything the player changed. The terrain itself is
 * not stored (it is a pure function of the seed), so a save is small: only edited blocks, the pack, containers and zip lines.
 *
 * Versions: 1 (up to 2.1) was a world 128 blocks tall; 2 (2.2, the tall world) has the deep band under y = 0 and land up to the
 * sky ceiling. An edit's cell index is colIndex(x, y, z) = (y * 16 + z) * 16 + x in both, so a version 1 edit names the same cell in
 * version 2; indexes below 0 are cells under y = 0. `migrateSave` checks and lifts an old file; it is called by fromSaveObject.
 */
import {LEGACY_H, MIN_Y, MAX_Y, CS} from "./constants.js";
import {eraOf} from "./world/era.js";

export const SAVE_FORMAT = "penguin-voxel-world";
export const SAVE_VERSION = 2;
/** Cell indexes a version 1 file can hold: y 0 .. 127. */
const V1_CELLS = LEGACY_H * CS * CS;

/**
 * Pure function. Throws when an edit list holds a cell index outside a y range (a damaged or foreign file fails loudly here, not later as a hole in the world).
 * @param {Array<[number, number[]]>} list - [[columnKey, [index, id, ...]], ...]
 * @param {number} lo @param {number} hi - allowed index range lo <= index < hi
 * @param {string} what - name for the message
 * @example checkEditRange([[5, [10, 3]]], 0, 32768, "edits") // undefined
 */
export function checkEditRange(list, lo, hi, what) {
  for (const [key, flat] of list) for (let i = 0; i < flat.length; i += 2) {
    if (!Number.isInteger(flat[i]) || flat[i] < lo || flat[i] >= hi) throw new Error(`This world file has a damaged edit (${what}, column ${key}, cell ${flat[i]}).`);
  }
}

/**
 * Pure function. A world file of any older version as a file of the current version. Version 1: the edit indexes are kept as they
 * are (the layout did not change), after a check that they lie in the old world's 128 layers; the Ages are checked the same way.
 *
 * @param {object} obj - a parsed world file
 * @returns {object} the same file at SAVE_VERSION
 * @example migrateSave({format: "penguin-voxel-world", version: 1, seed: "a", edits: [[0, [300, 4]]]}).version // 2
 * @example migrateSave({format: "penguin-voxel-world", version: 1, seed: "a", edits: [[0, [300, 4]]]}).edits[0][1] // [300, 4]
 */
export function migrateSave(obj) {
  if (obj.version === SAVE_VERSION) {
    checkEditRange(obj.edits ?? [], MIN_Y * CS * CS, MAX_Y * CS * CS, "edits");
    return obj;
  }
  if (obj.version !== 1) throw new Error(`This world file has an unknown version (${obj.version}).`);
  checkEditRange(obj.edits ?? [], 0, V1_CELLS, "edits");
  for (const [id, age] of Object.entries(obj.ages ?? {})) checkEditRange(age.edits ?? [], 0, V1_CELLS, `Age ${id}`);
  return {...obj, version: SAVE_VERSION, migratedFrom: 1};
}

/**
 * Pure function. Edits as plain arrays: [[columnKey, [index, id, index, id, ...]], ...].
 *
 * @param {Map<number, Map<number, number>>} edits
 * @returns {Array<[number, number[]]>}
 *
 * @example editsToJson(new Map([[5, new Map([[10, 3], [11, 4]])]])) // [[5, [10, 3, 11, 4]]]
 */
export const editsToJson = edits => [...edits].map(([key, cells]) => [key, [...cells].flat()]);

/**
 * Pure function. Inverse of editsToJson.
 *
 * @example editsFromJson([[5, [10, 3, 11, 4]]]).get(5).get(11) // 4
 */
export function editsFromJson(list) {
  return new Map(list.map(([key, flat]) => {
    const cells = new Map();
    for (let i = 0; i < flat.length; i += 2) cells.set(flat[i], flat[i + 1]);
    return [key, cells];
  }));
}

/**
 * Pure function. The saved states of the Ages (each a world spec with an edit Map) as plain JSON.
 *
 * @example agesToJson({kettle: {edits: new Map(), seed: "age:kettle:a"}}).kettle.edits // []
 */
export const agesToJson = ages => Object.fromEntries(Object.entries(ages).map(([id, s]) => [id, {...s, edits: editsToJson(s.edits)}]));

/** Pure function. Inverse of agesToJson. @example agesFromJson({kettle: {edits: []}}).kettle.edits instanceof Map // true */
export const agesFromJson = ages => Object.fromEntries(Object.entries(ages).map(([id, s]) => [id, {...s, edits: editsFromJson(s.edits)}]));

/**
 * Pure function. A game snapshot (Game.snapshot) as a file object.
 *
 * @param {object} s - snapshot
 * @returns {object}
 */
export function toSaveObject(s) {
  const out = {format: SAVE_FORMAT, version: SAVE_VERSION, savedAt: new Date().toISOString(), name: s.name, seed: s.seed, era: eraOf(s), extras: s.extras, mode: s.mode, time: s.time,
    player: s.player, inventory: s.inventory, edits: editsToJson(s.edits), containers: s.containers, zips: s.zips, friends: s.friends ?? [], atlas: s.atlas ?? [], finds: s.finds ?? null, vignettes: s.vignettes ?? null, shops: s.shops ?? null, light: s.light ?? null, magic: s.magic ?? null, signals: s.signals ?? null, assemblies: s.assemblies ?? null, weather: s.weather ?? null, nature: s.nature ?? null, portals: s.portals ?? null, ages: agesToJson(s.ages ?? {})};
  out.memory = s.memory ?? null; // the world's memory: deeds and region counts (alive/memory.js)
  out.sundries = s.sundries ?? null; // Field Guide sightings and the day count (sundries/runtime.js)
  out.boats = s.boats ?? null; // rowboats on the water (boats/index.js)
  out.sleds = s.sleds ?? null; // sleds on the ground (sleds/index.js)
  out.farm = s.farm ?? null; // saddled and named animals (farm/runtime.js)
  out.crew = s.crew ?? null; // the squad of marines (fleet/marines.js)
  out.gates = s.gates ?? null; // the gate book (gates/book.js)
  out.locate = s.locate ?? null; // markers and the guide target (locate/)
  out.leisure = s.leisure ?? null; // the Rec Halls and the patrons' games on their lanes (leisure/runtime.js)
  out.backrooms = s.backrooms ?? null; // the Wanderer's Notebook (liminal/guide/notebook.js, kept by ages/manager.js)
  return out;
}

/**
 * Pure function. A parsed file object as a Game.start spec. Throws with a clear message for anything that is not a world file.
 *
 * @param {object} obj
 * @returns {object}
 *
 * @example fromSaveObject({format: "penguin-voxel-world", version: 1, seed: "a", edits: []}).seed // "a"
 */
export function fromSaveObject(file) {
  if (!file || file.format !== SAVE_FORMAT) throw new Error("This file is not a Penguin Voxel world.");
  if (file.version > SAVE_VERSION) throw new Error(`This world was saved by a newer version (${file.version}).`);
  const obj = migrateSave(file);
  const out = {name: obj.name, seed: obj.seed, era: eraOf(obj), extras: obj.extras ?? [], mode: obj.mode, time: obj.time, player: obj.player, inventory: obj.inventory,
    edits: editsFromJson(obj.edits ?? []), containers: obj.containers ?? [], zips: obj.zips ?? [], friends: obj.friends ?? [], atlas: obj.atlas ?? [], finds: obj.finds ?? null, vignettes: obj.vignettes ?? null, shops: obj.shops ?? null, light: obj.light ?? null, magic: obj.magic ?? null, signals: obj.signals ?? null, assemblies: obj.assemblies ?? null, weather: obj.weather ?? undefined, nature: obj.nature ?? undefined, portals: obj.portals ?? null, ages: agesFromJson(obj.ages ?? {})};
  out.memory = obj.memory ?? null;
  out.sundries = obj.sundries ?? null;
  out.boats = obj.boats ?? null;
  out.sleds = obj.sleds ?? null;
  out.farm = obj.farm ?? null;
  out.crew = obj.crew ?? null;
  out.gates = obj.gates ?? null;
  out.locate = obj.locate ?? null;
  out.leisure = obj.leisure ?? null;
  out.backrooms = obj.backrooms ?? null;
  return out;
}
