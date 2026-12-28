/**
 * Housing: finds the rooms that NPCs can live in. A house is a closed room (flood fill from a chair, table or bed) with an interior that holds a 6 x 4 open space,
 * a wall behind every interior tile, a door in its boundary, a light, a table and a chair. `HouseTracker` keeps the list fresh: it watches the world for changes
 * (any placed or broken tile) and re-scans the furniture it knows when something changed.
 *
 * A house record: {id, x, y (a tile of the room: its first interior cell), cells, bbox {x0, y0, x1, y1}, valid, reason (first problem or null), problems (all),
 * door {x, y, insideDir} | null (x, y = top-left tile of the door; insideDir = -1 when the room is to the left of it, 1 when to the right),
 * stand {x, y} | null (a floor tile inside to wait at), npc (NPC key living there or null)}. `has(tx, ty)` tells whether a tile is in the room.
 */
import {TILES, T} from "../data/tiles.js";

export const HOUSE_MIN_W = 6, HOUSE_MIN_H = 4;  // interior size from DESIGN.md
// The flood fill stops after this many cells. A technical bound on scan cost (a leaking room would otherwise flood a whole cave system), and a room larger than this is not a house.
export const HOUSE_MAX_CELLS = 750;
const REFRESH_INTERVAL = 1;  // seconds: housing is re-scanned at most this often after a change
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DOOR_SIDES = [1, -1];  // only a door in a side wall counts: NPCs walk, they cannot climb through a hatch

/** Tile ids that start a room scan. */
const SEED_IDS = new Set([T.chair, T.table, T.bed]);

/** Query. What a cell is for room-closing purposes: "door" (a door, open or shut), "wall" (a block or platform, or the world's side and bottom edge), or "open" (air, furniture, the sky above the world). */
export function cellKind(world, x, y) {
  if (x < 0 || x >= world.width || y >= world.height) return "wall";
  if (y < 0) return "open";
  const id = world.tile[y * world.width + x];
  if (id === 0) return "open";
  const def = TILES[id];
  if (def.doorLike) return "door";
  if (def.kind === "platform") return "wall";
  return world.isSolid(x, y) ? "wall" : "open";
}

/**
 * Query. Flood fill the open cells connected to (sx, sy). Stops with `escaped` set when the fill passes HOUSE_MAX_CELLS cells or reaches the sky.
 *
 * @returns {{cells: Set<number>, escaped: boolean}} cell indices (y * width + x)
 */
export function floodRoom(world, sx, sy) {
  const cells = new Set(), stack = [[sx, sy]];
  let escaped = false;
  cells.add(sy * world.width + sx);
  while (stack.length) {
    const [x, y] = stack.pop();
    if (y <= 0) { escaped = true; break; }
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx, ny = y + dy;
      if (cellKind(world, nx, ny) !== "open") continue;
      const i = ny * world.width + nx;
      if (cells.has(i)) continue;
      cells.add(i);
      if (cells.size > HOUSE_MAX_CELLS) return {cells, escaped: true};
      stack.push([nx, ny]);
    }
  }
  return {cells, escaped};
}

/**
 * Pure function. Does a set of cells contain a rectangle `w` x `h`?
 *
 * @param {Set<number>} cells indices y * width + x
 * @param {number} width world width
 * @param {{x0: number, y0: number, x1: number, y1: number}} bbox bounds of the cells (inclusive)
 *
 * @example hasRect(new Set([0, 1, 100, 101]), 100, {x0: 0, y0: 0, x1: 1, y1: 1}, 2, 2) // true
 */
export function hasRect(cells, width, bbox, w, h) {
  for (let y = bbox.y0; y <= bbox.y1 - h + 1; y++) {
    for (let x = bbox.x0; x <= bbox.x1 - w + 1; x++) {
      let ok = true;
      for (let dy = 0; dy < h && ok; dy++) for (let dx = 0; dx < w; dx++) if (!cells.has((y + dy) * width + x + dx)) { ok = false; break; }
      if (ok) return true;
    }
  }
  return false;
}

/** Query. The bounding box of a set of cell indices. */
function boundsOf(cells, width) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const i of cells) { const x = i % width, y = (i / width) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return {x0, y0, x1, y1};
}

/** Query. Count of interior cells carrying a tile with `tag`, plus the first door touching the room and a chair column. */
function inventory(world, cells) {
  const out = {light: 0, table: 0, chair: 0, chairX: null, door: null, noWall: 0};
  const w = world.width;
  for (const i of cells) {
    const x = i % w, y = (i / w) | 0, id = world.tile[i], tags = id ? TILES[id].tags : null;
    if (tags) {
      if (tags.includes("light")) out.light++;
      if (tags.includes("table")) out.table++;
      if (tags.includes("chair")) { out.chair++; out.chairX ??= x; }
    }
    if (world.wall[i] === 0) out.noWall++;
    if (!out.door) for (const dx of DOOR_SIDES) if (cellKind(world, x + dx, y) === "door") { out.door = doorAt(world, x + dx, y, -dx); break; }
  }
  return out;
}

/** Query. The door record for the door tile at (x, y) that the room lies on the `insideDir` side of (-1 left, 1 right). */
function doorAt(world, x, y, insideDir) {
  const o = world.objectOrigin(x, y);
  return {x: o.x, y: o.y, insideDir};
}

/** Query. A floor tile inside the room to stand on, near `preferX`: open above, solid or platform below. Null if the room has none. */
function standTile(world, cells, preferX) {
  const w = world.width;
  let best = null;
  for (const i of cells) {
    const x = i % w, y = (i / w) | 0;
    if (!cells.has(i - w) || cellKind(world, x, y + 1) !== "wall") continue;
    const score = Math.abs(x - preferX) * 100 - y;
    if (!best || score < best.score) best = {x, y, score};
  }
  return best && {x: best.x, y: best.y};
}

/** Query. The problems that keep a room from being a house, in the order they are reported; empty when it is valid. */
function problemsOf(world, cells, escaped, bbox, inv) {
  if (escaped) return [`Not closed in: it leaks to the outside or is bigger than ${HOUSE_MAX_CELLS} tiles`];
  const out = [];
  if (!hasRect(cells, world.width, bbox, HOUSE_MIN_W, HOUSE_MIN_H)) out.push(`Too small: it needs a ${HOUSE_MIN_W} x ${HOUSE_MIN_H} open space inside`);
  if (!inv.door) out.push("Needs a door");
  if (inv.noWall > 0) out.push(`${inv.noWall} tile${inv.noWall === 1 ? "" : "s"} inside have no wall behind them`);
  if (!inv.light) out.push("Needs a light (a torch, candle or lamp)");
  if (!inv.table) out.push("Needs a table");
  if (!inv.chair) out.push("Needs a chair");
  return out;
}

/**
 * Query. Build the house record for the room around a seed tile.
 *
 * @param {import("../world/world.js").World} world
 * @param {number} sx seed tile x (an open cell)
 * @param {number} sy seed tile y
 * @returns {object} house record (see the file header) with an extra `cellSet`
 */
export function analyzeRoom(world, sx, sy) {
  const {cells, escaped} = floodRoom(world, sx, sy);
  const bbox = boundsOf(cells, world.width), inv = escaped ? {light: 0, table: 0, chair: 0, chairX: null, door: null, noWall: 0} : inventory(world, cells);
  const problems = problemsOf(world, cells, escaped, bbox, inv);
  const first = Math.min(...cells), x = first % world.width, y = (first / world.width) | 0;
  const valid = problems.length === 0;
  return {
    id: `${x},${y}`, x, y, cells: cells.size, bbox, valid, reason: problems[0] ?? null, problems, door: inv.door,
    stand: valid ? standTile(world, cells, inv.chairX ?? (bbox.x0 + bbox.x1) / 2) : null, npc: null,
    cellSet: cells, has(tx, ty) { return this.cellSet.has(ty * world.width + tx); },
    toJSON() { const {cellSet, has, toJSON, ...rest } = this; return rest; },
  };
}

export class HouseTracker {
  /** @param {import("../world/world.js").World} world */
  constructor(world) {
    this.world = world;
    this.seeds = new Set();  // indices of every chair, table and bed cell
    this.dirty = true;
    this.age = REFRESH_INTERVAL;  // seconds since the last scan
    this.list = [];
    for (let i = 0; i < world.tile.length; i++) if (SEED_IDS.has(world.tile[i])) this.seeds.add(i);
    world.listeners.push((x, y) => this.onChange(x, y));
  }

  /** Command. A world cell changed: remember whether it is a seed now and ask for a re-scan. */
  onChange(x, y) {
    const i = y * this.world.width + x;
    if (SEED_IDS.has(this.world.tile[i])) this.seeds.add(i); else this.seeds.delete(i);
    this.dirty = true;
  }

  /** Command. Advance the scan timer; re-scan when something changed and the interval has passed. */
  tick(dt) {
    this.age += dt;
    if (this.dirty && this.age >= REFRESH_INTERVAL) this.refresh();
  }

  /** Command. Scan every known seed now. The NPC manager assigns residents again after each scan (the list is a new array every time). */
  refresh() {
    const w = this.world, claimed = new Set(), found = [];
    for (const i of [...this.seeds].sort((a, b) => a - b)) {
      if (claimed.has(i)) continue;
      const x = i % w.width, y = (i / w.width) | 0;
      const house = analyzeRoom(w, x, y);
      for (const c of house.cellSet) claimed.add(c);
      found.push(house);
    }
    this.list = found;
    this.dirty = false;
    this.age = 0;
  }

  /** Query. The current houses (re-scanned first if the world changed). */
  houses() {
    if (this.dirty) this.refresh();
    return this.list;
  }

  /** Query. The valid house that contains a tile, or null. */
  validHouseAt(tx, ty) {
    for (const h of this.list) if (h.valid && h.has(tx, ty)) return h;
    return null;
  }
}
