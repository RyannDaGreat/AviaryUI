/**
 * The ore of a mine (STOPGAP, not approved by the owner). Frontier ground has no ore block at all, so the ore a miner brings cannot come from the world as it is made. This module gives each mine a real, FINITE
 * vein set: the game's OWN veins (oreveins.js, the rule terrain.js lays veins by: counts, sizes, heights, random walk), drawn for the 3 x 3 columns of the world around the pit and seeded from the pit's lot, and only the
 * metals the mine's trade brings. They are painted into the rock once (only into rock blocks, as the game does) and never refilled: what a miner breaks is gone. The lasting answer is ore in all Frontier ground by the
 * game's rule with the pits sited at deposits.
 * The game has copper, iron, coal, sunstone and frostgem ore. It has NO silver or gold ore block or lump, so no body can mine those.
 *
 * Glossary: band = the heights a body in the gallery reaches (floor, the two gallery blocks, ceiling); exposed = the ore block touches air; seen = exposed, lit above the game's DARK_SPAWN and in a clear line of sight.
 */
import {oreVeins, veinCells, VEIN_HOSTS} from "../../oreveins.js";
import {hash3, rng} from "../../noise.js";
import {CS} from "../../constants.js";
import {DARK_SPAWN} from "../../enemies/night.js";
import {lineClear, EYE_HEIGHT} from "./sight.js";
import {LOWER_Y, UPPER_Y} from "./pits.js";
import {idOf} from "./paint.js";

/** The ore blocks a mine's trade brings: copper (coin) and iron (tools). Not approved by the owner. */
export const MINE_ORES = ["copper_ore", "iron_ore"];
/** Every ore the mine's ground is veined with: the trade's two, the two metals the rubble pick cannot lift (silver, gold: MINE_EXTRA_ORES below) and coal (the heat of the kiln and the forge). Not approved by the owner. */
export const MINE_VEINED = [...MINE_ORES, "silver_ore", "gold_ore", "coal_ore"];
/** Columns of the world around the pit's column that hold veins, each way (1 = a 3 x 3 square of columns). Not approved by the owner. */
export const MINE_COLUMNS = 1;
/** Salt of a mine's seed, so its veins differ from any other draw of the lot. */
const MINE_SALT = 0x6d696e65;
/** The heights a body standing in the gallery reaches: the floor, the gallery's two blocks, the ceiling. */
export const BAND = [LOWER_Y - 1, UPPER_Y + 1];

/**
 * Metals that only a mine's veins hold (the ground's own table, oreveins.js, has no silver or gold, and terrain.js is not changed, so no world changes): block key, veins per column, largest vein size, lowest and highest start height,
 * in the game's table style. Invented, not approved by the owner. The blocks and their drops (silver_lump, gold_nugget) are the game's (deep/biomes/vein_blocks.js).
 */
export const MINE_EXTRA_ORES = [
  {key: "silver_ore", veins: 3, size: 4, lo: 4, hi: 40},
  {key: "gold_ore", veins: 1, size: 3, lo: 3, hi: 24},
];
/** Salt of the extra metals' random generators: metal number i uses EXTRA_SALT + i. */
const EXTRA_SALT = 0x6d6574;

/**
 * Pure function. The veins of the extra metals (silver, gold) of one column, laid by the game's own vein walk (oreveins.js veinCells), seeded from the mine's seed.
 * @param {number} seed @param {number} cx @param {number} cz @returns {Array<{key: string, cells: number[][]}>}
 * @example extraVeins(7, 0, 0).length // 4 (3 silver, 1 gold)
 */
export const extraVeins = (seed, cx, cz) => MINE_EXTRA_ORES.flatMap((ore, oi) => {
  const rnd = rng(hash3(seed, cx, cz, EXTRA_SALT + oi));
  return Array.from({length: ore.veins}, () => ({key: ore.key, cells: veinCells(rnd, ore)}));
});

/**
 * Pure function. The ore cells of ONE column of a mine's ground: the game's veins of the wanted ores for the column (i, j) counted from the pit's own column (0, 0, the shaft in the middle of it).
 * @param {number[]} origin - [x, z] of the shaft @param {{x0: number, z0: number}} lot @param {number} i - column step in x @param {number} j - column step in z @param {string[]} [ores] - block keys
 * @returns {Array<{x: number, y: number, z: number, key: string}>} every cell of every vein of the column (cells may reach into the next column, as the game's do)
 * @example columnCells([100, 100], {x0: 97, z0: 97}, 2, 0).every(c => ["copper_ore", "iron_ore"].includes(c.key)) // true
 */
export function columnCells(origin, lot, i, j, ores = MINE_ORES) {
  const seed = hash3(lot.x0, lot.z0, MINE_SALT, 0);
  return [...oreVeins(seed, i, j), ...extraVeins(seed, i, j)].filter(vein => ores.includes(vein.key)).flatMap(vein => vein.cells.map(([lx, y, lz]) => ({x: origin[0] + i * CS + lx - CS / 2, y, z: origin[1] + j * CS + lz - CS / 2, key: vein.key})));
}

/**
 * Pure function. The ore cells of a mine's first columns: the 3 x 3 columns round the pit.
 * @param {number[]} origin - [x, z] of the shaft @param {{x0: number, z0: number}} lot @param {string[]} [ores] - block keys
 * @returns {Array<{x: number, y: number, z: number, key: string}>} every cell of every vein, a cell once
 * @example mineCells([100, 100], {x0: 97, z0: 97}).every(c => ["copper_ore", "iron_ore"].includes(c.key)) // true
 */
export function mineCells(origin, lot, ores = MINE_ORES) {
  const seen = new Set(), cells = [];
  for (let i = -MINE_COLUMNS; i <= MINE_COLUMNS; i++) for (let j = -MINE_COLUMNS; j <= MINE_COLUMNS; j++) {
    for (const c of columnCells(origin, lot, i, j, ores)) { const k = `${c.x},${c.y},${c.z}`; if (!seen.has(k)) { seen.add(k); cells.push(c); } }
  }
  return cells;
}

/**
 * Pure function. The columns (i, j, counted from the pit's column) that a cell and its neighbours at `margin` blocks lie in: the columns the ground must be veined in before a body stands at the cell and looks round it.
 * @param {number[]} origin - [x, z] of the shaft @param {{x: number, z: number}} cell @param {number} [margin]
 * @returns {string[]} keys "i,j", each once
 * @example columnsAround([100, 100], {x: 100, z: 100}) // ["0,0"]
 * @example columnsAround([100, 100], {x: 107, z: 100}) // ["0,0", "1,0"]
 */
export function columnsAround(origin, cell, margin = 1) {
  const at = (v, o) => Math.floor((v - o + CS / 2) / CS), keys = new Set();
  for (let i = at(cell.x - margin, origin[0]); i <= at(cell.x + margin, origin[0]); i++) for (let j = at(cell.z - margin, origin[1]); j <= at(cell.z + margin, origin[1]); j++) keys.add(`${i},${j}`);
  return [...keys];
}

/**
 * Command. Paints a mine's veins into the world: a cell becomes ore only where the world holds rock (the game's hosts). Mutates the world's blocks.
 * @param {{getBlock: Function, setBlock: Function}} world @param {Array<{x: number, y: number, z: number, key: string}>} cells
 * @returns {Array<{x: number, y: number, z: number, key: string}>} the cells that became ore
 */
export function paintMine(world, cells) {
  const hosts = new Set(VEIN_HOSTS.map(idOf));
  return cells.filter(c => hosts.has(world.getBlock(c.x, c.y, c.z))).map(c => { world.setBlock(c.x, c.y, c.z, idOf(c.key)); return c; });
}

/**
 * Pure function. The ore cells still standing: those whose block in the world is still their ore.
 * @param {Array<{x: number, y: number, z: number, key: string}>} placed @param {(x: number, y: number, z: number) => number} get
 * @example oreLeft([{x: 1, y: 2, z: 3, key: "copper_ore"}], () => 0) // []
 */
export const oreLeft = (placed, get) => placed.filter(c => get(c.x, c.y, c.z) === idOf(c.key));

/** Pure function. Whether a cell lies in the band a body in a heading with the floor `floor` reaches (the floor block under its feet up to the block over its head). @example inBand({y: BAND[0]}) // true @example inBand({y: 34}, 34) // true */
export const inBand = (c, floor = LOWER_Y) => c.y >= floor - 1 && c.y <= floor + UPPER_Y + 1 - LOWER_Y;

/**
 * Pure function. The nearest ore cell a miner SEES: exposed, lit above the game's DARK_SPAWN, in a clear line from the eye, and not on the skip list. The player digs what he can see; so does the body.
 * @param {Array<{x: number, y: number, z: number}>} ore - standing ore cells @param {{x: number, y: number, z: number}} feet - where the body stands
 * @param {(c: {x: number, y: number, z: number}) => number} openLight - light level of the brightest open (air) cell beside the ore block, -1 when it touches no air
 * @param {(x: number, y: number, z: number) => boolean} opaque @param {Set<string>} [skip] - cell keys not to take
 * @returns {{x: number, y: number, z: number}|null}
 * @example nearestSeen([{x: 3, y: 36, z: 0}, {x: 5, y: 36, z: 0}], {x: 0.5, y: 36, z: 0.5}, () => 15, () => false) // {x: 3, y: 36, z: 0}
 * @example nearestSeen([{x: 3, y: 36, z: 0}], {x: 0.5, y: 36, z: 0.5}, () => 4, () => false) // null (dark: at the spawn boundary)
 */
export const nearestSeen = (ore, feet, openLight, opaque, skip = new Set()) => seenOre(ore, feet, openLight, opaque, skip)[0] ?? null;

/**
 * Pure function. Every ore cell a miner SEES (see `nearestSeen`), nearest first.
 * @param {Array<{x: number, y: number, z: number}>} ore @param {{x: number, y: number, z: number}} feet @param {Function} openLight @param {Function} opaque @param {Set<string>} [skip]
 * @returns {Array<{x: number, y: number, z: number}>}
 * @example seenOre([{x: 5, y: 36, z: 0}, {x: 3, y: 36, z: 0}], {x: 0.5, y: 36, z: 0.5}, () => 15, () => false).map(c => c.x) // [3, 5]
 */
export function seenOre(ore, feet, openLight, opaque, skip = new Set()) {
  const eye = [feet.x, feet.y + EYE_HEIGHT, feet.z], dist = c => Math.hypot(c.x + 0.5 - eye[0], c.y + 0.5 - eye[1], c.z + 0.5 - eye[2]);
  const seen = ore.filter(c => !skip.has(`${c.x},${c.y},${c.z}`) && openLight(c) > DARK_SPAWN && lineClear(eye, [c.x + 0.5, c.y + 0.5, c.z + 0.5], opaque));
  return seen.sort((p, q) => dist(p) - dist(q));
}
