/**
 * The game's own ore veins: which ores there are, how many veins of each a column of the world (CS x CS blocks) gets, how big they are and how deep they lie, and the random walk that makes one.
 * terrain.js (the ground of every world) and the Frontier miner (frontier/world/minevein.js) both read this one place, so a vein in a mine is the same kind of thing a vein in the ground is.
 *
 * Glossary: vein = a short random walk of ore blocks; host = a rock block a vein may replace; column = one CS x CS generator column of the world.
 */
import {CS} from "./constants.js";
import {hash3, rng} from "./noise.js";

/** Ores of the ground: block key, veins per column, largest vein size (a vein has 2 to size + 1 steps), lowest and highest start height. */
export const ORES = [
  {key: "coal_ore", veins: 16, size: 7, lo: 8, hi: 100},
  {key: "copper_ore", veins: 9, size: 6, lo: 6, hi: 70},
  {key: "iron_ore", veins: 7, size: 5, lo: 5, hi: 52},
  {key: "sunstone_ore", veins: 2, size: 4, lo: 3, hi: 20},
  {key: "frostgem_ore", veins: 2, size: 4, lo: 4, hi: 44},
];
/** Block keys a vein replaces (rock only). */
export const VEIN_HOSTS = ["stone", "deepstone", "basalt", "slate", "chalk", "rustrock"];
/** Salt of a column's ore random generator: ore number i of the table uses ORE_SALT + i. */
const ORE_SALT = 900;

/**
 * Near-pure function (advances `rnd`). One vein: where it starts in a column, and the cells of its walk (one step in a random one of 6 directions after each block). Cells may leave the column: the caller keeps what fits.
 * @param {() => number} rnd - random generator, [0, 1) @param {{size: number, lo: number, hi: number}} ore
 * @returns {number[][]} [x, y, z] cells, 2 to size + 1 of them
 * @example veinCells(() => 0, {size: 6, lo: 6, hi: 70}) // [[0, 6, 0], [1, 6, 0]]
 */
export function veinCells(rnd, ore) {
  let x = Math.floor(rnd() * CS), z = Math.floor(rnd() * CS), y = ore.lo + Math.floor(rnd() * (ore.hi - ore.lo));
  const size = 2 + Math.floor(rnd() * ore.size), cells = [];
  for (let s = 0; s < size; s++) {
    cells.push([x, y, z]);
    const d = Math.floor(rnd() * 6);
    if (d === 0) x++; else if (d === 1) x--; else if (d === 2) z++; else if (d === 3) z--; else if (d === 4) y++; else y--;
  }
  return cells;
}

/**
 * Pure function. Every vein of a column of the world, in the order the ground lays them. Cells are column-local (x and z in 0..CS-1 when inside).
 * @param {number} seed - the world's seed (uint32) @param {number} cx - column x @param {number} cz - column z
 * @returns {Array<{key: string, cells: number[][]}>}
 * @example oreVeins(7, 0, 0).length // 36 (16 coal, 9 copper, 7 iron, 2 sunstone, 2 frostgem)
 */
export function oreVeins(seed, cx, cz) {
  return ORES.flatMap((ore, oi) => {
    const rnd = rng(hash3(seed, cx, cz, ORE_SALT + oi));
    return Array.from({length: ore.veins}, () => ({key: ore.key, cells: veinCells(rnd, ore)}));
  });
}
