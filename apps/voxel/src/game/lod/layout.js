/**
 * Far terrain level layout: a stack of square grids of cells (a clipmap). Level L has cells BASE_CELL * 2^L blocks wide; every level
 * is centred near the camera, snapped so that its edges lie on the cell grid of the next coarser level, and the coarser level leaves a
 * hole exactly where the finer one is. All functions here are pure; the worker (sampling, meshing) and the main thread (when to
 * rebuild) both use them.
 *
 * A level keeps its place while the eye stays within SNAP_KEEP cells of its centre (hysteresis): an eye that wanders around a snapping
 * line does not move the level back and forth. Each level also has a morph range (the distances over which its cells blend into their
 * parents, mesh.js) and a seam ring (its cells that may border loaded chunk columns).
 *
 * Coordinates: a level's `x0`, `z0` are cell indices on the global grid of its cell size (world x = x0 * cell), `n` cells per side.
 * Hole, seam and border coordinates are local cell indices (0 .. n - 1).
 *
 * Toward cube worlds: nothing here knows about the world's y or the planet's shape. A level is a 2D grid of heights on a plane;
 * a cube world face would run its own stack in its face's (u, v) coordinates, with heights measured along the face normal (see index.js).
 */
import {CS} from "../constants.js";

/** Width of the finest cells in blocks (the owner asked for 2x2, 4x4, 8x8 levels). */
export const BASE_CELL = 2;
/** Cells per side of a level. Must be a multiple of 4: the level's centre is snapped to two of its cells, and its half width must be even so its edge lands on the coarser grid. */
export const LEVEL_CELLS = 64;
/**
 * Fewest cells between a level's hole and its outer edge. Below 2 the snapping slack (the finer level may sit up to SNAP_SLACK coarse cells
 * off centre) could push the hole through the edge; 8 keeps every ring at least 8 cells wide, so the morph band has room.
 */
export const MIN_RING = 8;
/** A level stays where it is while the eye is within this many of its cells from its centre on both axes (a fresh snap puts it within 1). */
export const SNAP_KEEP = 1.5;
/** Coarse cells the finer level may sit off the coarse level's centre (SNAP_KEEP fine cells plus SNAP_KEEP coarse cells), rounded up. */
const SNAP_SLACK = 3;
/** The seam rectangle reaches this many columns past the loaded square: the square moves a column at a time, a level only when it snaps. */
export const SEAM_MARGIN_COLUMNS = 3;
/** The inner square of the seam ring lies this many columns inside the loaded square's half width (which counts COVER_EXTRA_COLUMNS past the meshed columns, lod/index.js), and the ring centre may stand SEAM_STEP_COLUMNS off. */
const SEAM_INNER_COLUMNS = 5;
/** The seam rectangle's centre moves in steps of this many columns (fewer remeshes; the margin covers the step). */
const SEAM_STEP_COLUMNS = 2;
/**
 * Cells of room between a level's edge (wherever hysteresis lets it stand) and its morph range: the strip handed between two levels when
 * one moves is a coarse cell wide, and the camera may move on while the new build is on its way.
 */
const MORPH_MARGIN_CELLS = 2;
/** Morph range of a level that blends into nothing (the last level): far past any distance. */
export const NO_MORPH = [1e30, 2e30];

/**
 * Pure function. Rounds up to a multiple of 4.
 * @example ceil4(5) // 8
 * @example ceil4(64) // 64
 */
export const ceil4 = v => Math.ceil(v / 4) * 4;

/**
 * Pure function. The cell index of a level's first cell on one axis: the level's centre is the even cell boundary nearest the eye, so the
 * level's edge is a multiple of two cells, which is one cell of the next coarser level.
 *
 * @param {number} eye - eye coordinate in blocks
 * @param {number} cell - cell width in blocks
 * @param {number} n - cells per side (multiple of 4)
 * @returns {number} first cell index
 *
 * @example snapOrigin(0, 2, 64) // -32 (cells -32 .. 31, blocks -64 .. 63)
 * @example snapOrigin(3, 2, 64) // -30 (the centre moved to block 4)
 * @example snapOrigin(-100, 16, 8) // -10 (centre at block -96)
 */
export function snapOrigin(eye, cell, n) {
  return 2 * Math.round(eye / (2 * cell)) - n / 2;
}

/**
 * Pure function. `snapOrigin` with hysteresis: the old first cell while the eye is within SNAP_KEEP cells of the old centre.
 * @example keepOrigin(1.9, 2, 64, -32) // -32 (a fresh snap gives -30; the eye is 0.95 cells from the old centre)
 * @example keepOrigin(3.5, 2, 64, -32) // -30 (1.75 cells away: snaps anew)
 * @example keepOrigin(3.5, 2, 64, undefined) // -30
 */
export function keepOrigin(eye, cell, n, old) {
  if (old !== undefined && Math.abs((old + n / 2) * cell - eye) <= SNAP_KEEP * cell) return old;
  return snapOrigin(eye, cell, n);
}

/**
 * Pure function. The seam ring in blocks: [x0, z0, x1, z1) holds every column that can be loaded while this layout stands, with margin;
 * the inner square [ix0, iz0, ix1, iz1) lies so deep in the loaded square that its far land is masked once the chunks are in (its cells
 * need no walls for the seam). Returns [x0, z0, x1, z1, ix0, iz0, ix1, iz1].
 * @param {number} eyeX @param {number} eyeZ - eye in blocks @param {number} cover - half width of the loaded square in blocks
 * @example seamBox(0, 0, 144) // [-192, -192, 192, 192, -64, -64, 64, 64] (144 + 3 columns out, 144 - 5 columns in, centred on an even column)
 */
export function seamBox(eyeX, eyeZ, cover) {
  const step = SEAM_STEP_COLUMNS * CS, half = cover + SEAM_MARGIN_COLUMNS * CS, inner = Math.max(0, cover - SEAM_INNER_COLUMNS * CS);
  const cx = Math.round(eyeX / step) * step, cz = Math.round(eyeZ / step) * step;
  return [cx - half, cz - half, cx + half, cz + half, cx - inner, cz - inner, cx + inner, cz + inner];
}

/**
 * Pure function. A level's part of a seam ring in its local cells [x0, z0, x1, z1, ix0, iz0, ix1, iz1), or null when they do not meet
 * (the inner square may come out empty: ix0 >= ix1).
 * @example seamOf({cell: 16, x0: -4, z0: -4, n: 8}, [-32, -32, 32, 32, -16, -16, 16, 16]) // [2, 2, 6, 6, 3, 3, 5, 5]
 * @example seamOf({cell: 16, x0: 10, z0: 10, n: 8}, [-32, -32, 32, 32, -16, -16, 16, 16]) // null
 */
export function seamOf(level, box) {
  const lo = (b, o) => Math.max(0, Math.floor(b / level.cell) - o), hi = (b, o) => Math.min(level.n, Math.ceil(b / level.cell) - o);
  // the inner square counts only cells wholly inside it
  const ilo = (b, o) => Math.max(0, Math.ceil(b / level.cell) - o), ihi = (b, o) => Math.min(level.n, Math.floor(b / level.cell) - o);
  const r = [lo(box[0], level.x0), lo(box[1], level.z0), hi(box[2], level.x0), hi(box[3], level.z0), ilo(box[4], level.x0), ilo(box[5], level.z0), ihi(box[6], level.x0), ihi(box[7], level.z0)];
  return r[0] < r[2] && r[1] < r[3] ? r : null;
}

/**
 * Pure function. The levels needed to draw far land out to `distance` blocks around the eye.
 *
 * Every level has LEVEL_CELLS cells per side, except where more are needed: a level must hold its finer level plus MIN_RING cells all
 * round; the level whose cells are as wide as a chunk column (or the widest below that) must reach past the loaded columns (`cover`),
 * so the edge of the loaded land always falls on cell edges that line up with column edges (the seam walls live on cell edges); the
 * last level is cut down to just past `distance`.
 *
 * Morph range of level L: its cells blend fully into their parents from (n/2 - SNAP_KEEP - MORPH_MARGIN_CELLS) cells on (always inside its
 * edge), and not at all within the finer level's farthest edge plus MORPH_MARGIN_CELLS of its cells, so at every level boundary, and in
 * the strip two levels hand over when one moves, the finer side shows exactly the coarser side's cells.
 *
 * @param {number} eyeX @param {number} eyeZ - eye position in blocks
 * @param {number} distance - far view distance in blocks (> 0)
 * @param {number} cover - half width in blocks of the square of loaded chunk columns around the eye
 * @param {Array|null} [prev] - the layout in use (its levels keep their place under hysteresis)
 * @returns {Array<{level: number, cell: number, x0: number, z0: number, n: number, seam: number[]|null, morph: number[]}>}
 *
 * @example levelLayout(0, 0, 512, 128).map(l => [l.cell, l.n]) // [[2, 64], [4, 64], [8, 64], [16, 64], [32, 52]]
 * @example levelLayout(0, 0, 300, 128).map(l => [l.cell, l.n]) // [[2, 64], [4, 64], [8, 64], [16, 52]]
 * @example levelLayout(0, 0, 512, 128)[1].morph // [71, 114] (level 0 reaches 64 + 3 blocks at most, plus two cells; level 1 is all parent from 28.5 of its 4-block cells)
 */
export function levelLayout(eyeX, eyeZ, distance, cover, prev = null) {
  const out = [], box = seamBox(eyeX, eyeZ, cover);
  for (let level = 0; ; level++) {
    const cell = BASE_CELL * 2 ** level, fine = out[level - 1];
    const contain = fine ? ceil4(fine.n / 2 + 2 * (MIN_RING + SNAP_SLACK)) : 4;
    const columnLevel = cell <= CS && cell * 2 > CS;
    const full = Math.max(LEVEL_CELLS, contain, columnLevel ? ceil4(2 * (cover / cell + SNAP_SLACK)) : 0);
    const last = full * cell / 2 >= distance + cell;
    const n = last ? Math.max(contain, ceil4(2 * (distance / cell + 1))) : full;
    const old = prev?.[level]?.cell === cell && prev[level].n === n ? prev[level] : null;
    const spec = {level, cell, x0: keepOrigin(eyeX, cell, n, old?.x0), z0: keepOrigin(eyeZ, cell, n, old?.z0), n};
    spec.seam = seamOf(spec, box);
    const m1 = (n / 2 - SNAP_KEEP - MORPH_MARGIN_CELLS) * cell, m0 = fine ? (fine.n / 2 + SNAP_KEEP + MORPH_MARGIN_CELLS) * fine.cell : m1 / 2;
    spec.morph = last ? NO_MORPH : [m0, m1];
    out.push(spec);
    if (last) return out;
  }
}

/**
 * Pure function. How far the square of a level reaches from a point inside it: the distance to its nearest edge (the radius of the
 * biggest circle round the point that the level fills). Negative outside the square.
 * @param {{cell: number, x0: number, z0: number, n: number}} level
 * @param {number} x @param {number} z - point in blocks
 * @example edgeReach({cell: 2, x0: -32, z0: -32, n: 64}, 0, 0) // 64
 * @example edgeReach({cell: 2, x0: -32, z0: -32, n: 64}, 10, -4) // 54
 */
export const edgeReach = (level, x, z) => {
  const x0 = level.x0 * level.cell, z0 = level.z0 * level.cell, e = level.n * level.cell;
  return Math.min(x - x0, x0 + e - x, z - z0, z0 + e - z);
};

/**
 * Pure function. The hole a level leaves for its finer level, in this level's local cells: [x0, z0, x1, z1) or null for level 0.
 *
 * @param {Array<{cell: number, x0: number, z0: number, n: number}>} layout
 * @param {number} level
 * @returns {number[]|null}
 *
 * @example holeOf(levelLayout(0, 0, 512, 128), 1) // [16, 16, 48, 48]
 * @example holeOf(levelLayout(0, 0, 512, 128), 0) // null
 */
export function holeOf(layout, level) {
  if (level === 0) return null;
  const me = layout[level], fine = layout[level - 1], k = me.cell / fine.cell;
  const hx = fine.x0 / k - me.x0, hz = fine.z0 / k - me.z0, hn = fine.n / k;
  return [hx, hz, hx + hn, hz + hn];
}

/**
 * Pure function. Whether two layouts put a level in the same place with the same size and seam (its grid and mesh would be the same).
 * @example sameLevel({cell: 2, x0: 0, z0: 0, n: 64, seam: null}, {cell: 2, x0: 0, z0: 0, n: 64, seam: null}) // true
 * @example sameLevel({cell: 2, x0: 0, z0: 0, n: 64, seam: [0, 0, 4, 4, 1, 1, 3, 3]}, {cell: 2, x0: 0, z0: 0, n: 64, seam: [0, 0, 4, 5, 1, 1, 3, 3]}) // false
 * @example sameLevel({cell: 2, x0: 0, z0: 0, n: 64}, undefined) // false
 */
export const sameLevel = (a, b) => !!a && !!b && a.cell === b.cell && a.x0 === b.x0 && a.z0 === b.z0 && a.n === b.n && String(a.seam) === String(b.seam);

/**
 * Pure function. Whether two layouts put a level's grid in the same place (its samples can be kept as they are).
 * @example samePlace({cell: 2, x0: 0, z0: 0, n: 64, seam: [0, 0, 1, 1]}, {cell: 2, x0: 0, z0: 0, n: 64, seam: null}) // true
 */
export const samePlace = (a, b) => !!a && !!b && a.cell === b.cell && a.x0 === b.x0 && a.z0 === b.z0 && a.n === b.n;

/**
 * Pure function. Whether two layouts are the same.
 * @example sameLayout(levelLayout(0, 0, 512, 128), levelLayout(0, 0, 512, 128)) // true
 * @example sameLayout(null, []) // false
 */
export const sameLayout = (a, b) => !!a && !!b && a.length === b.length && a.every((l, i) => sameLevel(l, b[i]));

/**
 * Pure function. Which levels of `next` need a new mesh compared with `prev`: a level whose place or seam changed, whose finer level
 * moved (its hole moved), or that became or stopped being the last level (its outer walls change). A coarser level that moved changes
 * nothing here: parents and outer walls read its cells, and a cell's samples do not depend on where its level stands.
 *
 * @param {Array|null} prev @param {Array} next - layouts
 * @returns {number[]} level indices
 *
 * @example changedLevels(null, levelLayout(0, 0, 100, 48)) // [0, 1]
 * @example changedLevels(levelLayout(0, 0, 512, 128), levelLayout(0, 0, 512, 128)) // []
 * @example changedLevels(levelLayout(0, 0, 512, 128), levelLayout(3, 0, 512, 128)) // [0, 1] (level 0 snapped to block 4, so level 1's hole moved)
 */
export function changedLevels(prev, next) {
  const out = [];
  for (let l = 0; l < next.length; l++) {
    const moved = !sameLevel(prev?.[l], next[l]);
    const holeMoved = l > 0 && !samePlace(prev?.[l - 1], next[l - 1]);
    const lastChanged = (l === next.length - 1) !== (l === (prev?.length ?? 0) - 1);
    if (moved || holeMoved || lastChanged) out.push(l);
  }
  return out;
}
