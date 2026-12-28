/**
 * Outdoor parts of a Lucky Mile lot (resort frame: a across the front, b into the lot, y up from L): the side paths beside a resort, its pool deck behind it,
 * and the car park a lot has until its resort is built. Every function draws only into the rectangle of its own part.
 */
import {blockId, put, box, palm, lamp, neon, scatter} from "./kit.js";
import {HW, DEPTH} from "./tick.js";
import {LOT_HALF, LOT_DEPTH, FRONT} from "./layout.js";

/** The lot is this deep behind the front line (b), the pool deck starts behind the building, the pool and its depth, and the path beside the building. */
export const DECK = {b0: DEPTH + 1, b1: LOT_DEPTH - 1, pool: [-16, 84, 16, 93], depth: 2, path: [HW + 1, LOT_HALF - 1]};
/** Cabanas: a, b of each (a 3 x 3 shade over a daybed) and the bar kiosk (a, b). */
export const CABANAS = [[-40, 84], [-40, 90], [-40, 96], [40, 84], [40, 90], [40, 96]], KIOSK = [0, 96];

/** Palms along the back wall keep this far (blocks) from the kiosk. */
const KIOSK_CLEAR = 5;

/** Command. The paths beside a resort (between the building and the lot edge): sand pavers, palms, lamps, from the front line to the back of the lot. */
export function drawPaths(f, L) {
  for (const side of [-1, 1]) {
    const [p0, p1] = DECK.path;
    for (let b = 0; b <= LOT_DEPTH; b++) for (let a = p0; a <= p1; a++) {
      f.set(side * a, L, b, blockId((a + b) % 9 === 0 ? "tile_checker" : "pavers_sand"));
      f.fill(side * a, L + 1, b, side * a, L + 8, b, 0, id => id !== 0);
    }
    for (let b = 4; b <= LOT_DEPTH; b += 9) palm(f, side * (p1 - 1), L + 1, b, 4 + scatter(side, b, 8, 2));
    for (let b = 10; b <= LOT_DEPTH; b += 18) lamp(f, side * p0, L + 1, b, 5);
  }
}

/** Command. The pool deck behind the resort: stone pavers, a sunken pool with a marble rim, cabanas with daybeds, a bar kiosk, palms, a low wall round the lot. */
export function drawPoolDeck(f, L) {
  const {b0, b1, pool, depth} = DECK;
  for (let b = b0; b <= b1; b++) for (let a = -(LOT_HALF - 1); a <= LOT_HALF - 1; a++) { f.set(a, L, b, blockId((a + b) % 2 ? "pavers_sand" : "tile_checker")); f.fill(a, L + 1, b, a, L + 12, b, 0, id => id !== 0); }
  const [pa0, pb0, pa1, pb1] = pool;
  box(f, pa0 - 1, L, pb0 - 1, pa1 + 1, L, pb1 + 1, "marble");
  box(f, pa0, L - depth - 1, pb0, pa1, L - depth - 1, pb1, "tile_blue");
  f.fill(pa0, L - depth, pb0, pa1, L - 1, pb1, blockId("water_8"));
  f.fill(pa0, L, pb0, pa1, L, pb1, 0); // the pool is sunk: its top water row is at L - 1, so the surface is level with the deck
  for (const [a, b] of CABANAS) {
    for (const [da, db] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.fill(a + da, L + 1, b + db, a + da, L + 3, b + db, blockId("fence"));
    box(f, a - 1, L + 4, b - 1, a + 1, L + 4, b + 1, scatter(a, b, 9, 2) ? "concrete_pink" : "concrete_teal");
    put(f, a, L + 1, b, "daybed", a < 0 ? 1 : 3);
  }
  for (const a of [-30, -26, 26, 30]) for (const b of [86, 92]) put(f, a, L + 1, b, "bench_cushion", 2);
  const [ka, kb] = KIOSK;
  for (let a = ka - 4; a <= ka + 4; a++) put(f, a, L + 1, kb, a % 2 ? "counter_oak" : "counter_black", 0);
  for (let a = ka - 3; a <= ka + 3; a += 2) put(f, a, L + 1, kb - 1, "stool_bar_steel");
  f.spawn("gnome", ka, L + 1, kb + 1, {role: "bartender"}); f.spawn("gnome", -24, L + 1, 94, {role: "tourist"}); f.spawn("gnome", 24, L + 1, 86, {role: "tourist"});
  for (let a = -50; a <= 50; a += 10) if (Math.abs(a) > KIOSK_CLEAR) palm(f, a, L + 1, b1 - 1, 4 + scatter(a, 3, 4, 2)); // the palm row stops short of the kiosk
  for (let b = b0; b <= b1; b++) for (const a of [-LOT_HALF, LOT_HALF]) f.set(a, L + 1, b, blockId("wall_chalk_brick"));
  for (let a = -LOT_HALF; a <= LOT_HALF; a++) f.set(a, L + 1, b1 + 1, blockId("wall_chalk_brick"));
  neon(f, 0, L + 6, kb + 2, 0, 9, 1.6, ["THE POOL IS OPEN", "TOWELS AT THE BAR"], "cyan");
}

/** Palms along the front of a car park stand this far (blocks) in from the lot edge. */
const PALM_INSET = 4;

/** Command. The car park of a lot (`lot` from layout LOTS: half, depth, name) whose resort is not built yet: dark paving with bay lines, palms along the edge and a hoarding that says what comes. */
export function drawCarPark(f, L, lot) {
  const {half, depth, name} = lot;
  for (let b = 0; b <= depth; b++) for (let a = -(half - 1); a <= half - 1; a++) {
    f.set(a, L, b, blockId(a % 6 === 0 && b % 10 > 1 && b % 10 < 8 ? "chalk_brick" : "basalt_brick"));
    f.fill(a, L + 1, b, a, L + 8, b, 0, id => id !== 0);
  }
  for (let a = -(half - PALM_INSET); a <= half - PALM_INSET; a += 10) palm(f, a, L + 1, 2, 4);
  f.fill(0, L + 1, 6, 0, L + 5, 6, blockId("fence"));
  neon(f, 0, L + 7, 6, 0, 14, 3, [name.toUpperCase(), "COMING SOON TO LAS VEGAS", "WATCH THIS SPACE"], "gold");
}
