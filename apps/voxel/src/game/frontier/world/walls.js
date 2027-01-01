/**
 * Town walls of the Frontier demo world. A wall is a square ring of half-size `town.wall` round the town's middle (the sim builds rings, layout.js sets `wall`), drawn two blocks thick
 * and WALL_H high, continuous everywhere except at its GATES: a gate stands where a road to another town meets the wall (layout.js `gatesOf`), a two-wide passage with a real castle door
 * (three high, doors/kinds.js) and a stone lintel, so the wall has no hole that is not a gate. The rules, each with its reason (all numbers invented, not approved by owner):
 *  - Thickness 2 and a walk on top: a one-block wall cannot be walked on, and a wall nobody can stand on is not a defence.
 *  - Guards: only a town the sim gives guards (`town.guards` > 0, the paid guard jobs) gets a parapet, a tower at each gate and corner for them to stand in, and stairs up; a town without guards has a plain
 *    wall with its gates shut (nobody to open them or man them), which the town card says. Nothing here has an effect in the sim: the sim's only defence is the ring's zombie-night chance.
 *  - A wall under way (`town.wallUnderway`) shows the blocks the builders have laid (`laid`, wallLayModel's order: round the ring from the start, each place from the ground up) and nothing else:
 *    no footing course over the rest of the ring, timber scaffolding at the work face. Without a builder count (the world generator) the ring project's percent says how many are laid.
 *  - Roads reach the wall by a path from where the road stops (outside the town's reach) to the gate.
 */
import {GROUND_Y, idOf, trodden} from "./paint.js";
import {kindOf, partsOf} from "../../multiblock/define.js";
import {paintWallScaffold, wallBayFits} from "./scaffold.js";

/** Wall height (blocks over the ground), parapet (merlon) height on top, wall thickness (rings of cells). */
export const WALL_H = 4, MERLON_H = 1, THICKNESS = 2;
/** Tower height (blocks over the ground) at gates and corners, tower size at a corner (cells), width of a gate tower along the wall and its depth. */
const TOWER_H = 7, CORNER_TOWER = 4, GATE_TOWER_WIDTH = 3, GATE_TOWER_DEPTH = 3;
/** Gate passage width (cells) and height (the castle door is three high; the lintel is the wall's top course). */
export const GATE_WIDTH = 2, GATE_H = 3;
/** Share of the ring (clockwise from the north-west corner) that is built at each stage of the ring project (0 pegged out .. 3 nearly done). */
const BUILT_SHARE = [0, 0.2, 0.5, 0.85];
/** Cells round a bay's wall cell that its scaffold can reach (the deck is a few cells along the wall and two out from it): a column further than this from the cell has none of it. */
const BAY_MARGIN = 4;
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

/**
 * Pure function. Whether two gates are one: on the same side and closer than a gate with its towers is wide (gatesOf merges roads that meet the same side close together by the same rule).
 * @example sameGate({side: "n", at: 777}, {side: "n", at: 778}) // true
 * @example sameGate({side: "n", at: 777}, {side: "e", at: 777}) // false
 */
export const sameGate = (a, b) => a.side === b.side && Math.abs(a.at - b.at) < GATE_WIDTH + 2 * GATE_TOWER_WIDTH;

/**
 * Pure function. A gate moved along its side to where a gate of this town's wall can stand (gatesOf's clamp: the corner towers, the gate towers and the stair flight keep clear).
 * @param {{cx: number, cz: number, wall: number}} town @param {{side: string, at: number}} gate
 * @returns {{side: string, at: number}}
 * @example gateWithin({cx: 0, cz: 0, wall: 30}, {side: "e", at: 29}) // {side: "e", at: 18}
 * @example gateWithin({cx: 0, cz: 0, wall: 30}, {side: "e", at: 3}) // {side: "e", at: 3}
 */
export function gateWithin({cx, cz, wall: W}, {side, at}) {
  const corner = CORNER_TOWER + GATE_TOWER_WIDTH + 2, base = side === "e" || side === "w" ? cz : cx;
  return {side, at: Math.max(base - W + corner - GATE_WIDTH / 2, Math.min(base + W - corner - GATE_WIDTH - GATE_WIDTH / 2, at))};
}

/** Pure function. Cells [x, z] of a gate's two passage cells on the outer ring and the facing out of the gate. @example gateCells({cx: 0, cz: 0, wall: 10}, {side: "e", at: 2}) // {cells: [[9, 2], [9, 3]], out: 1} */
export function gateCells({cx, cz, wall: W}, {side, at}) {
  const lo = [cx - W, cz - W], hi = [cx + W - 1, cz + W - 1];
  const cells = side === "e" ? [[hi[0], at], [hi[0], at + 1]] : side === "w" ? [[lo[0], at], [lo[0], at + 1]] : side === "n" ? [[at, lo[1]], [at + 1, lo[1]]] : [[at, hi[1]], [at + 1, hi[1]]];
  return {cells, out: {n: 0, e: 1, s: 2, w: 3}[side]};
}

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
 * @param {{gatesOpen?: boolean, hits?: Function}} [opt] - gatesOpen: the doors stand open (day); default true. hits: (x0, z0, x1, z1) whether a rectangle is being painted (default: all); cells outside it are skipped, not computed.
 *   laid: of a wall under way, how many blocks of wallLayModel the builders have laid (default: what the ring project's percent says).
 */
export function paintWall(put, town, ground, {gatesOpen = true, hits = () => true, laid} = {}) {
  if (!town.wall) return;
  if (town.wallUnderway) { paintWallLaid(put, town, ground, {hits, laid}); return; }
  const G = GROUND_Y, g = ringGeometry(town), stone = idOf("stone_brick"), gates = town.gates ?? [], manned = (town.guards ?? 0) > 0, passage = passageCells(town);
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
  for (const [x, z] of ringCells(g)) {
    if (!hits(x, z, x, z)) continue; // not being painted: skip before any work (the share of a cell is an angle)
    const k = g.depth(x, z);
    if (k >= WALL_DEPTH) continue; // checked first: the interior of the ring is most of this box, and building a key string for each of its cells made every column cost the whole ring
    const key = `${x},${z}`;
    if (k >= THICKNESS && !towerSpots.has(key)) continue;
    const tower = towerSpots.has(key), h = tower ? TOWER_H : WALL_H;
    if (passage.has(key)) { put(x, G + GATE_H + 1, z, stone); continue; } // the lintel, the wall's top course over the gate
    fill(put, x, G + 1, z, x, G + h, z, stone);
    if (manned && (k === 0 || tower)) { // the parapet: a merlon on every other outer cell, round the rim of a tower
      const rim = tower ? isRim(x, z, towerSpots) : true;
      if (rim && (x + z) % 2 === 0) put(x, G + h + 1, z, stone);
    }
  }
  // gates: castle doors (open by day, shut at night; a town with no guards leaves them shut), a path from the gate out to where the road stops
  for (const gt of gates) {
    const {cells, out} = gateCells(town, gt);
    placeDoor(put, cells, G + 1, out, gatesOpen && manned);
    const step = [[0, -1], [1, 0], [0, 1], [-1, 0]][out];
    for (const [x, z] of cells) for (let d = -THICKNESS; d <= APPROACH; d++) { put(x + step[0] * d, G, z + step[1] * d, idOf(trodden(town.biome))); }
  }
  if (manned) paintWalkAccess(put, town, g, gates);
}

/**
 * Pure function. The cells ("x,z") of every gate passage through the two rings of the wall.
 * @param {{cx: number, cz: number, wall: number, gates?: Array<{side: string, at: number}>}} town
 * @returns {Set<string>}
 * @example [...passageCells({cx: 0, cz: 0, wall: 10, gates: [{side: "e", at: 2}]})].sort().join(" ") // "8,2 8,3 9,2 9,3"
 */
export function passageCells(town) {
  const out = new Set();
  for (const gt of town.gates ?? []) for (const [x, z] of gateCells(town, gt).cells) for (let k = 0; k < THICKNESS; k++) { const [px, pz] = shifted(x, z, gt.side, k); out.add(`${px},${pz}`); }
  return out;
}

/** Memo of the unmanned finished wall in laying order, by the geometry it is drawn from (painting it is the expensive part). */
const LAY_MODELS = new Map();

/**
 * Query (runs the painter, memoised). The blocks of a wall under way in the order the builders lay them: round the ring clockwise from the north-west corner, each cell's column from the
 * ground up, the two rings of one place together course by course. A wall under way has no parapet, towers or stairs (they come with the guards, on a finished wall), and no approach path.
 *
 * @param {{id?: number, cx: number, cz: number, wall: number, gates?: object[]}} town @param {object} ground - makeGround result
 * @returns {{blocks: number[][], total: number}} blocks = [x, y, z, id]
 * @example wallLayModel({id: 0, cx: 0, cz: 0, wall: 12, gates: []}, {}).total > 100 // true
 */
export function wallLayModel(town, ground) {
  const key = `${town.id}|${town.wall}|${town.cx},${town.cz}|${JSON.stringify(town.gates ?? [])}`;
  if (LAY_MODELS.has(key)) return LAY_MODELS.get(key);
  const written = new Map(), geo = ringGeometry(town);
  paintWall((x, y, z, id) => { if (y > GROUND_Y) written.set(`${x},${y},${z}`, [x, y, z, id]); }, {...town, wallUnderway: false, guards: 0}, ground, {gatesOpen: true});
  const blocks = [...written.values()].filter(b => b[3] !== 0).sort((a, b) => geo.share(a[0], a[2]) - geo.share(b[0], b[2]) || a[1] - b[1] || a[0] - b[0] || a[2] - b[2]);
  const model = {blocks, total: blocks.length};
  LAY_MODELS.set(key, model);
  return model;
}

/**
 * Pure function. The blocks of a wall model where they stand in the world: on the varied land (a town with its own level `y`) every column of the ring is lifted to its own ground, as the wall is
 * painted (paint.js onGround); the flat Frontier's wall stands at the flat level and keeps them. The builders' ops are these cells.
 *
 * @param {number[][]} blocks - wallLayModel blocks [x, y, z, id] @param {{y?: number}} town @param {{heightAt: (x: number, z: number) => number}} ground - makeGround result
 * @returns {number[][]} [x, y, z, id]
 * @example liftWallBlocks([[3, GROUND_Y + 1, 4, 7]], {y: 45}, {heightAt: () => GROUND_Y + 6}) // [[3, GROUND_Y + 7, 4, 7]]
 * @example liftWallBlocks([[3, GROUND_Y + 1, 4, 7]], {}, {heightAt: () => GROUND_Y + 6}) // [[3, GROUND_Y + 1, 4, 7]] (the flat wall)
 */
export const liftWallBlocks = (blocks, town, ground) => (town.y === undefined ? blocks : blocks.map(b => [b[0], b[1] + ground.heightAt(b[0], b[2]) - GROUND_Y, b[2], ...b.slice(3)]));

/**
 * Pure function. How many blocks of a wall of `total` blocks are laid when the sim's stage or percent of the ring project is all that is known (the world generator, which has no builders).
 * @param {number} total @param {number} stage - 0..3 @param {number|undefined} pct - whole percent of the labour done, when the sim says
 * @returns {number}
 * @example wallLaidAt(1000, 1, 37) // 370
 * @example wallLaidAt(1000, 1, undefined) // 200
 */
export const wallLaidAt = (total, stage, pct) => Math.floor(total * builtShare(stage, pct));

/**
 * Pure function. The share (0..1 of the ring) the work face of a wall has reached with k blocks laid: the place round the ring of the last block laid (0 when none is).
 * @param {{blocks: number[][]}} model - wallLayModel result @param {{cx: number, cz: number, wall: number}} town @param {number} k
 * @returns {number}
 * @example wallSpan({blocks: [[0, 41, 0, 5], [3, 41, 0, 5]]}, {cx: 5, cz: 5, wall: 5}, 2) > wallSpan({blocks: [[0, 41, 0, 5], [3, 41, 0, 5]]}, {cx: 5, cz: 5, wall: 5}, 1) // true
 */
export function wallSpan(model, town, k) {
  const b = model.blocks[k - 1];
  return b ? ringGeometry(town).share(b[0], b[2]) : 0;
}

/**
 * Command. Paints a wall under way: the first `laid` blocks of its lay order, and the scaffold bays on the outer face just behind the work face. Without `laid` (the world generator) the
 * percent of the ring project says how many (wallLaidAt).
 * @param {Function} put @param {object} town @param {object} ground @param {{hits: Function, laid?: number}} opt - hits: (x0, z0, x1, z1) whether a rectangle is being painted
 */
function paintWallLaid(put, town, ground, {hits, laid}) {
  const model = wallLayModel(town, ground), k = laid ?? wallLaidAt(model.total, town.wallStage ?? 1, town.wallPct), g = ringGeometry(town), span = wallSpan(model, town, k);
  const passage = passageCells(town), isRoad = (x, z) => !!ground.road?.(x, z), done = new Set();
  for (let i = 0; i < k; i++) {
    const [x, y, z, id] = model.blocks[i];
    if (hits(x, z, x, z)) put(x, y, z, id);
    done.add(`${x},${z}`);
  }
  for (const key of done) {
    const [x, z] = key.split(",").map(Number), s = g.share(x, z);
    if (g.depth(x, z) !== 0 || s < span - BAY_SPAN || (x + z) % BAY_EVERY !== 0 || !hits(x - BAY_MARGIN, z - BAY_MARGIN, x + BAY_MARGIN, z + BAY_MARGIN)) continue;
    const side = g.side(x, z), corner = Math.min(Math.abs(x - g.lo[0]), Math.abs(x - g.hi[0])) < 2 && Math.min(Math.abs(z - g.lo[1]), Math.abs(z - g.hi[1])) < 2;
    if (!corner && wallBayFits(x, z, side, (a, b) => g.depth(a, b) >= 0 && g.depth(a, b) < THICKNESS && !passage.has(`${a},${b}`), isRoad)) paintWallScaffold(put, x, z, GROUND_Y + 1, GROUND_Y + WALL_H, side);
  }
}

/** Steps in a stair flight up to the wall walk: the walk is WALL_H blocks over the ground, one step per block. */
const FLIGHT = WALL_H;
/** Cells in from the outer face the wall, towers and gate towers reach: beyond this depth nothing of the wall is painted. */
const WALL_DEPTH = Math.max(THICKNESS, CORNER_TOWER, GATE_TOWER_DEPTH);

/**
 * Pure function (a generator). The cells [x, z] of a ring box within WALL_DEPTH of its outer edge, which is all the wall, towers and gate towers ever paint: the band, not the
 * whole box (the interior of a big ring is most of its cells, and every chunk column that meets the ring would walk them all).
 * @param {{lo: number[], hi: number[]}} g - ringGeometry result
 * @example [...ringCells({lo: [0, 0], hi: [9, 9]})].length // 100 - 4 * 4 = 84 with a WALL_DEPTH of 3 (cells within 3 of an edge: 10 x 10 minus the inner 4 x 4)
 */
function* ringCells({lo, hi}) {
  for (let z = lo[1]; z <= hi[1]; z++) {
    const edgeRow = z - lo[1] < WALL_DEPTH || hi[1] - z < WALL_DEPTH, innerFrom = lo[0] + WALL_DEPTH, innerTo = hi[0] - WALL_DEPTH; // inner cells: x in [innerFrom, innerTo]
    for (let x = lo[0]; x <= hi[0]; x++) { if (!edgeRow && x === innerFrom) x = Math.max(x, innerTo + 1); if (x <= hi[0]) yield [x, z]; }
  }
}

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
