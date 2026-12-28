// Coherence checker, part 6: rail runs (owner msg 282: "this rail is nonsense, it's so short ... the rails we do have should always be functional and go to useful places").
// A RUN network is a connected set of rail cells. Rule: every network is at least MIN_RUN cells across, and every end of it is a useful place.
// Used by the coherence run (checkRuns) and by tests/minenet.mjs (the survey and the connectivity test).
import {blocks, F, FLAGS} from "./world.mjs";
import {RailNet} from "../../src/game/rails/net.js";
import {DX, DZ} from "../../src/game/rails/pieces.js";
import {PHYS} from "../../src/game/rails/cart.js";

/**
 * The shortest network of rails that is worth laying, in cells. Reason (from the cart physics, not a taste): a rider can push a cart up to PHYS.pushLimit
 * (accelerating at PHYS.push), and a cart is held to a speed it can stop from by the look-ahead of its buffer brake, which starts PHYS.bufferMargin cells
 * before a dead end. A network shorter than "accelerate + stop + margin" never lets a pushed cart reach its cruising speed before the brake takes it.
 *
 * @example MIN_RUN // 20
 */
export const MIN_RUN = Math.ceil(PHYS.pushLimit ** 2 / (2 * PHYS.push)) + Math.ceil(PHYS.pushLimit ** 2 / (2 * PHYS.bufferBrake)) + PHYS.bufferMargin;

/** Blocks around an end cell (horizontally, and up and down) searched for the thing the rail goes to. */
const NEAR = 2, NEAR_UP = 2, NEAR_DOWN = 1;
/** Ore blocks near a rail end that make it a working face: a vein the miner can be seen working, not a speck in the wall (a gallery wall holds a few by chance). */
const FACE_ORE = 4;

/** Pure function. Whether a block id is an ore block. @example isOre(blocks.find(d => d.key === "coal_ore").id) // true */
export const isOre = id => id > 0 && blocks[id].key.endsWith("_ore");
/** Pure function. Whether a block id is a way up or down: a ladder or a part of an elevator. */
export const isShaftPart = id => id > 0 && (blocks[id].key.startsWith("ladder_") || blocks[id].key.startsWith("elevator_"));

/** Pure function. The key of a cell. @example key3(1, 2, 3) // "1,2,3" */
const key3 = (x, y, z) => `${x},${y},${z}`;

/**
 * Query. What a rail end goes to: "station" (a station piece), "face" (ore in the rock or heaped beside it), "shaft" (a ladder or an elevator), "exit" (open sky), or "nothing".
 *
 * @param {object} world - CohWorld @param {{x: number, y: number, z: number, piece: object}} cell - the end cell
 */
export function endUse(world, cell) {
  const {x, y, z} = cell;
  if (cell.piece.kind === "station") return "station";
  let ore = 0;
  for (let dy = -NEAR_DOWN; dy <= NEAR_UP; dy++) for (let dz = -NEAR; dz <= NEAR; dz++) for (let dx = -NEAR; dx <= NEAR; dx++) {
    const id = world.getBlock(x + dx, y + dy, z + dz);
    if (isShaftPart(id)) return "shaft";
    if (isOre(id)) ore++;
  }
  if (ore >= FACE_ORE) return "face";
  return world.topY(x, z) <= y + 1 ? "exit" : "nothing";
}

/**
 * Query (reads blocks). The rail networks of a scan: connected cells, how far across each is, and what each end goes to.
 *
 * @param {object} world - CohWorld @param {object} found - scan() result (found.rails, found.cols)
 * @returns {Array<{cells: string[], size: number, across: number, ends: Array<{x: number, y: number, z: number, port: number, use: string}>, open: boolean}>}
 *   `across` is the longest shortest route between two cells (cells); `open` is true when the network leaves the scanned columns (it may go on)
 */
export function railNetworks(world, found) {
  const net = new RailNet(world, id => blocks[id]?.rail), adj = new Map(), cellOf = new Map();
  for (const [x, y, z, id] of found.rails) { if (!blocks[id].rail) continue; const c = net.pieceAt(x, y, z); if (c) { cellOf.set(key3(x, y, z), c); adj.set(key3(x, y, z), []); } }
  const ends = new Map(), leaves = new Set();
  for (const [k, c] of cellOf) for (const port of c.piece.ports) {
    const next = net.link(c, port);
    if (next) { const nk = key3(next.x, next.y, next.z); if (adj.has(nk)) adj.get(k).push(nk); else leaves.add(k); continue; }
    const col = `${(c.x + DX[port]) >> 4},${(c.z + DZ[port]) >> 4}`;
    if (!found.cols.has(col)) { leaves.add(k); continue; }
    (ends.get(k) ?? ends.set(k, []).get(k)).push(port);
  }
  const seen = new Set(), out = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const members = bfs(adj, start, seen).order, far = members[members.length - 1], across = bfs(adj, far, new Set()).depth;
    const netEnds = [];
    for (const k of members) for (const port of ends.get(k) ?? []) { const c = cellOf.get(k); netEnds.push({x: c.x, y: c.y, z: c.z, port, use: endUse(world, c)}); }
    out.push({cells: members, size: members.length, across: across + 1, ends: netEnds, open: members.some(k => leaves.has(k))});
  }
  return out;
}

/** Pure function. Breadth first walk from a start: the visit order (the last cell is the farthest) and how many steps the farthest is. @example bfs(new Map([["a", ["b"]], ["b", ["a"]]]), "a", new Set()).depth // 1 */
export function bfs(adj, start, seen) {
  const order = [start], depthOf = new Map([[start, 0]]);
  seen.add(start);
  for (let i = 0; i < order.length; i++) for (const n of adj.get(order[i])) if (!seen.has(n)) { seen.add(n); depthOf.set(n, depthOf.get(order[i]) + 1); order.push(n); }
  return {order, depth: depthOf.get(order[order.length - 1])};
}

/**
 * Query. Rules for rail networks: every network is at least MIN_RUN across (unless it leaves the scanned area), and every dead end goes somewhere useful.
 *
 * @param {object} world @param {object} found - scan() result @param {Function} push - violation sink
 */
export function checkRuns(world, found, push) {
  for (const n of railNetworks(world, found)) {
    const [x, y, z] = n.cells[0].split(",").map(Number);
    if (!n.open && n.across < MIN_RUN) push({kind: "rails.short_run", x, y, z, note: `a rail network ${n.across} cells across (least ${MIN_RUN}), ${n.size} cells`});
    for (const e of n.ends) if (e.use === "nothing") push({kind: "rails.dead_end", x: e.x, y: e.y, z: e.z, note: `a rail end that goes to no face, shaft, station or exit (network ${n.across} across)`});
  }
  checkHauls(world, found, push);
}

/** Pure function. The block cells [[x, y, z]] a cart prop's route covers: its path's cell centres [x, y, z] (y is the rail block's y), floored. @example haulCells({path: [[4.5, 9, 7.5], [5.5, 9, 7.5]]}) // [[4, 9, 7], [5, 9, 7]] */
export const haulCells = s => s.path.map(([x, y, z]) => [Math.floor(x), y, Math.floor(z)]);

/** Query. Cart props ({prop: "cart"}) must run on real rails (blocks under the whole path) and at least MIN_RUN cells: a drawn track is decoration. */
function checkHauls(world, found, push) {
  for (const s of found.spawns) {
    if (s.kind !== "@prop" || s.prop !== "cart") continue;
    if (!s.path) { push({kind: "rails.prop_cart_decorative", x: Math.floor(s.x), y: Math.floor(s.y), z: Math.floor(s.z), note: "a cart prop with no route: its track is only drawn"}); continue; }
    const cells = haulCells(s), bare = cells.find(([x, y, z]) => !(FLAGS[world.getBlock(x, y, z)] & F.RAIL));
    if (bare) push({kind: "rails.prop_cart_decorative", x: bare[0], y: bare[1], z: bare[2], note: "a cart prop whose track is only drawn: no rail block under it"});
    else if (cells.length < MIN_RUN) push({kind: "rails.prop_cart_short", x: cells[0][0], y: cells[0][1], z: cells[0][2], note: `a cart prop on ${cells.length} cells (least ${MIN_RUN})`});
  }
}
