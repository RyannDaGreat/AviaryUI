/**
 * The routes villagers know. A villager walks the same trips every day (home to work post, post to home, home to table): a route found once is kept and used again, so only a new trip
 * or a changed town is searched. A kept route is dropped when a block changes at or next to its line (the world's "block" event), so a wall that is built across a road makes the next walk search again.
 * Invented, not approved by owner (the ruling of main, 2026-12-30).
 *
 * Glossary: route = what walk.js findRoute returns {points: [[x, y, z]...], complete, doors, ...}; key = the start cell and level plus the goal point; halo = the cells next to the route's line.
 */
import {blocks, collisionBoxes} from "../../blocks.js";

/** Cells of a column row: a cell (x, z) is the number x * CELL_ROW + z (columns of one world are far fewer than this across). */
const CELL_ROW = 100003;
/** Blocks between samples along a route's line when the cells it passes are listed (half a cell never skips one). */
const SAMPLE = 0.5;
/** Blocks round the route's line (in cells) whose changes drop the route: the body is 0.6 wide and 1.25 tall, so the cell beside the line can hold what it brushes, and the cells over it what it hits. */
const HALO_CELLS = 1, HEADROOM = 3;
/**
 * Most routes kept. A hard limit for memory (a route is a few points and about as many index entries as blocks it is long: 4000 routes of 30 blocks are about 120000 entries, some tens of megabytes): the oldest kept route goes first.
 * Not a limit on what a villager may do: a trip whose route was dropped is searched again.
 */
export const ROUTE_CACHE_MAX = 4000;
/** Chunk columns are 16 cells wide (the world's chunk, world.js): a change is remembered by the column it is in (changedIn). */
const COLUMN_BITS = 4;
/**
 * Pure function. The number of the chunk column that holds the cell (x, z).
 * @param {number} x @param {number} z - cell @returns {number}
 * @example columnKey(17, 3) // 100003 (column 1,0)
 */
const columnKey = (x, z) => (x >> COLUMN_BITS) * CELL_ROW + (z >> COLUMN_BITS);
/**
 * Query (reads the block table). What a route search can see of a block: its liquid and the boxes a body collides with (physics.js boxesIn), as text; null for a block whose shape comes from its neighbours (it can change with them).
 * @param {number} id @returns {string|null}
 * @example collideKey(ID.air) // "null|"
 * @example collideKey(ID.stone) === collideKey(ID.dirt) // true (both whole cubes)
 */
const collideKey = id => { const d = blocks[id]; return !d || d.dyn ? null : `${JSON.stringify(collisionBoxes(id))}|${d.liquid ?? ""}`; };
/**
 * Query (reads the block table). Whether a block change can leave every route search as it was: the old and the new block look the same to it (a crop growing a stage, a torch put up, soil tilled, grass cut).
 * The search reads only what a body collides with (physics.js boxesIn) and liquid. An unknown block (no ids given) or the same id twice counts as a change that matters.
 * @param {number} [oldId] @param {number} [newId] @returns {boolean}
 * @example walkNeutral(ID.air, ID.torch) // true (an empty cell gets a torch)
 * @example walkNeutral(ID.stone, ID.dirt) // true (both whole cubes)
 * @example walkNeutral(ID.air, ID.stone) // false (a wall)
 * @example walkNeutral(ID.stone, ID.air) // false (a wall opens)
 * @example walkNeutral(undefined, undefined) // false
 */
export function walkNeutral(oldId, newId) {
  if (oldId === undefined || newId === undefined || oldId === newId) return false;
  const a = collideKey(oldId);
  return a !== null && a === collideKey(newId);
}
/** Goal points are kept to this many to the block (a plan spot is a point, the same every day to the last digit that matters). */
const GOAL_SCALE = 10;

export class RouteCache {
  /**
   * Command. Listens to the world's block changes (when it has them: a bare block grid in a test has none).
   * @param {{on?: (type: string, fn: Function) => void}} world
   */
  constructor(world) {
    this.routes = new Map(); // key -> {route, cells: number[], yLo, yHi}
    this.byCell = new Map(); // cell number -> Set of keys
    this.stats = {hits: 0, misses: 0, puts: 0, dropped: 0, evicted: 0};
    this.version = 0; // the number of block changes seen: the same version is the same blocks (a search that found no way finds none until it changes)
    this.columnChanged = new Map(); // chunk column key (columnKey) -> the version of the last block change in it (changedIn)
    world.on?.("block", (x, y, z, oldId, newId) => this.blockChanged(x, y, z, oldId, newId));
  }

  /**
   * Query. Whether a block changed since `version` in any chunk column that touches the box. Chunk granularity can say yes for a change just outside the box, never no for one inside it: a caller that skips a search on "no"
   * gets the answer the search would give (the search reads only cells inside its box and a body's width round them: pad the box by that).
   * @param {{x0: number, z0: number, x1: number, z1: number}} box - cells, both ends included @param {number} version - routeCache.version when the answer was found
   * @returns {boolean}
   * @example const c = new RouteCache({}); c.blockChanged(500, 40, 500); c.changedIn({x0: 0, z0: 0, x1: 100, z1: 100}, 0) // false (column 31,31 is far outside the box)
   * @example const c = new RouteCache({}); c.blockChanged(50, 40, 50); c.changedIn({x0: 0, z0: 0, x1: 100, z1: 100}, 0) // true
   * @example const c = new RouteCache({}); c.blockChanged(50, 40, 50); c.changedIn({x0: 0, z0: 0, x1: 100, z1: 100}, c.version) // false (nothing since)
   */
  changedIn({x0, z0, x1, z1}, version) {
    for (let cx = x0 >> COLUMN_BITS; cx <= x1 >> COLUMN_BITS; cx++) for (let cz = z0 >> COLUMN_BITS; cz <= z1 >> COLUMN_BITS; cz++) if ((this.columnChanged.get(columnKey(cx << COLUMN_BITS, cz << COLUMN_BITS)) ?? 0) > version) return true;
    return false;
  }

  /**
   * Pure function. The key of a trip: the cell and level the body starts at and the goal point.
   * @param {{x: number, y: number, z: number}} from - feet @param {number[]} goal - [x, z] or [x, z, goalY] (the level the goal is reached at)
   * @returns {string}
   * @example RouteCache.key({x: 3.4, y: 40, z: 5.9}, [10.52, 7.5]) // "3,40,5>105,75"
   * @example RouteCache.key({x: 3.4, y: 40, z: 5.9}, [10.52, 7.5, 47.5]) // "3,40,5>105,75@47.5"
   */
  static key(from, goal) {
    return `${Math.floor(from.x)},${Math.round(from.y * 2) / 2},${Math.floor(from.z)}>${Math.round(goal[0] * GOAL_SCALE)},${Math.round(goal[1] * GOAL_SCALE)}${goal[2] === undefined ? "" : "@" + Math.round(goal[2] * 2) / 2}`;
  }

  /**
   * Pure function. The cells the line of a route that starts at `from` passes through (the halo is looked at when a block changes: blockChanged).
   * @param {{x: number, z: number}} from @param {number[][]} points - [x, y, z] route points
   * @returns {number[]} cell numbers, each once
   * @example RouteCache.cellsOf({x: 0.5, z: 0.5}, [[2.5, 40, 0.5]]).length // 3 (the cells x 0, 1, 2 of row 0)
   */
  static cellsOf(from, points) {
    const cells = new Set();
    let a = [from.x, from.z];
    for (const p of points) {
      const b = [p[0], p[2]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / SAMPLE));
      for (let i = 0; i <= n; i++) {
        const cx = Math.floor(a[0] + (b[0] - a[0]) * i / n), cz = Math.floor(a[1] + (b[1] - a[1]) * i / n);
        cells.add(cx * CELL_ROW + cz);
      }
      a = b;
    }
    return [...cells];
  }

  /**
   * Query (counts a hit or a miss). A copy of the route kept for the trip, or null. The copy's points may be taken off one by one by the walker.
   * @param {{x: number, y: number, z: number}} from @param {number[]} goal - [x, z] @returns {object|null}
   */
  get(from, goal) {
    const kept = this.routes.get(RouteCache.key(from, goal));
    if (!kept) { this.stats.misses++; return null; }
    this.stats.hits++;
    return {...kept.route, points: kept.route.points.map(p => [...p]), doors: kept.route.doors.map(d => [...d])};
  }

  /**
   * Command. Keeps a complete route for its trip (an incomplete one is not kept: the blocks may change and it is searched again). The oldest route goes when there are ROUTE_CACHE_MAX.
   * @param {{x: number, y: number, z: number}} from @param {number[]} goal - [x, z] @param {{points: number[][], complete: boolean, doors: number[][]}} route
   */
  put(from, goal, route) {
    if (!route.complete) return;
    const key = RouteCache.key(from, goal);
    this.remove(key);
    const ys = route.points.map(p => p[1]).concat(from.y), cells = RouteCache.cellsOf(from, route.points);
    this.routes.set(key, {route: {...route, points: route.points.map(p => [...p]), doors: route.doors.map(d => [...d])}, cells, yLo: Math.min(...ys) - HALO_CELLS, yHi: Math.max(...ys) + HEADROOM});
    for (const c of cells) { let set = this.byCell.get(c); if (!set) this.byCell.set(c, set = new Set()); set.add(key); }
    this.stats.puts++;
    if (this.routes.size > ROUTE_CACHE_MAX) { this.remove(this.routes.keys().next().value); this.stats.evicted++; }
  }

  /** Command. Forgets one kept route and its index entries. @param {string} key */
  remove(key) {
    const kept = this.routes.get(key);
    if (!kept) return;
    this.routes.delete(key);
    for (const c of kept.cells) { const set = this.byCell.get(c); set.delete(key); if (!set.size) this.byCell.delete(c); }
  }

  /**
   * Command. A block changed at (x, y, z): the kept routes whose line has it in their halo and whose height range holds it are dropped.
   * The version counts every change; the column is marked only for a change a search can see (walkNeutral: a crop growing in the window of a refused body does not make it search again; `skipAt`: a door leaf swinging in a cell the search skips, set by the owner).
   * @param {number} x @param {number} y @param {number} z - cell @param {number} [oldId] @param {number} [newId] - the block before and after, when the world says
   */
  blockChanged(x, y, z, oldId, newId) {
    this.version++;
    if (!walkNeutral(oldId, newId) && !this.skipAt?.(x, y, z)) this.columnChanged.set(columnKey(x, z), this.version);
    for (let dx = -HALO_CELLS; dx <= HALO_CELLS; dx++) for (let dz = -HALO_CELLS; dz <= HALO_CELLS; dz++) {
      const keys = this.byCell.get((x + dx) * CELL_ROW + z + dz);
      if (keys) for (const key of [...keys]) { const kept = this.routes.get(key); if (y >= kept.yLo && y <= kept.yHi) { this.remove(key); this.stats.dropped++; } }
    }
  }
}
