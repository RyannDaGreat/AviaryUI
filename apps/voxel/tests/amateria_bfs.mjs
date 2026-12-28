// Path finder for the Amateria playtest: breadth-first search over the generator's deck-level cells, giving waypoints a walking bot can follow.
import {amateriaGenerator} from "../src/game/worlds/amateria/gen.js";
import {CS, colIndex} from "../src/game/constants.js";
import {DECK_Y} from "../src/game/worlds/amateria/age.js";

/** The search area, in blocks round the middle: the island, the three rocks and the boardwalks between. */
const SEARCH_RADIUS = 130;
/** Every this many cells of the found path becomes a waypoint (the bot steers between them). */
const WAYPOINT_EVERY = 3;
/** How far from a goal cell the walk may end when the goal itself is blocked. */
const NEAR_GOAL = 3;
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * Query (builds the generator). Makes a path finder for a world seed.
 *
 * @param {number} seed - the Age generator's seed
 * @returns {{free: Function, path: Function}} `free(x, z)`: a cell is a deck with two blocks of air above; `path([x, z], [x, z])`: waypoints [x + 0.5, z + 0.5] from one cell to another
 * @example finder(788281471).path([0, 60], [0, 20]) // [[0.5, 57.5], [0.5, 54.5], ..., [0.5, 20.5]]
 */
export function finder(seed) {
  const gen = amateriaGenerator(seed), cache = new Map();
  const col = (cx, cz) => { const k = cx + "," + cz; if (!cache.has(k)) cache.set(k, gen.column(cx, cz)); return cache.get(k); };
  const at = (x, y, z) => col(Math.floor(x / CS), Math.floor(z / CS)).blocks[colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)];
  const free = (x, z) => Math.abs(x) <= SEARCH_RADIUS && Math.abs(z) <= SEARCH_RADIUS && !!at(x, DECK_Y, z) && !at(x, DECK_Y + 1, z) && !at(x, DECK_Y + 2, z);
  /** The free cell nearest a goal (a goal can be a gate or a post), searched in rings out to NEAR_GOAL blocks. */
  const nearestFree = ([x, z]) => {
    for (let r = 0; r <= NEAR_GOAL; r++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r && free(x + dx, z + dz)) return [x + dx, z + dz];
    throw new Error(`no free cell near ${x},${z}`);
  };
  const path = ([sx, sz], goal) => {
    const [tx, tz] = nearestFree(goal);
    const key = (x, z) => x + "," + z, from = new Map([[key(sx, sz), null]]);
    let edge = [[sx, sz]];
    while (edge.length && !from.has(key(tx, tz))) {
      const next = [];
      for (const [x, z] of edge) for (const [dx, dz] of STEPS) {
        const nx = x + dx, nz = z + dz;
        if (from.has(key(nx, nz)) || !free(nx, nz) || (dx && dz && !(free(x + dx, z) && free(x, z + dz)))) continue;
        from.set(key(nx, nz), [x, z]); next.push([nx, nz]);
      }
      edge = next;
    }
    if (!from.has(key(tx, tz))) throw new Error(`no walk from ${sx},${sz} to ${tx},${tz}`);
    const cells = [];
    for (let c = [tx, tz]; c; c = from.get(key(...c))) cells.push(c);
    cells.reverse();
    return cells.filter((_, i) => i % WAYPOINT_EVERY === 0 || i === cells.length - 1).map(([x, z]) => [x + 0.5, z + 0.5]);
  };
  return {free, path};
}
