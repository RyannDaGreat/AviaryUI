/**
 * Far terrain meshes. Pure functions shared by the worker (which samples and meshes) and the tests.
 *
 * A cell is one box column: a flat top (the mean height of the land in it, sample.js) and walls down to its neighbours. Every vertex
 * carries two heights and two colours: the cell's own, and those of its parent (the cell of the next coarser level that holds it). The
 * vertex shader blends from the own values to the parent's by the vertex's distance from the camera (`morph` below), so at the outer
 * edge of a level its cells look exactly like the coarser level's cells: when a level moves, the cells handed between two levels look
 * the same on both sides, and no level step ever pops (geomorphing, as in "continuous distance-dependent level of detail", CDLOD).
 *
 * Walls: between two cells of a level, the top edge carries the higher cell's two heights, the lower edge the neighbour's two heights,
 * and both edges blend with the same factor (the factor is a function of the vertex position, and the two cells share the edge), so a
 * level is watertight at any blend. A wall is made only where it can face up (the cell may stand higher than its neighbour at some
 * blend); next to the loaded chunks every wall is made, because a wall's lower edge drops there (the chunk's real surface can lie lower
 * than the far cell, shaders in shader.js). At a level's outer edge the cells are fully blended to their parents, which the coarser
 * level draws unblended at its hole, so walls between levels use plain heights (no blend).
 *
 * Tops are not merged (Distant Horizons merges same-colour quads): a merged top meets the walls of its neighbours in the middle of its
 * edges (T-junctions), where rounding opens single-pixel cracks that blink as the camera moves; and a blending top must keep a vertex
 * per cell. Between levels, where cells of two sizes do meet in T-junctions, a wall is made even where the two sides stand level, and
 * the shader lowers every wall's foot by about a pixel, so the wall closes those cracks from behind.
 *
 * Vertex layout (VERTEX_BYTES): position f32 x3 (local to the level's first cell; y is the own height), alt f32 (the parent's height),
 * colour u8 x4 (own sRGB rgb; alpha = kind + 4 * bottom, bottom marks the lower edge of a wall), parent colour u8 x4 (parent sRGB rgb;
 * alpha = shade 0..255, ambient darkening), seam i8 x4 (outward normal x, z of a wall; direction along the wall toward its middle x, z;
 * all zero on tops).
 */

/** Cell kinds (low bits of the colour alpha). */
export const KIND = {LAND: 0, WATER: 1, ICE: 2};
/** Height of a still water surface above its block's y (mesher.js LIQUID_TOP): the far sea lines up with the near sea. */
export const WATER_TOP = 0.9;
/** Walls that end in nothing (the outer edge of the last level, always deep in the fog) reach this many cells down. */
const EDGE_SKIRT_CELLS = 1;
/** Bytes per vertex: position 12, alt 4, colour 4, parent colour 4, seam 4. */
export const VERTEX_BYTES = 28;
/** Shade of the lower edge of a wall (the foot of a step is darker, like the ambient occlusion of the near chunks). */
export const WALL_FOOT_SHADE = 0.72;
/** Walls by direction: outward normal (x, z), and the two horizontal ends of the wall in the cell's corners (0 or 1 on each axis), in front-face order. */
const WALLS = [
  {n: [1, 0], a: [1, 0], b: [1, 1]},
  {n: [-1, 0], a: [0, 1], b: [0, 0]},
  {n: [0, 1], a: [1, 1], b: [0, 1]},
  {n: [0, -1], a: [0, 0], b: [1, 0]},
];

/**
 * Pure function. Linear light to an sRGB byte.
 * @example toSrgbByte(0) // 0
 * @example toSrgbByte(1) // 255
 * @example toSrgbByte(0.2140) // 128
 */
export function toSrgbByte(v) {
  const c = Math.min(1, Math.max(0, v));
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
}

/**
 * Pure function. An sRGB byte to linear light.
 * @example srgbByteToLinear(255) // 1
 * @example srgbByteToLinear(128).toFixed(3) // "0.216"
 */
export function srgbByteToLinear(b) {
  const c = b / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/**
 * Pure function. Packs a linear colour as 0xRRGGBB in sRGB bytes.
 * @example packLinear([1, 0, 0]).toString(16) // "ff0000"
 * @example packLinear([0.2140, 0.2140, 0.2140]).toString(16) // "808080"
 */
export const packLinear = c => (toSrgbByte(c[0]) << 16) | (toSrgbByte(c[1]) << 8) | toSrgbByte(c[2]);

/**
 * Pure function. The blend factor of a vertex toward its parent: 0 inside `from`, 1 past `to` (Chebyshev distance from the camera in
 * blocks, the shape of a level's square). The shader (shader.js) computes the same.
 * @example morph(10, [20, 40]) // 0
 * @example morph(30, [20, 40]) // 0.5
 * @example morph(99, [20, 40]) // 1
 */
export const morph = (d, [from, to]) => Math.min(1, Math.max(0, (d - from) / (to - from)));

/**
 * Pure function. Whether a local cell lies in a hole [x0, z0, x1, z1).
 * @example inHole([2, 2, 4, 4], 3, 2) // true
 * @example inHole(null, 3, 2) // false
 */
export const inHole = (hole, x, z) => !!hole && x >= hole[0] && x < hole[2] && z >= hole[1] && z < hole[3];

/**
 * Pure function. The cells of an n x n grid in rings from the centre outward (index z * n + x), each ring in row order. The camera
 * stays near its level's centre, so drawing a level's cells in this order draws it about front to back: a cell hidden by a nearer one
 * fails the depth test before its fragment shader runs (the mountain fills the screen with far walls).
 *
 * @example [...centreOut(2)] // [0, 1, 2, 3] (one ring)
 * @example [...centreOut(4)].slice(0, 4) // [5, 6, 9, 10] (the middle 2 x 2 first)
 */
export function centreOut(n) {
  const ring = i => Math.max(Math.abs(2 * (i % n) + 1 - n), Math.abs(2 * Math.floor(i / n) + 1 - n));
  return Uint32Array.from({length: n * n}, (_, i) => i).sort((p, q) => ring(p) - ring(q) || p - q);
}
const CENTRE_OUT = new Map(); // n -> centreOut(n) (levels all have LEVEL_CELLS cells per side)

/**
 * Near-pure function (keeps the centre-out cell order per grid size in CENTRE_OUT). Builds the box-column mesh of one level, its cells
 * centre-out (`centreOut`).
 *
 * @param {{n: number, top: Float32Array, topRGB: Uint32Array, sideRGB: Uint32Array, kind: Uint8Array, shade: Float32Array}} grid - n x n cells, index z * n + x
 * @param {{top: Float32Array, topRGB: Uint32Array, sideRGB: Uint32Array}} parent - the same for each cell's parent (n * n; a level without one passes its own grid)
 * @param {number} cell - cell width in blocks
 * @param {number[]|null} hole - local cells left out [x0, z0, x1, z1)
 * @param {(x: number, z: number, dx: number, dz: number) => number} across - plain height of the land across an edge that leaves the grid
 *   or enters the hole (the neighbouring level), or NaN where there is none (the wall then hangs EDGE_SKIRT_CELLS deep)
 * @param {number[]|null} [seam] - local cells [x0, z0, x1, z1) that may border a loaded chunk column, less the inner square [ix0, iz0,
 *   ix1, iz1) that is masked once loaded (layout.js `seamOf`): every wall of the ring's cells is made
 * @returns {{pos: Float32Array, alt: Float32Array, col: Uint8Array, pcol: Uint8Array, seam: Int8Array, idx: Uint32Array, cells: number, quads: number, minY: number, maxY: number}}
 *
 * @example buildLevelMesh(oneCell(5), oneCell(5), 2, null, () => 3).quads // 5 (a top and four walls down to 3)
 * @example buildLevelMesh(oneCell(5), oneCell(5), 2, null, () => 9).quads // 1 (the land around is higher: no wall can face up)
 * @example buildLevelMesh(oneCell(5), oneCell(5), 2, null, () => 9, [0, 0, 1, 1, 0, 0, 0, 0]).quads // 5 (next to the chunks every wall is made)
 */
export function buildLevelMesh(grid, parent, cell, hole, across, seam = null) {
  const {n, top, topRGB, sideRGB, kind, shade} = grid;
  const at = (x, z) => z * n + x;
  const inside = (x, z) => x >= 0 && x < n && z >= 0 && z < n && !inHole(hole, x, z);
  const nearSeam = (x, z) => !!seam && x >= seam[0] - 1 && x < seam[2] + 1 && z >= seam[1] - 1 && z < seam[3] + 1 && !(x >= seam[4] + 1 && x < seam[6] - 1 && z >= seam[5] + 1 && z < seam[7] - 1);
  // pass 1: count quads (a top per cell, walls that can face up)
  const wallOf = (x, z, w) => {
    const ox = x + w.n[0], oz = z + w.n[1], c = at(x, z);
    if (inside(ox, oz)) {
      const o = at(ox, oz);
      return (nearSeam(x, z) || Math.max(top[c], parent.top[c]) > Math.min(top[o], parent.top[o])) ? {f: top[o], p: parent.top[o]} : null;
    }
    const h = across(x, z, w.n[0], w.n[1]);
    if (Number.isNaN(h)) return {f: top[c] - EDGE_SKIRT_CELLS * cell, p: parent.top[c] - EDGE_SKIRT_CELLS * cell, skirt: true};
    return (nearSeam(x, z) || Math.max(top[c], parent.top[c]) >= h) ? {f: h, p: h} : null; // level boundaries: also where level (closes T-junction pixels, see below)
  };
  let quads = 0, cells = 0;
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    if (!inside(x, z)) continue;
    cells++;
    quads++;
    for (const w of WALLS) if (wallOf(x, z, w)) quads++;
  }
  const pos = new Float32Array(quads * 12), alt = new Float32Array(quads * 4), col = new Uint8Array(quads * 16), pcol = new Uint8Array(quads * 16), seamA = new Int8Array(quads * 16), idx = new Uint32Array(quads * 6);
  let v = 0, q = 0, minY = Infinity, maxY = -Infinity;
  const vert = (x, y, z, a, rgb, prgb, code, sh, nx, nz, tx, tz) => {
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; alt[v] = a;
    col[v * 4] = rgb >> 16 & 255; col[v * 4 + 1] = rgb >> 8 & 255; col[v * 4 + 2] = rgb & 255; col[v * 4 + 3] = code;
    pcol[v * 4] = prgb >> 16 & 255; pcol[v * 4 + 1] = prgb >> 8 & 255; pcol[v * 4 + 2] = prgb & 255; pcol[v * 4 + 3] = Math.round(sh * 255);
    seamA[v * 4] = nx; seamA[v * 4 + 1] = nz; seamA[v * 4 + 2] = tx; seamA[v * 4 + 3] = tz;
    minY = Math.min(minY, y, a); maxY = Math.max(maxY, y, a);
    v++;
  };
  const quad = () => { const i = q * 6, b = q * 4; idx[i] = b; idx[i + 1] = b + 1; idx[i + 2] = b + 2; idx[i + 3] = b; idx[i + 4] = b + 2; idx[i + 5] = b + 3; q++; };
  if (!CENTRE_OUT.has(n)) CENTRE_OUT.set(n, centreOut(n));
  for (const c of CENTRE_OUT.get(n)) {
    const x = c % n, z = Math.floor(c / n);
    if (!inside(x, z)) continue;
    const t = top[c], pt = parent.top[c], k = kind[c], x0 = x * cell, z0 = z * cell, z1 = z0 + cell;
    const x1 = x0 + cell, rgb = topRGB[c], prgb = parent.topRGB[c], sh = shade[c];
    vert(x0, t, z0, pt, rgb, prgb, k, sh, 0, 0, 0, 0); vert(x0, t, z1, pt, rgb, prgb, k, sh, 0, 0, 0, 0);
    vert(x1, t, z1, pt, rgb, prgb, k, sh, 0, 0, 0, 0); vert(x1, t, z0, pt, rgb, prgb, k, sh, 0, 0, 0, 0);
    quad();
    for (const w of WALLS) {
      const b = wallOf(x, z, w);
      if (!b) continue;
      const [nx, nz] = w.n, ax = x0 + w.a[0] * cell, az = z0 + w.a[1] * cell, bx = x0 + w.b[0] * cell, bz = z0 + w.b[1] * cell;
      const tx = Math.sign(bx - ax), tz = Math.sign(bz - az), rgb = sideRGB[c], prgb = parent.sideRGB[c], foot = shade[c] * WALL_FOOT_SHADE;
      vert(ax, b.f, az, b.p, rgb, prgb, k + 4, foot, nx, nz, tx, tz); vert(ax, t, az, pt, rgb, prgb, k, shade[c], nx, nz, tx, tz);
      vert(bx, t, bz, pt, rgb, prgb, k, shade[c], nx, nz, -tx, -tz); vert(bx, b.f, bz, b.p, rgb, prgb, k + 4, foot, nx, nz, -tx, -tz);
      quad();
    }
  }
  if (q !== quads) throw new Error(`far terrain mesh: counted ${quads} quads, wrote ${q}`);
  return {pos, alt, col, pcol, seam: seamA, idx, cells, quads, minY, maxY};
}

/**
 * Pure function. The plain height of the coarser level's cell that lies across an edge leaving a level's grid (level L + 1 cells are
 * twice as wide and their grid is aligned with level L's edges).
 *
 * @param {{x0: number, z0: number}} fine - the level's place (global cell indices)
 * @param {{x0: number, z0: number, n: number, top: Float32Array}} coarse - the next level's place and tops
 * @param {number} x @param {number} z - local cell of the fine level @param {number} dx @param {number} dz - edge direction
 * @returns {number}
 *
 * @example coarseAcross({x0: -2, z0: -2}, {x0: -2, z0: -2, n: 4, top: new Float32Array(16).map((_, i) => i)}, 3, 0, 1, 0) // 7 (fine cell 2 across the edge is coarse cell 1, local column 3 of row 1)
 */
export function coarseAcross(fine, coarse, x, z, dx, dz) {
  const cx = Math.floor((fine.x0 + x + dx) / 2) - coarse.x0, cz = Math.floor((fine.z0 + z + dz) / 2) - coarse.z0;
  if (cx < 0 || cz < 0 || cx >= coarse.n || cz >= coarse.n) throw new Error(`far terrain: coarse cell ${cx},${cz} outside its level of ${coarse.n}`);
  return coarse.top[cz * coarse.n + cx];
}

/**
 * Pure function. The lowest top of the finer level's cells that touch an edge entering a level's hole (two fine cells per coarse edge).
 *
 * @param {{x0: number, z0: number}} coarseLevel - the level's place
 * @param {{x0: number, z0: number, n: number, top: Float32Array}} fine - the finer level's place and tops
 * @param {number} x @param {number} z - local cell of the coarse level @param {number} dx @param {number} dz - edge direction
 * @returns {number}
 *
 * @example fineAcross({x0: 0, z0: 0}, {x0: 2, z0: 0, n: 2, top: new Float32Array([7, 1, 3, 9])}, 0, 0, 1, 0) // 3 (fine cells 0 and 2 touch the edge)
 */
export function fineAcross(coarseLevel, fine, x, z, dx, dz) {
  const X = coarseLevel.x0 + x + dx, Z = coarseLevel.z0 + z + dz;
  const fx = 2 * X - fine.x0 + (dx < 0 ? 1 : 0), fz = 2 * Z - fine.z0 + (dz < 0 ? 1 : 0);
  const a = [fx, fz], b = dx !== 0 ? [fx, fz + 1] : [fx + 1, fz];
  const at = ([i, j]) => {
    if (i < 0 || j < 0 || i >= fine.n || j >= fine.n) throw new Error(`far terrain: fine cell ${i},${j} outside its level of ${fine.n}`);
    return fine.top[j * fine.n + i];
  };
  return Math.min(at(a), at(b));
}

/**
 * Pure function. Each cell's parent values: the cell of the coarser grid that holds it (that grid is sampled over its hole too).
 *
 * @param {{x0: number, z0: number, n: number}} fine - a level's grid
 * @param {{x0: number, z0: number, n: number, top: Float32Array, topRGB: Uint32Array, sideRGB: Uint32Array}} coarse - the next level's grid
 * @returns {{top: Float32Array, topRGB: Uint32Array, sideRGB: Uint32Array}} n * n each
 *
 * @example parentsOf({x0: 0, z0: 0, n: 2}, {x0: 0, z0: 0, n: 1, top: new Float32Array([7]), topRGB: new Uint32Array([1]), sideRGB: new Uint32Array([2])}).top // Float32Array [7, 7, 7, 7]
 */
export function parentsOf(fine, coarse) {
  const n = fine.n, out = {top: new Float32Array(n * n), topRGB: new Uint32Array(n * n), sideRGB: new Uint32Array(n * n)};
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const cx = Math.floor((fine.x0 + x) / 2) - coarse.x0, cz = Math.floor((fine.z0 + z) / 2) - coarse.z0;
    if (cx < 0 || cz < 0 || cx >= coarse.n || cz >= coarse.n) throw new Error(`far terrain: parent ${cx},${cz} outside its level of ${coarse.n}`);
    const i = z * n + x, j = cz * coarse.n + cx;
    out.top[i] = coarse.top[j]; out.topRGB[i] = coarse.topRGB[j]; out.sideRGB[i] = coarse.sideRGB[j];
  }
  return out;
}

/**
 * Pure function. A one-cell grid for examples and tests: top at `h`, grey.
 * @example oneCell(5).top[0] // 5
 */
export const oneCell = h => ({n: 1, top: new Float32Array([h]), topRGB: new Uint32Array([0x808080]), sideRGB: new Uint32Array([0x606060]), kind: new Uint8Array(1), shade: new Float32Array([1])});
