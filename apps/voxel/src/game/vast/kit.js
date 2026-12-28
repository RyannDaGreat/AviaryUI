/**
 * Kit of the big structures (vast/): a block writer over one column's array (the surface band or a deep slab, both in world coordinates),
 * the octagon distance that every built round-ish form uses (NO ROUND THINGS: forms are octagons and steps, never curves), and site grids.
 *
 * A structure is a pure function of (seed, its site): every column (and every deep slab) it touches runs the same drawing code, and the
 * writer drops each block that falls outside the column or the slab. So slabs and columns never depend on each other or on order.
 */
import {CS} from "../constants.js";
import {hash3, rng} from "../noise.js";
import {kindOf, partsOf} from "../multiblock/define.js";

/** cos(45°): the octagon distance weighs a diagonal step by this, so the octagon's eight sides are equally far from its middle. */
const DIAG = Math.SQRT1_2;

/**
 * Pure function. Octagon distance of an offset: the "radius" of the regular octagon (flat sides on the axes and the diagonals) through it.
 * A shape drawn with `d8(dx, dz) <= r` is an octagon of inradius r: a stepped octagon in blocks, never a circle.
 *
 * @param {number} dx @param {number} dz
 * @returns {number}
 * @example d8(10, 0) // 10
 * @example d8(10, 10) > 10 // true (a corner of the square lies outside the octagon of radius 10)
 * @example d8(7, 7) // 9.899494936611665
 */
export const d8 = (dx, dz) => Math.max(Math.abs(dx), Math.abs(dz), (Math.abs(dx) + Math.abs(dz)) * DIAG);

/**
 * Pure function. Angle of an offset in radians, 0 toward +x, PI / 2 toward +z, in [0, 2 PI).
 *
 * @example angleOf(1, 0) // 0
 * @example angleOf(0, 1) // 1.5707963267948966
 * @example angleOf(0, -1) // 4.71238898038469
 */
export const angleOf = (dx, dz) => { const a = Math.atan2(dz, dx); return a < 0 ? a + 2 * Math.PI : a; };

/**
 * Pure function. Smallest angle between two directions, 0..PI.
 *
 * @example angleGap(0.1, 2 * Math.PI - 0.1) // 0.2 (about)
 * @example angleGap(0, Math.PI) // 3.141592653589793
 */
export const angleGap = (a, b) => { const t = Math.abs(a - b) % (2 * Math.PI); return t > Math.PI ? 2 * Math.PI - t : t; };

/**
 * Pure function. Whether two boxes [x0, z0, x1, z1] (inclusive) overlap.
 *
 * @example boxesTouch([0, 0, 10, 10], [10, 10, 20, 20]) // true
 * @example boxesTouch([0, 0, 10, 10], [11, 0, 20, 10]) // false
 */
export const boxesTouch = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/**
 * Query. A block writer over the flat array of one column for world y in [y0, y1): index ((y - y0) * CS + z) * CS + x, which is the layout of
 * both the surface band (y0 = 0) and a deep slab. All coordinates are world coordinates; writes outside the column or the y range are dropped.
 * Same shape as the structures kit's builder (set, get, fill, hits, inside, mb), so `makeFrame` from structures/kit.js works on it.
 *
 * @param {Uint16Array} out - the column's blocks
 * @param {number} cx @param {number} cz - column coordinates
 * @param {number} y0 @param {number} y1 - the array's y range
 * @returns {object} writer: x0, z0, x1, z1, y0, y1, inside(x, z), set, get, fill, hits(rect), mb
 * @example // const w = columnWriter(new Uint16Array(16 * 16 * 64), 0, 0, -64, 0); w.set(3, -1, 4, 7); w.get(3, -1, 4) // 7
 */
export function columnWriter(out, cx, cz, y0, y1) {
  const x0 = cx * CS, z0 = cz * CS, x1 = x0 + CS - 1, z1 = z0 + CS - 1;
  const inside = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  const at = (x, y, z) => ((y - y0) * CS + (z - z0)) * CS + (x - x0);
  const set = (x, y, z, id) => { if (y >= y0 && y < y1 && inside(x, z)) out[at(x, y, z)] = id; };
  const get = (x, y, z) => (y >= y0 && y < y1 && inside(x, z) ? out[at(x, y, z)] : -1);
  /** Command. Fills an inclusive box (corners in any order); only cells where `only(oldId)` holds when given. */
  const fill = (xa, ya, za, xb, yb, zb, id, only) => {
    const ax = Math.max(Math.min(xa, xb), x0), bx = Math.min(Math.max(xa, xb), x1);
    const az = Math.max(Math.min(za, zb), z0), bz = Math.min(Math.max(za, zb), z1);
    const ay = Math.max(Math.min(ya, yb), y0), by = Math.min(Math.max(ya, yb), y1 - 1);
    for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) {
      let i = at(ax, y, z);
      for (let x = ax; x <= bx; x++, i++) if (!only || only(out[i])) out[i] = id;
    }
  };
  /** Command. Fills the cells y = ya..yb (inclusive) of one (x, z) with an id: the fast path for vertical runs. */
  const run = (x, ya, yb, z, id) => {
    if (!inside(x, z)) return;
    const a = Math.max(ya, y0), b = Math.min(yb, y1 - 1);
    for (let y = a, i = at(x, a, z); y <= b; y++, i += CS * CS) out[i] = id;
  };
  /** Command. Copies a whole generated column (the 2.1 layout of ages/kit.js: ((y * CS) + z) * CS + x for y from 0) into this writer's column, rows y0..y1 only. */
  const paste = src => {
    const rowSize = CS * CS, from = Math.max(y0, 0), to = Math.min(y1, src.length / rowSize);
    for (let y = from; y < to; y++) out.set(src.subarray(y * rowSize, (y + 1) * rowSize), at(x0, y, z0));
  };
  const hits = r => r[0] <= x1 && r[2] >= x0 && r[1] <= z1 && r[3] >= z0;
  /** Query. Whether the inclusive y range ya..yb meets this writer's rows. */
  const rows = (ya, yb) => yb >= y0 && ya < y1;
  /** Command. A multi-cell kind (doors; see multiblock/define.js) with its part (0, 0, 0) at (x, y, z) facing `facing`. */
  const mb = (key, x, y, z, facing, {variant = 0, open = 0} = {}) => { for (const [px, py, pz, id] of partsOf(kindOf(key), x, y, z, facing, variant, open)) set(px, py, pz, id); };
  return {x0, z0, x1, z1, y0, y1, inside, set, get, fill, run, paste, hits, rows, mb};
}

/**
 * Query (memoized per seed and kind). The site of a grid cell for a structure kind: `pick(seed, ix, iz, rnd)` decides (null for none), and the
 * answer is kept, because every column and slab of a site asks again. `rnd` is a generator seeded by the seed, the cell and the kind's salt.
 *
 * @param {{name: string, cell: number, salt: number, pick: Function}} kind
 * @returns {(seed: number, ix: number, iz: number) => (object|null)}
 */
export function siteGrid(kind) {
  const memo = new Map();
  return (seed, ix, iz) => {
    const key = `${seed}:${ix}:${iz}`;
    if (!memo.has(key)) memo.set(key, kind.pick(seed, ix, iz, rng(hash3(seed, ix, iz, kind.salt))));
    return memo.get(key);
  };
}

/**
 * Pure function. The grid cells [[ix, iz], ...] whose sites may reach a world box: the box grown by `reach` blocks.
 *
 * @param {number} cell @param {number} reach @param {number[]} box - [x0, z0, x1, z1]
 * @example cellsOver(1000, 0, [0, 0, 15, 15]) // [[0, 0]]
 * @example cellsOver(1000, 400, [0, 0, 15, 15]).length // 4
 */
export function cellsOver(cell, reach, box) {
  const out = [];
  for (let iz = Math.floor((box[1] - reach) / cell); iz <= Math.floor((box[3] + reach) / cell); iz++)
    for (let ix = Math.floor((box[0] - reach) / cell); ix <= Math.floor((box[2] + reach) / cell); ix++) out.push([ix, iz]);
  return out;
}

/**
 * Pure function. The nearest site of a kind to a point among the grid cells within `rings` rings, or null.
 *
 * @param {(ix: number, iz: number) => (object|null)} siteOf - site of a cell (with numeric `x`, `z`)
 * @param {number} cell @param {number} x @param {number} z @param {number} rings
 * @returns {object|null}
 * @example nearestSite((ix, iz) => ({x: ix * 100 + 50, z: iz * 100 + 50}), 100, 120, 10, 1) // {x: 150, z: 50}
 */
export function nearestSite(siteOf, cell, x, z, rings) {
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  let best = null, bestD = Infinity;
  for (let iz = cz - rings; iz <= cz + rings; iz++) for (let ix = cx - rings; ix <= cx + rings; ix++) {
    const s = siteOf(ix, iz);
    if (!s) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
}
