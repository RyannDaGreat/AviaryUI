/**
 * Walking on the REAL blocks for the Frontier's villager bodies: where a body can stand, whether a straight walk is open, and a route over the blocks
 * that are there now (1-block steps up by a hop, drops, doors that can be opened). It reads the world's collision boxes through the game's own
 * physics.js (boxesIn), so what the route search thinks is standable is what the game's own moveBody will let a body do. No DOM, no three.js, runs in node.
 * Every number here is invented, not approved by owner.
 *
 * Glossary: world = {getBlock(x, y, z)} (the game's World, or a block grid in a test); level = the y of a surface a body's feet rest on; node = a
 * standing place {x, z, y} (cell and level); door = a cell the caller says is a door (`doorAt`): its leaf is ignored by the search and the body
 * opens it on the way; cell centre = cell + 0.5.
 */
import {boxesIn, deepOverlap} from "../../physics.js";
import {blocks} from "../../blocks.js";

/** A villager's body box: the gnome creature's size (mobs.js: gnome size [0.6, 1.25]). */
export const BODY = {w: 0.6, h: 1.25};
/** Highest rise (blocks) a body hops up: the hop of mobs.js (jump speed 7.4 under gravity 26 reaches 1.05) minus a margin. A full block is a hop; a slab or stair is a step. */
export const HOP_RISE = 1;
/**
 * Deepest drop (blocks) a route steps down willingly. The search must be finite in height: a cliff deeper than this is walked round. A body that falls
 * (the ground went from under it) falls any distance: gravity has no limit.
 */
export const DROP_MAX = 3;
/** Blocks searched beyond the box that holds both ends of a route (so a route may go round a building). A hard limit: the search must be finite. */
export const MARGIN = 12;
/** Blocks between samples when a straight walk is checked (a block is 1 wide, so a quarter never skips one). */
const SAMPLE = 0.25;
/** Extra cost (in blocks of walking) of a hop up, a drop and a door, so flat open routes win when they are about as long. */
const COST_HOP = 0.5, COST_DROP = 0.5, COST_DOOR = 1;
/** A straight shortcut is taken when it costs at most this times the way round (a hair over 1: rounding of the sampled costs). */
const SHORTCUT_SLACK = 1.02;
/** Slack on heights, so a body resting on a top (a hair above it) reads as on that top. */
const EPS = 1e-3;

/**
 * Query. Whether a body standing at level `level` in the cell (x, z) is in water above the knee: liquid in the cell over the feet cell (a pond's bed is walked, shallows
 * of one block are waded, deeper water is swum, which a villager does not do). Lava counts as well.
 * @param {object} world @param {number} x @param {number} z - cell @param {number} level @returns {boolean}
 * @example inDeepLiquid({getBlock: (x, y, z) => (y < 40 ? 1 : y < 42 ? ID.water_8 : 0)}, 3, 3, 40) // true (two blocks of water over the bed)
 */
export function inDeepLiquid(world, x, z, level) {
  const id = world.getBlock(x, Math.floor(level + EPS) + 1, z);
  return id > 0 && !!blocks[id]?.liquid;
}

/**
 * Query. The levels a body can stand at in the cell (x, z), between yLo and yHi: the tops of collision boxes with room for the whole body above and
 * its box clear of every other box. Door leaves (cells `skip` says) are ignored. Ascending.
 *
 * @param {object} world @param {number} x @param {number} z - cell
 * @param {number} yLo @param {number} yHi - levels wanted
 * @param {(x: number, y: number, z: number) => boolean} [skip] - cells whose boxes do not count (doors)
 * @param {{w: number, h: number}} [body]
 * @returns {number[]} levels (y of the feet)
 * @example standLevels({getBlock: (x, y, z) => (y < 40 ? 1 : 0)}, 3, 3, 38, 45) // [40] (flat ground, top block at y = 39)
 */
export function standLevels(world, x, z, yLo, yHi, skip = null, body = BODY) {
  const cx = x + 0.5, cz = z + 0.5, half = body.w / 2, found = boxesIn(world, [cx - half, Math.floor(yLo) - 1, cz - half], [cx + half, yHi + body.h, cz + half], [], null);
  const boxes = skip ? found.filter(b => !skip(Math.floor((b[0] + b[3]) / 2), Math.floor((b[1] + b[4]) / 2), Math.floor((b[2] + b[5]) / 2))) : found;
  const tops = [...new Set(boxes.map(b => b[4]).filter(t => t >= yLo - EPS && t <= yHi + EPS))].sort((a, b) => a - b);
  return tops.filter(s => !inDeepLiquid(world, x, z, s) && !boxes.some(b => deepOverlap({x: cx, y: s, z: cz, w: body.w, h: body.h}, b)) && boxes.some(b => b[4] === s && b[0] < cx + half && b[3] > cx - half && b[2] < cz + half && b[5] > cz - half));
}

/**
 * Query. Whether the body box at (x, y, z) (feet) overlaps no collision box (door leaves excepted).
 * @param {object} world @param {number} x @param {number} y @param {number} z @param {(x: number, y: number, z: number) => boolean} [skip] @param {{w: number, h: number}} [body] @returns {boolean}
 * @example fitsAtPoint({getBlock: (x, y) => (y < 40 ? 1 : 0)}, 3.5, 40, 3.5) // true
 * @example fitsAtPoint({getBlock: (x, y) => (y < 41 ? 1 : 0)}, 3.5, 40, 3.5) // false (inside the ground)
 */
export function fitsAtPoint(world, x, y, z, skip = null, body = BODY) {
  const half = body.w / 2, boxes = boxesIn(world, [x - half, y, z - half], [x + half, y + body.h, z + half], [], null);
  return !boxes.some(b => deepOverlap({x, y, z, w: body.w, h: body.h}, b) && !(skip && skip(Math.floor((b[0] + b[3]) / 2), Math.floor((b[1] + b[4]) / 2), Math.floor((b[2] + b[5]) / 2))));
}

/**
 * Query. The level a body at the cell (x, z) stands at when it comes from level `from`: the highest reachable one (up to a hop, down to DROP_MAX), or null.
 * @param {object} world @param {number} x @param {number} z - cell @param {number} from - level of the feet now
 * @param {(x: number, y: number, z: number) => boolean} [skip] @returns {number|null}
 * @example levelNear({getBlock: (x, y, z) => (y < 40 ? 1 : 0)}, 3, 3, 40) // 40
 * @example levelNear({getBlock: (x, y, z) => (y < 40 || (x === 3 && y < 42) ? 1 : 0)}, 3, 3, 40) // null (a two-block wall is no hop)
 */
export function levelNear(world, x, z, from, skip = null) {
  const levels = standLevels(world, x, z, from - DROP_MAX, from + HOP_RISE, skip);
  return levels.length ? levels.at(-1) : null;
}

/**
 * Query. Whether a body can walk the straight line between two standing places on one level without leaving it: every sample fits and has a surface at that level under it.
 * @param {object} world @param {number[]} a - [x, z] @param {number[]} b - [x, z] @param {number} level - y of the feet along the whole line
 * @param {(x: number, y: number, z: number) => boolean} [skip] @returns {boolean}
 * @example lineWalkable({getBlock: (x, y, z) => (y < 40 ? 1 : 0)}, [0.5, 0.5], [6.5, 3.5], 40) // true
 * @example lineWalkable({getBlock: (x, y, z) => (y < 40 || (x === 3 && y < 42) ? 1 : 0)}, [0.5, 0.5], [6.5, 0.5], 40) // false (a wall across the line)
 */
export function lineWalkable(world, a, b, level, skip = null) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / SAMPLE));
  for (let i = 0; i <= n; i++) {
    const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n;
    if (!fitsAtPoint(world, x, level, z, skip) || inDeepLiquid(world, Math.floor(x), Math.floor(z), level)) return false;
    const under = boxesIn(world, [x - 0.01, level - 0.05, z - 0.01], [x + 0.01, level, z + 0.01], [], null);
    if (!under.some(box => Math.abs(box[4] - level) < 0.05 && !(skip && skip(Math.floor((box[0] + box[3]) / 2), Math.floor((box[1] + box[4]) / 2), Math.floor((box[2] + box[5]) / 2))))) return false;
  }
  return true;
}

/** Numeric node keys: the height of a level in half blocks, offset so a negative height keys too, in this many slots. */
const LEVEL_KEYS = 4096, LEVEL_OFFSET = 1024;
/** The fastest a made path is taken to be (times open ground) when a caller gives `speedAt` and no `maxSpeed`: the search heuristic must not overestimate (invented, not approved by owner; the sim gives path 2.0). */
const PATH_SPEED_GUESS = 4;

/**
 * Binary min-heap of search nodes by `f` (ties: the deeper `g` first, so a flat open stretch is walked through, not fanned out).
 * @example const h = new Heap(); h.push({f: 3, g: 0}); h.push({f: 1, g: 0}); h.pop().f // 1
 */
export class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  /** Command. Adds a node. @param {{f: number, g: number}} n */
  push(n) {
    const a = this.a; let i = a.push(n) - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (!Heap.before(n, a[p])) break; a[i] = a[p]; i = p; }
    a[i] = n;
  }
  /** Command. Removes and returns the node with the lowest f. @returns {{f: number, g: number}} */
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= a.length) break;
        if (c + 1 < a.length && Heap.before(a[c + 1], a[c])) c++;
        if (!Heap.before(a[c], last)) break;
        a[i] = a[c]; i = c;
      }
      a[i] = last;
    }
    return top;
  }
  /** Pure function. Whether node x comes out before node y. @example Heap.before({f: 1, g: 0}, {f: 2, g: 0}) // true */
  static before(x, y) { return x.f < y.f || (x.f === y.f && x.g > y.g); }
}

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Pure function (given `speedAt`). The walking time (in blocks at open-ground speed) of a polyline over cells of different speeds, sampled every SAMPLE blocks.
 * @param {number[][]} pts - [x, z] points @param {(x: number, z: number) => number} speedAt @returns {number}
 * @example polylineCost([[0.5, 0.5], [4.5, 0.5]], (x, z) => 2) // 2 (four blocks at speed 2)
 */
export function polylineCost(pts, speedAt) {
  let cost = 0;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / SAMPLE)), len = Math.hypot(b[0] - a[0], b[1] - a[1]) / n;
    for (let i = 0; i < n; i++) cost += len / Math.max(speedAt(Math.floor(a[0] + (b[0] - a[0]) * (i + 0.5) / n), Math.floor(a[1] + (b[1] - a[1]) * (i + 0.5) / n)), 1e-3);
  }
  return cost;
}

/**
 * Query (allocates). A route over the real blocks from a standing place to a cell: A* over (cell, level) nodes with 4-way steps; a step up of more than a slab is a hop
 * (needs room overhead), a step down of up to DROP_MAX is a drop, a cell a door stands in is passable at a cost (the walker opens it). Cost of a cell is 1 / `speedAt` (made paths
 * are faster). The route is then straightened over open stretches of one level. When the goal cell cannot be reached the route runs to the reachable cell nearest it and `complete` is false.
 *
 * @param {object} world
 * @param {{x: number, y: number, z: number}} from - feet
 * @param {number[]} to - [x, z] goal point (its cell is the goal)
 * @param {object} [o]
 * @param {(x: number, y: number, z: number) => boolean} [o.doorAt] - whether a cell holds a door (its leaf is ignored by the search)
 * @param {(x: number, z: number) => number} [o.speedAt] - relative walking speed of a cell, 1 = open ground (made paths more)
 * @param {number} [o.margin] - blocks searched round the box of both ends
 * @returns {{points: number[][], complete: boolean, doors: number[][], expanded: number}} expanded = cells the search took off its open list (its work, whatever the machine: bodies.js budgets searches in these); points [x, y, z] after `from` (the last is the goal point at its level, or the nearest reachable cell's centre); doors = [x, y, z] cells of doors the route passes
 * @example findRoute({getBlock: (x, y, z) => (y < 40 || (x === 2 && y < 44 && z >= -3 && z <= 3) ? 1 : 0)}, {x: 0.5, y: 40, z: 0.5}, [4.5, 0.5]).complete // true (round the wall)
 * @example findRoute({getBlock: (x, y, z) => (y < 40 || (x === 2 && y < 44) ? 1 : 0)}, {x: 0.5, y: 40, z: 0.5}, [4.5, 0.5], {margin: 2}).complete // false (walled off within the search)
 */
export function findRoute(world, from, to, o = {}) {
  const margin = o.margin ?? MARGIN, doorAt = o.doorAt ?? null, speedAt = o.speedAt ?? (() => 1);
  const skip = doorAt ? (x, y, z) => !!doorAt(x, y, z) : null;
  const sx = Math.floor(from.x), sz = Math.floor(from.z), gx = Math.floor(to[0]), gz = Math.floor(to[1]);
  const x0 = Math.min(sx, gx) - margin, z0 = Math.min(sz, gz) - margin, x1 = Math.max(sx, gx) + margin, z1 = Math.max(sz, gz) + margin;
  const zSpan = z1 - z0 + 1, key = (x, z, y) => ((x - x0) * zSpan + (z - z0)) * LEVEL_KEYS + Math.round(y * 2) + LEVEL_OFFSET, nodes = new Map(), open = new Heap();
  const stepMin = 1 / Math.max(o.maxSpeed ?? (o.speedAt ? PATH_SPEED_GUESS : 1), 1e-3), dist = (x, z) => (Math.abs(x - gx) + Math.abs(z - gz)) * stepMin; // Manhattan: exact for 4-way steps, so an open stretch is searched as a corridor, not a disc
  const levelCache = new Map(), levelsAt = (x, z, y) => { // the standing levels of a cell for a body at level y: computed once for the search (the blocks do not change inside one search)
    const ck = key(x, z, y); let l = levelCache.get(ck);
    if (!l) levelCache.set(ck, l = standLevels(world, x, z, y - DROP_MAX, y + HOP_RISE, skip));
    return l;
  };
  const start = {x: sx, z: sz, y: from.y, g: 0, f: dist(sx, sz), from: null, door: null};
  nodes.set(key(sx, sz, from.y), start); open.push(start);
  let best = start, goal = null, bestD = dist(sx, sz), expanded = 0;
  while (open.size) {
    const cur = open.pop();
    if (cur.closed) continue;
    cur.closed = true; expanded++;
    const dc = dist(cur.x, cur.z);
    if (dc < bestD || (dc === bestD && cur.g < best.g)) { best = cur; bestD = dc; }
    if (cur.x === gx && cur.z === gz) { goal = cur; break; }
    for (const [dx, dz] of NEIGHBOURS) {
      const nx = cur.x + dx, nz = cur.z + dz;
      if (nx < x0 || nz < z0 || nx > x1 || nz > z1) continue;
      for (const ny of levelsAt(nx, nz, cur.y)) {
        const up = ny - cur.y;
        if (up > 0.6 && !fitsAtPoint(world, cur.x + 0.5, ny, cur.z + 0.5, skip)) continue; // a hop needs room over the cell it starts from
        if (up < -0.6 && !fitsAtPoint(world, nx + 0.5, cur.y, nz + 0.5, skip)) continue; // a drop is walked off the edge at the old level
        const door = doorAt && (doorAt(nx, Math.floor(ny), nz) || doorAt(nx, Math.floor(ny) + 1, nz)) ? [nx, Math.floor(ny), nz] : null;
        const g = cur.g + 1 / Math.max(speedAt(nx, nz), 1e-3) + (up > 0.6 ? COST_HOP : 0) + (up < -0.6 ? COST_DROP : 0) + (door ? COST_DOOR : 0);
        const k = key(nx, nz, ny), seen = nodes.get(k);
        if (seen && seen.g <= g) continue;
        const node = {x: nx, z: nz, y: ny, g, f: g + dist(nx, nz), from: cur, door};
        nodes.set(k, node); open.push(node);
      }
    }
  }
  const end = goal ?? best, chain = [];
  for (let n = end; n.from; n = n.from) chain.push(n);
  chain.reverse();
  const cells = chain.map(n => ({p: [n.x + 0.5, n.y, n.z + 0.5], door: n.door}));
  if (goal && !cells.length) return {points: [[to[0], from.y, to[1]]], complete: true, doors: [], expanded}; // already in the goal cell
  if (goal) cells[cells.length - 1].p = [to[0], goal.y, to[1]];
  const points = [], doors = [];
  let cur = [from.x, from.y, from.z];
  for (let i = 0; i < cells.length; i++) { // straighten: skip to the farthest cell on the same level that is still a straight open walk, never over a door
    let far = i;
    for (let j = cells.length - 1; j > i; j--) {
      const run = cells.slice(i, j + 1);
      const line = [[cur[0], cur[2]], [cells[j].p[0], cells[j].p[2]]], round = [line[0], ...run.map(c => [c.p[0], c.p[2]])];
      if (run.every(c => c.p[1] === cur[1] && !c.door) && polylineCost(line, speedAt) <= polylineCost(round, speedAt) * SHORTCUT_SLACK && lineWalkable(world, line[0], line[1], cur[1], skip)) { far = j; break; } // a shortcut over slower ground than the way round is not taken
    }
    for (let k = i; k <= far; k++) if (cells[k].door) doors.push([cells[k].door[0], cells[k].door[1], cells[k].door[2]]);
    points.push(cells[far].p); cur = cells[far].p; i = far;
  }
  return {points, complete: !!goal, doors, expanded};
}
