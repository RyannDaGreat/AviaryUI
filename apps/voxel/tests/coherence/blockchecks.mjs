// Coherence checker, part 3: the checks that read generated blocks. One scan over a set of columns collects rails, carts, attached blocks,
// multiblocks (doors), containers and spawns; then each check judges them. Every check pushes violations {kind, x, y, z, note}.
import {blocks, F, FLAGS, SOFT, CS} from "./world.mjs";
import {Walker} from "./walk.mjs";
import {RailNet} from "../../src/game/rails/net.js";
import {DX, DZ, opposite} from "../../src/game/rails/pieces.js";
import {Sim} from "../../src/game/sim.js";
import {multiblockInfo, kindOf} from "../../src/game/multiblock/define.js";
import {anchorOfPart, cellOfPart} from "../../src/game/multiblock/geometry.js";
import {FACING_STEP} from "../../src/game/blocks.js";

/** An open rail end whose line is shorter than this (cells) and has no station is an orphan segment. */
const ORPHAN_MAX = 8;
/** A multiblock door's front is its facing; the two sides of the doorway are along it. */
const SIDE_REACH = 1;

/** Pure function. The key of a cell. @example key3(1, 2, 3) // "1,2,3" */
const key3 = (x, y, z) => `${x},${y},${z}`;

/**
 * Query (generates columns). Walks every cell of the columns once and sorts out what the checks need.
 *
 * @param {object} world - CohWorld
 * @param {number[][]} cols - [[cx, cz], ...] surface columns
 * @returns {object} {rails, attached, mbs, containers, spawns} lists of [x, y, z, id] (spawns: the records)
 */
export function scan(world, cols) {
  const out = {rails: [], attached: [], mbs: [], containers: [], spawns: [], cols: new Set(cols.map(([a, b]) => `${a},${b}`))};
  for (const [cx, cz] of cols) {
    const col = world.surface(cx, cz), H = col.length / (CS * CS), x0 = cx * CS, z0 = cz * CS;
    for (let y = 0; y < H; y++) for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const id = col[(y * CS + lz) * CS + lx];
      if (!id) continue;
      const f = FLAGS[id];
      if (!f) continue;
      const cell = [x0 + lx, y, z0 + lz, id];
      if (f & F.RAIL) out.rails.push(cell);
      if (f & F.ATTACHED) out.attached.push(cell);
      if (f & F.MB) out.mbs.push(cell);
      if (f & F.CONTAINER) out.containers.push(cell);
    }
    for (const s of world.spawnsOf(cx, cz)) out.spawns.push(s);
  }
  return out;
}

/** Query. Whether a rail has a floor: solid ground under it, or a small decoration (a crystal bud) standing on solid ground. */
function floorUnder(world, x, y, z) {
  const solid = id => id > 0 && blocks[id].solid && !blocks[id].liquid;
  const below = world.getBlock(x, y - 1, z);
  return solid(below) || (below > 0 && !blocks[below].liquid && solid(world.getBlock(x, y - 2, z)));
}

/** Query. Whether a block id is a solid thing that stops a cart (rock, a log buffer). */
const stops = id => id > 0 && blocks[id].solid && !blocks[id].rail;

/**
 * Query. Rail checks: open ends, ends that meet a rail they do not match, short orphan lines, carts on no rail, rails with no floor.
 *
 * @param {object} world @param {object} found - scan() result @param {Function} push - violation sink
 */
export function checkRails(world, found, push) {
  const net = new RailNet(world, id => blocks[id]?.rail), cells = new Map(), parent = new Map();
  const find = k => { while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k); } return k; };
  for (const [x, y, z, id] of found.rails) cells.set(key3(x, y, z), id), parent.set(key3(x, y, z), key3(x, y, z));
  const edgeTouch = new Set(), stations = new Set();
  for (const [x, y, z, id] of found.rails) {
    const cell = net.pieceAt(x, y, z), k = key3(x, y, z);
    const isCart = FLAGS[id] & F.CART;
    if (isCart && !cartFaced(world, x, y, z)) push({kind: "rails.floating_cart", x, y, z, note: "an ore cart with no rail on either side of it"});
    if (!blocks[id].rail || !cell) continue;
    if (!floorUnder(world, x, y, z)) push({kind: "rails.unsupported", x, y, z, note: `${blocks[id].key} over ${blocks[world.getBlock(x, y - 1, z)]?.key ?? "air"}`});
    if (cell.piece.kind === "station") stations.add(k);
    for (const port of cell.piece.ports) {
      const next = net.link(cell, port);
      if (next) {
        const nk = key3(next.x, next.y, next.z);
        if (cells.has(nk)) parent.set(find(k), find(nk)); else edgeTouch.add(k);
        continue;
      }
      if (cell.piece.kind === "station") continue; // a station may end a line
      const ax = x + DX[port], az = z + DZ[port];
      let end = "open";
      for (const dy of [0, 1, -1]) {
        const id2 = world.getBlock(ax, y + dy, az);
        if (stops(id2)) { end = "buffer"; break; }
        if (id2 > 0 && blocks[id2].rail && !blocks[id2].rail.virtual) { end = "mismatch"; break; }
        if (id2 > 0 && FLAGS[id2] & F.CART) { end = "mismatch"; break; }
      }
      if (end === "open") push({kind: "rails.open_end", x, y, z, note: `${blocks[id].key} port ${"nesw"[port]} leads to air`});
      else if (end === "mismatch") push({kind: "rails.mismatch", x, y, z, note: `${blocks[id].key} port ${"nesw"[port]} meets a rail that does not join it`});
      if (end !== "buffer") edgeTouch.add(k + "!");
    }
  }
  const groups = new Map();
  for (const k of cells.keys()) { const r = find(k); (groups.get(r) ?? groups.set(r, []).get(r)).push(k); }
  for (const members of groups.values()) {
    if (members.length > ORPHAN_MAX || members.some(k => stations.has(k) || edgeTouch.has(k))) continue;
    const [x, y, z] = members[0].split(",").map(Number);
    push({kind: "rails.orphan_segment", x, y, z, note: `${members.length} rail cells joined to nothing`});
  }
  checkPropCarts(world, found, push);
}

/** Query. Whether a rail faces an ore cart cell from any of its four sides. */
function cartFaced(world, x, y, z) {
  for (let d = 0; d < 4; d++) {
    const id = world.getBlock(x + DX[d], y, z + DZ[d]), piece = id > 0 ? blocks[id].rail : undefined;
    if (piece && !piece.virtual && piece.ports.includes(opposite(d))) return true;
    if (id > 0 && FLAGS[id] & F.CART) return true; // two carts on one line still stand on rail
  }
  return false;
}

/** Query. Cart props ({kind: "@prop", prop: "cart", x, y, z, x2, z2}) ride a drawn track along a straight line: it needs floor under it and air above. */
function checkPropCarts(world, found, push) {
  for (const s of found.spawns) {
    if (s.kind !== "@prop" || s.prop !== "cart") continue;
    const n = Math.ceil(Math.hypot(s.x2 - s.x, s.z2 - s.z));
    for (let i = 0; i <= n; i++) {
      const x = Math.floor(s.x + (s.x2 - s.x) * i / n), z = Math.floor(s.z + (s.z2 - s.z) * i / n), y = Math.floor(s.y);
      const floor = blocks[world.getBlock(x, y - 1, z)], body = blocks[world.getBlock(x, y, z)];
      if (!floor?.solid || (body && body.solid)) { push({kind: "rails.prop_cart_floating", x, y, z, note: `cart track cell ${i}/${n}: floor ${floor?.key ?? "air"}, body ${body?.key ?? "air"}`}); break; }
    }
  }
}

/** Query. Block rules: attached blocks (torches, ladders, plants, hanging things) must have what they hang on or stand on; multiblocks must be whole. */
export function checkBlockRules(world, found, push) {
  const sim = {world};
  for (const [x, y, z, id] of found.attached) {
    const d = blocks[id];
    if (FLAGS[id] & F.RAIL) continue; // rails: checkRails
    if (Sim.prototype.supported.call(sim, x, y, z, d)) continue;
    const what = FLAGS[id] & F.TORCH ? "torch" : FLAGS[id] & F.LADDER ? "ladder" : FLAGS[id] & F.MB ? "multiblock" : d.cat === "plants" ? "plant" : "other";
    push({kind: `blocks.unsupported_${what}`, x, y, z, note: `${d.key} (attached to ${d.attached}${d.facing !== undefined ? " " + "nesw"[d.facing] : ""})`});
  }
  const seen = new Set();
  for (const [x, y, z, id] of found.mbs) {
    const info = multiblockInfo(id), anchor = anchorOfPart([x, y, z], info.facing, info.part), k = `${info.kind}@${anchor}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const kind = kindOf(info.kind), missing = [];
    kind.parts.forEach((p, slot) => {
      const [px, py, pz] = cellOfPart(anchor, info.facing, [p.i, p.j, p.m]), other = multiblockInfo(world.getBlock(px, py, pz));
      if (!other || other.kind !== info.kind || other.pi !== p.pi) missing.push(`${p.i},${p.j},${p.m}`);
    });
    if (missing.length) push({kind: /^(door|gate|garage|portcullis|shutter)/.test(info.kind) ? "blocks.door_incomplete" : "blocks.multiblock_incomplete", x, y, z, note: `${info.kind} missing part(s) ${missing.join(" ")} of ${kind.parts.length}`});
  }
}

/** Query. Spawns: no creature appears inside solid blocks. */
export function checkSpawns(world, found, push) {
  for (const s of found.spawns) {
    if (s.kind === "@prop") continue;
    const x = Math.floor(s.x), y = Math.floor(s.y), z = Math.floor(s.z), id = world.getBlock(x, y, z), d = blocks[id];
    if (id > 0 && d.solid && !d.liquid) push({kind: "spawn.in_solid", x, y, z, note: `${s.kind} appears inside ${d.key}`});
  }
}

/**
 * Query (floods). Reachability: doors lead somewhere on both sides, and every container is within reach of open ground.
 * An area counts as open when a flood from it grows past OPEN_CELLS (walk.mjs).
 */
export function checkReach(world, found, push, walker = new Walker(world)) {
  const seenDoors = new Set();
  for (const [x, y, z, id] of found.mbs) {
    if (!(FLAGS[id] & F.DOOR)) continue;
    const info = multiblockInfo(id);
    if (info.part[1] !== 0 || info.part[0] !== 0 || seenDoors.has(key3(x, y, z))) continue; // the bottom cell of a door's first column
    const [dx, dz] = FACING_STEP[info.facing], sides = [[x + dx * SIDE_REACH, z + dz * SIDE_REACH], [x - dx * SIDE_REACH, z - dz * SIDE_REACH]];
    const stands = sides.map(([sx, sz]) => walker.stand(sx, y, sz));
    const openSides = stands.filter(s => s && walker.component(...s)?.open).length;
    if (stands.some(s => !s)) push({kind: "reach.door_one_side_blocked", x, y, z, note: `${info.kind}: ${stands.map(s => s ? "floor" : "no floor or wall").join(" / ")}`});
    else if (!openSides) push({kind: "reach.door_sealed", x, y, z, note: `${info.kind}: neither side opens to open ground`});
  }
  for (const [x, y, z, id] of found.containers) {
    if (!walker.openNear(x, y, z, 2)) push({kind: "reach.container_sealed", x, y, z, note: `${blocks[id].key} cannot be reached from open ground`});
  }
}
