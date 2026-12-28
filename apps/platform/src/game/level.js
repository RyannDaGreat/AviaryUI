/* The level model and its file format. In memory a layer is a flat array of one-character codes, row by row from the
   top; in a file each layer is an array of row strings, so a level file reads as ASCII art.
   File: {format, version, name, author, width, height, theme, music, timeLimit, layers: {back, main, front}, entities}. */

import {EMPTY, TILE_BY_CODE} from "./tiles.js";
import {ENTITY_BY_TYPE, makeEntity} from "./entities.js";
import {THEMES, DEFAULT_TIME_LIMIT} from "./constants.js";

export const LEVEL_FORMAT = "penguin-platformer-level";
export const PACK_FORMAT = "penguin-platformer-pack";
export const LAYERS = ["back", "main", "front"];
/* A level has no size limit of its own. The one bound is the engine's: a layer is a flat JS array, and V8 (Chrome, Edge, Node) cannot
   hold one longer than 2^27 - 1 cells (probed in Node 24: 134217727 cells work, 134217730 throw RangeError, 4e8 abort the whole tab). */
export const MAX_LAYER_CELLS = 2 ** 27 - 1;

/**
 * Pure function. Why a width and height cannot be a level, or "" when they can. A grid needs whole numbers of at least 1
 * (zero cells cannot be drawn into a canvas, a fraction has no cells), and a layer cannot have more than MAX_LAYER_CELLS cells.
 *
 * @example sizeProblem(64, 18) // ""
 * @example sizeProblem(1, 1) // ""
 * @example sizeProblem(0, 18) // "Size must be whole numbers, 1 or more"
 * @example sizeProblem(20000, 20000) // "Too big: 400000000 cells; the most is 134217727"
 */
export function sizeProblem(width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) return "Size must be whole numbers, 1 or more";
  if (width * height > MAX_LAYER_CELLS) return `Too big: ${width * height} cells; the most is ${MAX_LAYER_CELLS}`;
  return "";
}

/**
 * Pure function. A new level: ground along the bottom two rows, a start and a goal.
 *
 * @param {object} [options] - name, width, height, theme
 * @returns {object} - level in memory (layers are flat arrays)
 *
 * @example createLevel({width: 40, height: 15}).layers.main.length // 600
 */
export function createLevel({name = "Untitled level", width = 64, height = 18, theme = "glacier"} = {}) {
  const blank = () => new Array(width * height).fill(EMPTY);
  const main = blank();
  for (let y = height - 2; y < height; y++) for (let x = 0; x < width; x++) main[y * width + x] = "#";
  return {
    name, author: "", width, height, theme, music: "theme", timeLimit: DEFAULT_TIME_LIMIT,
    layers: {back: blank(), main, front: blank()},
    entities: [makeEntity("start", Math.min(2, width - 1), Math.max(0, height - 3), 1), makeEntity("goal", Math.max(0, width - 5), Math.max(0, height - 3), 2)],
  };
}

/**
 * Pure function. The code at a cell, or `outside` past the edges.
 *
 * @example cellAt({width: 2, height: 1, layers: {main: ["#", "."]}}, "main", 0, 0) // "#"
 * @example cellAt({width: 2, height: 1, layers: {main: ["#", "."]}}, "main", 5, 0) // "."
 */
export function cellAt(level, layer, x, y, outside = EMPTY) {
  if (x < 0 || y < 0 || x >= level.width || y >= level.height) return outside;
  return level.layers[layer][y * level.width + x];
}

/**
 * Pure function. A level resized to a new width and height, anchored at the bottom-left (ground stays ground). Entities
 * move with the bottom edge; those that fall outside are dropped.
 *
 * @example resizeLevel(createLevel({width: 20, height: 12}), 30, 14).layers.main.length // 420
 */
export function resizeLevel(level, width, height) {
  const dy = height - level.height;
  const layers = Object.fromEntries(LAYERS.map(name => {
    const out = new Array(width * height).fill(EMPTY);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out[y * width + x] = cellAt(level, name, x, y - dy);
    return [name, out];
  }));
  const entities = level.entities.map(e => ({...e, y: e.y + dy})).filter(e => e.x >= 0 && e.x < width && e.y >= 0 && e.y < height);
  return {...level, width, height, layers, entities};
}

/**
 * Pure function. A level as a file object (layers as row strings).
 *
 * @example toFile(createLevel({width: 16, height: 12})).layers.main[11] // "################"
 */
export function toFile(level) {
  const rows = cells => Array.from({length: level.height}, (_, y) => cells.slice(y * level.width, (y + 1) * level.width).join(""));
  return {
    format: LEVEL_FORMAT, version: 1, name: level.name, author: level.author, width: level.width, height: level.height,
    theme: level.theme, music: level.music, timeLimit: level.timeLimit,
    layers: Object.fromEntries(LAYERS.map(name => [name, rows(level.layers[name])])),
    entities: level.entities.map(e => ({...e})),
  };
}

/**
 * Pure function. A level in memory from a file object. Throws a clear error on a malformed file; unknown tile codes
 * become empty cells and unknown entity types are dropped, each reported in `warnings`.
 *
 * @param {object} file - parsed JSON
 * @returns {{level: object, warnings: string[]}}
 *
 * @example fromFile(toFile(createLevel())).level.width // 64
 */
export function fromFile(file) {
  if (file?.format !== LEVEL_FORMAT) throw new Error(`Not a Penguin Platformer level (format is "${file?.format}")`);
  const {width, height} = file;
  const problem = sizeProblem(width, height);
  if (problem) throw new Error(`Bad level size: ${problem}`);
  const warnings = [];
  const unknown = new Set();
  const layers = Object.fromEntries(LAYERS.map(name => {
    const rows = file.layers?.[name] ?? [];
    const out = new Array(width * height).fill(EMPTY);
    for (let y = 0; y < Math.min(height, rows.length); y++) for (let x = 0; x < Math.min(width, rows[y].length); x++) {
      const code = rows[y][x];
      if (code === EMPTY) continue;
      if (TILE_BY_CODE[code]) out[y * width + x] = code; else unknown.add(code);
    }
    return [name, out];
  }));
  if (unknown.size) warnings.push(`Unknown tile codes cleared: ${[...unknown].join(" ")}`);
  let nextId = 1;
  const entities = [];
  for (const entity of file.entities ?? []) {
    if (!ENTITY_BY_TYPE[entity.type]) { warnings.push(`Unknown entity type dropped: ${entity.type}`); continue; }
    entities.push({...makeEntity(entity.type, entity.x, entity.y, 0), ...entity, id: nextId++});
  }
  const theme = THEMES.includes(file.theme) ? file.theme : THEMES[0];
  return {level: {name: file.name ?? "Untitled level", author: file.author ?? "", width, height, theme, music: file.music ?? "theme", timeLimit: file.timeLimit ?? DEFAULT_TIME_LIMIT, layers, entities}, warnings};
}

/**
 * Pure function. Problems that stop a level from being playable (empty when it is fine).
 *
 * @example levelProblems(createLevel()) // []
 */
export function levelProblems(level) {
  const count = type => level.entities.filter(e => e.type === type).length;
  const problems = [];
  if (count("start") !== 1) problems.push("Place exactly one Start");
  if (count("goal") < 1) problems.push("Place a Goal igloo");
  return problems;
}

/**
 * Pure function. The next free entity id.
 *
 * @example nextEntityId({entities: [{id: 3}, {id: 9}]}) // 10
 */
export function nextEntityId(level) {
  return level.entities.reduce((max, e) => Math.max(max, e.id), 0) + 1;
}

/**
 * Pure function. A level from ASCII art, for writing demo levels by hand. `main` rows hold tile codes, and also
 * entity letters from `legend` (an entity sits where its letter is, the cell becomes empty). `back` and `front` rows
 * are optional and must have the same size.
 *
 * @param {object} spec - {name, theme, music, timeLimit, main: string[], back?: string[], front?: string[],
 *                         legend?: {[char]: {type, ...props}}, extra?: entity[] (placed by coordinates)}
 * @returns {object} - level in memory
 *
 * @example asciiLevel({name: "t", main: ["S.", "##"], legend: {S: {type: "start"}}}).entities[0] // {id: 1, type: "start", x: 0, y: 0}
 */
export function asciiLevel(spec) {
  const height = spec.main.length;
  const width = Math.max(...spec.main.map(row => row.length));
  const legend = spec.legend ?? {};
  const entities = [];
  const grid = name => {
    const rows = spec[name];
    const out = new Array(width * height).fill(EMPTY);
    if (!rows) return out;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const code = rows[y]?.[x] ?? EMPTY;
      if (name === "main" && legend[code]) {
        const {type, ...props} = legend[code];
        entities.push({...makeEntity(type, x, y, entities.length + 1), ...props});
        continue;
      }
      if (code !== EMPTY && code !== " ") {
        if (!TILE_BY_CODE[code]) throw new Error(`${spec.name}: unknown code "${code}" at ${name} ${x},${y}`);
        out[y * width + x] = code;
      }
    }
    return out;
  };
  const layers = {back: grid("back"), main: grid("main"), front: grid("front")};
  for (const extra of spec.extra ?? []) entities.push({...makeEntity(extra.type, extra.x, extra.y, entities.length + 1), ...extra, id: entities.length + 1});
  return {name: spec.name, author: spec.author ?? "Penguin Suite", width, height, theme: spec.theme ?? "glacier", music: spec.music ?? "theme", timeLimit: spec.timeLimit ?? DEFAULT_TIME_LIMIT, layers, entities};
}

/**
 * Pure function. A level pack as a file object: a name and its levels in play order.
 *
 * @example packToFile("Mine", [createLevel({width: 16, height: 12})]).levels.length // 1
 */
export function packToFile(name, levels) {
  return {format: PACK_FORMAT, version: 1, name, levels: levels.map(toFile)};
}

/**
 * Pure function. Levels from a parsed level file or pack file. A level file is a pack of one.
 * Throws a clear error when the object is not one of the two formats.
 *
 * @param {object} file - parsed JSON
 * @returns {{kind: "level"|"pack", name: string, levels: object[], warnings: string[]}}
 *
 * @example readLevelObject(toFile(createLevel({name: "A"}))).levels[0].name // "A"
 */
export function readLevelObject(file) {
  if (file?.format === PACK_FORMAT) {
    if (!Array.isArray(file.levels) || !file.levels.length) throw new Error("This pack has no levels");
    const loaded = file.levels.map(fromFile);
    return {kind: "pack", name: file.name ?? "Untitled pack", levels: loaded.map(item => item.level), warnings: loaded.flatMap(item => item.warnings)};
  }
  const {level, warnings} = fromFile(file);
  return {kind: "level", name: level.name, levels: [level], warnings};
}

/**
 * Pure function. Levels from the text of a level file or a pack file; throws when the text is not JSON.
 *
 * @example readLevelFile(JSON.stringify(toFile(createLevel({name: "A"})))).kind // "level"
 */
export function readLevelFile(text) {
  let file;
  try { file = JSON.parse(text); } catch (error) { throw new Error(`Not a level file: ${error.message}`); }  // rethrown with the file-level context
  return readLevelObject(file);
}
