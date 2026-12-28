/**
 * The yard round the giants' hall (the hall's frame: u east, v south, the door north): a stone path with a doormat, a pasture with a hay bed,
 * a table and a bench for the shepherd, boulders, clumps of tall grass, and the raised bed of the beanstalk behind the hall. Blocks are ordinary
 * craftable ones (stone brick, slate, fence, hay, dirt) plus the beanstalk's own (bean_leaf blades).
 */
import {ID} from "../blocks.js";
import {hash3, rng} from "../noise.js";
import {floorBook, table, bench} from "./hall.js";
import {HAY_AT, HAY_H, SHEEP_AT} from "./people.js";
import {STALK_AT} from "./site.js";

/** The pasture's fence (u0, v0, u1, v1) and the gap in its west side (v0, v1) where the giants and the sheep go in and out. */
export const PASTURE = {rect: [26, -14, 56, 24], gate: [4, 11], fenceH: 2};
/** The path to the door: half width, and where it starts (v). The doormat: width, depth, distance from the door. */
const PATH = {half: 4, from: -62}, MAT = {wide: 23, deep: 9, v: -45};
/** Boulders and grass clumps: how many, the ring they stand in (blocks from the hall's middle), the sizes. */
const SCATTER = {boulders: 7, clumps: 12, near: 44, far: 64, boulderR: [3, 6], bladeH: [5, 10], bladesPerClump: 4, clumpSpread: 2};
/** The raised bed of the stalk: radius of the earth and of the stone rim. */
const BED = {earth: 7.5, rim: 9};

/**
 * Command. A flat disc (or ring) of one block, as boxes (one per run of cells), written to a drawing list. A cell is in the disc when its
 * index is within r of (cx, cz) (give a half cell, like 10.5, to centre it on a 2 x 2 block).
 *
 * @param {{list: Array}} ops @param {number} cx @param {number} cz - middle, in cell indices @param {number} r - radius
 * @param {number} y0 @param {number} y1 - height range @param {number|Function} id @param {number} [inner] - radius of the hole of a ring
 */
export function disc(ops, cx, cz, r, y0, y1, id, inner = 0) {
  const inside = (x, z) => { const d = Math.hypot(x - cx, z - cz); return d <= r && d >= inner; };
  for (let z = Math.ceil(cz - r); z <= Math.floor(cz + r); z++) {
    let start = null;
    for (let x = Math.ceil(cx - r); x <= Math.floor(cx + r) + 1; x++) {
      const on = x <= Math.floor(cx + r) && inside(x, z);
      if (on && start === null) start = x;
      if (!on && start !== null) { ops.list.push([start, y0, z, x - 1, y1, z, id]); start = null; }
    }
  }
}

/**
 * Command. The yard: everything outside the hall's walls. `site.seed` places the boulders and the grass.
 *
 * @param {{list: Array, spawns: Array}} ops @param {object} f - ops frame at the middle of the hall @param {{x: number, z: number, L: number, rot: number, seed: number}} site
 */
export function drawYard(ops, f, site) {
  const L = site.L, rnd = rng(hash3(site.seed, 0, 0, 5));
  // the path (stone brick with a few slate tiles) and the doormat
  f.box(-PATH.half, L, PATH.from, PATH.half - 1, L, -33, (x, y, z) => (hash3(site.seed, x, y, z) % 5 ? ID.stone_brick : ID.slate_tile));
  floorBook(f, L, -Math.floor(MAT.wide / 2), MAT.v, MAT.wide, MAT.deep, ["HELLO"], ID.fluff_red);
  // the shepherd's table and bench
  table(f, L, 25, -26, 28, -18);
  bench(f, L, 30, -26, 32, -18);
  // the pasture: a fence round it with a gap for the gate, and the hay bed
  const [u0, v0, u1, v1] = PASTURE.rect, [g0, g1] = PASTURE.gate, fh = L + PASTURE.fenceH;
  f.box(u0, L + 1, v0, u1, fh, v0, ID.fence); f.box(u0, L + 1, v1, u1, fh, v1, ID.fence); f.box(u1, L + 1, v0, u1, fh, v1, ID.fence);
  f.box(u0, L + 1, v0, u0, fh, g0 - 1, ID.fence); f.box(u0, L + 1, g1 + 1, u0, fh, v1, ID.fence);
  f.box(HAY_AT[0] - 2, L + 1, HAY_AT[1] - 5, HAY_AT[0] + 2, L + HAY_H, HAY_AT[1] + 4, ID.hay_bale);
  for (const [u, v] of SHEEP_AT) f.spawn("sheep", u, L + 1, v);
  // boulders and clumps of tall grass in a ring round the hall, never in the pasture or on the path
  const free = (u, v, pad) => !(u > u0 - pad && u < u1 + pad && v > v0 - pad && v < v1 + pad) && !(Math.abs(u) < PATH.half + pad && v < 0) && !(Math.abs(u - STALK_AT[0]) < BED.rim + pad && Math.abs(v - STALK_AT[1]) < BED.rim + pad);
  const ring = pad => { for (;;) { const a = rnd() * Math.PI * 2, d = SCATTER.near + rnd() * (SCATTER.far - SCATTER.near), u = Math.round(Math.cos(a) * d), v = Math.round(Math.sin(a) * d); if (free(u, v, pad)) return [u, v]; } };
  for (let i = 0; i < SCATTER.boulders; i++) {
    const [u, v] = ring(SCATTER.boulderR[1]), r = SCATTER.boulderR[0] + Math.floor(rnd() * (SCATTER.boulderR[1] - SCATTER.boulderR[0] + 1)), [cx, cz] = f.at(u, v);
    for (let dy = 0; dy <= r; dy++) disc(ops, cx, cz, Math.sqrt(Math.max(0, r * r - dy * dy)) * 1.1, L + dy, L + dy, dy === r || dy === r - 1 ? ID.mossy_brick : (x, y, z) => (hash3(site.seed, x, y, z) % 3 ? ID.stone : ID.slate));
  }
  for (let i = 0; i < SCATTER.clumps; i++) {
    const [u, v] = ring(SCATTER.clumpSpread + 1);
    for (let k = 0; k < SCATTER.bladesPerClump; k++) {
      const du = Math.floor(rnd() * (2 * SCATTER.clumpSpread + 1)) - SCATTER.clumpSpread, dv = Math.floor(rnd() * (2 * SCATTER.clumpSpread + 1)) - SCATTER.clumpSpread;
      f.box(u + du, L + 1, v + dv, u + du, L + SCATTER.bladeH[0] + Math.floor(rnd() * (SCATTER.bladeH[1] - SCATTER.bladeH[0] + 1)), v + dv, ID.bean_leaf);
    }
  }
  // the raised bed of the stalk: earth inside a rim of stone brick (the stalk itself is drawn by giants/kind.js from its foot at STALK_AT)
  const [bx, bz] = f.at(...STALK_AT);
  disc(ops, bx + 0.5, bz + 0.5, BED.rim, L + 1, L + 1, ID.stone_brick, BED.earth + 0.5);
  disc(ops, bx + 0.5, bz + 0.5, BED.earth, L, L, ID.tilled);
}
