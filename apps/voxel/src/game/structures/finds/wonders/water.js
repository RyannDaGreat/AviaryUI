/**
 * Water wonders: four kinds of waterfall (a plunge fall into a deep round pool, a ribbon fall off a needle of rock, a cascade down four shelves,
 * a curtain fall with a cave behind the sheet) and the rapids (a ridge with a stepped channel of fast water that carries swimmers and boats).
 *
 * Each type is a pure `layout`: a function of a local cell (u, v) that says how tall the rock is there (blocks above the ground level L),
 * which liquid and block spans sit in it, and what is carved out. Local u runs across the water, v along the way it runs (the fall side is +v).
 * One drawer turns a layout into blocks, and the tests (tests/waterfalls.mjs) read the same layouts to prove that no liquid is left to leak.
 * Liquid levels follow the sim (sim.js): a flowing cell is fed from above (level 7) or from a supported neighbour one level higher, so a channel
 * runs 7, 6, 5 ... along its length and a source never stands beside air.
 */
import {
  ID, BIOME, columnPlan, localFrame, toLocal, turnsOf, unit, valueNoise, rockPalette, rockAt, biomeOf, footing, clearSoft, blockPart, yardPart,
} from "./shared.js";

/** Blocks that a bluff clears above its top (trees and plants), and how far a hard clear (water cells, the cave) cuts the natural ground above it. */
const CLEAR_SOFT = 8, CLEAR_HARD = 14;
/** How far a yard blends back into the natural ground (blocks), and how much it clears above itself. */
const YARD_BLEND = 3, YARD_CLEAR = 4;
/** Slopes of a bluff lose up to this many blocks of height to noise (so the outline is not a clean ramp). */
const ROUGH = 1.6;
/** Biomes where a spring can run: not desert, mesa or crater. */
const SPRING_BIOMES = [BIOME.FLATS, BIOME.WOODS, BIOME.NEEDLE, BIOME.FROST, BIOME.PEAKS, BIOME.TAIGA, BIOME.BLOOM, BIOME.WEALD, BIOME.DELL, BIOME.GLADE];
/** Pure function. The block id of water at a level. @example WATER_ID(7) === ID.water_7 // true */
const WATER_ID = level => ID[`water_${level}`];

/**
 * Pure function. Height of a slope that starts at `height` and loses `slope` blocks for every cell of `over` past its edge (nothing lost inside the edge).
 *
 * @example slopeDown(18, 0, 1.2) // 18
 * @example slopeDown(18, 5, 1.2) // 12
 * @example slopeDown(18, -3, 1.2) // 18
 */
export const slopeDown = (height, over, slope) => Math.floor(height - Math.max(0, over) * slope);

/**
 * Pure function. A rock bluff's height above the ground at a cell: a flat top out to `pw` across and `pd` back from the face, then slopes down.
 *
 * @param {{H: number, pw: number, pd: number, side: number, back: number}} B - top height, plateau half width, plateau depth, side slope, back slope
 * @param {number} au - |u|
 * @param {number} dv - blocks behind the face (0 at the face)
 * @example bluffTop({H: 18, pw: 3, pd: 3, side: 1.2, back: 1}, 0, 2) // 18
 * @example bluffTop({H: 18, pw: 3, pd: 3, side: 1.2, back: 1}, 8, 0) // 12
 * @example bluffTop({H: 18, pw: 3, pd: 3, side: 1.2, back: 1}, 0, 13) // 8
 */
export const bluffTop = (B, au, dv) => Math.min(slopeDown(B.H, au - B.pw, B.side), slopeDown(B.H, dv - B.pd, B.back));

/** Pure function. A cell of a layout: rock to `top`, a block `skin` on it, then `spans` [[y0, y1, id]] (relative to L, in order), the `carve` span [y0, y1] cleared to air. */
const cell = (top, skin, spans = [], carve = null, hard = spans.length > 0 || !!carve) => ({top, skin, spans, carve, hard});

/**
 * Pure function. The cells of a round pool: whether (u, v) lies in the pool of radius r around (0, pv).
 *
 * @example inPool(0, 4, 4, 5) // true
 * @example inPool(4, 4, 4, 3) // false
 */
export const inPool = (u, v, pv, r) => Math.hypot(u, v - pv) <= r;

/** Pure function. The spans of a pool of `depth` water blocks whose surface is the ground level (relative y 0). @example poolSpans(3) // [[-2, 0, ID.water_8]] */
export const poolSpans = depth => [[1 - depth, 0, ID.water_8]];

/* ---------------- falls from a bluff: plunge and ribbon ---------------- */

/**
 * Pure function. The layout of a fall over a bluff: a spring pond on the plateau, a stream of `sw` cells each side of the middle over the lip, one
 * sheet of falling water down the face and a round pool at the foot.
 *
 * @param {{H: number, pw: number, pd: number, side: number, back: number, face: number, sw: number, pool: number, depth: number}} B - bluff (see bluffTop); face = local v of the rock face; sw = stream half width; pool = pool radius; depth = pool depth
 * @param {object} spec - for the noise of the outline
 * @returns {(u: number, v: number) => object|null} the cell at a local (u, v)
 * @example bluffFall({H: 18, pw: 3, pd: 3, side: 1.2, back: 1, face: 4, sw: 1, pool: 5, depth: 3}, {seed: 1})(0, 5).spans[1] // [1, 18, ID.water_7]: the sheet at the foot of the face
 */
export function bluffFall(B, spec) {
  const pv = B.face + B.pool;
  return (u, v) => {
    const au = Math.abs(u), ahead = v - B.face;
    if (ahead > 0) {
      const pooled = inPool(u, v, pv, B.pool), sheet = ahead === 1 && au <= B.sw;
      if (!pooled && !sheet) return null;
      return cell(0, ID.stone, [...(pooled ? poolSpans(B.depth) : []), ...(sheet ? [[1, B.H, ID.water_7]] : [])], null, true);
    }
    const dv = -ahead, wobble = au > B.pw ? Math.floor(valueNoise(spec, 11, u, v, 5) * 2) : 0;
    let top = bluffTop(B, au, dv + wobble);
    if (top < B.H) top -= Math.floor(unit(spec, 12, u, 0, v) * ROUGH);
    if (top < 1) return null;
    const spans = [];
    if (top === B.H && au <= B.sw && dv === 0) spans.push([B.H, B.H, ID.water_7]);
    else if (top === B.H && au <= B.pw - 1 && dv >= 1 && dv <= B.pd - 1) spans.push([B.H - 1, B.H - 1, ID.clay], [B.H, B.H, ID.water_8]);
    return cell(top, ID.grass, spans);
  };
}

const PLUNGE = {reach: 24, H: 18, pw: 3, pd: 3, side: 1.2, back: 1, face: 4, sw: 1, pool: 5, depth: 3};
const RIBBON = {reach: 20, H: 32, pw: 2, pd: 2, side: 2.6, back: 2.4, face: 3, sw: 0, pool: 3, depth: 3};

/** Pure function. The yard in front of a bluff fall: flat ground the pool is dug into. */
const bluffYard = B => [-(B.pool + 3), B.face + 1, B.pool + 3, B.face + 2 * B.pool + 3];

/* ---------------- cascade ---------------- */

const CASCADE = {reach: 26, drop: 4, shelves: 4, length: 5, ch: 1, pw: 3, pd: 3, side: 1.3, back: 1.1, face: -4, pool: 4, depth: 2};

/**
 * Pure function. The layout of the cascade: the plateau (a spring pond), then `shelves - 1` rock shelves each `length` cells long and `drop`
 * lower than the one behind, a channel `2 ch + 1` wide on every shelf (levels 7, 6, 5, 4, 3 along it), a sheet of falling water from each shelf to the next and a pool at the foot.
 *
 * @example cascadeLayout(CASCADE, {seed: 1})(0, CASCADE.face + 1).spans[0] // [12, 16, ID.water_7]: the first fall, from the lip at 16 to the first shelf at 12
 */
export function cascadeLayout(C, spec) {
  const H = C.drop * C.shelves, topOf = k => H - C.drop * k, last = C.shelves - 1, pv = C.face + C.length * last + 1 + C.pool - 1;
  return (u, v) => {
    const au = Math.abs(u), w = v - C.face, k = w <= 0 ? 0 : Math.ceil(w / C.length);
    if (k > last) {
      const pooled = inPool(u, v, pv, C.pool), sheet = w === C.length * last + 1 && au <= C.ch;
      if (!pooled && !sheet) return null;
      return cell(0, ID.stone, [...(pooled ? poolSpans(C.depth) : []), ...(sheet ? [[1, topOf(last), ID.water_7]] : [])], null, true);
    }
    const Hk = topOf(k), wobble = au > C.pw ? Math.floor(valueNoise(spec, 13, u, v, 5) * 2) : 0;
    let top = k === 0 ? bluffTop({H: Hk, pw: C.pw, pd: C.pd, side: C.side, back: C.back}, au, -w + wobble) : slopeDown(Hk, au - C.pw, C.side);
    if (top < Hk) top -= Math.floor(unit(spec, 14, u, 0, v) * ROUGH);
    if (top < 1) return null;
    const spans = [];
    if (k === 0 && top === Hk) {
      if (w === 0 && au <= C.ch) spans.push([Hk, Hk, ID.water_7]);
      else if (au <= C.pw - 1 && -w >= 1 && -w <= C.pd - 1) spans.push([Hk - 1, Hk - 1, ID.clay], [Hk, Hk, ID.water_8]);
    } else if (k > 0 && top === Hk && au <= C.ch) {
      const j = w - C.length * (k - 1); // 1..length along the shelf
      spans.push(j === 1 ? [Hk, topOf(k - 1), ID.water_7] : [Hk, Hk, WATER_ID(8 - j)]);
    }
    return cell(top, k === 0 ? ID.grass : ID.mossstone, spans);
  };
}

/* ---------------- curtain fall ---------------- */

const CURTAIN = {reach: 24, H: 12, pw: 9, pd: 9, side: 1.5, back: 1.2, face: -3, sw: 4, cave: 6, caveDepth: 6, pondHalf: 6, pondDeep: 6, poolHalf: 4.6, depth: 2};

/**
 * Pure function. Whether a cell lies in the cave behind the curtain: a room `cave` half wide and `caveDepth` deep behind the face, rounded at the back.
 *
 * @param {number} au - |u|
 * @param {number} dv - blocks behind the face
 * @example inCave(0, 0, 6, 6) // true (the open front)
 * @example inCave(6, 6, 6, 6) // false (the rounded corner)
 */
export const inCave = (au, dv, half, deep) => au <= half && dv >= 0 && dv <= deep && (dv <= deep / 2 || (au / half) ** 2 + ((dv - deep / 2) / (deep / 2)) ** 2 <= 1);

/**
 * Pure function. The layout of the curtain fall: a wide bluff whose roof overhangs a cave, a spring pond on the roof, a wide sheet of falling
 * water in front of the cave mouth, and a pool in a flat yard. The sheet is narrower than the cave, so a walker goes in beside it.
 *
 * @example curtainLayout(CURTAIN, {seed: 1})(0, CURTAIN.face + 1).spans[1] // [1, 12, ID.water_7]
 */
export function curtainLayout(C, spec) {
  return (u, v) => {
    const au = Math.abs(u), ahead = v - C.face;
    if (ahead > 0) {
      const pooled = Math.hypot(u / C.poolHalf, (ahead - 1) / C.poolHalf) <= 1, sheet = ahead === 1 && au <= C.sw;
      if (!pooled && !sheet) return null;
      return cell(0, ID.stone, [...(pooled ? poolSpans(C.depth) : []), ...(sheet ? [[1, C.H, ID.water_7]] : [])], null, true);
    }
    const dv = -ahead, wobble = au > C.pw ? Math.floor(valueNoise(spec, 15, u, v, 5) * 2) : 0;
    let top = bluffTop(C, au, dv + wobble);
    if (top < C.H) top -= Math.floor(unit(spec, 16, u, 0, v) * ROUGH);
    if (top < 1) return null;
    const spans = [];
    if (top === C.H && au <= C.sw && dv === 0) spans.push([C.H, C.H, ID.water_7]);
    else if (top === C.H && au <= C.pondHalf && dv >= 1 && dv <= C.pondDeep) spans.push([C.H - 1, C.H - 1, ID.clay], [C.H, C.H, ID.water_8]);
    const carve = top === C.H && inCave(au, dv, C.cave, C.caveDepth) ? [1, C.H - 3] : null;
    return cell(top, ID.grass, spans, carve);
  };
}

/** Pure function. The things inside the curtain's cave: [u, y, v, id] (a chest at the back, lamps and mushrooms on the floor). */
const curtainDecor = C => {
  const back = C.face - C.caveDepth + 1;
  return [[0, 1, back, ID.vault_chest], [-3, 1, back, ID.lantern], [3, 1, back, ID.lantern], [-5, 1, C.face - 3, ID.glowcap], [5, 1, C.face - 3, ID.glowcap], [-2, 1, C.face - 1, ID.moss_patch], [2, 1, C.face - 2, ID.moss_patch]];
};

/* ---------------- rapids ---------------- */

const RAPIDS = {reach: 23, steps: 9, half: 2, bank: 4, head: 4, dam: 5, shift: 5, boulder: 0.7, pool: 4, depth: 2};

/**
 * Pure function. The layout of the rapids: a ridge along v with a channel `2 half + 1` wide that drops one block every two cells, `steps` times.
 * Water two blocks deep: the lower layer is level 7 (fed from above), the surface runs 7, 6 and a level 5 cell that hangs over the next
 * step (where the water shoots off the ledge, fast). A spring pool feeds the top; the foot runs into a pool at ground level. Boulders sit in the channel.
 *
 * @param {{steps: number, half: number, bank: number, head: number, dam: number, shift: number, boulder: number}} R
 * @example rapidsLayout(RAPIDS, {seed: 1})(0, 3 - RAPIDS.shift).spans // the lower and the upper layer of the second step
 */
export function rapidsLayout(R, spec) {
  const N = R.steps, end = 2 * N, tread = s => Math.floor(Math.max(0, s) / 2);
  const bed = s => N - tread(s) - 1, bankTop = s => bed(s) + 3;
  /** Pure function. Water span list of the channel at distance s along it. */
  const channel = s => {
    if (s < 0) return [[N, N + 1, ID.water_8]];
    const k = tread(s), even = s % 2 === 0, spans = [[N - k, N - k, ID.water_7], [N - k + 1, N - k + 1, WATER_ID(even ? 7 : 6)]];
    if (even && s >= 2) spans.push([N - k + 2, N - k + 2, ID.water_5]);
    return spans;
  };
  return (u, v) => {
    const au = Math.abs(u), s = v + R.shift;
    if (s >= end) {
      const pooled = inPool(u, s, end + 2, R.pool), foot = s === end && au <= R.half;
      if (!pooled) return null;
      return cell(0, ID.stone, [...poolSpans(R.depth), ...(foot ? [[1, 1, ID.water_7], [2, 2, ID.water_5]] : [])], null, true);
    }
    if (s < -R.dam - N - 3) return null;
    const along = s < -R.dam ? bankTop(0) - (-R.dam - s) : bankTop(s), across = au > R.bank ? along - (au - R.bank) : along;
    const inChannel = au <= R.half && s >= -R.head && s <= end - 1;
    if (inChannel) {
      const k = tread(s), boulder = s % 2 === 1 && s > 0 && au <= 1 && unit(spec, 60 + k, 0, 0, 0) < R.boulder && Math.floor(unit(spec, 80 + k, 0, 0, 0) * 3) - 1 === u;
      const spans = boulder ? [[N - k, N - k + 2, ID.stone]] : channel(s);
      return cell(bed(s), s < 0 ? ID.clay : ID.gravel, spans, null, true);
    }
    const top = Math.floor(across - (across < along ? unit(spec, 81, u, 0, v) * 0.8 : 0));
    return top < 1 ? null : cell(top, ID.grass, [], null, au <= R.bank + 1);
  };
}

/* ---------------- drawing ---------------- */

/**
 * Command. Draws one layout cell into a column: rock up to the top with its skin (a footing below down to the old ground), the spans in order, then the carve.
 *
 * @param {object} b - column builder
 * @param {object} spec
 * @param {object} palette - rock palette
 * @param {number} L - ground level; the cell's relative y is added to it
 * @param {number} x @param {number} z - the cell
 * @param {{top: number, skin: number, spans: number[][], carve: number[]|null, hard: boolean}} c
 */
function drawCell(b, spec, palette, L, x, z, c) {
  const roof = L + c.top;
  if (c.top > 0) {
    footing(b, x, L, z, ID.stone);
    for (let y = L; y <= roof; y++) b.set(x, y, z, y === roof ? c.skin : c.skin === ID.grass && y >= roof - 2 ? ID.dirt : rockAt(palette, spec, x, y, z));
    if (c.hard) b.fill(x, roof + 1, z, x, roof + CLEAR_HARD, z, 0, id => id !== 0);
    else clearSoft(b, x, z, roof + 1, roof + CLEAR_SOFT);
  }
  for (const [y0, y1, id] of c.spans) b.fill(x, L + y0, z, x, L + y1, z, id);
  if (c.carve) b.fill(x, L + c.carve[0], z, x, L + c.carve[1], z, 0);
}

/**
 * Query. Plans a water wonder from its layout: flat yards first (the pools are dug into them), then the layout cell by cell, then the decor.
 *
 * @param {object} gen
 * @param {object} spec
 * @param {{reach: number, layout: Function, yards: number[][], decor?: number[][]}} def - yards and decor in local coordinates [u0, v0, u1, v1] and [u, y, v, id]
 */
function planWater(gen, spec, def) {
  const rot = turnsOf(spec), frame = localFrame(spec, rot), palette = rockPalette(biomeOf(gen, spec)), L = spec.L;
  const yards = def.yards.map(([u0, v0, u1, v1]) => yardPart(frame.rect(u0, v0, u1, v1), L, YARD_BLEND, YARD_CLEAR));
  const decor = (def.decor ?? []).map(([u, y, v, id]) => blockPart(frame.wx(u, v), L + y, frame.wz(u, v), id));
  const draw = (b, x, z) => {
    const [u, v] = toLocal(x - spec.x, z - spec.z, rot), c = def.layout(u, v);
    if (c) drawCell(b, spec, palette, L, x, z, c);
  };
  return columnPlan(spec, def.reach, draw, decor, yards);
}

/** Pure function. The layouts of the water wonders by key, for the tests and for the plans below. @param {object} spec */
export const WATER_LAYOUTS = {
  plunge_falls: spec => ({reach: PLUNGE.reach, layout: bluffFall(PLUNGE, spec), yards: [bluffYard(PLUNGE)]}),
  ribbon_fall: spec => ({reach: RIBBON.reach, layout: bluffFall(RIBBON, spec), yards: [bluffYard(RIBBON)]}),
  cascade: spec => ({reach: CASCADE.reach, layout: cascadeLayout(CASCADE, spec), yards: [[-(CASCADE.pool + 3), CASCADE.face + CASCADE.length * (CASCADE.shelves - 1) + 1, CASCADE.pool + 3, CASCADE.face + CASCADE.length * (CASCADE.shelves - 1) + 2 * CASCADE.pool + 2]]}),
  curtain_falls: spec => ({
    reach: CURTAIN.reach, layout: curtainLayout(CURTAIN, spec), decor: curtainDecor(CURTAIN),
    yards: [[-(CURTAIN.cave + 4), CURTAIN.face + 1, CURTAIN.cave + 4, CURTAIN.face + 8]],
  }),
  rapids: spec => ({reach: RAPIDS.reach, layout: rapidsLayout(RAPIDS, spec), yards: [[-6, 2 * RAPIDS.steps - RAPIDS.shift, 6, 2 * RAPIDS.steps - RAPIDS.shift + 9]]}),
};

/** Query. Plans a water wonder by key. */
const planOf = key => (gen, spec) => planWater(gen, spec, WATER_LAYOUTS[key](spec));

/** The yards of the water wonders: the dry flat ground check allows this much height spread (waterfalls are built up from the ground, not carved). */
const SITE_RANGE = 6;

export const WATER_WONDERS = [
  {key: "plunge_falls", name: "Plunge Falls", weight: 1.6, reach: PLUNGE.reach, pure: true, range: SITE_RANGE, biomes: SPRING_BIOMES, plan: planOf("plunge_falls")},
  {key: "ribbon_fall", name: "Ribbon Fall", weight: 1, reach: RIBBON.reach, pure: true, odd: true, range: SITE_RANGE, biomes: SPRING_BIOMES, plan: planOf("ribbon_fall")},
  {key: "cascade", name: "Cascade", weight: 1.4, reach: CASCADE.reach, pure: true, range: SITE_RANGE, biomes: SPRING_BIOMES, plan: planOf("cascade")},
  {key: "curtain_falls", name: "Curtain Falls", weight: 1.2, reach: CURTAIN.reach, range: SITE_RANGE, biomes: SPRING_BIOMES, plan: planOf("curtain_falls")},
  {key: "rapids", name: "Rapids", weight: 2.5, reach: RAPIDS.reach, pure: true, range: SITE_RANGE, biomes: SPRING_BIOMES, plan: planOf("rapids")},
];
