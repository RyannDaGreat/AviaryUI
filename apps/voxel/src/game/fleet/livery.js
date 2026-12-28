/**
 * Camouflage liveries for friendly planes (owner msg 293: "plane ordnance ... with camo"). A livery repaints the body and wing blocks of a plane with blotches of three hull colours;
 * the markings, struts, glass and engines keep their colours. It uses hull blocks that already exist, so no block id is new. The pattern depends only on the cell, so a wing that is
 * torn off and mended comes back with the same paint. Enemy raiders keep their own olive and tan.
 */
import {ID} from "../blocks.js";
import {PALETTE} from "./palette.js";

/** The schemes: three hull blocks each, picked by a blotch pattern over the plane (the first colour covers the most). */
export const LIVERIES = {
  woodland: [ID.hull_olive, ID.hull_dark, ID.hull_tan],
  desert: [ID.hull_tan, ID.hull_plate, ID.hull_olive],
  arctic: [ID.hull_snow, ID.hull_plate, ID.hull_snow],
  urban: [ID.hull_plate, ID.hull_dark, ID.hull_plate],
  night: [ID.hull_dark, ID.hull_olive, ID.hull_dark],
};

/** The livery new friendly planes are built in ("none" keeps the team palette); the fleet reads the saved setting at start and `/livery` changes it. */
export const PLAYER_LIVERY = {name: "none"};

/** Blotch size in blocks of the large pattern and of the small one laid over it (the small one breaks up the edges). */
const BLOTCH = 3, SPECKLE = 2;
/** Share of the plane painted in the first, the second colour; the rest takes the third. */
const FIRST_SHARE = 0.45, SECOND_SHARE = 0.3;
/** Integer hash constants (large odd primes) that spread a cell over the 32-bit range. */
const HASH_X = 73856093, HASH_Y = 19349663, HASH_Z = 83492791, HASH_MIX = 1274126177;

/**
 * Pure function. A repeatable pseudo-random number in [0, 1) for a cell of integers.
 *
 * @param {number} x @param {number} y @param {number} z
 * @returns {number}
 * @example cellNoise(1, 2, 3) === cellNoise(1, 2, 3) // true
 * @example cellNoise(1, 2, 3) !== cellNoise(1, 2, 4) // true (a neighbour differs)
 */
export function cellNoise(x, y, z) {
  let h = Math.imul(x, HASH_X) ^ Math.imul(y, HASH_Y) ^ Math.imul(z, HASH_Z);
  h = Math.imul(h ^ (h >>> 13), HASH_MIX);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Pure function. The block a cell of a plane takes in a livery. The pattern mirrors across the plane (x and -x agree), and the body and the wings differ so
 * the two read as separate parts.
 *
 * @param {string} name - a key of LIVERIES
 * @param {number} x @param {number} y @param {number} z - local cell
 * @param {number} part - 0 body, 1 wing
 * @returns {number} a hull block id
 * @example camoBlock("woodland", 1, 0, 0, 0) === camoBlock("woodland", -1, 0, 0, 0) // true (mirrored)
 * @example LIVERIES.arctic.includes(camoBlock("arctic", 3, 1, -4, 1)) // true
 */
export function camoBlock(name, x, y, z, part) {
  const colours = LIVERIES[name];
  if (!colours) throw new Error(`fleet: unknown livery ${name}`);
  const ax = Math.abs(x);
  const n = 0.7 * cellNoise(Math.floor(ax / BLOTCH), Math.floor(y / BLOTCH), Math.floor(z / BLOTCH) + part * 17) + 0.3 * cellNoise(ax + 5, y, Math.floor(z / SPECKLE));
  return n < FIRST_SHARE ? colours[0] : n < FIRST_SHARE + SECOND_SHARE ? colours[1] : colours[2];
}

/**
 * Pure function. A plane's cells repainted in a livery: body and wing blocks of the team's palette are replaced, every other cell stays.
 *
 * @param {number[][]} cells - [x, y, z, id] cells of a plane design
 * @param {string} team - "player", "ally" or "enemy"
 * @param {string|null} name - a key of LIVERIES, or "none" / null / an enemy team to keep the cells as they are
 * @returns {number[][]} [x, y, z, id] cells
 * @example camoCells([[0, 0, 0, PALETTE.player.body]], "player", "none")[0][3] === PALETTE.player.body // true
 * @example LIVERIES.woodland.includes(camoCells([[0, 0, 0, PALETTE.player.wing]], "player", "woodland")[0][3]) // true
 */
export function camoCells(cells, team, name) {
  if (!name || name === "none" || team === "enemy") return cells;
  const {body, wing} = PALETTE[team];
  return cells.map(([x, y, z, id]) => id === body || id === wing ? [x, y, z, camoBlock(name, x, y, z, id === wing ? 1 : 0)] : [x, y, z, id]);
}
