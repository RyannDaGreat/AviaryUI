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
import {boxesIn, deepOverlap, CHEST_HEIGHT, STEP_UP} from "../../physics.js";
import {blocks} from "../../blocks.js";
import {PLAYER} from "../../player.js";
import {POOL_EXIT} from "../../swim.js";

/** A villager's body box: the gnome creature's size (mobs.js: gnome size [0.6, 1.25]). */
export const BODY = {w: 0.6, h: 1.25};
/** Highest rise (blocks) a body hops up: the hop of mobs.js (jump speed 7.4 under gravity 26 reaches 1.05) minus a margin. A full block is a hop; a slab or stair is a step. */
export const HOP_RISE = 1;
/** Blocks a body may be short of a whole hop (a body rests a hair under or over a top, climbY gives heights like 39.98): the hop of mobs.js reaches 1.05, so a rise of HOP_RISE + HOP_MARGIN is still a hop. */
export const HOP_MARGIN = 0.05;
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
/** Blocks of height beyond the standing range of a column that a search also reads (the headroom of a hop, a border's wall, a water surface): routeSearch `reads` counts a change this near as a change the search looked at. Not approved by the owner: the 2. */
const READ_SLACK = 2;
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
 * Highest bank (blocks above the water surface) a swimming body pulls out onto: the player's pull-out (swim.js POOL_EXIT.rise) from the highest feet a body in water has (its chest still in the water).
 * A bank higher than this is not left by swimming, for a villager as for the player.
 */
export const EXIT_ABOVE_SURFACE = POOL_EXIT.rise - BODY.h * CHEST_HEIGHT;
/**
 * Highest bank (blocks above the bed's feet level) a body wading in a one block deep pool leaves by: the player's own way out of it. With the chest out of the water he stands on the bed and jumps
 * (PLAYER.jump over gravity, the apex of one jump), then the auto-step (STEP_UP) lifts him onto the bank. Derived from the player's constants, no new number (2.14 blocks: a bank 2 above the bed, not 3).
 */
export const WADE_JUMP_REACH = PLAYER.jump ** 2 / (2 * PLAYER.gravity) + STEP_UP;
/** Walking time of a block of water relative to a block of open ground: the player's walk speed over the player's swim speed (a body in water swims at PLAYER.swim; swim.js treading). */
export const SWIM_SLOWNESS = PLAYER.walk / PLAYER.swim;

/**
 * Query. Whether the cell holds water (not lava, not a block, not an unloaded cell).
 * @param {object} world @param {number} x @param {number} y @param {number} z - cell @returns {boolean}
 * @example isWater({getBlock: () => ID.water_8}, 3, 40, 3) // true
 * @example isWater({getBlock: () => 0}, 3, 40, 3) // false
 */
export function isWater(world, x, y, z) {
  return blocks[world.getBlock(x, y, z)]?.liquid === "water";
}

/**
 * Query. The surface (y of the top of the water column) over a body whose feet are at `y` in the cell (x, z), when its chest is in water (the player's rule for swimming, physics.js surroundings), else null.
 * @param {object} world @param {number} x @param {number} z - cell @param {number} y - feet @param {{h: number}} [body] @returns {number|null}
 * @example surfaceOver({getBlock: (x, y, z) => (y < 38 ? 1 : y < 40 ? ID.water_8 : 0)}, 3, 3, 38) // 40 (two blocks of water over the bed)
 * @example surfaceOver({getBlock: (x, y, z) => (y < 40 ? 1 : 0)}, 3, 3, 40) // null
 */
export function surfaceOver(world, x, z, y, body = BODY) {
  let cy = Math.floor(y + body.h * CHEST_HEIGHT);
  if (!isWater(world, x, cy, z)) return null;
  while (isWater(world, x, cy + 1, z)) cy++;
  return cy + 1;
}

/**
 * Query. The water surfaces a body can swim on in the cell (x, z) between yLo and yHi: the top of a water column at least two blocks deep (a shallower bed is waded: standLevels) with room for the body
 * floating there (its chest at the surface). Ascending.
 * @param {object} world @param {number} x @param {number} z - cell @param {number} yLo @param {number} yHi - surfaces wanted @param {{w: number, h: number}} [body] @returns {number[]}
 * @example waterSurfaces({getBlock: (x, y, z) => (y < 38 ? 1 : y < 40 ? ID.water_8 : 0)}, 3, 3, 36, 45) // [40]
 * @example waterSurfaces({getBlock: (x, y, z) => (y < 39 ? 1 : y < 40 ? ID.water_8 : 0)}, 3, 3, 36, 45) // [] (one block deep)
 */
export function waterSurfaces(world, x, z, yLo, yHi, body = BODY) {
  const found = [];
  for (let cy = Math.floor(yLo + EPS) - 1; cy <= Math.floor(yHi + EPS); cy++) {
    const top = cy + 1;
    if (top < yLo - EPS || top > yHi + EPS || !isWater(world, x, cy, z) || isWater(world, x, cy + 1, z) || !isWater(world, x, cy - 1, z)) continue;
    if (fitsAtPoint(world, x + 0.5, top - body.h * CHEST_HEIGHT, z + 0.5, null, body)) found.push(top);
  }
  return found;
}

/**
 * Query. Whether a body can swim the straight line between two points on one water surface: every sample is water at least two blocks deep with that surface, and the floating body fits there.
 * @param {object} world @param {number[]} a - [x, z] @param {number[]} b - [x, z] @param {number} surface - y of the water surface along the whole line @returns {boolean}
 * @example lineSwimmable({getBlock: (x, y, z) => (y < 38 ? 1 : y < 40 ? ID.water_8 : 0)}, [0.5, 0.5], [6.5, 3.5], 40) // true
 */
export function lineSwimmable(world, a, b, surface) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / SAMPLE));
  for (let i = 0; i <= n; i++) {
    const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n;
    if (!waterSurfaces(world, Math.floor(x), Math.floor(z), surface, surface).length || !fitsAtPoint(world, x, surface - BODY.h * CHEST_HEIGHT, z)) return false;
  }
  return true;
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

/** What stands on the border between two neighbouring cells for a body crossing at a level: nothing (open), a wall low enough to hop (hop), or one too high (closed). */
export const OPEN_BORDER = "open", HOP_BORDER = "hop", CLOSED_BORDER = "closed";

/**
 * Query. What stands on the border point (x, z) between two neighbouring cells at the level `y` (feet): OPEN_BORDER when the body box fits there, HOP_BORDER when it fits a hop (HOP_RISE) higher (the rim of a
 * cauldron between two cauldrons, 0.69 over the pot floor), else CLOSED_BORDER. A cell's standing levels say nothing about the wall between it and the next cell.
 * @param {object} world @param {number} x @param {number} y @param {number} z @param {(x: number, y: number, z: number) => boolean} [skip] - door leaves @returns {string}
 * @example borderAt({getBlock: (x, y) => (y < 40 ? 1 : 0)}, 3, 40, 3.5) // "open"
 * @example borderAt({getBlock: (x, y) => (y < 40 || (x === 3 && y < 42) ? 1 : 0)}, 3, 40, 3.5) // "closed" (a wall two high)
 */
export function borderAt(world, x, y, z, skip = null) {
  if (fitsAtPoint(world, x, y, z, skip)) return OPEN_BORDER;
  return fitsAtPoint(world, x, y + HOP_RISE, z, skip) ? HOP_BORDER : CLOSED_BORDER;
}

/**
 * Query. The level a body at the cell (x, z) stands at when it comes from level `from`: the highest reachable one (up to a hop, down to DROP_MAX), or null.
 * @param {object} world @param {number} x @param {number} z - cell @param {number} from - level of the feet now
 * @param {(x: number, y: number, z: number) => boolean} [skip] @returns {number|null}
 * @example levelNear({getBlock: (x, y, z) => (y < 40 ? 1 : 0)}, 3, 3, 40) // 40
 * @example levelNear({getBlock: (x, y, z) => (y < 40 || (x === 3 && y < 42) ? 1 : 0)}, 3, 3, 40) // null (a two-block wall is no hop)
 */
export function levelNear(world, x, z, from, skip = null, rise = HOP_RISE) {
  const levels = standLevels(world, x, z, from - DROP_MAX, from + rise + HOP_MARGIN, skip);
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

/**
 * Query. Whether a body can slide along the straight line between two points at one height without its box overlapping a collision box (no ground test, unlike lineWalkable): the
 * first step of a route from a body that stands off a cell's centre (beside a fence post), which must not cross the post to reach the next cell.
 * @param {object} world @param {number[]} a - [x, z] @param {number[]} b - [x, z] @param {number} y - feet
 * @param {(x: number, y: number, z: number) => boolean} [skip] @returns {boolean}
 * @example lineFits({getBlock: (x, y, z) => (y < 40 ? 1 : 0)}, [0.5, 0.5], [3.5, 0.5], 40) // true
 * @example lineFits({getBlock: (x, y, z) => (y < 40 || (x === 2 && y < 42) ? 1 : 0)}, [0.5, 0.5], [3.5, 0.5], 40) // false (a wall across the line)
 */
export function lineFits(world, a, b, y, skip = null, body = BODY) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / SAMPLE)), half = body.w / 2, boxesAt = (x, z) => boxesIn(world, [x - half, y, z - half], [x + half, y + body.h, z + half], [], null).filter(q => !(skip && skip(Math.floor((q[0] + q[3]) / 2), Math.floor((q[1] + q[4]) / 2), Math.floor((q[2] + q[5]) / 2))));
  const inside = new Set(boxesAt(a[0], a[1]).filter(q => deepOverlap({x: a[0], y, z: a[1], w: body.w, h: body.h}, q)).map(String)); // what the body already overlaps is passed (the physics' own rule: a body resting a hair into its seat can slide off it)
  for (let i = 1; i <= n; i++) {
    const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n;
    if (boxesAt(x, z).some(q => !inside.has(String(q)) && deepOverlap({x, y, z, w: body.w, h: body.h}, q))) return false;
  }
  return true;
}

/**
 * Query. Whether a body can slide from one point to another at one height: the straight line fits, or one of the two L-shaped ways (along x then z, along z then x) does. The game's own
 * physics moves a body one axis at a time and slides along what it meets, so a body past the corner of a post gets round it by going the other way first.
 * @param {object} world @param {number[]} a - [x, z] @param {number[]} b - [x, z] @param {number} y - feet @param {(x: number, y: number, z: number) => boolean} [skip] @returns {boolean}
 * @example slideFits({getBlock: (x, y, z) => (y < 40 || (x === 2 && y < 42 && z === 0) ? 1 : 0)}, [1.5, 0.5], [3.5, 1.5], 40) // true (the straight line is closed by the block; down to z = 1.5 first, then east, is not)
 */
export function slideFits(world, a, b, y, skip = null) {
  const viaZ = [a[0], b[1]], viaX = [b[0], a[1]];
  return lineFits(world, a, b, y, skip) || (lineFits(world, a, viaZ, y, skip) && lineFits(world, viaZ, b, y, skip)) || (lineFits(world, a, viaX, y, skip) && lineFits(world, viaX, b, y, skip));
}

/** Numeric node keys: the height of a level in half blocks, offset so a negative height keys too, in this many slots. */
const LEVEL_KEYS = 4096, LEVEL_OFFSET = 1024;
/** Blocks a node's level may differ from `goalY` and still be the goal (a stand level is the top of a block box: 0.5 steps; stairs and slabs differ by at least 0.5). */
const GOAL_LEVEL_SLACK = 0.3;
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
/** The first steps of a body whose own cell has no standing place (it is wedged between fence posts): the diagonal cells too, since the way out of a notch can be a corner. */
const START_STEPS = [...NEIGHBOURS, [1, 1], [1, -1], [-1, 1], [-1, -1]];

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
 * @param {number} [o.nearGoal] - blocks: when the goal cell has no standing place, the route ends at the first reachable place within this distance of the goal point and says `near: true` (no search of the whole window)
 * @param {number} [o.goalY] - the level (feet) the goal must be reached at: a roof stand over a room is not the floor of the room under it (default: any level of the goal cell)
 * @param {number} [o.swimSlowness] - walking time of a block of water relative to open ground (default SWIM_SLOWNESS); a body in water swims (swim.js), over water at least two blocks deep on its surface, and pulls out onto a bank at most EXIT_ABOVE_SURFACE above it
 * @returns {{points: number[][], complete: boolean, doors: number[][], expanded: number, clipped: boolean, noRoom: {x: number, y: number, z: number}|null, unloaded: {x: number, z: number}|null}} unloaded = the first column the search met whose land is not loaded (getBlock -1), null when it met none; noRoom = (a route that does not reach) the cell where the step toward the goal from the nearest place reached was refused because the body box does not fit overhead (a canopy, a ceiling); null when the route is complete or the way ended for another reason; expanded =cells the search took off its open list (its work, whatever the machine: bodies.js budgets searches in these); clipped = the search met the edge of its window (a wider window may find a way: a wall longer than the margin); points [x, y, z] after `from` (the last is the goal point at its level, or the nearest reachable cell's centre); doors = [x, y, z] cells of doors the route passes
 * @example findRoute({getBlock: (x, y, z) => (y < 40 || (x === 2 && y < 44 && z >= -3 && z <= 3) ? 1 : 0)}, {x: 0.5, y: 40, z: 0.5}, [4.5, 0.5]).complete // true (round the wall)
 * @example findRoute({getBlock: (x, y, z) => (y < 40 || (x === 2 && y < 44) ? 1 : 0)}, {x: 0.5, y: 40, z: 0.5}, [4.5, 0.5], {margin: 2}).complete // false (walled off within the search)
 */
export function findRoute(world, from, to, o = {}) {
  const search = routeSearch(world, from, to, o);
  search.advance(Infinity);
  return search.route();
}

/**
 * Pure function. Whether every cell of the way a search found to `node` (back to the start) lies inside the box.
 * @param {{x: number, z: number, from: object|null}} node @param {{x0: number, z0: number, x1: number, z1: number}} box
 * @returns {boolean}
 * @example pathInside({x: 5, z: 5, from: {x: 20, z: 5, from: null}}, {x0: 0, z0: 0, x1: 10, z1: 10}) // false: the way came round by x = 20
 */
export function pathInside(node, box) {
  for (let n = node; n; n = n.from) if (n.x < box.x0 || n.x > box.x1 || n.z < box.z0 || n.z > box.z1) return false;
  return true;
}

/**
 * Pure function. The box of whole cells that holds every point `[x, z]` (blocks), grown by `margin` cells on each side.
 * @param {number[][]} points @param {number} margin @returns {{x0: number, z0: number, x1: number, z1: number}}
 * @example boxAround([[0.5, 0.5], [4.5, 2.5]], 12) // {x0: -12, z0: -12, x1: 16, z1: 14}
 */
export function boxAround(points, margin) {
  const xs = points.map(p => Math.floor(p[0])), zs = points.map(p => Math.floor(p[1]));
  return {x0: Math.min(...xs) - margin, z0: Math.min(...zs) - margin, x1: Math.max(...xs) + margin, z1: Math.max(...zs) + margin};
}

/**
 * Pure function. Whether the box `outer` holds the box `inner`.
 * @example boxHolds({x0: 0, z0: 0, x1: 10, z1: 10}, {x0: 2, z0: 2, x1: 5, z1: 10}) // true
 */
export function boxHolds(outer, inner) {
  return outer.x0 <= inner.x0 && outer.z0 <= inner.z0 && outer.x1 >= inner.x1 && outer.z1 >= inner.z1;
}

/**
 * Query (allocates; `advance` mutates the search it belongs to, `route` reads it). The search findRoute runs, in pieces: `advance(max)` takes at most `max` cells off the open list and may be called again until `done`; the cells are taken in the same order whatever the pieces,
 * so the route, `complete`, `clipped` and `expanded` equal those of one uninterrupted run (findRoute is exactly `advance(Infinity)` then `route()`: one step rule for both). The blocks must not change between two `advance` calls (a caller drops the search then).
 * The arguments and the route are findRoute's. `reads(x, y, z)` = whether a change of the block (x, y, z) can change what the search found (it looked at that column or one beside it, at about that height: a miner's pit far below does not); `expanded`, `clipped`, `complete` are read as properties. `route()` builds the route found so far (the nearest cell reached when the goal is not).
 * @example const s = routeSearch(world, {x: 0.5, y: 40, z: 0.5}, [4.5, 0.5]); while (!s.done) s.advance(50); s.route().complete // the same as findRoute(world, {x: 0.5, y: 40, z: 0.5}, [4.5, 0.5]).complete
 * @returns {{advance: (max: number) => void, route: () => object, reads: (x: number, y: number, z: number) => boolean, done: boolean, expanded: number, clipped: boolean, complete: boolean}}
 */
export function routeSearch(world, from, to, o = {}) {
  const margin = o.margin ?? MARGIN, doorAt = o.doorAt ?? null, speedAt = o.speedAt ?? (() => 1);
  const skip = doorAt ? (x, y, z) => !!doorAt(x, y, z) : null;
  const sx = Math.floor(from.x), sz = Math.floor(from.z), gx = Math.floor(to[0]), gz = Math.floor(to[1]);
  const flood = !!o.window, box = o.window ?? {x0: Math.min(sx, gx) - margin, z0: Math.min(sz, gz) - margin, x1: Math.max(sx, gx) + margin, z1: Math.max(sz, gz) + margin}; // a flood (o.window) has no goal: it takes every cell its window holds, cheapest first, and `reached` says which it got to
  const {x0, z0, x1, z1} = box;
  const zSpan = z1 - z0 + 1, key = (x, z, y) => ((x - x0) * zSpan + (z - z0)) * LEVEL_KEYS + Math.round(y * 2) + LEVEL_OFFSET, nodes = new Map(), open = new Heap();
  const stepMin = 1 / Math.max(o.maxSpeed ?? (o.speedAt ? PATH_SPEED_GUESS : 1), 1e-3), dist = (x, z) => flood ? 0 : (Math.abs(x - gx) + Math.abs(z - gz)) * stepMin; // Manhattan: exact for 4-way steps, so an open stretch is searched as a corridor, not a disc
  const levelCache = new Map(), columns = new Map(), noteRead = (x, z, lo, hi) => { // the column (x, z) was read between lo and hi: `reads` counts a change there
    const col = (x - x0) * zSpan + (z - z0), band = columns.get(col);
    if (!band) columns.set(col, [lo, hi]); else { band[0] = Math.min(band[0], lo); band[1] = Math.max(band[1], hi); }
  }, levelsAt = (x, z, y) => { // the standing levels of a cell for a body at level y: computed once for the search (the blocks do not change inside one search)
    const ck = key(x, z, y); let l = levelCache.get(ck);
    if (!l) {
      levelCache.set(ck, l = standLevels(world, x, z, y - DROP_MAX, y + HOP_RISE + HOP_MARGIN, skip));
      noteRead(x, z, y - DROP_MAX - READ_SLACK, y + HOP_RISE + HOP_MARGIN + BODY.h + READ_SLACK);
    }
    return l;
  }, wadeLevelsAt = (x, z, y) => { // the banks a body wading on the bed at level y jumps out onto (WADE_JUMP_REACH), above the hop's range: the standing levels of the cell in that band
    noteRead(x, z, y, y + WADE_JUMP_REACH + BODY.h + READ_SLACK);
    return standLevels(world, x, z, y + HOP_RISE + HOP_MARGIN + EPS, y + WADE_JUMP_REACH + EPS, skip);
  };
  const reads = (x, y, z) => { // whether a change of the block (x, y, z) can change this search: it looked at that column, or one beside it (a hop, a drop or a border reads the next column), at about that height
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const cx = x + dx, cz = z + dz, band = cx >= x0 && cx <= x1 && cz >= z0 && cz <= z1 ? columns.get((cx - x0) * zSpan + (cz - z0)) : undefined;
      if (band && y >= band[0] && y <= band[1]) return true;
    }
    return false;
  };
  const swimCost = o.swimSlowness ?? SWIM_SLOWNESS, chestDrop = BODY.h * CHEST_HEIGHT; // a node with `surf` (the water surface over it) is one the body swims at: a deep-water surface node (`water`), or a bed in water to the chest
  const standsAtFrom = levelsAt(sx, sz, from.y).some(l => Math.abs(l - from.y) < HOP_RISE / 2), fromSurf = surfaceOver(world, sx, sz, from.y), startAfloat = fromSurf !== null && !standsAtFrom; // a body floating in deep water starts on the surface node
  const startStands = standsAtFrom || startAfloat; // the body's cell has a standing place at its level: the cell's centre is a place the body can be at (else it stands beside a post and its first step is checked)
  const start = {x: sx, z: sz, y: startAfloat ? fromSurf : from.y, g: 0, f: dist(sx, sz), from: null, door: null, water: startAfloat, surf: fromSurf};
  nodes.set(key(sx, sz, start.y), start); open.push(start);
  let best = start, goal = null, bestD = dist(sx, sz), expanded = 0, clipped = false, nearEnd = false;
  let unloaded = null; // the first column the search met that the world has not loaded (getBlock -1): no ground to stand on or route through there, so a route that fails past it fails because of it (bodies.js unloadedWords)
  const noRoomAt = new Map(); // node -> the cell where a step toward the goal was refused for lack of room for the body box (leaves or blocks overhead)
  const expand = cur => { // the step rule: `cur`, just taken off the open list, is looked at and its neighbours opened; true when it ends the search (the goal, or the place near a goal with no standing place)
    const dc = dist(cur.x, cur.z);
    if (dc < bestD || (dc === bestD && cur.g < best.g)) { best = cur; bestD = dc; }
    if (!flood && cur.x === gx && cur.z === gz && (o.goalY === undefined || Math.abs(cur.y - o.goalY) < GOAL_LEVEL_SLACK)) { goal = cur; return true; }
    if (o.nearGoal && Math.hypot(cur.x + 0.5 - to[0], cur.z + 0.5 - to[1]) <= o.nearGoal && !levelsAt(gx, gz, cur.y).length) { goal = cur; nearEnd = true; return true; } // the goal cell has nowhere to stand (a bed, a seat, a post, a wall): the first place within nearGoal of it that the search reaches is the end, instead of a search of the whole window for a cell that cannot be reached
    for (const [dx, dz] of cur === start && !startStands ? START_STEPS : NEIGHBOURS) {
      const nx = cur.x + dx, nz = cur.z + dz;
      if (nx < x0 || nz < z0 || nx > x1 || nz > z1) { clipped = true; continue; }
      if (!unloaded && world.getBlock(nx, Math.floor(cur.y), nz) < 0) unloaded = {x: nx, z: nz};
      const afloat = cur.surf !== null, feet = afloat ? Math.min(cur.y, cur.surf - chestDrop) : cur.y; // a swimmer's feet hang under the surface, and the pull-out onto a bank is measured from them
      const steps = [...levelsAt(nx, nz, cur.y).filter(ny => !afloat || ny - feet <= POOL_EXIT.rise + HOP_MARGIN).map(ny => ({ny, water: false})), ...(afloat && !cur.water && cur.surf - cur.y <= 1 + EPS ? wadeLevelsAt(nx, nz, cur.y).map(ny => ({ny, water: false})) : []), ...waterSurfaces(world, nx, nz, cur.y - DROP_MAX, (cur.surf ?? cur.y) + EXIT_ABOVE_SURFACE).map(ny => ({ny, water: true}))];
      for (const {ny, water} of steps) {
        const up = ny - cur.y, surf = water ? ny : surfaceOver(world, nx, nz, ny);
        const roomless = up > 0.6 && !fitsAtPoint(world, cur.x + 0.5, ny, cur.z + 0.5, skip) ? {x: cur.x, y: Math.floor(ny), z: cur.z} : up < -0.6 && !fitsAtPoint(world, nx + 0.5, cur.y, nz + 0.5, skip) ? {x: nx, y: Math.floor(cur.y), z: nz} : null; // a hop needs room over the cell it starts from; a drop is walked off the edge at the old level (room over the cell it drops into)
        if (roomless) { if (dist(nx, nz) < dist(cur.x, cur.z)) noRoomAt.set(cur, roomless); continue; } // remembered only for a step toward the goal: that is the refusal that can end a route short

        const border = water || afloat ? OPEN_BORDER : borderAt(world, cur.x + 0.5 + dx / 2, Math.max(cur.y, ny), cur.z + 0.5 + dz / 2, skip); // the floor of a cauldron is a standing level and its walls are the border: a body in one pot was routed through the next
        if (border === CLOSED_BORDER) continue;
        if (cur === start && !startStands && !slideFits(world, [from.x, from.z], [nx + 0.5, nz + 0.5], Math.max(cur.y, ny), skip)) continue; // a body beside a post (its cell has no standing place) must have its first step open (a body beside a fence post is not taken through it)
        const door = doorAt && (doorAt(nx, Math.floor(ny), nz) || doorAt(nx, Math.floor(ny) + 1, nz)) ? [nx, Math.floor(ny), nz] : null;
        const g = cur.g + (surf !== null ? swimCost : 1) / Math.max(speedAt(nx, nz), 1e-3) + (up > 0.6 || border === HOP_BORDER ? COST_HOP : 0) + (up < -0.6 ? COST_DROP : 0) + (door ? COST_DOOR : 0);
        const k = key(nx, nz, ny), seen = nodes.get(k);
        if (seen && seen.g <= g) continue;
        const node = {x: nx, z: nz, y: ny, g, f: g + dist(nx, nz), from: cur, door, water, surf};
        nodes.set(k, node); open.push(node);
      }
    }
    return false;
  };
  let done = false;
  const advance = max => { // at most `max` cells off the open list (stale entries of a cell already closed are skipped and not counted)
    for (let taken = 0; !done && taken < max;) {
      if (!open.size) { done = true; return; }
      const cur = open.pop();
      if (cur.closed) continue;
      cur.closed = true; expanded++; taken++;
      if (expand(cur)) done = true;
    }
  };
  const route = () => {
    const end = goal ?? best, chain = [];
    for (let n = end; n.from; n = n.from) chain.push(n);
    chain.reverse();
    const cells = chain.map(n => ({p: [n.x + 0.5, n.y, n.z + 0.5], door: n.door, water: n.water}));
    if (goal && !cells.length) return {points: nearEnd ? [] : [[to[0], from.y, to[1]]], complete: true, doors: [], expanded, clipped, near: nearEnd}; // already in the goal cell
    if (goal && !nearEnd && fitsAtPoint(world, to[0], goal.y, to[1], skip)) cells[cells.length - 1].p = [to[0], goal.y, to[1]]; // the route ends on the exact goal point when a body fits there; a point that is 0.2 into a pillar's side keeps the cell's centre (the body arrives within the arrived gap): the last step to it was never walkable, and the body pressed on the pillar for ever (Ashglade)
    const points = [], doors = [];
    let cur = [from.x, start.y, from.z], curWater = startAfloat;
    for (let i = 0; i < cells.length; i++) { // straighten: skip to the farthest cell on the same level that is still a straight open walk (a straight open swim over one water surface), never over a door
      let far = i;
      for (let j = cells.length - 1; j > i; j--) {
        const run = cells.slice(i, j + 1);
        const line = [[cur[0], cur[2]], [cells[j].p[0], cells[j].p[2]]], round = [line[0], ...run.map(c => [c.p[0], c.p[2]])];
        if (run.every(c => c.p[1] === cur[1] && !c.door && c.water === curWater) && polylineCost(line, speedAt) <= polylineCost(round, speedAt) * SHORTCUT_SLACK && (curWater ? lineSwimmable(world, line[0], line[1], cur[1]) : lineWalkable(world, line[0], line[1], cur[1], skip))) { far = j; break; } // a shortcut over slower ground than the way round is not taken
      }
      for (let k = i; k <= far; k++) if (cells[k].door) doors.push([cells[k].door[0], cells[k].door[1], cells[k].door[2]]);
      points.push(cells[far].p); cur = cells[far].p; curWater = cells[far].water; i = far;
    }
    return {points, complete: !!goal, doors, expanded, clipped, near: nearEnd, noRoom: goal ? null : noRoomAt.get(best) ?? null, unloaded};
  };
  const reached = (x, z, y) => { // the node the search opened at the cell (x, z) at about level y (the goal rule: within GOAL_LEVEL_SLACK), or null
    if (x < x0 || z < z0 || x > x1 || z > z1) return null;
    for (let k = Math.floor(y * 2 - GOAL_LEVEL_SLACK * 2); k <= Math.ceil(y * 2 + GOAL_LEVEL_SLACK * 2); k++) {
      const node = nodes.get(((x - x0) * zSpan + (z - z0)) * LEVEL_KEYS + k + LEVEL_OFFSET);
      if (node && Math.abs(node.y - y) < GOAL_LEVEL_SLACK) return node;
    }
    return null;
  };
  return {advance, route, reads, reached, box, start, get done() { return done; }, get expanded() { return expanded; }, get clipped() { return clipped; }, get complete() { return !!goal; }, get unloaded() { return unloaded; }};
}
