/**
 * Painters for furniture and small objects: chair, table, bed, door, bookcase, sign, chest, rope, pressure plate, cobweb, rubble, rail beam.
 * Furniture wood follows the tile state (hazel, rimefir, mire, skywood) through woodPal, except where a state means something else (chair facing, door open).
 */
import {pal, palOf, palFrom, woodPal, finish, board, post, slab, ball, dots, shade, mix, rnd} from "./obj_kit.js";

const IRON = pal("#9a9fa8", "#5a5f68", "#c8ccd4");
const GOLD = pal("#e8c050", "#a8802a", "#fff0a0");
const BOOK_COLORS = ["#b8404a", "#3a6ab0", "#4a8a50", "#d0a040", "#7a4a9a", "#c8c0a8", "#a85a30", "#2f7a7a"];  // muted cover colours for bookcases

/** Command. Chair, 1 x 2: a tall back on the left, a seat, two legs. The state is the wood style (no facing: the frame byte holds only four states). */
function chair(a, def, state) {
  const P = woodPal(state);
  post(a, 3, 5, 2, 27, P);
  board(a, 4, 6, 4, 3, P);
  for (const y of [10, 13]) a.rect(5, y, 2, 2, P.d).rect(5, y, 2, 1, P.l);
  board(a, 3, 19, 10, 3, P);
  post(a, 11, 22, 2, 10, P);
  a.rect(5, 28, 6, 1, P.x);
  finish(a, P);
}

/** Command. Table, 3 x 2: a thick top with a rim, an apron, two legs and a bowl and cup on top. */
function table(a, def, state) {
  const P = woodPal(state);
  post(a, 4, 12, 4, 19, P);
  post(a, 40, 12, 4, 19, P);
  a.rect(8, 12, 32, 3, P.x).rect(8, 12, 32, 1, P.d);
  board(a, 1, 8, 46, 4, P);
  a.rect(2, 8, 44, 1, P.l);
  a.ellipse(20, 6.5, 4, 1.8, "#e8e4dc").ellipse(20, 6, 3, 1, "#8a4a3a").rect(17, 7, 7, 1, "#b8b4ac");  // bowl of berries
  a.rect(33, 3, 3, 5, "#c8d0d8").rect(33, 3, 1, 5, "#f0f4f8").rect(35, 3, 1, 5, "#8a94a0");  // cup
  finish(a, P);
}

/** Command. Bed, 4 x 2: a tall headboard, low footboard, a pillow, a folded blanket in `def.c[0]` and a wood frame in `def.c[1]`. */
function bed(a, def, state) {
  const P = woodPal(state), B = palFrom(def.c[0]), SHEET = pal("#f4f0e4", "#b8b4a8", "#ffffff");
  board(a, 1, 8, 5, 23, P);
  board(a, 58, 17, 5, 14, P);
  board(a, 5, 23, 55, 6, P);
  a.rect(6, 29, 53, 2, P.x);
  slab(a, 6, 18, 52, 6, SHEET);
  slab(a, 7, 13, 11, 6, SHEET);
  a.rect(8, 14, 9, 1, "#ffffff");
  slab(a, 19, 15, 38, 9, B);
  a.rect(19, 15, 3, 9, B.l).rect(20, 15, 1, 9, mix(B.l, "#ffffff", 0.3));
  for (let x = 26; x < 56; x += 6) a.rect(x, 17, 1, 6, B.d);
  a.rect(19, 19, 38, 1, B.d);
  finish(a, P);
}

/** Command. Door, 1 x 3. State 0 closed: planks with two inset panels, hinges and a knob. State 1 open: the door seen edge-on at the left side. */
function door(a, def, state) {
  const P = palOf(def);
  if (state === 1) {
    post(a, 1, 0, 4, 48, P);
    a.rect(2, 4, 2, 16, P.d).rect(2, 26, 2, 18, P.d).rect(1, 22, 1, 2, GOLD.m);
    a.rect(1, 0, 4, 1, P.d);
    finish(a, P);
    return;
  }
  board(a, 1, 0, 14, 48, P, 0);
  for (const x of [5, 9]) a.rect(x, 1, 1, 46, P.d);
  for (const [y, h] of [[4, 16], [26, 18]]) {
    a.rect(3, y, 10, h, P.d).rect(4, y + 1, 8, h - 2, P.m).rect(4, y + 1, 8, 1, P.d).rect(4, y + 1, 1, h - 2, P.d).rect(11, y + 2, 1, h - 3, P.l);
  }
  a.rect(1, 4, 2, 3, IRON.m).rect(1, 38, 2, 3, IRON.m).rect(1, 4, 2, 1, IRON.l).rect(1, 38, 2, 1, IRON.l);
  a.rect(11, 23, 3, 3, GOLD.m).rect(11, 23, 2, 1, GOLD.l).rect(13, 25, 1, 1, GOLD.d);
  finish(a, P);
}

/** Command. Bookcase, 3 x 4: a wood frame with a dark back, three shelves and rows of books of different heights and colours. */
function bookcase(a, def, state) {
  const P = woodPal(state), shelfY = [18, 33, 48], rows = [[4, 14], [20, 13], [35, 13], [50, 10]];
  board(a, 1, 1, 46, 62, P);
  a.rect(4, 4, 40, 56, P.x);
  for (const y of shelfY) board(a, 3, y, 42, 2, P);
  rows.forEach(([top, h], r) => {
    let x = 5;
    while (x < 42) {
      const w = 2 + Math.floor(rnd(x, r, 1) * 3), bh = h - 1 - Math.floor(rnd(x, r, 2) * 5);
      if (rnd(x, r, 3) < 0.12) { x += 3; continue; }
      const c = BOOK_COLORS[Math.floor(rnd(x, r, 4) * BOOK_COLORS.length)], P2 = pal(c, shade(c, -0.4), shade(c, 0.35));
      a.rect(x, top + h - bh, w, bh, P2.m).rect(x, top + h - bh, 1, bh, P2.l).rect(x + w - 1, top + h - bh, 1, bh, P2.d).rect(x, top + h - bh, w, 1, P2.d);
      if (w > 2) a.rect(x, top + h - bh + 3, w, 1, GOLD.m);
      x += w;
    }
  });
  a.rect(1, 1, 46, 2, P.l);
  finish(a, P);
}

/** Command. Sign, 2 x 2: a wood board with a border, lines of writing and nails, on a short post. */
function sign(a, def) {
  const P = palOf(def), B = palFrom(shade(def.c[0], 0.12));
  post(a, 14, 17, 4, 14, P);
  board(a, 2, 2, 28, 16, B);
  a.rect(3, 3, 26, 1, B.l).frame(4, 4, 24, 12, B.d);
  [[6, 6, 20], [6, 9, 14], [6, 12, 18]].forEach(([x, y, w]) => a.rect(x, y, w, 1, P.x));
  for (const [x, y] of [[3, 3], [28, 3], [3, 16], [28, 16]]) a.px(x, y, P.x);
  finish(a, P);
}

/** Pure function. Band, trim and accent palette of a chest wood style: 0 iron, 1 frosted, 2 mossy, 3 sky gold. @example chestTrim(0).band.m // "#9a9fa8" */
export const chestTrim = style => [
  {band: IRON, extra: null},
  {band: pal("#a8c0d8", "#6a8aa8", "#e8f4ff"), extra: "#f4faff"},
  {band: pal("#6a7a50", "#3e4a2a", "#98a870"), extra: "#7aa046"},
  {band: GOLD, extra: "#ffffff"},
][style % 4];

/** Command. Chest, 2 x 2: a domed lid and a box with two metal bands and a lock plate; the four states are the four wood styles with their own trim. */
function chest(a, def, state) {
  const P = woodPal(state), {band, extra} = chestTrim(state);
  a.rect(5, 5, 22, 1, P.m).rect(3, 6, 26, 1, P.m).rect(2, 7, 28, 8, P.m);
  board(a, 2, 14, 28, 16, P, 5);
  a.rect(3, 6, 26, 1, P.l).rect(2, 7, 28, 1, P.l).rect(2, 14, 28, 1, P.x);
  for (const x of [5, 23]) { a.rect(x, 6, 4, 24, band.m).rect(x, 6, 1, 24, band.l).rect(x + 3, 6, 1, 24, band.d); a.rect(x, 14, 4, 1, band.x); }
  a.rect(14, 12, 4, 6, GOLD.m).rect(14, 12, 4, 1, GOLD.l).rect(14, 17, 4, 1, GOLD.d).px(15, 14, "#3a2a10").px(15, 15, "#3a2a10");
  a.rect(3, 30, 4, 1, P.x).rect(25, 30, 4, 1, P.x);
  if (extra) dots(a, 3, 5, 26, 3, extra, 7, state);
  finish(a, P);
}

/** Command. Rope, 1 x 1: a three-pixel twisted rope the full height of the cell, so stacked cells join into one line. */
function rope(a, def) {
  const dark = shade(def.c[1], -0.4);
  for (let y = 0; y < 16; y++) {
    for (let x = 7; x <= 9; x++) a.px(x, y, ((x + y) >> 1) % 2 ? def.c[0] : def.c[1]);
    a.px(6, y, y % 2 ? dark : "#00000000").px(10, y, y % 2 ? "#00000000" : dark);
  }
}

/** Command. Pressure plate, 1 x 1: a flat stone plate in a recessed frame with a red mark and two bolts. */
function pressurePlate(a, def) {
  const P = palOf(def);
  a.rect(0, 13, 16, 3, P.d).rect(0, 13, 16, 1, P.m);
  slab(a, 2, 10, 12, 4, P);
  a.rect(3, 10, 10, 1, P.l).px(3, 12, P.x).px(12, 12, P.x).px(7, 12, "#c84a52").px(8, 12, "#c84a52");
  finish(a, P);
}

/** Command. Cobweb, 1 x 1: threads fanned from the top-left corner with three arcs across them. No outline: it stays thin. */
function cobweb(a, def) {
  const C = def.c[0], rim = def.c[1], radials = [[15, 0], [14, 5], [11, 10], [6, 14], [0, 15]];
  for (const [x, y] of radials) a.line(0, 0, x, y, C);
  for (const t of [0.4, 0.7, 1]) {
    for (let i = 0; i + 1 < radials.length; i++) {
      const [x0, y0] = radials[i], [x1, y1] = radials[i + 1], sag = 0.88;
      a.line(Math.round(x0 * t), Math.round(y0 * t), Math.round((x0 + x1) / 2 * t * sag), Math.round((y0 + y1) / 2 * t * sag), t === 1 ? rim : C);
      a.line(Math.round((x0 + x1) / 2 * t * sag), Math.round((y0 + y1) / 2 * t * sag), Math.round(x1 * t), Math.round(y1 * t), t === 1 ? rim : C);
    }
  }
  a.px(0, 0, rim);
}

/** Command. Rubble, 1 x 1: a small heap of broken stones. */
function rubble(a, def) {
  const P = palOf(def);
  [[4, 12, 3.2], [10, 12, 3.8], [7, 8.5, 3.1], [13, 13, 2], [2, 14, 1.6]].forEach(([x, y, r]) => ball(a, x, y, r, r * 0.85, P));
  finish(a, P);
}

/** Command. Rail beam, 1 x 1: an upright wooden post with a cross beam on top and two short braces, for mineshafts. */
function railBeam(a, def) {
  const P = palOf(def);
  post(a, 6, 4, 4, 12, P);
  board(a, 0, 0, 16, 4, P);
  a.line(6, 8, 2, 4, P.d).line(9, 8, 13, 4, P.d).line(6, 9, 2, 5, P.m).line(9, 9, 13, 5, P.m);
  a.px(3, 1, P.x).px(12, 1, P.x);
  finish(a, P);
}

export const FURNITURE_PAINTERS = {chair, table, bed, door, bookcase, sign, chest, rope, pressure_plate: pressurePlate, cobweb, rubble, post: railBeam};
