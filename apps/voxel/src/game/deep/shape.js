/**
 * The shape of the deep: classifies every cell of a window (a slab plus padding, the column plus a ring of one) into air, water, lava or a
 * kind of rock. No block ids yet (paint.js chooses those). Everything here is a pure function of the world position, so a cell comes out the
 * same in any slab.
 *
 * Cave layers (all but the underworld) carve caverns and worm tunnels out of coarse 3D noise (fields.js), with the numbers of the province
 * (provinces.js). Near each boundary between two layers a floor of rock closes the caves, except at the openings of a dry layer. Caves of the
 * top layer fade in below y -8, so the surface band's floor is not a flat ceiling. Shafts (shafts.js), mine galleries (mine.js) and skylights
 * of the underworld roof cut through. Then each cave layer's liquid table fills every cave cell below it (water, or lava in the Basalt Deep).
 */
import {latticeWindow, sampleLattice, columnOf, columnValue} from "./fields.js";
import {PAD, SIDE, CAVE_LAYERS, AREA, ctxIndex, FEATURES} from "./column.js";
import {shaftCell, SHAFT_AIR} from "./shafts.js";
import {galleryCell} from "./mine.js";
import {inSpire} from "./underworld.js";
import {smoothstep, lerp} from "../noise.js";
import {biomeOf, spanAt, spanWeight, BIOME_EDGE} from "./biomes/index.js";
import {CS} from "../constants.js";

/** Cell codes of the shape mask. Codes from ROCK up are solid. */
export const AIR = 0, WATER = 1, LAVA = 2, ROCK = 3, ISLAND = 4, RIB = 5, BEDROCK = 6;
/** Pure function. Whether a mask code is solid. @example isSolidCode(ROCK) // true @example isSolidCode(WATER) // false */
export const isSolidCode = c => c >= ROCK;

/** Field scales in blocks [x, y, z]: big caverns, detail, and the two fields whose zero sets cross in worm tunnels. */
const SCALE_CAVERN = [96, 44, 96], SCALE_DETAIL = [28, 20, 28], SCALE_TUNNEL = [64, 40, 64];
/** Weights of the big cavern field and the detail field in the cavern value. */
const CAVERN_W = 0.72, DETAIL_W = 0.28;
/** Tunnel value gain (tunnel values are small squares; this puts them on the cavern scale). */
const TUNNEL_GAIN = 12;
/** Floor between layers: half thickness (blocks) of the closing band at a boundary, how strongly it closes, and how much of that is left at an opening. */
const SEP_HALF = 10, SEP_GAIN = 1.6, SEP_OPEN = 0.15;
/** Caves of the top layer fade in between these heights (y): none above the first, full strength below the second. */
const TOP_FADE = [-8, -30], TOP_FADE_GAIN = 1.4;
/** Index of the layers with their own rules. */
const FLOODED = 0, BASALT = 3;
/** Shafts reach no deeper than this (blocks under y 0; see shafts.js BOTTOM). */
const SHAFT_DEEPEST = -112;
const MINE = FEATURES.indexOf("mine");

/**
 * Pure function. The cave value of a cave layer at a cell from the field values (air where it is above 0, before the floors between layers).
 *
 * @param {number} a @param {number} b @param {number} t1 @param {number} t2 - field values in [-1, 1]
 * @param {number} cave @param {number} tunnel - the province numbers
 * @returns {number}
 * @example caveValue(0.9, 0.9, 1, 1, 0.2, 0) > 0 // true (a cavern)
 * @example caveValue(-0.5, -0.5, 1, 1, 0.2, 0) > 0 // false (rock)
 * @example caveValue(-0.5, -0.5, 0, 0, 0.2, 0.1) > 0 // true (on a tunnel line)
 */
export function caveValue(a, b, t1, t2, cave, tunnel) {
  const c = a * CAVERN_W + b * DETAIL_W - cave;
  const t = (tunnel * tunnel - (t1 * t1 + t2 * t2)) * TUNNEL_GAIN;
  return Math.max(c, t);
}

/**
 * Pure function. How strongly the floor between two layers closes a cell at height y: the boundaries above and below it, with their openings.
 *
 * @param {number} y @param {number} upper - the boundary over this layer (y; 0 for the top layer: no floor there) @param {number} lower - the layer's bottom (y)
 * @param {boolean} openAbove - the floor at `upper` has an opening here @param {boolean} openBelow - the floor at `lower` has one
 * @returns {number} the amount to take off the cave value
 * @example closing(-160, -100, -160, false, false) // SEP_GAIN (right on a closed floor)
 * @example closing(-130, -100, -160, false, false) // 0 (between the floors)
 */
export function closing(y, upper, lower, openAbove, openBelow) {
  let s = 0;
  if (upper < 0) s = Math.max(s, (openAbove ? SEP_OPEN : 1) * (1 - smoothstep(0, SEP_HALF, Math.abs(y - upper))));
  s = Math.max(s, (openBelow ? SEP_OPEN : 1) * (1 - smoothstep(0, SEP_HALF, Math.abs(y - lower))));
  return SEP_GAIN * s;
}

/**
 * Query (reads the seeded noise). Classifies the window y in [wy0, wy1) of a column into mask codes.
 *
 * @param {{seed: number, N: object}} D @param {object} ctx - column.js columnContext
 * @param {number} wy0 @param {number} wy1
 * @param {Uint8Array|null} [bio] - written when given: the underground biome code of every cell (biomes/index.js; 0 none), same index as the mask
 * @returns {Uint8Array} codes, index ((y - wy0) * SIDE + (z + PAD)) * SIDE + (x + PAD)
 */
export function classify(D, ctx, wy0, wy1, bio = null) {
  const WH = wy1 - wy0, mask = new Uint8Array(SIDE * SIDE * WH), {x0, z0} = ctx;
  const caves = wy1 > ctx.minBottom - SEP_HALF; // some cell of the window lies above the underworld
  let win, fa, fb, ft1, ft2, ca, cb, ct1, ct2;
  if (caves) {
    win = latticeWindow(-PAD, -PAD, wy0, CS - 1 + PAD, CS - 1 + PAD, wy1 - 1);
    fa = sampleLattice(D.N.cav.n3, ...SCALE_CAVERN, win, x0, z0); fb = sampleLattice(D.N.det.n3, ...SCALE_DETAIL, win, x0, z0);
    ft1 = sampleLattice(D.N.tun1.n3, ...SCALE_TUNNEL, win, x0, z0); ft2 = sampleLattice(D.N.tun2.n3, ...SCALE_TUNNEL, win, x0, z0);
    ca = new Float32Array(win.ny); cb = new Float32Array(win.ny); ct1 = new Float32Array(win.ny); ct2 = new Float32Array(win.ny);
  }
  for (let z = -PAD; z < CS + PAD; z++) for (let x = -PAD; x < CS + PAD; x++) {
    const k = ctxIndex(x, z), wx = x0 + x, wz = z0 + z, uwTop = ctx.bound[(CAVE_LAYERS - 1) * AREA + k];
    if (caves) { columnOf(fa, win, x, z, ca); columnOf(fb, win, x, z, cb); columnOf(ft1, win, x, z, ct1); columnOf(ft2, win, x, z, ct2); }
    const shafts = ctx.shafts.length ? ctx.shafts : null, mine = ctx.feature[FLOODED * AREA + k] === MINE, ribs = ctx.ribs[k];
    const bc = ctx.bio, spans = bc.start[k] < bc.start[k + 1]; // any biome over this cell at all
    for (let y = wy0; y < wy1; y++) {
      const m = ((y - wy0) * SIDE + (z + PAD)) * SIDE + (x + PAD), bi = spans ? spanAt(bc, k, y) : -1, bb = bi < 0 ? null : biomeOf(bc.code[bi]);
      if (bio && bb) bio[m] = bc.code[bi];
      if (y < uwTop) { mask[m] = underworldCode(ctx, k, wx, y, wz, ribs); continue; }
      let l = 0;
      while (l < CAVE_LAYERS - 1 && y < ctx.bound[l * AREA + k]) l++;
      const i = l * AREA + k, top = l === 0 ? 0 : ctx.bound[(l - 1) * AREA + k], bw = bb ? spanWeight(bc, bi, y, BIOME_EDGE) : 0;
      const cave = bb?.cave === undefined ? ctx.cave[i] : lerp(ctx.cave[i], bb.cave, bw), tunnel = bb?.tunnel === undefined ? ctx.tunnel[i] : lerp(ctx.tunnel[i], bb.tunnel, bw);
      let v = caveValue(columnValue(ca, win, y), columnValue(cb, win, y), columnValue(ct1, win, y), columnValue(ct2, win, y), cave, tunnel);
      const plan = bb ? ctx.plans[bc.code[bi]] : null;
      if (bb?.shaper) v = bb.shaper(v, wx, y, wz, bw, bc, bi, D, plan, k);
      v -= (bb?.floors ? 1 - bw : 1) * closing(y, top, ctx.bound[i], l > 0 && ctx.open[i - AREA] === 1, ctx.open[i] === 1 || (l === BASALT && ctx.hole[k] > 0));
      if (l === FLOODED) v -= TOP_FADE_GAIN * (1 - smoothstep(TOP_FADE[0], TOP_FADE[1], y));
      let code = v > 0 ? AIR : ROCK;
      if (l === BASALT && y < uwTop + ctx.hole[k]) code = AIR;
      if (l === FLOODED && !bb?.keepsMinesOut?.(plan, k)) { // a biome with a `keepsMinesOut(plan, k)` hook (the show cave's hall) has no mine shafts or galleries through it
        if (shafts && y >= SHAFT_DEEPEST && shafts.some(s => shaftCell(s, wx, y, wz) === SHAFT_AIR)) code = AIR;
        if (mine && galleryCell(D.seed, wx, y, wz)) code = AIR;
      }
      if (code === AIR && bb?.pool && y <= bc.mid[bi] + (typeof bb.pool.top === "function" ? bb.pool.top(plan, k) : bb.pool.top)) code = bb.pool.liquid === "lava" ? LAVA : WATER;
      if (code === AIR && y <= tableAt(ctx.table[i], ctx.bound[i], bb?.dry ? bw * (bb.dry === true ? 1 : bb.dry) : 0)) code = l === BASALT ? LAVA : WATER;
      mask[m] = code;
    }
  }
  return mask;
}

/**
 * Pure function. The height of a layer's liquid table at a cell after a biome with `dry` has lowered it: the table moves toward the layer's bottom
 * by the share `dry`, and at 1 it is gone (-Infinity).
 *
 * @param {number} table - the layer's table here (y, -Infinity when none) @param {number} bottom - the layer's bottom here (y) @param {number} dry - 0..1
 * @returns {number}
 * @example tableAt(-100, -160, 0) // -100 (no biome: the table as it is)
 * @example tableAt(-100, -160, 0.5) // -130
 * @example tableAt(-100, -160, 1) // -Infinity
 */
export const tableAt = (table, bottom, dry) => dry === 0 || table === -Infinity ? table : dry >= 1 ? -Infinity : bottom + (table - bottom) * (1 - dry);

/**
 * Pure function of the column context. The mask code of an underworld cell (see underworld.js for the parts).
 *
 * @param {object} ctx @param {number} k - context index @param {number} wx @param {number} y @param {number} wz @param {number[][]|null} ribs
 * @returns {number}
 */
export function underworldCode(ctx, k, wx, y, wz, ribs) {
  if (y <= ctx.bedrock[k]) return BEDROCK;
  if (y <= ctx.bed[k]) return ROCK;
  if (y >= ctx.roof[k]) return ctx.hole[k] ? AIR : ROCK;
  if (y <= ctx.land[k]) return ISLAND;
  if (ribs) for (const [lo, hi] of ribs) if (y >= lo && y <= hi) return RIB;
  for (const s of ctx.spires) if (inSpire(s, wx, y, wz, ctx.bed[k], ctx.roof[k])) return RIB;
  if (y <= ctx.sea[k]) return ctx.water[k] ? WATER : LAVA;
  if (ctx.fall[k]) return LAVA;
  return AIR;
}

/** Pure function. Index of a mask cell. @example maskIndex(-1, -1, 0, 0, 1) // 0 */
export const maskIndex = (x, y, z, wy0) => ((y - wy0) * SIDE + (z + PAD)) * SIDE + (x + PAD);
