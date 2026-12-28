/**
 * Tokyo: the red-and-white lattice tower of the tower park, a tall four-legged mast with crossed braces, a main deck and a top deck with glowing windows, and a long antenna with a
 * red light on top; a low glass-walled hall stands between its feet. A ladder inside the middle column climbs from the hall to both decks. Everything is drawn from one function
 * of height (`towerHalf`), so the legs, the rings and the braces always meet. Commands draw into a frame (kit.js makeFrame) at the plateau level L.
 */
import {TOWER_H} from "./layout.js";
import {T, ladder, roll} from "./palette.js";
import {drawGinkgo} from "./streets.js";

/** Half width of the tower at the ground (the legs stand on a square of 2 * BASE_HALF + 1 blocks), the height where the legs meet the antenna column, and how fast they draw in (an exponent: 1 is a straight cone). */
export const BASE_HALF = 9, SPLAY_H = 34, SPLAY_POWER = 1.7;
/** Heights of the cross rings (the braces lie between two rings), the main deck's and the top deck's floors, and how far each deck overhangs the legs. */
const RINGS = [4, 10, 16, 22, 28, 34], MAIN_DECK = 16, TOP_DECK = 28, MAIN_OVER = 3, TOP_OVER = 2;
/** The foot hall between the legs: half width, height of its roof. */
const HALL_HALF = 6, HALL_H = 5;
/** Blocks of a red or white band of the antenna column. */
const BAND = 3;

/**
 * Pure function. Half width of the tower's square at a height `y` above the ground: BASE_HALF at the ground, 1 at SPLAY_H and above, falling in a curve.
 *
 * @param {number} y - blocks above the ground
 * @returns {number} an integer >= 1
 *
 * @example towerHalf(0) // 9
 * @example towerHalf(16) // 4
 * @example towerHalf(34) // 1
 * @example towerHalf(50) // 1
 */
export const towerHalf = y => Math.round(1 + (BASE_HALF - 1) * Math.pow(1 - Math.min(Math.max(y, 0), SPLAY_H) / SPLAY_H, SPLAY_POWER));

/** Pure function. The block of a band: red and white alternate every `BAND * 2` blocks of height. @example bandBlock(0) === T.red // true @example bandBlock(6) === T.white // true */
export const bandBlock = y => Math.floor(y / (BAND * 2)) % 2 === 0 ? T.red : T.white;

/** Command. The outline of a rectangle at one height, one block thick. @param {object} f @param {number} y @param {number} u0 @param {number} v0 @param {number} u1 @param {number} v1 @param {number} id */
const ring = (f, y, u0, v0, u1, v1, id) => { f.fill(u0, y, v0, u1, y, v0, id); f.fill(u0, y, v1, u1, y, v1, id); f.fill(u0, y, v0, u0, y, v1, id); f.fill(u1, y, v0, u1, y, v1, id); };

/**
 * Command. One deck: a floor slab, a ring of lit windows two blocks high with white corner posts, a roof slab, the whole of it `over` blocks wider than the legs at its height.
 *
 * @param {object} f @param {number} L @param {number} cu @param {number} cv - the tower's middle @param {number} y - height of the floor above L @param {number} over
 */
function drawDeck(f, L, cu, cv, y, over) {
  const r = towerHalf(y) + over, y0 = L + 1 + y;
  f.fill(cu - r, y0, cv - r, cu + r, y0, cv + r, T.red);
  ring(f, y0 + 1, cu - r, cv - r, cu + r, cv + r, T.lit); ring(f, y0 + 2, cu - r, cv - r, cu + r, cv + r, T.lit);
  for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) f.fill(cu + a, y0 + 1, cv + b, cu + a, y0 + 2, cv + b, T.white);
  f.fill(cu - r, y0 + 3, cv - r, cu + r, y0 + 3, cv + r, T.white);
}

/**
 * Command. The tower with its middle at local (cu, cv): legs, rings, braces, two decks, the antenna and the foot hall.
 *
 * @param {object} f - frame @param {number} L - ground level @param {number} cu @param {number} cv
 */
export function drawTower(f, L, cu, cv) {
  for (let y = 0; y <= SPLAY_H; y++) {
    const w = towerHalf(y), id = bandBlock(y);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const a of [0, 1]) for (const b of [0, 1]) f.set(cu + sx * (w - a), L + 1 + y, cv + sz * (w - b), id);
  }
  RINGS.forEach((y, k) => { const w = towerHalf(y); ring(f, L + 1 + y, cu - w, cv - w, cu + w, cv + w, k % 2 ? T.white : T.red); });
  for (let k = 0; k + 1 < RINGS.length; k++) {
    const yA = RINGS[k], yB = RINGS[k + 1], wA = towerHalf(yA), wB = towerHalf(yB), id = k % 2 ? T.red : T.white;
    for (let y = yA; y <= yB; y++) {
      const w = towerHalf(y), x = t => Math.round(wA * (1 - t) * -1 + wB * t), n = yB - yA, t0 = (y - yA) / n, t1 = Math.min(1, (y + 1 - yA) / n);
      for (const [from, to] of [[x(t0), x(t1)], [-x(t0), -x(t1)]]) for (let a = Math.min(from, to); a <= Math.max(from, to); a++) {
        f.set(cu + a, L + 1 + y, cv - w, id); f.set(cu + a, L + 1 + y, cv + w, id); f.set(cu - w, L + 1 + y, cv + a, id); f.set(cu + w, L + 1 + y, cv + a, id);
      }
    }
  }
  f.fill(cu, L + 1, cv, cu, L + 1 + SPLAY_H, cv, T.steel); // the middle column: the ladder's wall, then the antenna
  for (let y = SPLAY_H + 1; y <= TOWER_H; y++) f.set(cu, L + 1 + y, cv, bandBlock(y));
  f.set(cu, L + 2 + TOWER_H, cv, T.sirenRed);
  drawDeck(f, L, cu, cv, MAIN_DECK, MAIN_OVER); drawDeck(f, L, cu, cv, TOP_DECK, TOP_OVER);
  f.fill(cu, L + 1, cv + 1, cu, L + 1 + TOP_DECK + 4, cv + 1, ladder(f.face(2))); // the ladder climbs the south face of the middle column, through both decks and out on the roof
  // the foot hall between the legs: a glass-walled hall, a doorway on the south, a lit ceiling
  const h = HALL_HALF;
  f.fill(cu - h, L, cv - h, cu + h, L + HALL_H, cv + h, T.white);
  f.fill(cu - h + 1, L + 1, cv - h + 1, cu + h - 1, L + HALL_H - 1, cv + h - 1, 0);
  for (let a = -h + 1; a <= h - 1; a++) for (const [u, v] of [[a, -h], [a, h], [-h, a], [h, a]]) f.fill(cu + u, L + 2, cv + v, cu + u, L + 3, cv + v, T.lit);
  f.fill(cu - 1, L + 1, cv + h, cu + 1, L + 3, cv + h, 0);
  f.fill(cu - h + 1, L, cv - h + 1, cu + h - 1, L, cv + h - 1, T.polished);
  for (const [u, v] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) f.set(cu + u, L + HALL_H - 1, cv + v, T.ceiling);
  f.fill(cu, L + 1, cv, cu, L + HALL_H + 1, cv, T.steel); f.fill(cu, L + 1, cv + 1, cu, L + HALL_H + 1, cv + 1, ladder(f.face(2)));
}

/** The lawns in the plaza's corners are this many blocks on a side; the benches and the corner trees stand this far from the tower's middle (the foot hall and legs lie inside). */
const LAWN = 5, RING = 11;

/**
 * Command. The tower park: flagstone paving over the whole block, a lawn in each corner with a ginkgo on it, and four benches facing the tower. Drawn before the tower itself.
 *
 * @param {object} f - frame @param {number} L @param {number[]} block - [u0, v0, u1, v1] the park's block @param {number} cu @param {number} cv - the tower's middle @param {number} seed
 */
export function drawPlaza(f, L, [u0, v0, u1, v1], cu, cv, seed) {
  f.fill(u0, L, v0, u1, L, v1, T.flag);
  for (const [a, b] of [[u0, v0], [u1 - LAWN + 1, v0], [u0, v1 - LAWN + 1], [u1 - LAWN + 1, v1 - LAWN + 1]]) f.fill(a, L, b, a + LAWN - 1, L, b + LAWN - 1, T.grass);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) drawGinkgo(f, cu + sx * RING, L, cv + sz * RING, roll(seed, sx, sz));
  for (const [u, v] of [[-RING, 0], [RING, 0], [0, -RING], [0, RING]]) f.set(cu + u, L + 1, cv + v, T.bench);
}
