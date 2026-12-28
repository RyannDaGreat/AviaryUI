/**
 * Column kit for hand-shaped Ages. A generator builds one chunk column at a time; every shape is clipped to the column, so the same
 * code runs for every column and the Age comes out whole. Shapes use inclusive integer cells in world coordinates (x east, y up, z south).
 */
import {CS, LEGACY_H, NO_GROUND, colIndex} from "../constants.js"; // an Age keeps the 2.1 column height (0..127) and has no deep band, unless its generator asks for a taller column (liminal levels)
import {blocks} from "../blocks.js";

const AIR = 0;
/** A cell counts as ground (for the `surf` map) when it holds a solid block that is not a plant. */
const isGround = id => id > 0 && blocks[id].solid && !blocks[id].leaf;

/**
 * Pure function. Clips an inclusive range [a, b] to [lo, hi]; returns null when nothing is left.
 *
 * @example clipRange(-5, 20, 0, 15) // [0, 15]
 * @example clipRange(20, 30, 0, 15) // null
 */
export function clipRange(a, b, lo, hi) {
  const s = Math.max(Math.min(a, b), lo), e = Math.min(Math.max(a, b), hi);
  return s <= e ? [s, e] : null;
}

/**
 * Pure function. Distance from point p to the segment a-b (all [x, y, z]).
 *
 * @example segmentDistance([0, 0, 0], [10, 0, 0], [5, 3, 0]) // 3
 */
export function segmentDistance(a, b, p) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / len2));
  return Math.hypot(a[0] + d[0] * t - p[0], a[1] + d[1] * t - p[1], a[2] + d[2] * t - p[2]);
}

/**
 * Command (allocates). A blank column with shape tools clipped to it.
 *
 * @param {number} cx - column x
 * @param {number} cz - column z
 * @param {number} [H] - column height in blocks (a multiple of CS); the 2.1 height by default, taller for the liminal levels
 * @returns {object} column: `out` (blocks), `surf`, `biomes`, `spawns`, bounds `x0 z0 x1 z1`, and the shape methods
 */
export function makeColumn(cx, cz, H = LEGACY_H) {
  const x0 = cx * CS, z0 = cz * CS, x1 = x0 + CS - 1, z1 = z0 + CS - 1;
  const out = new Uint16Array(CS * H * CS);
  const c = {out, surf: new Int32Array(CS * CS).fill(NO_GROUND), biomes: new Uint8Array(CS * CS), spawns: [], x0, z0, x1, z1, cx, cz};

  /** Query. Whether the inclusive world rectangle touches this column. */
  c.hits = (ax, az, bx, bz) => Math.max(ax, bx) >= x0 && Math.min(ax, bx) <= x1 && Math.max(az, bz) >= z0 && Math.min(az, bz) <= z1;
  /** Command. Writes one block (ignored outside the column or the height range). */
  c.set = (x, y, z, id) => { if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && y >= 0 && y < H) out[colIndex(x - x0, y, z - z0)] = id; };
  /** Query. The block at a world cell (-1 outside the column). */
  c.get = (x, y, z) => (x >= x0 && x <= x1 && z >= z0 && z <= z1 && y >= 0 && y < H) ? out[colIndex(x - x0, y, z - z0)] : -1;
  /** Command. Writes a block only where the current block is air. */
  c.setAir = (x, y, z, id) => { if (c.get(x, y, z) === AIR) c.set(x, y, z, id); };

  /** Command. Solid box from (ax, ay, az) to (bx, by, bz), inclusive; `id` 0 carves. */
  c.box = (ax, ay, az, bx, by, bz, id) => {
    const X = clipRange(ax, bx, x0, x1), Y = clipRange(ay, by, 0, H - 1), Z = clipRange(az, bz, z0, z1);
    if (!X || !Y || !Z) return;
    for (let y = Y[0]; y <= Y[1]; y++) for (let z = Z[0]; z <= Z[1]; z++) { const row = colIndex(0, y, z - z0) - 0; for (let x = X[0]; x <= X[1]; x++) out[row + x - x0] = id; }
  };
  /** Command. Box walls only (the inside keeps what it holds unless `inner` is given). */
  c.shell = (ax, ay, az, bx, by, bz, id, inner) => {
    c.box(ax, ay, az, bx, by, bz, id);
    const [lx, hx, lz, hz] = [Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz)];
    if (inner !== undefined) c.box(lx + 1, Math.min(ay, by) + 1, lz + 1, hx - 1, Math.max(ay, by) - 1, hz - 1, inner);
  };
  /** Command. Upright cylinder (filled disc over y0..y1). */
  c.disc = (px, pz, r, y0, y1, id) => {
    const X = clipRange(Math.floor(px - r), Math.ceil(px + r), x0, x1), Z = clipRange(Math.floor(pz - r), Math.ceil(pz + r), z0, z1), Y = clipRange(y0, y1, 0, H - 1);
    if (!X || !Z || !Y) return;
    for (let z = Z[0]; z <= Z[1]; z++) for (let x = X[0]; x <= X[1]; x++) if ((x - px) ** 2 + (z - pz) ** 2 <= r * r) for (let y = Y[0]; y <= Y[1]; y++) out[colIndex(x - x0, y, z - z0)] = id;
  };
  /** Command. Upright ring (r0 <= distance <= r1). */
  c.ring = (px, pz, r0, r1, y0, y1, id) => {
    const X = clipRange(Math.floor(px - r1), Math.ceil(px + r1), x0, x1), Z = clipRange(Math.floor(pz - r1), Math.ceil(pz + r1), z0, z1), Y = clipRange(y0, y1, 0, H - 1);
    if (!X || !Z || !Y) return;
    for (let z = Z[0]; z <= Z[1]; z++) for (let x = X[0]; x <= X[1]; x++) {
      const d2 = (x - px) ** 2 + (z - pz) ** 2;
      if (d2 >= r0 * r0 && d2 <= r1 * r1) for (let y = Y[0]; y <= Y[1]; y++) out[colIndex(x - x0, y, z - z0)] = id;
    }
  };
  /** Command. Ball of radius r. `only` (optional) is a predicate on the old block: the ball replaces only matching cells. */
  c.ball = (px, py, pz, r, id, only) => {
    const X = clipRange(Math.floor(px - r), Math.ceil(px + r), x0, x1), Z = clipRange(Math.floor(pz - r), Math.ceil(pz + r), z0, z1), Y = clipRange(Math.floor(py - r), Math.ceil(py + r), 0, H - 1);
    if (!X || !Z || !Y) return;
    for (let y = Y[0]; y <= Y[1]; y++) for (let z = Z[0]; z <= Z[1]; z++) for (let x = X[0]; x <= X[1]; x++) {
      if ((x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2 > r * r) continue;
      const i = colIndex(x - x0, y, z - z0);
      if (!only || only(out[i])) out[i] = id;
    }
  };
  /** Command. Round limb from point a to point b ([x, y, z]) with radius r. `only` as in ball. */
  c.tube = (a, b, r, id, only) => {
    const X = clipRange(Math.floor(Math.min(a[0], b[0]) - r), Math.ceil(Math.max(a[0], b[0]) + r), x0, x1);
    const Z = clipRange(Math.floor(Math.min(a[2], b[2]) - r), Math.ceil(Math.max(a[2], b[2]) + r), z0, z1);
    const Y = clipRange(Math.floor(Math.min(a[1], b[1]) - r), Math.ceil(Math.max(a[1], b[1]) + r), 0, H - 1);
    if (!X || !Z || !Y) return;
    for (let y = Y[0]; y <= Y[1]; y++) for (let z = Z[0]; z <= Z[1]; z++) for (let x = X[0]; x <= X[1]; x++) {
      if (segmentDistance(a, b, [x, y, z]) > r) continue;
      const i = colIndex(x - x0, y, z - z0);
      if (!only || only(out[i])) out[i] = id;
    }
  };
  /** Command. A thin line of blocks from a to b. */
  c.line = (a, b, id) => c.tube(a, b, 0.6, id);
  /** Command. Lowest-to-highest fill of a column x, z from y0 up to y1 with layers [[id, thickness], ...] counted from y1 down (the last id fills the rest). */
  c.layers = (x, z, y0, y1, layers) => {
    if (x < x0 || x > x1 || z < z0 || z > z1) return;
    let y = y1;
    for (let k = 0; k < layers.length && y >= y0; k++) {
      const [id, n] = layers[k], count = k === layers.length - 1 ? y - y0 + 1 : n;
      for (let j = 0; j < count && y >= y0; j++, y--) out[colIndex(x - x0, y, z - z0)] = id;
    }
  };
  /** Command. Records the ground height of every cell for the world map: call once when the column is done. */
  c.finish = () => {
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) for (let y = H - 1; y >= 0; y--) if (isGround(out[colIndex(x, y, z)])) { c.surf[z * CS + x] = y; break; }
    return {blocks: out, surf: c.surf, biomes: c.biomes, spawns: c.spawns};
  };
  return c;
}
