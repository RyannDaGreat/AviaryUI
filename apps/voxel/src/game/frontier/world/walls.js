/**
 * Town walls of the Frontier demo world. A wall is a square ring of half-size `town.wall` round the town's middle (the sim builds rings, layout.js sets `wall`), drawn two blocks thick
 * and WALL_H high, continuous everywhere except at its GATES: a gate stands where a road to another town meets the wall (layout.js `gatesOf`), a two-wide passage with a real castle door
 * (three high, doors/kinds.js) and a stone lintel, so the wall has no hole that is not a gate. The rules, each with its reason (all numbers invented, not approved by owner):
 *  - Thickness 2 and a walk on top: a one-block wall cannot be walked on, and a wall nobody can stand on is not a defence.
 *  - Guards: only a town the sim gives guards (`town.guards` > 0, the paid guard jobs) gets a parapet, a tower at each gate and corner for them to stand in, and stairs up; a town without guards has a plain
 *    wall with its gates shut (nobody to open them or man them), which the town card says. Nothing here has an effect in the sim: the sim's only defence is the ring's zombie-night chance.
 *  - A wall under way (`town.wallStage` 1..3, the ring project's stage) is built from the start of the ring round to a work face, full height, with the rest of the ring a footing course, and
 *    timber scaffolding at the work face: unfinished work reads as unfinished, never as holes.
 *  - Roads reach the wall by a path from where the road stops (outside the town's reach) to the gate.
 */
import {GROUND_Y, idOf} from "./paint.js";
import {kindOf, partsOf} from "../../multiblock/define.js";
import {paintWallScaffold, wallBayFits} from "./scaffold.js";

/** Wall height (blocks over the ground), footing height of a wall not yet built there, parapet (merlon) height on top, wall thickness (rings of cells). */
export const WALL_H = 4, FOOTING_H = 1, MERLON_H = 1, THICKNESS = 2;
/** Tower height (blocks over the ground) at gates and corners, tower size at a corner (cells), width of a gate tower along the wall and its depth. */
const TOWER_H = 7, CORNER_TOWER = 4, GATE_TOWER_WIDTH = 3, GATE_TOWER_DEPTH = 3;
/** Gate passage width (cells) and height (the castle door is three high; the lintel is the wall's top course). */
export const GATE_WIDTH = 2, GATE_H = 3;
/** Share of the ring (clockwise from the north-west corner) that is built at each stage of the ring project (0 pegged out .. 3 nearly done). */
const BUILT_SHARE = [0, 0.2, 0.5, 0.85];
/** A scaffold bay every this many cells along the work face, and how far (ring share) behind and ahead of the work face bays stand. */
const BAY_EVERY = 4, BAY_SPAN = 0.08;
/** Cells of path the gate's approach lane has outside the wall. */
const APPROACH = 6;

/** Command. Fills an inclusive box through put. */
function fill(put, x0, y0, z0, x1, y1, z1, id) {
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, id);
}

/**
 * Pure function. The geometry of a town's wall ring: its cell range and, for a cell, its ring depth k (0 the outer ring, 1 the inner, larger inside), its side, and where along the ring it lies.
 *
 * @param {{cx: number, cz: number, wall: number}} town
 * @returns {{lo: number[], hi: number[], depth: (x: number, z: number) => number, side: (x: number, z: number) => string, share: (x: number, z: number) => number}}
 *   depth = distance in cells from the outer edge (negative outside the square); side = "n" | "s" | "e" | "w" of the nearest side; share = 0..1 clockwise from the north-west corner
 * @example ringGeometry({cx: 0, cz: 0, wall: 10}).depth(-10, 0) // 0
 * @example ringGeometry({cx: 0, cz: 0, wall: 10}).side(-10, 0) // "w"
 */
export function ringGeometry({cx, cz, wall: W}) {
  const lo = [cx - W, cz - W], hi = [cx + W - 1, cz + W - 1];
  const depth = (x, z) => Math.min(x - lo[0], hi[0] - x, z - lo[1], hi[1] - z);
  const side = (x, z) => { const d = [z - lo[1], hi[0] - x, hi[1] - z, x - lo[0]], k = d.indexOf(Math.min(...d)); return ["n", "e", "s", "w"][k]; };
  const length = hi[0] - lo[0] + 1, perimeter = 4 * (length - 1);
  const share = (x, z) => {
    const s = side(x, z);
    const pos = s === "n" ? x - lo[0] : s === "e" ? length - 1 + (z - lo[1]) : s === "s" ? 2 * (length - 1) + (hi[0] - x) : 3 * (length - 1) + (hi[1] - z);
    return pos / perimeter;
  };
  return {lo, hi, depth, side, share};
}

/**
 * Pure function. The gates of a town's wall: where each road leaves the town. The line from the town's middle towards the other town meets the ring on one side; the gate is the two cells there
 * (clamped to leave the corner towers free). Roads that meet the same side close together share one gate.
 *
 * @param {{cx: number, cz: number, wall: number}} town @param {Array<{x: number, z: number}>} towards - block positions of the towns this town's roads lead to
 * @returns {Array<{side: string, at: number}>} side of the ring and the first of the two gate cells along it (x for n and s, z for e and w)
 * @example gatesOf({cx: 0, cz: 0, wall: 30}, [{x: 100, z: 10}]) // [{side: "e", at: 3}]
 */
export function gatesOf({cx, cz, wall: W}, towards) {
  const out = [], corner = CORNER_TOWER + GATE_TOWER_WIDTH + 2; // room for the corner tower, the gate tower and the stair flight beside it
  for (const t of towards) {
    const dx = t.x - cx, dz = t.z - cz, scale = W / Math.max(Math.abs(dx), Math.abs(dz), 1);
    const px = dx * scale, pz = dz * scale, side = Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? "e" : "w") : (dz > 0 ? "s" : "n");
    const along = side === "e" || side === "w" ? pz : px, base = side === "e" || side === "w" ? cz : cx;
    const at = Math.round(base + Math.max(-W + corner, Math.min(W - corner - GATE_WIDTH, along)) - GATE_WIDTH / 2);
    if (!out.some(g => g.side === side && Math.abs(g.at - at) < GATE_WIDTH + 2 * GATE_TOWER_WIDTH)) out.push({side, at});
  }
  return out;
}

/** Pure function. Cells [x, z] of a gate's two passage cells on the outer ring and the facing out of the gate. @example gateCells({cx: 0, cz: 0, wall: 10}, {side: "e", at: 2}) // {cells: [[9, 2], [9, 3]], out: 1} */
export function gateCells({cx, cz, wall: W}, {side, at}) {
  const lo = [cx - W, cz - W], hi = [cx + W - 1, cz + W - 1];
  const cells = side === "e" ? [[hi[0], at], [hi[0], at + 1]] : side === "w" ? [[lo[0], at], [lo[0], at + 1]] : side === "n" ? [[at, lo[1]], [at + 1, lo[1]]] : [[at, hi[1]], [at + 1, hi[1]]];
  return {cells, out: {n: 0, e: 1, s: 2, w: 3}[side]};
}

/**
 * Pure function. Whether the wall at a cell is built at the given stage of the ring project (everything is when the ring is done).
 * @example builtAt(0.1, 1, true) // true
 * @example builtAt(0.5, 1, true) // false
 */
export const builtAt = (share, stage, underway, pct) => !underway || share < builtShare(stage, pct);

/**
 * Pure function. The share of the ring that is built: the percent of the ring project's labor when the sim gives it (the wall grows cell by cell round the ring), else the share of its stage.
 * @example builtShare(1, 37) // 0.37
 * @example builtShare(1, undefined) // 0.2
 */
export const builtShare = (stage, pct) => (pct === undefined ? BUILT_SHARE[stage] : pct / 100);

/**
 * Pure function. Where the guards of a town stand (what a guard activity may use): on the wall-walk at each gate and each corner, as [x, y, z] block cells on top of the wall; empty when the
 * town has no guards or no finished wall.
 *
 * @param {{cx: number, cz: number, wall: number, guards?: number, wallUnderway?: boolean, gates?: object[]}} town
 * @returns {Array<{kind: string, at: number[]}>} kind "gate" or "corner"; at = [x, y, z] of the cell to stand on
 * @example guardPosts({cx: 0, cz: 0, wall: 10, guards: 2, gates: [{side: "e", at: 2}]}).length // 5
 */
export function guardPosts(town) {
  if (!town.wall || !town.guards || town.wallUnderway) return [];
  const g = ringGeometry(town), top = GROUND_Y + TOWER_H + 1;
  const corners = [[g.lo[0] + 1, g.lo[1] + 1], [g.hi[0] - 1, g.lo[1] + 1], [g.lo[0] + 1, g.hi[1] - 1], [g.hi[0] - 1, g.hi[1] - 1]].map(([x, z]) => ({kind: "corner", at: [x, top, z]}));
  const gates = (town.gates ?? []).map(gt => { const c = gateCells(town, gt).cells[0]; return {kind: "gate", at: [c[0], top, c[1]]}; });
  return [...gates, ...corners];
}

/**
 * Command. Paints the wall of a town through put: the ring, towers, gates (castle doors), approach paths, and the work face of a ring under way.
 *
 * @param {Function} put - (x, y, z, id)
 * @param {{cx: number, cz: number, wall: number, wallUnderway?: boolean, wallStage?: number, wallPct?: number, guards?: number, gates?: object[]}} town
 * @param {object} ground - makeGround result (roads: scaffold bays keep clear of them)
 * @param {{gatesOpen?: boolean}} [opt] - gatesOpen: the doors stand open (day); default true
 */
export function paintWall(put, town, ground, {gatesOpen = true} = {}) {
  if (!town.wall) return;
  const G = GROUND_Y, g = ringGeometry(town), stone = idOf("stone_brick"), gates = town.gates ?? [], manned = (town.guards ?? 0) > 0, stage = town.wallStage ?? 1;
  const gateSet = new Map(), passage = new Set();
  for (const gt of gates) { const {cells} = gateCells(town, gt); for (const [x, z] of cells) for (let k = 0; k < THICKNESS; k++) { const [px, pz] = shifted(x, z, gt.side, k); passage.add(`${px},${pz}`); gateSet.set(`${px},${pz}`, gt); } }
  const towerSpots = new Set();
  if (manned) {
    for (const [sx, sz] of [[g.lo[0], g.lo[1]], [g.hi[0] - CORNER_TOWER + 1, g.lo[1]], [g.lo[0], g.hi[1] - CORNER_TOWER + 1], [g.hi[0] - CORNER_TOWER + 1, g.hi[1] - CORNER_TOWER + 1]])
      for (let z = sz; z < sz + CORNER_TOWER; z++) for (let x = sx; x < sx + CORNER_TOWER; x++) towerSpots.add(`${x},${z}`);
    for (const gt of gates) for (const dir of [-1, 1]) for (let a = 0; a < GATE_TOWER_WIDTH; a++) for (let k = 0; k < GATE_TOWER_DEPTH; k++) {
      const c = gateCells(town, gt).cells, first = dir < 0 ? c[0] : c[1], along = dir < 0 ? -1 - a : 1 + a;
      const [x, z] = shifted(...alongSide(first, gt.side, along), gt.side, k);
      towerSpots.add(`${x},${z}`);
    }
  }
  const isRoad = (x, z) => !!ground.road?.(x, z);
  const cellsOfWall = [];
  for (let z = g.lo[1]; z <= g.hi[1]; z++) for (let x = g.lo[0]; x <= g.hi[0]; x++) {
    const k = g.depth(x, z);
    if (k >= WALL_DEPTH) continue; // checked first: the interior of the ring is most of this box, and building a key string for each of its cells made every column cost the whole ring
    const key = `${x},${z}`;
    if (k >= THICKNESS && !towerSpots.has(key)) continue;
    const built = builtAt(g.share(x, z), stage, !!town.wallUnderway, town.wallPct);
    const tower = towerSpots.has(key), h = !built ? FOOTING_H : tower ? TOWER_H : WALL_H;
    if (passage.has(key)) {
      if (!built) { fill(put, x, G + 1, z, x, G + FOOTING_H, z, stone); continue; }
      put(x, G + GATE_H + 1, z, stone); // the lintel, the wall's top course over the gate
      continue;
    }
    fill(put, x, G + 1, z, x, G + h, z, stone);
    if (built && manned && !town.wallUnderway && (k === 0 || tower)) { // the parapet: a merlon on every other outer cell, round the rim of a tower
      const rim = tower ? isRim(x, z, towerSpots) : true;
      if (rim && (x + z) % 2 === 0) put(x, G + h + 1, z, stone);
    }
    cellsOfWall.push([x, z, k, built]);
  }
  // gates: castle doors (open by day, shut at night; a town with no guards leaves them shut), a path from the gate out to where the road stops
  for (const gt of gates) {
    const {cells, out} = gateCells(town, gt);
    if (!builtAt(g.share(...cells[0]), stage, !!town.wallUnderway, town.wallPct)) continue;
    placeDoor(put, cells, G + 1, out, gatesOpen && manned);
    const step = [[0, -1], [1, 0], [0, 1], [-1, 0]][out];
    for (const [x, z] of cells) for (let d = -THICKNESS; d <= APPROACH; d++) { put(x + step[0] * d, G, z + step[1] * d, idOf("path")); }
  }
  if (manned && !town.wallUnderway) paintWalkAccess(put, town, g, gates);
  // the work face of a wall under way: scaffold bays on the outer face just behind the face
  if (town.wallUnderway) {
    const span = builtShare(stage, town.wallPct);
    for (const [x, z, k, built] of cellsOfWall) {
      const s = g.share(x, z);
      if (k !== 0 || !built || s < span - BAY_SPAN || (x + z) % BAY_EVERY !== 0) continue;
      const side = g.side(x, z), corner = Math.min(Math.abs(x - g.lo[0]), Math.abs(x - g.hi[0])) < 2 && Math.min(Math.abs(z - g.lo[1]), Math.abs(z - g.hi[1])) < 2;
      if (!corner && wallBayFits(x, z, side, (a, b) => g.depth(a, b) >= 0 && g.depth(a, b) < THICKNESS && !passage.has(`${a},${b}`), isRoad)) paintWallScaffold(put, x, z, G + 1, G + WALL_H, side);
    }
  }
}

/** Steps in a stair flight up to the wall walk: the walk is WALL_H blocks over the ground, one step per block. */
const FLIGHT = WALL_H;
/** Cells in from the outer face the wall, towers and gate towers reach: beyond this depth nothing of the wall is painted. */
const WALL_DEPTH = Math.max(THICKNESS, CORNER_TOWER, GATE_TOWER_DEPTH);

/**
 * Command. How a guard gets up: beside each gate tower a straight flight of stone stairs climbs to the wall walk (the stairs rise towards the wall and end flush with its top),
 * a ladder on the inner face of every tower climbs to the tower top where the guard posts are, and a stone catwalk joins the two towers of a gate over the passage so the
 * gate post stands on something. Only a manned wall has them (guards are what the walk is for).
 *
 * @param {Function} put @param {object} town @param {{lo: number[], hi: number[]}} g - ringGeometry @param {Array<{side: string, at: number}>} gates
 */
function paintWalkAccess(put, town, g, gates) {
  const G = GROUND_Y, stone = idOf("stone_brick"), TOP = G + TOWER_H;
  for (const gt of gates) {
    const {cells, out} = gateCells(town, gt), inward = (out + 2) % 4;
    for (const c of cells) for (let k = 0; k < THICKNESS; k++) { const [x, z] = shifted(c[0], c[1], gt.side, k); put(x, TOP, z, stone); } // the catwalk over the passage, carried by the two towers
    const first = cells[1], past = GATE_TOWER_WIDTH + 1;
    for (const dir of [1]) { // one flight, on the far side of the tower from the gate
      for (let i = 0; i < FLIGHT; i++) {
        const [bx, bz] = alongSide(first, gt.side, dir * past), [x, z] = shifted(bx, bz, gt.side, THICKNESS + FLIGHT - 1 - i);
        for (let y = G + 1; y < G + 1 + i; y++) put(x, y, z, stone);
        put(x, G + 1 + i, z, idOf(`stone_brick_stair_${"nesw"[out]}`));
      }
    }
    const [lx, lz] = shifted(...alongSide(cells[0], gt.side, -2), gt.side, GATE_TOWER_DEPTH); // a ladder on the inner face of the gate tower
    for (let y = G + 1; y <= TOP; y++) put(lx, y, lz, idOf(`ladder_${"nesw"[inward]}`));
  }
  const [x0, z0] = g.lo, [x1, z1] = g.hi, T = CORNER_TOWER;
  for (const [x, z, face] of [[x0 + 1, z0 + T, 2], [x1 - 1, z0 + T, 2], [x0 + 1, z1 - T, 0], [x1 - 1, z1 - T, 0]]) for (let y = G + 1; y <= TOP; y++) put(x, y, z, idOf(`ladder_${"nesw"[face]}`)); // corner towers: a ladder on the inner face
}

/** Pure function. [x, z] shifted k cells inward from the outer ring on `side` (the wall's own thickness direction). @example shifted(9, 2, "e", 1) // [8, 2] */
function shifted(x, z, side, k) {
  return side === "e" ? [x - k, z] : side === "w" ? [x + k, z] : side === "n" ? [x, z + k] : [x, z - k];
}
/** Pure function. [x, z] moved `along` cells along the wall on `side` (positive: towards larger x for n and s, larger z for e and w). @example alongSide([9, 2], "e", 3) // [9, 5] */
function alongSide([x, z], side, along) {
  return side === "e" || side === "w" ? [x, z + along] : [x + along, z];
}
/** Pure function. Whether a tower cell lies on the rim of its tower (a neighbour is not part of the tower). */
function isRim(x, z, towerSpots) {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !towerSpots.has(`${x + a},${z + b}`));
}

/** Command. Places the double castle door filling the two passage cells, facing out, open or shut. */
function placeDoor(put, cells, y, facing, open) {
  const kind = kindOf("door_castle"), at0 = partsOf(kind, 0, 0, 0, facing, 0, open ? 1 : 0), x0 = Math.min(cells[0][0], cells[1][0]), z0 = Math.min(cells[0][1], cells[1][1]);
  const dx = x0 - Math.min(...at0.map(p => p[0])), dz = z0 - Math.min(...at0.map(p => p[2]));
  for (const [px, py, pz, id] of partsOf(kind, dx, y, dz, facing, 0, open ? 1 : 0)) put(px, py, pz, id);
}
