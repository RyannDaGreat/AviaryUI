/**
 * Long and tall furniture as multiblock kinds (multiblock/define.js): one item that is placed once and fills its whole footprint, in the direction the
 * player faces; breaking any part removes the rest and drops one item. A bed is 1 x 2 (single) or 2 x 2 (double) cells and lies down in the direction you look,
 * with the foot toward you; a sofa is 2 or 3 cells wide; a wardrobe, a bookcase and a fridge are 2 cells tall.
 *
 * Models are lists of boxes in 16ths of the WHOLE footprint (a 2 x 1 x 2 bed spans x 0..32, y 0..16, z 0..32), drawn facing north: the front is z = 0 and
 * the back is z = 16 * depth. The kind cuts every box at the cell borders. Only boxes marked `solid` collide; the trim, cushions and books are free to walk
 * through, so a piece has a few collision boxes and many pretty ones. Tiles are the furniture tiles of tiles.js (no new tile layer: the tile array is full).
 *
 * Box budget (mesh cost is per box face), boxes per cell after the cut at the cell borders: single bed 14.5, double bed 11.5, bunk bed 14, day bed 15.5, sofa 11.7, love seat 10.5, bench 12,
 * long table 10, desk 8.5 to 10.5, bathtub 15, wardrobe 8.5, bookcase 20 (the books), fridge 6. The old head and foot beds had 9 to 11 per cell, so a bed
 * costs about 40 percent more per cell and fills the space it should. Only 2 to 5 boxes of a piece collide.
 * Items, recipes and shop lines come from the `FURNITURE_KINDS` list below; the old catalogue pieces are untouched, so old saves still load.
 */

import {defineMultiblock, kindOf} from "../multiblock/define.js";

const CELL = 16;
/** Wood or painted board tile for a wood key (white and black boards are painted). @example boardOf("oak") // "fw_oak" @example boardOf("white") // "fp_white" */
export const boardOf = k => (k === "white" || k === "black" ? `fp_${k}` : `fw_${k}`);
const fab = c => `fab_${c}`, top = c => `fabtop_${c}`;
/** Fabric block: fabric on the sides, a tufted top. */
const cloth = c => ({all: fab(c), top: top(c)});

/** One box element. `solid` boxes collide. @example X([0, 0, 0, 16, 4, 16], "fw_oak", true).boxes[0].b // [0, 0, 0, 16, 4, 16] */
const X = (b, faces, solid = false) => ({b, faces, noCollide: !solid});
/** Mirror of x about the middle of a footprint `w` 16ths wide, for a box [x0..x1]. @example mirrorX([1, 3], 16) // [13, 15] */
const mirrorX = ([x0, x1], w) => [w - x1, w - x0];

/* =================================================================================================================== beds */

/** Frame woods of the single beds, by colour, so a row of beds is not one wood. */
const SINGLE_FRAMES = {blue: "oak", red: "walnut", green: "pine", yellow: "birch", pink: "white", teal: "ash"};
const DOUBLE_FRAMES = {blue: "walnut", red: "dark", gray: "oak", green: "walnut"};

/**
 * Pure function. The boxes of a bed 2 cells long (z 0..32) and `w` wide (16 single, 32 double): turned posts with finials, a headboard (slats for the
 * single, a raised panel for the double), a low footboard, side rails, a mattress thicker than the rails, a bevelled top, pillows, a blanket draped over the
 * foot half and a folded white sheet. Foot at z = 0, head at z = 32.
 *
 * @param {string} c - blanket colour (fabric key) @param {string} wood - frame wood key @param {number} w - width in 16ths
 * @returns {Array<object>} elements' boxes
 *
 * @example bedBoxes("blue", "oak", 16).length // 24
 */
export function bedBoxes(c, wood, w) {
  const f = boardOf(wood), double = w > CELL, L = 2 * CELL, post = 2, inner = [post, w - post];
  const out = [];
  // posts: low at the foot, tall at the head with a small round-looking finial (a smaller box on top)
  for (const x of [0, w - post]) {
    out.push(X([x, 0, 0, x + post, 9, post], f), X([x + 0.5, 9, 0.5, x + 1.5, 10.5, 1.5], f));
    out.push(X([x, 0, L - post, x + post, 14, L], f), X([x + 0.5, 14, L - post + 0.5, x + 1.5, 16, L - post + 1.5], f));
  }
  // footboard and headboard
  out.push(X([post, 4, 0.5, w - post, 9, 1.5], f, true), X([post, 8, 0, w - post, 9.5, post], f));
  out.push(X([post, 4, L - post, w - post, 6, L], f, true), X([post, 12, L - post, w - post, 14, L], f));
  if (double) {
    out.push(X([3, 6, L - 1.5, w - 3, 12, L - 0.5], f, true), X([w / 2 - 4, 14, L - post, w / 2 + 4, 15, L], f), X([w / 2 - 2, 15, L - post + 0.5, w / 2 + 2, 16, L - 0.5], f));
    for (const x of [w / 3, (2 * w) / 3]) out.push(X([x - 0.5, 6, L - post, x + 0.5, 12, L - post + 0.5], f)); // the panel's ribs
  } else for (const x of [3.5, 6.5, 9.5, 12]) out.push(X([x, 6, L - 1.5, x + 1, 12, L - 0.5], f)); // headboard slats
  // side rails and the slat bed under the mattress
  for (const x of [0, w - post]) out.push(X([x, 4, post, x + post, 7, L - post], f, true));
  // mattress: five thick (the rails are three), ticking on the sides, a bevelled top
  out.push(X([1.5, 6, post, w - 1.5, 11, L - post], cloth("cream"), true), X([2.5, 11, post + 0.5, w - 2.5, 11.5, L - post - 0.5], cloth("cream")));
  // pillows: one wide on a single bed, two on a double, each a thick box with a smaller one on top
  const pillow = (x0, x1) => [X([x0, 11, 23, x1, 13.5, 29.5], cloth("white")), X([x0 + 1, 13.5, 24, x1 - 1, 14.5, 28.5], cloth("white"))];
  out.push(...(double ? [...pillow(3.5, w / 2 - 1), ...pillow(w / 2 + 1, w - 3.5)] : pillow(3, w - 3)));
  // blanket over the foot half, hanging down the sides, with the white sheet folded back across it
  out.push(X([0.5, 6.5, post, w - 0.5, 12, 20], cloth(c)), X([1, 6.5, 20, w - 1, 12.5, 23], cloth("white")));
  return out;
}

/**
 * Pure function. Boxes of a bunk bed (1 x 2 cells, 2 high): four full-height posts, a lower and an upper deck each with mattress, pillow and blanket, end
 * boards, a guard rail on the upper deck with a gap at the ladder, and a ladder with rungs on the right side.
 *
 * @example bunkBoxes("pine", "red", "blue").length // 37
 */
export function bunkBoxes(wood, lowColour, upColour) {
  const f = boardOf(wood), L = 2 * CELL, H = 2 * CELL, out = [];
  for (const x of [0, 14]) for (const z of [0, 30]) out.push(X([x, 0, z, x + 2, H, z + 2], f, z === 30 || x === 0));
  for (const [y, colour] of [[0, lowColour], [16, upColour]]) {
    out.push(X([2, y + 3, 0.5, 14, y + 9, 1.5], f), X([2, y + 3, 30.5, 14, y + 13, 31.5], f, true)); // foot board, head board
    out.push(X([2, y + 3, 2, 14, y + 6, 30], f, true)); // the deck under the mattress
    out.push(X([2, y + 6, 2, 14, y + 10, 30], cloth("cream"), true), X([3, y + 10, 2.5, 13, y + 10.5, 29.5], cloth("cream")));
    out.push(X([3, y + 10, 24, 13, y + 12.5, 29.5], cloth("white")), X([4, y + 12.5, 25, 12, y + 13.5, 28.5], cloth("white")));
    out.push(X([2.5, y + 10, 3, 13.5, y + 11.5, 21], cloth(colour)), X([2.5, y + 11, 21, 13.5, y + 12, 23.5], cloth("white")));
  }
  // upper guard rails: a top and a middle rail on the wall side, and on the open side only beyond the ladder (z 14..30)
  out.push(X([0, 27, 2, 1.5, 30, 30], f, true), X([0, 23, 2, 1.5, 24.5, 30], f));
  out.push(X([14.5, 27, 14, 16, 30, 30], f, true), X([14.5, 23, 14, 16, 24.5, 30], f));
  out.push(X([2, 29.5, 0.5, 14, 31, 1.5], f), X([2, 22, 0.5, 14, 23.5, 1.5], f)); // foot end rails
  // ladder on the right side, in the gap of the guard rail: two uprights and rungs every 4
  out.push(X([14.5, 1, 3, 16, 31, 4.5], f), X([14.5, 1, 11, 16, 31, 12.5], f));
  for (let y = 4; y <= 28; y += 4) out.push(X([14.5, y, 4.5, 16, y + 1.2, 11], f));
  return out;
}

/** Pure function. Boxes of a daybed 2 cells wide and 1 deep: a spindle back, two arms, a mattress with a folded blanket and two bolster cushions. */
export function daybedBoxes(c, bolster, wood) {
  const f = boardOf(wood), W = 2 * CELL, out = [];
  for (const x of [0, W - 2]) for (const z of [1, 13]) out.push(X([x, 0, z, x + 2, 5, z + 2], f));
  out.push(X([0, 5, 1, W, 8, 15], f, true)); // the frame
  out.push(X([2, 8, 2, W - 2, 12, 14], cloth("cream"), true), X([3, 12, 2.5, W - 3, 12.5, 13.5], cloth("cream")));
  // back: top rail, spindles, bottom rail
  out.push(X([0, 14, 13, W, 16, 15], f), X([0, 8, 13.5, W, 9.5, 14.5], f));
  for (let x = 3; x < W - 2; x += 3) out.push(X([x, 9.5, 13.5, x + 1, 14, 14.5], f));
  // arms: a panel with a scroll (a step) on top, both ends
  for (const x of [0, W - 2]) out.push(X([x, 8, 1, x + 2, 14, 15], f, true), X([x, 14, 2, x + 2, 15.5, 14], f));
  out.push(X([2.5, 12, 6, 15, 15, 12.5], cloth(bolster)), X([W - 15, 12, 6, W - 2.5, 15, 12.5], cloth(bolster)));
  out.push(X([17, 12, 2.5, 28, 12.8, 9], cloth(c)), X([17, 12.8, 5, 28, 13.3, 9], cloth(c)));
  return out;
}

/* ================================================================================================================= seating */

/**
 * Pure function. Boxes of a sofa `n` cells wide and 1 deep: four feet, a base, two rolled arms, a back, one seat cushion and one back cushion per cell,
 * and a contrast throw pillow at one end.
 *
 * @param {number} n - width in cells (2 love seat, 3 sofa) @param {string} c - body fabric @param {string} accent - throw pillow fabric
 * @example sofaBoxes(3, "blue", "cream").length // 23
 */
export function sofaBoxes(n, c, accent) {
  const W = n * CELL, arm = 4, out = [];
  for (const x of [1, W - 3]) for (const z of [1, 13]) out.push(X([x, 0, z, x + 2, 2, z + 2], boardOf("dark")));
  out.push(X([0, 2, 0, W, 5, CELL], cloth(c), true)); // base
  out.push(X([arm, 5, 12, W - arm, 13, CELL], cloth(c), true)); // back
  for (const x of [0, W - arm]) out.push(X([x, 5, 0, x + arm, 11, CELL], cloth(c), true), X([x + 0.3, 11, 0.3, x + arm - 0.3, 12.5, CELL - 0.3], cloth(c))); // arms, rolled top
  const seatW = (W - 2 * arm) / n;
  for (let i = 0; i < n; i++) {
    const x0 = arm + i * seatW + 0.25, x1 = arm + (i + 1) * seatW - 0.25;
    out.push(X([x0, 5, 1, x1, 8.5, 12], cloth(c)), X([x0 + 0.5, 8.5, 1.5, x1 - 0.5, 9, 11.5], cloth(c)));
    out.push(X([x0, 8.5, 9, x1, 14.5, 12.5], cloth(c)), X([x0 + 0.5, 14.5, 9.5, x1 - 0.5, 15.5, 12], cloth(c)));
  }
  out.push(X([arm + 0.5, 9, 6.5, arm + 4.5, 13.5, 9], cloth(accent)));
  return out;
}

/** Pure function. Boxes of a park bench 2 cells wide: iron ends with an arm and a curled back post, three seat boards, two back boards, a centre leg. */
export function benchBoxes(wood, iron) {
  const W = 2 * CELL, out = [], slat = boardOf(wood), m = `fm_${iron}`;
  for (const x of [1.5, W / 2 - 1, W - 3.5]) out.push(X([x, 0, 3, x + 2, 8, 5], m), X([x, 0, 10, x + 2, 8, 12], m)); // legs: front and back
  for (const x of [1.5, W - 3.5]) out.push(X([x, 8, 3, x + 2, 11, 4.5], m), X([x, 10, 4, x + 2, 11.5, 11], m), X([x, 8, 11, x + 2, 15, 13], m)); // arm post, arm, back post
  for (const z of [3, 6.2, 9.4]) out.push(X([0.5, 8, z, W - 0.5, 9.5, z + 2.8], slat, true)); // seat boards
  for (const y of [10.5, 13]) out.push(X([1.5, y, 11.5, W - 1.5, y + 2, 12.8], slat, y === 10.5));
  return out;
}

/* ================================================================================================================== tables */

/** Pure function. Boxes of a dining table 2 cells long: top with an apron under it, tapered legs, a runner and two plates with a bowl. */
export function diningBoxes(wood) {
  const W = 2 * CELL, f = boardOf(wood), out = [];
  out.push(X([0, 12, 0, W, 14, CELL], f, true), X([1, 11, 1, W - 1, 12, CELL - 1], f)); // top, apron edge
  out.push(X([2.5, 9.5, 2.5, W - 2.5, 11, CELL - 2.5], f)); // the apron
  for (const x of [1.5, W - 3.5]) for (const z of [1.5, CELL - 3.5]) out.push(X([x, 6, z, x + 2, 11, z + 2], f), X([x + 0.5, 0, z + 0.5, x + 1.5, 6, z + 1.5], f)); // legs taper in two steps
  out.push(X([W / 2 - 5, 14, 5.5, W / 2 + 5, 14.3, 10.5], cloth("cream"))); // runner
  for (const x of [5, W - 9]) out.push(X([x, 14, 3, x + 4, 14.5, 7], "fc_white")); // plates
  out.push(X([W / 2 - 2, 14.3, 6.5, W / 2 + 2, 16, 9.5], "fc_cream")); // a bowl in the middle
  return out;
}

/** Pure function. Boxes of a desk 2 cells wide: top, a three-drawer pedestal on the left, a slab leg on the right, a modesty panel; `pc` adds monitor, keyboard and mouse. */
export function deskBoxes(wood, pc) {
  const W = 2 * CELL, f = boardOf(wood), out = [];
  out.push(X([0, 10, 0.5, W, 12, 15.5], f, true), X([0.5, 9, 1, W - 0.5, 10, 15], f));
  out.push(X([1, 0, 2, 10, 9, 14], f, true));
  for (const y of [0.7, 3.4, 6.1]) out.push(X([1.5, y, 1, 9.5, y + 2.4, 2], f), X([4.5, y + 0.9, 0.4, 6.5, y + 1.5, 1], "fm_brass")); // drawer fronts with pulls
  out.push(X([W - 3, 0, 2, W - 1, 9, 14], f, true), X([11, 3, 12.5, W - 3, 9, 13.5], f));
  if (pc) {
    out.push(X([15, 12, 8.5, 25, 16, 10], {all: "fm_black", front: "ap_monitor"}), X([19, 12, 9, 21, 13, 10.5], "fm_black"), X([16.5, 12, 7, 23.5, 12.3, 9], "fm_black"));
    out.push(X([14.5, 12, 3.5, 25.5, 12.5, 6.5], "fm_black"), X([27, 12, 4.5, 29, 12.6, 7], "fm_steel"));
  } else out.push(X([4, 12, 7, 11, 12.5, 12], cloth("cream")), X([20, 12, 4, 26, 13, 10], "fp_red"), X([21, 13, 5, 25, 13.5, 9], "fp_cream")); // blotter, a book and a note
  return out;
}

/* ============================================================================================================== bath, store */

/** Pure function. Boxes of a bathtub 2 cells long: rolled rim, shell, sloped back, floor, four brass claw feet, taps at the head and a rubber duck. */
export function bathtubBoxes() {
  const L = 2 * CELL, out = [], shell = "ap_tubside";
  out.push(X([0, 2, 0, 2, 9, L], shell, true), X([14, 2, 0, 16, 9, L], shell, true), X([2, 2, 0, 14, 9, 2], shell, true), X([2, 2, L - 2, 14, 12, L], shell, true));
  out.push(X([2, 2, 2, 14, 3, L - 2], "ap_basin", true), X([2, 3, L - 5, 14, 6, L - 2], "ap_basin"), X([2, 6, L - 3, 14, 9, L - 2], "ap_basin")); // floor, then the sloped back in two steps
  out.push(X([0, 9, 0, 3, 10, L], shell), X([13, 9, 0, 16, 10, L], shell), X([3, 9, 0, 13, 10, 3], shell), X([3, 12, L - 3, 13, 13, L], shell)); // rolled rim
  for (const x of [1, 11]) for (const z of [1.5, L - 5.5]) out.push(X([x, 0, z, x + 4, 1.5, z + 4], "fm_brass"), X([x + 1, 1.5, z + 1, x + 3, 2, z + 3], "fm_brass")); // claw feet
  out.push(X([7.2, 12, L - 1.8, 8.8, 15, L - 0.6], "fm_steel"), X([7.2, 14, L - 6, 8.8, 15, L - 1.5], "fm_steel"), X([4.5, 12.5, L - 2.2, 6, 14, L - 0.6], "fm_brass"), X([10, 12.5, L - 2.2, 11.5, 14, L - 0.6], "fm_brass")); // spout and two taps
  out.push(X([9.5, 3, 9, 13, 5, 13], "fp_yellow"), X([10.5, 5, 10, 13, 6.5, 12.5], "fp_yellow"));
  return out;
}

/** Pure function. Boxes of a tall wardrobe 1 cell wide and 2 high: plinth, carcass, two panelled doors with brass pulls, a cornice. */
export function wardrobeBoxes(wood) {
  const f = boardOf(wood), H = 2 * CELL, out = [], dark = "fw_dark";
  out.push(X([0, 0, 0.5, CELL, 2, CELL - 0.5], f, true), X([0, 2, 2, CELL, H - 2, CELL], {all: f, front: dark}, true)); // plinth, carcass (its dark front shows in the gap between the doors)
  for (const [x0, x1] of [[0.5, 7.7], [8.3, 15.5]]) {
    out.push(X([x0, 2.5, 0.5, x1, H - 2.5, 2], f));
    out.push(X([x0 + 1, 4.5, 0, x1 - 1, 15, 0.5], f), X([x0 + 1, 17, 0, x1 - 1, H - 4.5, 0.5], f)); // raised panels: a long lower one and an upper one
  }
  out.push(X([6.3, 12, 0, 7, 20, 0.5], "fm_brass"), X([9, 12, 0, 9.7, 20, 0.5], "fm_brass"));
  out.push(X([0, H - 2, 0, CELL, H, CELL], f), X([0.5, H - 2.5, 0.5, CELL - 0.5, H - 2, CELL - 0.5], f));
  return out;
}

/** Pure function. Boxes of a tall bookcase (1 cell wide, 2 high): carcass, shelf boards every 8 sixteenths, and rows of books of varied height and colour. */
export function bookcaseBoxes(wood) {
  const f = boardOf(wood), H = 2 * CELL, out = [];
  const spines = ["fp_red", "fp_blue", "fp_green", "fp_yellow", "fp_teal", "fp_coral", "fab_orange", "fab_purple", "fp_cream", "fab_pink"];
  out.push(X([0, 0, 1, CELL, 1.5, CELL], f, true), X([0, 0, CELL - 1.5, CELL, H, CELL], f, true)); // base, back
  for (const x of [0, CELL - 1.5]) out.push(X([x, 1.5, 1, x + 1.5, H, CELL - 1.5], f, true));
  out.push(X([0, H - 1.5, 0.5, CELL, H, CELL], f)); // top with a lip
  const rows = [1.5, 8, 15.5, 23];
  let seed = wood.length * 7 + 3; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (const [i, y] of rows.entries()) {
    if (i > 0) out.push(X([1.5, y - 1, 1.5, CELL - 1.5, y, CELL - 1.5], f));
    let x = 2; // one gap per shelf left empty for a knick-knack (leaning book)
    while (x < CELL - 2.5) {
      const w = 1 + Math.floor(rnd() * 2) * 0.5 + 0.5, h = 4 + Math.floor(rnd() * 4) * 0.5, tile = spines[Math.floor(rnd() * spines.length)];
      if (rnd() < 0.18) { x += 1.5; continue; }
      if (x + w > CELL - 1.5) break;
      out.push(X([x, y, 3, x + w, y + h, 12.5], tile));
      x += w;
    }
  }
  return out;
}

/** Pure function. Boxes of a tall fridge (1 cell wide, 2 high): feet, body, a freezer door above a larger fridge door, long handles and two magnets. */
export function fridgeBoxes(m, accent) {
  const H = 2 * CELL, out = [], body = `fm_${m}`;
  out.push(X([2, 0, 2, 14, 1, 14], "fm_black"), X([1, 1, 2, 15, H - 0.5, 15], "fm_steel", true), X([1, H - 1, 2, 15, H, 15], body));
  out.push(X([1, 1.5, 0.6, 15, 20, 2], body), X([1, 21, 0.6, 15, H - 1, 2], body));
  out.push(X([12.5, 14, 0, 13.7, 19, 0.6], "fm_steel"), X([12.5, 22.5, 0, 13.7, 27, 0.6], "fm_steel"));
  out.push(X([3.5, 11, 0.1, 5.5, 13, 0.6], accent), X([6, 13.5, 0.1, 8, 15.5, 0.6], "fp_yellow"));
  return out;
}

/* ================================================================================================================== kinds */

/** Spec fields every furniture kind shares. Furniture breaks by hand like the old pieces (hardness 0.6, any tool). */
const common = {cat: "furniture", tool: "any", hardness: 0.6, sound: "wood", frontToPlayer: true};

/** Pure function. A kind spec: `size` cells, `boxes`, and which part flags apply (`flags(i, j, m)`). */
function kind(key, name, size, boxes, o = {}) {
  return {...common, key, name, size, elements: [{boxes}], ownItem: true, partFlags: o.partFlags, desc: o.desc, color: o.color, iconTile: o.iconTile, recipe: o.recipe, department: o.department};
}

const BED_DESC = "Place once: it lies down the way you face. Sleep at night to set your spawn.";
const bedFlags = () => ({station: "cot"});
const pieces = [];
const add = spec => { pieces.push(spec); };

for (const [c, wood] of Object.entries(SINGLE_FRAMES))
  add(kind(`bed_${c}`, `${c[0].toUpperCase()}${c.slice(1)} Bed`, [1, 1, 2], bedBoxes(c, wood, CELL), {partFlags: bedFlags, desc: BED_DESC, iconTile: fab(c), color: "#c9b79a",
    recipe: [["#plank", 5], [c === "pink" ? "fluff_pink" : `fluff_${c}`, 3], ["fluff_white", 3]], department: "nook_beds"}));
for (const [c, wood] of Object.entries(DOUBLE_FRAMES))
  add(kind(`bed_big_${c}`, `${c[0].toUpperCase()}${c.slice(1)} Double Bed`, [2, 1, 2], bedBoxes(c, wood, 2 * CELL), {partFlags: bedFlags, desc: BED_DESC, iconTile: fab(c), color: "#c9b79a",
    recipe: [["#plank", 8], [`fluff_${c}`, 5], ["fluff_white", 5]], department: "nook_beds"}));
add(kind("bed_bunk", "Bunk Bed", [1, 2, 2], bunkBoxes("pine", "red", "blue"), {partFlags: bedFlags, desc: `${BED_DESC} Two beds and a ladder.`, iconTile: fab("red"), color: "#c9b79a",
  recipe: [["#plank", 10], ["fluff_red", 3], ["fluff_blue", 3], ["fluff_white", 4]], department: "nook_beds"}));
add(kind("bed_day", "Day Bed", [2, 1, 1], daybedBoxes("gray", "teal", "walnut"), {partFlags: bedFlags, desc: `${BED_DESC} A long seat with a back and arms.`, iconTile: fab("teal"), color: "#c9b79a",
  recipe: [["#plank", 6], ["fluff_gray", 4], ["fluff_teal", 2]], department: "nook_beds"}));

const SOFA_COLOURS = {blue: "cream", gray: "yellow", green: "cream", red: "cream", cream: "teal", yellow: "gray"};
for (const [c, accent] of Object.entries(SOFA_COLOURS)) {
  const seatFlag = () => ({seat: 9});
  add(kind(`sofa_long_${c}`, `${c[0].toUpperCase()}${c.slice(1)} Three Seat Sofa`, [3, 1, 1], sofaBoxes(3, c, accent), {partFlags: seatFlag, desc: "Right-click to sit down. Three seats in one piece.", iconTile: fab(c), color: "#808890",
    recipe: [["#plank", 4], [c === "cream" ? "fluff_white" : `fluff_${c}`, 8]], department: "nook_seating"}));
  add(kind(`loveseat_${c}`, `${c[0].toUpperCase()}${c.slice(1)} Love Seat`, [2, 1, 1], sofaBoxes(2, c, accent), {partFlags: seatFlag, desc: "Right-click to sit down. Two seats in one piece.", iconTile: fab(c), color: "#808890",
    recipe: [["#plank", 3], [c === "cream" ? "fluff_white" : `fluff_${c}`, 5]], department: "nook_seating"}));
}
for (const [wood, name] of [["oak", "Oak"], ["walnut", "Walnut"]])
  add(kind(`bench_park_${wood}`, `${name} Park Bench`, [2, 1, 1], benchBoxes(wood, "black"), {partFlags: () => ({seat: 9}), desc: "Right-click to sit down. Seats two.", iconTile: boardOf(wood), color: "#8a6a44",
    recipe: [["#plank", 4], ["iron_ingot", 1]], department: "nook_seating"}));

for (const w of ["oak", "birch", "walnut", "white", "black"])
  add(kind(`table_long_${w}`, `${w[0].toUpperCase()}${w.slice(1)} Long Table`, [2, 1, 1], diningBoxes(w), {desc: "A dining table two blocks long, laid for dinner.", iconTile: boardOf(w), color: "#a07850",
    recipe: [["#plank", 8], ["stick", 2]], department: "nook_tables"}));
for (const w of ["oak", "white"]) for (const pc of [false, true])
  add(kind(`desk_long_${pc ? "pc_" : ""}${w}`, `${w[0].toUpperCase()}${w.slice(1)} ${pc ? "Computer " : ""}Desk`, [2, 1, 1], deskBoxes(w, pc), {desc: pc ? "A wide desk with a screen, keyboard and mouse." : "A wide desk with drawers.", iconTile: boardOf(w), color: "#a07850",
    recipe: pc ? [["#plank", 7], ["iron_ingot", 2], ["lens", 1]] : [["#plank", 7]], department: "nook_tables"}));

add(kind("bathtub", "Bathtub", [1, 1, 2], bathtubBoxes(), {desc: "A claw foot tub with taps. Two blocks long.", iconTile: "ap_tubside", color: "#e6e6e0", recipe: [["clay", 8], ["iron_ingot", 2]], department: "nook_bath"}));

for (const w of ["oak", "white", "pine", "black"]) {
  const container = () => ({container: 27, loot: "household"});
  add(kind(`wardrobe_tall_${w}`, `${w[0].toUpperCase()}${w.slice(1)} Tall Wardrobe`, [1, 2, 1], wardrobeBoxes(w), {partFlags: container, desc: "A tall wardrobe: two doors, two blocks high. Storage with 27 slots in each half.", iconTile: boardOf(w), color: "#a07850",
    recipe: [["#plank", 10], ["iron_ingot", 1]], department: "nook_storage"}));
}
for (const w of ["oak", "white", "black", "birch"])
  add(kind(`bookcase_tall_${w}`, `${w[0].toUpperCase()}${w.slice(1)} Tall Bookcase`, [1, 2, 1], bookcaseBoxes(w), {desc: "A bookcase two blocks high, full of books.", iconTile: boardOf(w), color: "#a07850",
    recipe: [["#plank", 8], ["fiber", 3]], department: "nook_storage"}));
for (const [m, accent] of [["white", "fp_coral"], ["black", "fp_teal"]])
  add(kind(m === "white" ? "fridge_tall" : "fridge_tall_black", m === "white" ? "Tall Fridge" : "Tall Black Fridge", [1, 2, 1], fridgeBoxes(m, accent), {partFlags: () => ({container: 27, loot: "pantry"}), desc: "A fridge two blocks high with a freezer on top. Storage in each half.", iconTile: `fm_${m}`, color: "#cfd2d4",
    recipe: [["iron_ingot", 6], ["#plank", 1]], department: "nook_kitchen"}));

/** The kinds, as specs for `defineMultiblock` (with `recipe` and `department` for items.js and shops.js). */
export const FURNITURE_KINDS = pieces;

/**
 * Command. Appends every furniture kind to the block registry (multiblock/define.js). blocks.js calls it as the very last registration so no older block id moves.
 *
 * @param {{def: Function, registerTile: Function, faceTileNames: Function}} api - blocks.js helpers
 */
export function registerFurnitureMultiBlocks(api) {
  for (const spec of FURNITURE_KINDS) defineMultiblock(api, spec);
}

/**
 * Command. Registers the item and the bench recipe of every furniture kind. summon/register.js calls it after the spawn eggs (the last items), so no older item id moves.
 *
 * @param {Function} item - items.js registrar @param {Function} R - items.js recipe adder
 */
export function registerFurnitureMultiItems(item, R) {
  for (const spec of FURNITURE_KINDS) {
    item(spec.key, spec.name, "block", {block: kindOf(spec.key).itemId, cat: "furniture", desc: spec.desc});
    R(spec.key, 1, spec.recipe, "bench");
  }
}
