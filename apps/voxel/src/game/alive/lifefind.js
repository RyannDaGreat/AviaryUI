/**
 * Finding what a gnome's day needs near its home (gnomelife295): beds (the cot block and the multiblock beds), kitchens (stove, campfire) and a flat spot
 * for a bedroll or a camp fire. Like the workplace search (occupations/find.js) it reads the world and registers nothing, and it is spread over several
 * ticks (a few columns each). One scan serves every gnome whose home is in the same 4-block cell, so a village is read once, not once per gnome.
 */
import {blocks} from "../blocks.js";
import {SEARCH_RADIUS, SEARCH_DOWN, SEARCH_UP, COLUMNS_PER_STEP, standSpot, clearWalk} from "../occupations/find.js";

/** Kitchen blocks by base key (blocks[id].furn ?? key): a stove or a campfire is where food is cooked. */
const KITCHEN = /^(stove|stove_lit|campfire)$/;
/** Height (blocks) of a surface when the block has no boxes to read it from: a bed is about a half block high. */
const DEFAULT_TOP = 0.5;
/** Homes in the same cell of this many blocks share one scan; a scan is read again after SCAN_AGE seconds (the player may build a bed). */
export const SCAN_CELL = 4, SCAN_AGE = 90;
/** Nook search for a flat place to lay a bedroll or a fire: the rings of cells round a spot, at most this far (blocks). */
export const NOOK_REACH = 4;

/** The kind of each block id for the scan: "bed", "kitchen" or null; built once. */
let kindById = null;

/**
 * Query. What a block id is to a gnome's day: "bed" (a cot or a multiblock bed with the sleeping station flag; a bunk bed is left out, its top bunk is out of reach), "kitchen", or null.
 *
 * @param {number} id - block id
 * @returns {"bed"|"kitchen"|null}
 */
export function lifeKind(id) {
  kindById ??= blocks.map(b => !b ? null : b.station === "cot" && !String(b.key).startsWith("bed_bunk") ? "bed" : KITCHEN.test(b.furn ?? b.key) ? "kitchen" : null);
  return kindById[id] ?? null;
}

/**
 * Query. The top of a bed or kitchen block (blocks above its floor): the highest box.
 *
 * @param {number} id
 * @returns {number}
 */
export function topOf(id) {
  const boxes = blocks[id]?.boxes;
  return boxes?.length ? Math.max(...boxes.map(b => b[4])) / 16 : DEFAULT_TOP;
}

/**
 * Pure function. A new scan around (x, y, z): the box to read and where it stands.
 *
 * @param {number} x @param {number} y @param {number} z - feet of the gnome's home
 * @returns {{x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, x: number, z: number, cells: object[], at: number}}
 *
 * @example const s = newScan(10.5, 64, 20.5); [s.x0, s.x1, s.y0, s.y1, s.cells.length] // [-4, 24, 63, 67, 0]
 */
export function newScan(x, y, z) {
  const cx = Math.floor(x), cz = Math.floor(z), cy = Math.floor(y);
  return {x0: cx - SEARCH_RADIUS, z0: cz - SEARCH_RADIUS, x1: cx + SEARCH_RADIUS, z1: cz + SEARCH_RADIUS, y0: cy - SEARCH_DOWN, y1: cy + SEARCH_UP, x: cx - SEARCH_RADIUS, z: cz - SEARCH_RADIUS, cells: [], at: 0};
}

/**
 * Command. Reads the next columns of a scan and adds the beds and kitchens it meets to `scan.cells` ({x, y, z, id, kind, top}). Returns whether the scan is done.
 *
 * @param {object} scan - from newScan
 * @param {(x: number, y: number, z: number) => number} getBlock - the world's block lookup (-1 for an unloaded cell)
 * @param {number} [columns] - columns to read this step
 * @returns {boolean}
 *
 * @example const s = newScan(0, 64, 0); const get = (x, y, z) => (x === 2 && y === 64 && z === 1 ? ID.cot : 0); while (!stepScan(s, get)) {}; s.cells.map(c => [c.x, c.z, c.kind]) // [[2, 1, "bed"]]
 */
export function stepScan(scan, getBlock, columns = COLUMNS_PER_STEP) {
  for (let n = 0; n < columns; n++) {
    if (scan.z > scan.z1) return true;
    for (let y = scan.y0; y <= scan.y1; y++) {
      const id = getBlock(scan.x, y, scan.z), kind = id > 0 ? lifeKind(id) : null;
      if (kind) scan.cells.push({x: scan.x, y, z: scan.z, id, kind, top: topOf(id)});
    }
    if (++scan.x > scan.x1) { scan.x = scan.x0; scan.z++; }
  }
  return scan.z > scan.z1;
}

/**
 * Pure function. Joins bed cells that touch (same height, side by side) into beds: a one-block cot is a bed, a two-block bed is one bed, a double bed is one bed.
 * Each bed lies along its longer side (x or z, a square one along z); `x`, `z` is the middle of it, `y` the floor, `top` the height of the mattress above the floor.
 *
 * @param {Array<{x: number, y: number, z: number, top: number}>} cells - bed cells
 * @returns {Array<{key: string, x: number, z: number, y: number, top: number, axis: "x"|"z", length: number, cells: object[]}>}
 *
 * @example clusterBeds([{x: 0, y: 5, z: 0, top: 0.5}, {x: 0, y: 5, z: 1, top: 0.5}]).map(b => [b.x, b.z, b.axis, b.length]) // [[0.5, 1, "z", 2]]
 * @example clusterBeds([{x: 3, y: 5, z: 3, top: 0.5}, {x: 9, y: 5, z: 3, top: 0.5}]).length // 2 (far apart: two cots)
 */
export function clusterBeds(cells) {
  const seen = new Set(), at = new Map(cells.map(c => [`${c.x},${c.y},${c.z}`, c])), out = [];
  for (const c of cells) {
    const k = `${c.x},${c.y},${c.z}`;
    if (seen.has(k)) continue;
    const group = [], todo = [c];
    seen.add(k);
    while (todo.length) {
      const q = todo.pop();
      group.push(q);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = at.get(`${q.x + dx},${q.y},${q.z + dz}`), nk = `${q.x + dx},${q.y},${q.z + dz}`;
        if (n && !seen.has(nk)) { seen.add(nk); todo.push(n); }
      }
    }
    const xs = group.map(g => g.x), zs = group.map(g => g.z), w = Math.max(...xs) - Math.min(...xs) + 1, d = Math.max(...zs) - Math.min(...zs) + 1;
    out.push({key: `${Math.min(...xs)},${c.y},${Math.min(...zs)}`, x: (Math.min(...xs) + Math.max(...xs) + 1) / 2, z: (Math.min(...zs) + Math.max(...zs) + 1) / 2, y: c.y, top: Math.min(...group.map(g => g.top)), axis: w > d ? "x" : "z", length: Math.max(w, d), cells: group});
  }
  return out;
}

/**
 * Query. Where a gnome stands to get into a bed: a free cell beside any cell of the bed (occupations/find.js standSpot).
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {{cells: Array<{x: number, y: number, z: number}>}} bed
 * @returns {{x: number, z: number, y: number}|null}
 */
export function bedStand(getBlock, bed) {
  for (const c of bed.cells) { const s = standSpot(getBlock, c); if (s) return s; }
  return null;
}

/**
 * Query. Free flat cells near a spot, nearest first: air at the feet and the head, a solid block under, and nothing a gnome should not lie on. For a bedroll or a camp fire.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {number} x @param {number} y @param {number} z - the spot (feet, blocks)
 * @param {number} [reach] - rings out to this many blocks
 * @param {(x: number, z: number) => boolean} [taken] - cells that are not free (another gnome's kit)
 * @returns {Array<{x: number, z: number, y: number}>} cell centres, y the floor of the cell
 *
 * @example const flat = (x, y, z) => (y === 63 ? 1 : 0); freeCells(flat, 10.5, 64, 10.5, 1)[0] // {x: 10.5, z: 10.5, y: 64}
 */
export function freeCells(getBlock, x, y, z, reach = NOOK_REACH, taken = () => false) {
  const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z), out = [];
  for (let dx = -reach; dx <= reach; dx++) for (let dz = -reach; dz <= reach; dz++) {
    const px = cx + dx, pz = cz + dz;
    if (getBlock(px, cy, pz) !== 0 || getBlock(px, cy + 1, pz) !== 0 || getBlock(px, cy - 1, pz) <= 0 || blocks[getBlock(px, cy - 1, pz)]?.liquid || taken(px + 0.5, pz + 0.5)) continue;
    out.push({x: px + 0.5, z: pz + 0.5, y: cy, d: Math.hypot(px + 0.5 - x, pz + 0.5 - z)});
  }
  return out.sort((a, b) => a.d - b.d).map(({x: fx, z: fz, y: fy}) => ({x: fx, z: fz, y: fy}));
}

/** How far ahead (blocks) a gnome looks for a way round a block in its path, and the turns it tries (radians, smallest first). */
const DETOUR_AHEAD = 2.5;
const DETOUR_TURNS = [0, 1, -1, 2, -2, 3, -3].map(k => k * Math.PI / 6);

/**
 * Pure function (given its getBlock). The heading a gnome walks to get to (tx, tz): straight there when the line is clear, else the smallest turn
 * left or right that gives a clear stretch ahead (gnomes have no pathfinding, this only gets one round a stove or a pot). Straight on when nothing is clear.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {number} x @param {number} z - where the gnome is (blocks)
 * @param {number} tx @param {number} tz - where it wants to go
 * @param {number} y - feet level
 * @returns {number} yaw (0 faces -z, as the creature AI has it)
 *
 * @example headingTo(() => 0, 0.5, 0.5, 0.5, 9.5, 0) // Math.PI (all air: straight at it, +z)
 * @example headingTo((x, y, z) => (z === 3 && x < 3 ? 1 : 0), 0.5, 0.5, 0.5, 9.5, 0) // a turn away from Math.PI (a wall ahead, open to the side)
 */
export function headingTo(getBlock, x, z, tx, tz, y) {
  const straight = Math.atan2(-(tx - x), -(tz - z));
  for (const turn of DETOUR_TURNS) {
    const yaw = straight + turn, d = Math.min(DETOUR_AHEAD, Math.hypot(tx - x, tz - z));
    if (clearWalk(getBlock, x, z, x - Math.sin(yaw) * d, z - Math.cos(yaw) * d, y)) return yaw;
  }
  return straight;
}
