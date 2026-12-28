/**
 * Tokyo: the lantern alley, a lane three blocks wide through the alley block (layout.js ALLEY_BLOCK) between two rows of tiny bars. Each bar is a niche three blocks wide and
 * five deep with a counter across the back, three stools, an owner behind the counter and a customer or two; a red paper lantern and a small neon blade hang at its door, and
 * strings of lanterns cross the lane overhead. The rows are two storeys of solid building (lit windows on the upper one) so the lane reads as a canyon of small shopfronts.
 * Commands draw into a frame (kit.js makeFrame) at the plateau level L.
 */
import {BLOCK_SPANS, ALLEY_BLOCK} from "./layout.js";
import {T, NEON, roll} from "./palette.js";

/** The block's span, the height of the row buildings above the plateau, and the bar niche's inner width (v) and depth (u). */
const [BU0, BU1] = BLOCK_SPANS[ALLEY_BLOCK[0]], [BV0, BV1] = BLOCK_SPANS[ALLEY_BLOCK[1]];
const ROW_H = 7, BAR_W = 3, BAR_D = 5, BAR_PITCH = BAR_W + 1;
/** The lane's first and last u, and how far apart its lantern strings hang. */
export const LANE = {u0: ((BU0 + BU1) >> 1) - 1, u1: ((BU0 + BU1) >> 1) + 1, v0: BV0, v1: BV1};
const STRING_SPACING = 4, STRING_Y = 5;
/** Bars along each side: as many as fit the block's depth. */
export const BARS_PER_SIDE = Math.floor((BV1 - BV0 + 1) / BAR_PITCH);

/**
 * Command. One bar's niche on a side of the lane: `dir` is -1 for the west row (the niche runs west from the lane) and +1 for the east row.
 *
 * @param {object} f @param {number} L @param {number} dir @param {number} v - the niche's first inner v @param {number} seed
 */
function drawBar(f, L, dir, v, seed) {
  const door = dir < 0 ? LANE.u0 - 1 : LANE.u1 + 1; // the wall cell of the lane face
  const inner = (k) => door + dir * k; // k = 1 is the cell just inside the door
  f.fill(inner(0), L + 1, v, inner(BAR_D - 1), L + 3, v + BAR_W - 1, 0); // the niche, with the doorway cell
  f.fill(inner(0), L, v, inner(BAR_D - 1), L, v + BAR_W - 1, T.polished);
  const back = inner(BAR_D), counter = inner(BAR_D - 2), stools = inner(BAR_D - 3);
  f.fill(counter, L + 1, v, counter, L + 1, v + BAR_W - 1, T.counter);
  for (let i = 0; i < BAR_W; i++) f.set(stools, L + 1, v + i, T.stool);
  f.fill(back, L + 2, v, back, L + 2, v + BAR_W - 1, T.mugs); // a shelf of bottles and mugs on the back wall
  f.set(inner(1), L + 3, v + 1, T.lantern); // in front of the stools: a sitter's head needs the block over the stool
  const lantern = door - dir; // outside the door, in the lane
  f.set(lantern, L + 3, v, T.lantern); f.set(lantern, L + 3, v + BAR_W - 1, T.lantern);
  const colour = NEON[Math.floor(roll(seed, v, dir, 1) * NEON.length)];
  for (let y = L + 4; y <= L + 6; y++) f.set(lantern, y, v + 1, y === L + 5 ? T.black : colour); // the blade over the door
  f.spawn("gnome", back - dir, L + 1, v + 1, {role: "cook"});
  for (let i = 0; i < BAR_W; i++) if (roll(seed, v, i, dir + 3) < 0.55) f.spawn("gnome", stools, L + 1, v + i, {});
}

/**
 * Command. The lantern alley: the two rows of buildings, the lane's paving, the bars, the strings of lanterns.
 *
 * @param {object} f - frame @param {number} L - plateau level @param {number} seed - the plan's seed
 */
export function drawYokocho(f, L, seed) {
  const {u0, u1, v0, v1} = LANE;
  for (const [a, b] of [[BU0, u0 - 1], [u1 + 1, BU1]]) {
    f.fill(a, L, v0, b, L + ROW_H, v1, T.black);
    f.fill(a, L + ROW_H + 1, v0, b, L + ROW_H + 1, v1, T.grey);
    for (let v = v0 + 1; v <= v1 - 1; v += 2) f.set(a === BU0 ? b : a, L + 5, v, roll(seed, v, a, 9) < 0.5 ? T.lit : T.glass); // upper windows on the lane face
  }
  f.fill(u0, L, v0, u1, L, v1, T.flag);
  f.fill(u0, L + 1, v0, u1, L + ROW_H, v1, 0);
  for (let k = 0; k < BARS_PER_SIDE; k++) for (const dir of [-1, 1]) drawBar(f, L, dir, v0 + 1 + k * BAR_PITCH, seed);
  for (let v = v0 + 2; v <= v1 - 1; v += STRING_SPACING) {
    f.fill(u0 - 1, L + STRING_Y + 1, v, u1 + 1, L + STRING_Y + 1, v, T.fence);
    f.set(u0 + 1, L + STRING_Y, v, T.lantern);
  }
}
