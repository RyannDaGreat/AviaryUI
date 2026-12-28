/**
 * Growing formations into a world: single spikes, clusters of mixed length, hanging and rising pairs, and columns where they meet.
 * Everything works through a small `ctx` ({get, set}) so the same code writes into a generated chunk column, a test grid or a live world.
 * `rnd` is a function returning floats in [0, 1) (callers pass a hash-seeded one so a place always grows the same way).
 */
import {ID, blocks} from "../blocks.js";
import {formationPieces, columnPieces, maxRoot, pieceKey, FULL} from "./shapes.js";

const AIR = 0;
/** Longest single formation in blocks, and the longest gap a column may fill. A column joins ceiling and floor when they are at most this far apart. */
export const MAX_LENGTH = 9, MAX_COLUMN_GAP = 7;
/** Chance a hanging formation also grows its rising partner, and chance a short gap becomes a column. */
const PARTNER_CHANCE = 0.55, COLUMN_CHANCE = 0.4;
/** Chance each of the eight cells around a spike grows a smaller sibling (when it has rock above), and how long a sibling is next to its parent (share). */
const SIBLING_CHANCE = 0.1, SIBLING_LENGTH = [0.25, 0.7];
/** Root widths (16ths) a formation may start with, thick to thin. */
const ROOTS = [16, 14, 12, 10, 8, 6, 4];
/** Horizontal offsets around a spike, and the pair of kinds per material: [down kind, up kind]. */
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const KINDS = {stone: ["stalac", "stalag"], ice: ["icicle", "icemound"]};

/** Pure function. Whether a block id is rock or ice a formation can hang from or stand on (opaque, solid, not a leaf or a formation piece). */
const isHost = id => id > AIR && blocks[id].opaque && blocks[id].solid && !blocks[id].leaf;

/**
 * Query. How many free cells there are from (x, y, z) in a direction (air cells in a row, up to `limit`).
 *
 * @param {{get: Function}} ctx
 * @param {number} dir - -1 down, 1 up
 * @returns {number}
 */
export function freeRun(ctx, x, y, z, dir, limit) {
  let n = 0;
  while (n < limit && ctx.get(x, y + dir * n, z) === AIR) n++;
  return n;
}

/**
 * Command. Writes a stack of pieces: `pieces` is [root, tip] pairs from the root cell outward, starting at (x, y, z) and going in `dir` (-1 hangs down).
 *
 * @param {object} ctx
 * @param {"stone"|"ice"} material
 * @param {Array<[number, number]>} pieces
 */
function writePieces(ctx, x, y, z, dir, material, pieces) {
  const kind = KINDS[material][dir < 0 ? 0 : 1];
  pieces.forEach(([root, tip], i) => ctx.set(x, y + dir * i, z, ID[pieceKey(kind, root, tip)]));
}

/**
 * Command. One formation of up to `length` blocks, as many as fit in the free air. Returns the length grown (0 when the first cell is taken or has no rock to hold it).
 *
 * @param {{get: Function, set: Function}} ctx
 * @param {number} x @param {number} y @param {number} z - the first (root) cell: air with rock directly above (hanging) or below (rising)
 * @param {{material: "stone"|"ice", down: boolean, length: number, root?: number, shape?: number}} o
 * @returns {number} blocks written
 */
export function growSpike(ctx, x, y, z, {material, down, length, root = FULL, shape = 0.8}) {
  const dir = down ? -1 : 1;
  if (!isHost(ctx.get(x, y - dir, z))) return 0;
  const len = freeRun(ctx, x, y, z, dir, Math.min(length, MAX_LENGTH));
  if (len < 1) return 0;
  writePieces(ctx, x, y, z, dir, material, formationPieces(len, Math.min(root, maxRoot(len)), shape));
  return len;
}

/**
 * Command. A cluster: the main spike plus smaller siblings around it wherever there is rock to hold them, plus (for hanging stone) a rising partner under
 * it, or a whole column when floor and ceiling are close.
 *
 * @param {{get: Function, set: Function}} ctx
 * @param {number} x @param {number} y @param {number} z - root cell of the main spike
 * @param {{material: "stone"|"ice", down: boolean, length: number, rnd: () => number, wet?: boolean}} o - `wet`: near water, so siblings and partners are likelier
 * @returns {number} blocks written in all
 */
export function growCluster(ctx, x, y, z, {material, down, length, rnd, wet = false}) {
  const dir = down ? -1 : 1;
  const gap = freeRun(ctx, x, y, z, dir, MAX_COLUMN_GAP + 1);
  const end = ctx.get(x, y + dir * gap, z);
  // ceiling and floor close together: sometimes they meet in a column
  if (gap >= 2 && gap <= MAX_COLUMN_GAP && isHost(end) && rnd() < COLUMN_CHANCE + (wet ? 0.2 : 0)) return growColumn(ctx, x, y, z, dir, gap, material, rnd);
  const root = ROOTS[Math.min(ROOTS.length - 1, Math.floor(rnd() * ROOTS.length * (length >= 5 ? 0.6 : 1)))];
  let total = growSpike(ctx, x, y, z, {material, down, length, root, shape: 0.55 + rnd() * 0.6});
  if (!total) return 0;
  // a partner on the other surface when there is room, about as long as this one
  const partnerRoom = gap - total;
  if (partnerRoom >= 2 && isHost(end) && rnd() < PARTNER_CHANCE + (wet ? 0.25 : 0)) {
    const len = Math.min(partnerRoom - 1, Math.max(1, Math.round(total * (0.4 + rnd() * 0.6))));
    total += growSpike(ctx, x, y + dir * (gap - 1), z, {material, down: !down, length: len, root: ROOTS[1 + Math.floor(rnd() * 3)], shape: 0.6 + rnd() * 0.5});
  }
  // siblings: shorter, thinner, only where the neighbouring cell has rock to hold them
  for (const [dx, dz] of AROUND) {
    if (rnd() >= SIBLING_CHANCE + (wet ? 0.15 : 0)) continue;
    const share = SIBLING_LENGTH[0] + rnd() * (SIBLING_LENGTH[1] - SIBLING_LENGTH[0]);
    const diag = dx !== 0 && dz !== 0 ? 0.7 : 1;
    total += growSpike(ctx, x + dx, y, z + dz, {material, down, length: Math.max(1, Math.round(length * share * diag)), root: ROOTS[2 + Math.floor(rnd() * 4)], shape: 0.6});
  }
  return total;
}

/**
 * Command. A column from the cell (x, y, z) across `gap` free cells to the host on the far side, flared at both ends.
 *
 * @param {number} dir - -1 when the root cell hangs from a ceiling (the column runs down), 1 when it stands on a floor
 * @returns {number} blocks written (the gap)
 */
function growColumn(ctx, x, y, z, dir, gap, material, rnd) {
  const shaft = 8 + 2 * Math.floor(rnd() * 3);
  const [down, up] = KINDS[material];
  const cells = columnPieces(gap, shaft);
  // columnPieces runs from the ceiling down; when we start from the floor read it the other way round
  const top = dir < 0 ? y : y + (gap - 1);
  cells.forEach((p, i) => ctx.set(x, top - i, z, ID[pieceKey(p.rise ? up : down, p.root, p.tip)]));
  return gap;
}

/** Curtain: cells along a wall, shortest and longest hem in blocks (a curtain piece is at least CURTAIN_MIN long so its root can be wide), and the wave of the hem. */
const CURTAIN_MIN = 3, CURTAIN_CELLS = [2, 6], HEM_WAVE = 0.9, HEM_SWING = 0.45;

/**
 * Command. A flowstone curtain or frozen fringe: a row of wide formations along a wall or an edge, with a wavy hem.
 *
 * @param {{get: Function, set: Function}} ctx
 * @param {number} x @param {number} y @param {number} z - first root cell
 * @param {[number, number]} along - step along the wall in (x, z), e.g. [1, 0]
 * @param {{material: "stone"|"ice", length: number, rnd: () => number}} o - `length`: the longest hem
 * @returns {number} blocks written
 */
export function growCurtain(ctx, x, y, z, along, {material, length, rnd}) {
  const cells = CURTAIN_CELLS[0] + Math.floor(rnd() * (CURTAIN_CELLS[1] - CURTAIN_CELLS[0] + 1)), phase = rnd() * Math.PI * 2;
  let total = 0;
  for (let i = 0; i < cells; i++) {
    const hem = length * (1 - HEM_SWING + HEM_SWING * Math.sin(phase + i * HEM_WAVE));
    total += growSpike(ctx, x + along[0] * i, y, z + along[1] * i, {material, down: true, length: Math.max(CURTAIN_MIN, Math.round(hem)), root: ROOTS[Math.floor(rnd() * 3)], shape: 0.5 + rnd() * 0.3});
  }
  return total;
}

/**
 * Query. Whether water lies within `radius` cells sideways and `depth` cells below (y included) of a cell: caves with a lake grow denser formations.
 *
 * @param {{get: Function}} ctx
 * @returns {boolean}
 */
export function lakeNear(ctx, x, y, z, radius, depth) {
  for (let dy = 0; dy <= depth; dy++) for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
    const id = ctx.get(x + dx, y - dy, z + dz);
    if (id > 0 && blocks[id].liquid === "water") return true;
  }
  return false;
}

/**
 * Query. A formation context over one generated column (a flat Uint16Array of CS x height x CS from y = 0, see constants.js): cells outside the column read as -1 (never air, never rock),
 * writes outside it are dropped, so a cluster stops at the edge of the column instead of crossing into a neighbour that is generated separately.
 *
 * @param {Uint16Array} out
 * @param {(x: number, y: number, z: number) => number} index - cell index (constants.js colIndex)
 * @param {number} size - CS, columns are size x size wide
 * @param {number} height - layers in the column (constants.js flatHeight)
 * @returns {{get: Function, set: Function}}
 */
export function columnContext(out, index, size, height) {
  const inside = (x, y, z) => x >= 0 && x < size && z >= 0 && z < size && y > 0 && y < height - 1;
  return {get: (x, y, z) => inside(x, y, z) ? out[index(x, y, z)] : -1, set: (x, y, z, id) => { if (inside(x, y, z)) out[index(x, y, z)] = id; }};
}
