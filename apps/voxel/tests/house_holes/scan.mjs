// House hole checker, part 1: the geometry rules, on a plain block reader. No world, no generator: a `get(x, y, z) -> block id` and a box.
// Two judgements, both read from the blocks as they stand:
//   leaks     a ROOM (a run of snug cells: floor under, a built roof over, a built floor under, wall on all four sides) whose air reaches the open sky: a hole in a wall, roof or floor,
//             when the walls round it are otherwise whole (MAX_OPEN_SHARE).
//             A window pane and a door are walls (a closed door is solid). A cell is snug when it has a barrier directly below, a barrier within CEILING_REACH
//             above, and a barrier within WALL_REACH along each of the four horizontal rays. A barn open at the front, an arcade, an eave or a porch is not snug.
//   floaters  a piece of solid blocks that is joined to nothing, not even along an edge (a stair roof touches its ridge only along an edge), and reaches neither the box
//             floor nor its sides. Only pieces with a building part's block of PIECE kind count; pieces next to leaves are trees and do not.
import {blocks, FLAGS, F} from "../coherence/world.mjs";

/** How far above a cell the roof may be, and how far along a horizontal ray the wall may be, for the cell to count as inside a room. */
export const CEILING_REACH = 12, WALL_REACH = 6;
/** A room is at least this many cells across both ways (a strip one cell wide is an alley between two houses under their eaves, or a shaft). */
export const MIN_ROOM_SPAN = 2;
/** A hole is a fault in a wall that is otherwise whole: a room whose walls, at walking height (WALK_ROWS rows from the floor) and floor have more than this share open is a shed, a porch or an arcade, not a house with a hole in it. */
export const MAX_OPEN_SHARE = 0.15;
export const WALK_ROWS = 3;
/** A room is under a roof, not under a hill: at most this many barrier blocks (floors of storeys above, the roof) lie over its cells in their column. A cave has stone and soil over it. */
export const MAX_COVER = 8;
/** The four horizontal steps (dx, dz) and the six face steps (dx, dy, dz). */
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** The eighteen neighbours that share a face or an edge. */
const TOUCHING = [];
for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) if ((dx !== 0) + (dy !== 0) + (dz !== 0) <= 2 && (dx || dy || dz)) TOUCHING.push([dx, dy, dz]);

/** Per block id: 1 for a ladder, rope or vine: a climb is a way up to a roof hatch by design, so a path through one is not a hole. */
export const CLIMB = new Uint8Array(blocks.length);
for (const d of blocks) CLIMB[d.id] = d.climb ? 1 : 0;

/** Per block id: 1 for a block that counts as a piece of a building when it floats: not a lamp (a lantern hangs from a chain that is not solid), not ground, stone or ore (levelling crumbs). */
export const PIECE = new Uint8Array(blocks.length);
for (const d of blocks) PIECE[d.id] = ["light", "nature", "stone", "ores"].includes(d.cat) ? 0 : 1;

/** Per block id: 1 for a leaf. A piece next to leaves is a tree (a crooked trunk touches itself only at corners, a branch log hides in the canopy): trees are the tree library's, not a house's. */
export const LEAF = new Uint8Array(blocks.length);
for (const d of blocks) LEAF[d.id] = d.leaf ? 1 : 0;

/** Per block id: 1 for a rope or a chain. They are not solid, but a crate on a rope is hung from the boom, not floating: for pieces they join what they touch. */
export const HANGER = new Uint8Array(blocks.length);
for (const d of blocks) HANGER[d.id] = d.key === "rope" || d.key === "chain" ? 1 : 0;

/** Per block id: 1 for a block that stops air and bodies: solid, not liquid, not a leaf, not a plant (a berry bush is solid). Doors, panes and glass count. */
export const BARRIER = new Uint8Array(blocks.length);
for (const d of blocks) BARRIER[d.id] = d.solid && !d.liquid && !d.leaf && d.cat !== "plants" || FLAGS[d.id] & F.DOOR ? 1 : 0;

/**
 * Query. The leaks and the floating pieces in a box of blocks.
 *
 * @param {(x: number, y: number, z: number) => number} get - block id at a world cell
 * @param {number[]} box - [x0, y0, z0, x1, y1, z1] inclusive
 * @param {{made?: Function, building?: Function}} [who] - made(x, y, z): the cell was written by a structure (a room's floor must be); building(x, y, z): it was written by a building part, one that raises walls (a room's roof must be, and a floating piece with none of those is terrain or levelling fill)
 * @returns {{leaks: object[], floaters: object[]}} leak: {cells, size, bbox, exit: [x, y, z], via: "roof"|"floor"|"wall", steps}; floater: {size, bbox, cell}
 *
 * @example scanBox(houseWithHole, [0, 0, 0, 9, 9, 9]).leaks[0].via // "roof"
 */
export function scanBox(get, box, {made = () => true, building = () => true} = {}) {
  const [x0, y0, z0, x1, y1, z1] = box, nx = x1 - x0 + 1, ny = y1 - y0 + 1, nz = z1 - z0 + 1, n = nx * ny * nz;
  const at = (x, y, z) => ((y - y0) * nz + (z - z0)) * nx + (x - x0);
  const inBox = (x, y, z) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1;
  const solid = new Uint8Array(n);
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) solid[at(x, y, z)] = BARRIER[get(x, y, z)];
  const joins = solid.slice(); // solid cells and hangers: what a floating piece is joined by
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (HANGER[get(x, y, z)]) joins[at(x, y, z)] = 1;
  const top = new Int16Array(nx * nz).fill(y0 - 1); // highest barrier of each column: a passable cell above it sees the sky
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (solid[at(x, y, z)]) top[(z - z0) * nx + (x - x0)] = y;
  const sky = (x, y, z) => y > top[(z - z0) * nx + (x - x0)];
  const cover = (x, y, z) => { let n = 0; for (let yy = y + 1; yy <= y1; yy++) n += solid[at(x, yy, z)]; return n; };
  const climb = new Uint8Array(n);
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) climb[at(x, y, z)] = CLIMB[get(x, y, z)];
  return {leaks: findLeaks({solid, climb, at, inBox, sky, cover, built: building, made, box}), floaters: findFloaters({solid: joins, at, inBox, box, get, built: building})};
}

/** Query. The y of the first barrier above a cell within CEILING_REACH, or -1 when there is none. */
function ceilingOf({solid, at, inBox}, x, y, z) {
  for (let d = 1; d <= CEILING_REACH && inBox(x, y + d, z); d++) if (solid[at(x, y + d, z)]) return y + d;
  return -1;
}

/** Query. Whether a passable cell is snug (see the top of the file). */
function isSnug(c, x, y, z) {
  const {solid, at, inBox} = c;
  if (!inBox(x, y - 1, z) || !solid[at(x, y - 1, z)] || !c.made(x, y - 1, z)) return false; // a floor a structure laid: a cave floor is not a room's
  const roof = ceilingOf(c, x, y, z);
  if (roof < 0 || c.cover(x, y, z) > MAX_COVER || !c.built(x, roof, z)) return false;
  for (const [dx, dz] of SIDES) {
    let wall = false;
    for (let d = 1; d <= WALL_REACH && inBox(x + dx * d, y, z + dz * d); d++) if (solid[at(x + dx * d, y, z + dz * d)]) { wall = true; break; }
    if (!wall) return false;
  }
  return true;
}

/** Query. The rooms (clusters of snug cells) whose air joins the open sky. */
function findLeaks(c) {
  const {solid, at, inBox, sky, box} = c, [x0, y0, z0, x1, y1, z1] = box, leaks = [];
  const snug = new Map(); // cell index -> [x, y, z]
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (!solid[at(x, y, z)] && isSnug(c, x, y, z)) snug.set(at(x, y, z), [x, y, z]);
  const seen = new Set();
  for (const [start, first] of snug) {
    if (seen.has(start)) continue;
    const room = [], stack = [first];
    seen.add(start);
    while (stack.length) { // cluster of snug cells joined by faces
      const [x, y, z] = stack.pop();
      room.push([x, y, z]);
      for (const [dx, dy, dz] of FACES) { const k = at(x + dx, y + dy, z + dz); if (inBox(x + dx, y + dy, z + dz) && snug.has(k) && !seen.has(k)) { seen.add(k); stack.push([x + dx, y + dy, z + dz]); } }
    }
    const bbox = bboxOf(room);
    if (bbox[3] - bbox[0] + 1 < MIN_ROOM_SPAN || bbox[5] - bbox[2] + 1 < MIN_ROOM_SPAN) continue;
    bbox[4] = Math.max(...room.map(([x, y, z]) => ceilingOf(c, x, y, z) - 1)); // the room reaches up to its ceiling, not just to its floor layer
    const open = openShare(c, bbox);
    if (open > MAX_OPEN_SHARE) continue;
    const exit = shortestExit(c, room, bbox);
    if (exit) leaks.push({cells: room.length, size: room.length, bbox, exit: exit.cell, via: exit.via, steps: exit.steps});
  }
  void y1; void x1; void z1;
  return leaks;
}

/** Query. The share of non-barrier cells in a layer of cells round the walking height of a room's box (its four sides WALK_ROWS rows high, and the floor): a shut house has 0 (doors and panes are barriers), a house with a slit a little, a shed a lot. */
function openShare({solid, at, inBox}, [x0, y0, z0, x1, , z1]) {
  let total = 0, open = 0;
  const cell = (x, y, z) => { total++; if (!inBox(x, y, z) || !solid[at(x, y, z)]) open++; };
  for (let y = y0 - 1; y < y0 + WALK_ROWS; y++) for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = x0 - 1; x <= x1 + 1; x++) {
    const inside = x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1;
    if (y === y0 - 1 ? inside : !inside) cell(x, y, z); // the floor under the room, and the ring round it
  }
  return open / total;
}

/** Query. Breadth-first from a room through passable cells (not ladders) to the nearest cell that sees the sky; null when the room is shut. `via` is where it left: under the room's floor, straight above its cells (the roof), or beside it (a wall). */
function shortestExit({solid, climb, at, inBox, sky}, room, bb) {
  const dist = new Map(), queue = [];
  for (const [x, y, z] of room) { dist.set(at(x, y, z), 0); queue.push([x, y, z]); }
  for (let head = 0; head < queue.length; head++) {
    const [x, y, z] = queue[head], d = dist.get(at(x, y, z));
    if (sky(x, y, z)) return {cell: [x, y, z], steps: d, via: y < bb[1] ? "floor" : x >= bb[0] && x <= bb[3] && z >= bb[2] && z <= bb[5] ? "roof" : "wall"};
    for (const [dx, dy, dz] of FACES) {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      if (!inBox(nx, ny, nz)) continue;
      const k = at(nx, ny, nz);
      if (solid[k] || climb[k] || dist.has(k)) continue; // a ladder is a way up, not a hole
      dist.set(k, d + 1); queue.push([nx, ny, nz]);
    }
  }
  return null;
}

/** Pure function. [x0, y0, z0, x1, y1, z1] of a list of cells. @example bboxOf([[1, 2, 3], [4, 0, 3]]) // [1, 0, 3, 4, 2, 3] */
export const bboxOf = cells => {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const [x, y, z] of cells) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.min(b[2], z); b[3] = Math.max(b[3], x); b[4] = Math.max(b[4], y); b[5] = Math.max(b[5], z); }
  return b;
};

/** Query. Pieces of solid blocks (joined along faces and edges) that touch neither the floor of the box nor its sides. Only pieces holding a PIECE block that a building part wrote count. */
function findFloaters({solid, at, inBox, box, built, get}) {
  const [x0, y0, z0, x1, y1, z1] = box, seen = new Uint8Array(solid.length), out = [];
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (!solid[at(x, y, z)] || seen[at(x, y, z)]) continue;
    let anchored = false, made = null, size = 0;
    const stack = [[x, y, z]], cells = [];
    seen[at(x, y, z)] = 1;
    while (stack.length) {
      const [a, b, d] = stack.pop();
      size++; if (size <= 4096) cells.push([a, b, d]);
      if (b === y0 || a === x0 || a === x1 || d === z0 || d === z1) anchored = true;
      if (!made && PIECE[get(a, b, d)] && built(a, b, d)) made = [a, b, d];
      for (const [dx, dy, dz] of TOUCHING) {
        const k = at(a + dx, b + dy, d + dz);
        if (inBox(a + dx, b + dy, d + dz) && solid[k] && !seen[k]) { seen[k] = 1; stack.push([a + dx, b + dy, d + dz]); }
      }
    }
    if (!anchored && made && !cells.some(([a, b, d]) => TOUCHING.some(([dx, dy, dz]) => LEAF[get(a + dx, b + dy, d + dz)]))) out.push({size, bbox: bboxOf(cells), cell: made});
  }
  void y1;
  return out;
}
