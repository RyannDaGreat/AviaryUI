/*
  Patience card art, all original: pips rasterized from shapes, a small bold pixel font for the indices, penguin
  royalty for the picture cards (a penguin bust with crown, tiara or cap, mirrored top to bottom), and six card backs
  painted pixel by pixel. Everything here is pure: a card is a sprite {w, h, pixels} (see pixels.js) that the game
  renders to a canvas once.
*/
import {parseSprite} from "./pixels.js";
import {rankOf, suitOf, isRed} from "./klondike.js";
import {hash2} from "./random.js";

export const CARD_W = 71, CARD_H = 96;
const CORNER = {x: 3, rank: 3, pip: 11};  // index column x; rank and small-pip tops (a fanned card shows both)
const SMALL_PIP = 7, BODY_PIP = 11, ACE_PIP = 27;
const FRAME = {x: 13, y: 10, w: 45, h: 76};  // picture-card frame
const BACK_INSET = 2;  // white margin around a back's design (thin, so the backs' colour shows in a fanned pile)

export const CARD_PALETTE = {
  K: "#000000", w: "#ffffff", R: "#d01818", y: "#e8b020", Y: "#a87810", o: "#ff9a1a", p: "#ff7aa0", g: "#2a8a3a",
  f: "#a8c0d8", F: "#5a7890", u: "#2850e0", c: "#f8f0d8", d: "#c8c0a8",
};
const ROBES = {red: "#c81e1e", black: "#2848b0"};

const FONT = {
  1: ["..#..", ".#.#.", "#...#", "#...#", "#####", "#...#", "#...#"],
  2: [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  3: ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  4: ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  5: ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  6: [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  7: ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  8: [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  9: [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  10: [".#..##.", "##.#..#", ".#.#..#", ".#.#..#", ".#.#..#", ".#.#..#", ".#..##."],
  11: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  12: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  13: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
};

/**
 * Pure function. Bold pixel text: every ink pixel also inks the pixel to its right (the grid grows by one column).
 *
 * Examples:
 *   boldRows(["#.#"]) // ["####"]
 */
export function boldRows(rows) {
  return rows.map(row => [...row + "."].map((ch, x) => (ch === "#" || row[x - 1] === "#" ? "#" : ".")).join(""));
}

const HAND_PIPS = {
  7: [
    ["..###..", "..###..", "##.#.##", "#######", "##.#.##", "...#...", "..###.."],
    ["...#...", "..###..", ".#####.", "#######", ".#####.", "..###..", "...#..."],
    [".......", ".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."],
    ["...#...", "..###..", ".#####.", "#######", "##.#.##", "...#...", "..###.."],
  ],
  11: [
    ["....###....", "...#####...", "...#####...", "....###....", ".###.#.###.", "###########", "###########", ".###.#.###.", ".....#.....", "....###....", "...#####..."],
  ],
};

/**
 * Pure function. A suit pip rasterized from shapes at `size` x `size` pixels ("#" ink), 4x4 samples per pixel.
 *
 * Examples:
 *   pipRows(1, 7)[3] // "#######"
 *   pipRows(2, 7)[0].includes(".") // true
 */
export function pipRows(suit, size) {
  const circle = (u, v, cu, cv, r) => (u - cu) ** 2 + (v - cv) ** 2 <= r * r;
  const shapes = [
    (u, v) => circle(u, v, 0, -0.5, 0.38) || circle(u, v, -0.5, 0.1, 0.38) || circle(u, v, 0.5, 0.1, 0.38)
      || (Math.abs(u) < 0.16 && v > -0.3 && v < 0.3) || (v >= 0.2 && v <= 0.98 && Math.abs(u) <= 0.08 + (v - 0.2) * 0.45),
    (u, v) => Math.abs(u) / 0.78 + Math.abs(v) <= 1,
    (u, v) => circle(u, v, -0.46, -0.38, 0.5) || circle(u, v, 0.46, -0.38, 0.5) || (v >= -0.42 && Math.abs(u) <= 0.96 * (0.97 - v) / 1.39),
    (u, v) => circle(u, v, -0.45, 0.22, 0.45) || circle(u, v, 0.45, 0.22, 0.45) || (v <= 0.25 && Math.abs(u) <= 0.9 * (v + 0.98) / 1.23)
      || (v >= 0.35 && v <= 0.98 && Math.abs(u) <= 0.09 + (v - 0.35) * 0.55),
  ];
  if (HAND_PIPS[size]?.[suit]) return HAND_PIPS[size][suit];  // small sizes read better drawn by hand
  const inside = shapes[suit], n = 4;
  return Array.from({length: size}, (_, y) => Array.from({length: size}, (_, x) => {
    let hits = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = ((x + (i + 0.5) / n) / size) * 2 - 1, v = ((y + (j + 0.5) / n) / size) * 2 - 1;
      if (inside(u, v)) hits++;
    }
    return hits * 2 >= n * n ? "#" : ".";
  }).join(""));
}

/**
 * Pure function. Rows turned half a turn (the lower half of a card, upside down).
 *
 * Examples:
 *   turnRows(["ab", "cd"]) // ["dc", "ba"]
 */
export function turnRows(rows) {
  return rows.map(row => [...row].reverse().join("")).reverse();
}

/**
 * Pure function. Writes rows into a character grid (an array of character arrays) at (x, y): "." is transparent,
 * "#" becomes ink, other characters are copied. Returns the grid (a new one).
 *
 * Examples:
 *   put([[".", "."], [".", "."]], ["#"], 1, 1, "R").map(r => r.join("")) // ["..", ".R"]
 */
export function put(grid, rows, x, y, ink) {
  const out = grid.map(row => [...row]);
  rows.forEach((row, dy) => [...row].forEach((ch, dx) => {
    if (ch === "." || !out[y + dy] || out[y + dy][x + dx] === undefined) return;
    out[y + dy][x + dx] = ch === "#" ? ink : ch;
  }));
  return out;
}

/**
 * Pure function. A blank card: white with a one-pixel black border and rounded corners.
 *
 * Examples:
 *   blankCard()[0].join("").slice(0, 5) // "...KK"
 *   blankCard()[48][0] // "K"
 */
export function blankCard() {
  const corner = ["...", ".KK", ".Kw"];  // the top-left corner; the others are mirrored
  return Array.from({length: CARD_H}, (_, y) => Array.from({length: CARD_W}, (_, x) => {
    const cx = Math.min(x, CARD_W - 1 - x), cy = Math.min(y, CARD_H - 1 - y);
    if (cx < 3 && cy < 3) return corner[cy][cx];
    return cx === 0 || cy === 0 ? "K" : "w";
  }));
}

// Where the body pips of 2..10 sit, as [x share, y share] of the card; pips below the middle are drawn upside down.
const L = 0.29, M = 0.5, RT = 0.71, TOP = 0.2, BOT = 0.8;
const PIP_SPOTS = {
  2: [[M, TOP], [M, BOT]], 3: [[M, TOP], [M, 0.5], [M, BOT]],
  4: [[L, TOP], [RT, TOP], [L, BOT], [RT, BOT]], 5: [[L, TOP], [RT, TOP], [M, 0.5], [L, BOT], [RT, BOT]],
  6: [[L, TOP], [RT, TOP], [L, 0.5], [RT, 0.5], [L, BOT], [RT, BOT]],
  7: [[L, TOP], [RT, TOP], [M, 0.35], [L, 0.5], [RT, 0.5], [L, BOT], [RT, BOT]],
  8: [[L, TOP], [RT, TOP], [M, 0.35], [L, 0.5], [RT, 0.5], [M, 0.65], [L, BOT], [RT, BOT]],
  9: [[L, TOP], [RT, TOP], [L, 0.4], [RT, 0.4], [M, 0.5], [L, 0.6], [RT, 0.6], [L, BOT], [RT, BOT]],
  10: [[L, TOP], [RT, TOP], [M, 0.3], [L, 0.4], [RT, 0.4], [L, 0.6], [RT, 0.6], [M, 0.7], [L, BOT], [RT, BOT]],
};

/**
 * Pure function. The penguin royalty bust for the top half of a picture card (43 x 37): K wears a crown and holds a
 * sceptre, Q a tiara and a flower, J a feathered cap and a fish. "r" is the robe (coloured by suit).
 *
 * Examples:
 *   courtRows(13).length // 37
 *   courtRows(12)[0].length // 43
 */
export function courtRows(rank) {
  const w = 43, h = 37, cx = 21;
  const ell = (x, y, ex, ey, rx, ry) => ((x - ex) / rx) ** 2 + ((y - ey) / ry) ** 2 <= 1;
  let grid = Array.from({length: h}, (_, y) => Array.from({length: w}, (_, x) => {
    const half = 8 + (y - 20) * 0.62, d = Math.abs(x - cx);
    if (y >= 20 && d <= half) {  // the robe, with an ermine collar, gold trim and the white penguin chest
      if (y <= 22) return (x + y) % 4 === 0 ? "K" : "w";
      if (d > half - 1) return "y";
      if (d <= (y - 20) * 0.33 + 1) return "w";
      return "r";
    }
    if (ell(x, y, cx - 12, 27, 2.6, 6.5) || ell(x, y, cx + 12, 27, 2.6, 6.5)) return "K";  // flippers
    if (ell(x, y, 18.6, 13, 3.6, 3.6) || ell(x, y, 23.4, 13, 3.6, 3.6) || ell(x, y, cx, 15.5, 4, 2.6)) return "w";  // face
    if (ell(x, y, cx, 12.5, 7.6, 7.6)) return "K";  // head
    return ".";
  }));
  grid = put(grid, ["K...K"], 19, 12, "K");
  grid = put(grid, ["ooo", ".o."], 20, 16, "o");
  const items = {
    13: {head: ["y..y..y..y..y", "yy.yy.y.yy.yy", "yyyyyyyyyyyyy", "yRyyyRyyyRyyy".replace(/R/g, "R"), "yyyyyyyyyyyyy"], hx: 15, hy: 1,
      hand: [".yRy.", "yyyyy", ".yyy.", "..y..", "..y..", "..y..", "..y..", "..y..", "..y..", "..y..", "..y..", "..y..", "..y..", "..y..", "..y..", ".yyy.", "..y.."], ix: 4, iy: 12},
    12: {head: ["....u....", "...yyy...", ".y.yuy.y.", "yyyyyyyyy"], hx: 17, hy: 2,
      hand: [".p.p.", "ppypp", ".ppp.", "..g..", ".gg..", "..g..", "..gg.", "..g..", "..g..", ".gg..", "..g..", "..g..", "..g.."], ix: 4, iy: 14},
    11: {head: ["..............ww", "............www.", "....rrrrrrrrww..", "..rrrrrrrrrrrr..", ".rrrrrrrrrrrrrr.", "yyyyyyyyyyyyyyyy"], hx: 13, hy: 0,
      hand: ["..f..", ".fff.", "fffff", "fKfff", "fffff", "fffff", "fFfff", "fffff", "fffFf", ".fff.", "..f..", ".f.f.", "f...f"], ix: 4, iy: 14},
  };
  const item = items[rank];
  grid = put(grid, item.head, item.hx, item.hy, "y");
  grid = put(grid, item.hand, item.ix, item.iy, "y");
  return grid.map(row => row.join(""));
}

/**
 * Pure function. The face of a card as a character grid (see CARD_PALETTE; "S" is the suit colour, "r" the robe).
 *
 * Examples:
 *   cardRows(0).length // 96
 *   cardRows(0).join("").includes("S") // true
 */
export function cardRows(id) {
  const rank = rankOf(id), suit = suitOf(id);
  const index = boldRows(FONT[rank]), small = pipRows(suit, SMALL_PIP);
  let grid = blankCard();
  grid = put(grid, index, CORNER.x + Math.floor((SMALL_PIP - index[0].length) / 2), CORNER.rank, "S");
  grid = put(grid, small, CORNER.x, CORNER.pip, "S");
  grid = put(grid, turnRows(index), CARD_W - 1 - CORNER.x - index[0].length - Math.floor((SMALL_PIP - index[0].length) / 2) + 1, CARD_H - CORNER.rank - index.length, "S");
  grid = put(grid, turnRows(small), CARD_W - CORNER.x - SMALL_PIP, CARD_H - CORNER.pip - SMALL_PIP, "S");
  if (rank === 1) {
    const ace = pipRows(suit, ACE_PIP);
    grid = put(grid, ace, Math.floor((CARD_W - ACE_PIP) / 2), Math.floor((CARD_H - ACE_PIP) / 2), "S");
  } else if (rank <= 10) {
    const pip = pipRows(suit, BODY_PIP), turned = turnRows(pip);
    for (const [sx, sy] of PIP_SPOTS[rank]) {
      const x = Math.round(sx * CARD_W - BODY_PIP / 2), y = Math.round(sy * CARD_H - BODY_PIP / 2);
      grid = put(grid, sy > 0.5 ? turned : pip, x, y, "S");
    }
  } else {
    const ink = "S", frame = Array.from({length: FRAME.h}, (_, y) => Array.from({length: FRAME.w}, (_, x) =>
      (x === 0 || y === 0 || x === FRAME.w - 1 || y === FRAME.h - 1 ? "#" : ".")).join(""));
    const court = courtRows(rank);
    grid = put(grid, court, FRAME.x + 1, FRAME.y + 1, ink);
    grid = put(grid, turnRows(court), FRAME.x + 1, FRAME.y + 1 + court.length, ink);
    grid = put(grid, frame, FRAME.x, FRAME.y, ink);
    grid = put(grid, pipRows(suit, SMALL_PIP), FRAME.x + FRAME.w - SMALL_PIP - 3, FRAME.y + 3, ink);
    grid = put(grid, turnRows(pipRows(suit, SMALL_PIP)), FRAME.x + 3, FRAME.y + FRAME.h - SMALL_PIP - 3, ink);
  }
  return grid.map(row => row.join(""));
}

/**
 * Pure function. A card face as a sprite. mono (Pebble): the red suit's ink stays red here and is dithered to a
 * hatching when drawn, while indices stay readable.
 *
 * Examples:
 *   cardSprite(25).w // 71
 *   cardSprite(25).pixels.includes("#d01818") // true
 */
export function cardSprite(id) {
  const red = isRed(id);
  return parseSprite(cardRows(id), {...CARD_PALETTE, S: red ? CARD_PALETTE.R : CARD_PALETTE.K, r: red ? ROBES.red : ROBES.black});
}

// ---- card backs ------------------------------------------------------------------------------------------------

export const BACKS = [
  {id: "lattice", name: "Blue Lattice"}, {id: "snow", name: "Snowfall"}, {id: "floe", name: "Night Floe"},
  {id: "aurora", name: "Aurora"}, {id: "scales", name: "Fish Scales"}, {id: "argyle", name: "Red Argyle"},
];

const FLAKE = [".#.#.#.", "..###..", "#.###.#", "#######", "#.###.#", "..###..", ".#.#.#."];
const SMALL_PENGUIN = [
  "...KKK...", "..KKKKK..", "..KwKwK..", ".KKwooKK.", ".KwwwwwK.", "KKwwwwwKK", "KKwwwwwKK", "K.wwwwwK.",
  "..wwwwwK.", "..wwwwwK.", "..KwwwKK.", "..oo.oo..",
];

/**
 * Pure function. The colour of a back design at pixel (x, y) of its design area (w x h). The designs are drawn by
 * rules: a lattice, a snowflake tiling, a night scene with a penguin on a floe, aurora curtains, fish scales and
 * an argyle.
 *
 * Examples:
 *   backColor("lattice", 0, 0, 63, 88) // "#9cc4f4"
 *   backColor("argyle", 4, 4, 63, 88) === backColor("argyle", 4, 4, 63, 88) // true
 */
export function backColor(design, x, y, w, h) {
  if (design === "lattice") return (x + y) % 6 === 0 || (x - y + 600) % 6 === 0 ? "#9cc4f4" : (x + y) % 6 === 3 && (x - y + 600) % 6 === 3 ? "#5a8ad8" : "#1848a8";
  if (design === "snow") {
    const tx = (x + (Math.floor(y / 14) % 2) * 7) % 14, ty = y % 14;
    if (tx < 7 && ty < 7 && FLAKE[ty][tx] === "#") return "#ffffff";
    return hash2(x, y, 7) < 0.03 ? "#8ab4ec" : "#123a7a";
  }
  if (design === "floe") {
    const px = x - Math.floor((w - SMALL_PENGUIN[0].length) / 2), py = y - (h - 26);
    if (px >= 0 && py >= 0 && px < SMALL_PENGUIN[0].length && py < SMALL_PENGUIN.length && SMALL_PENGUIN[py][px] !== ".")
      return {K: "#000000", w: "#ffffff", o: "#ff9a1a"}[SMALL_PENGUIN[py][px]];
    const floeTop = h - 15 + Math.round(Math.sin(x / 5) * 1.5);
    if (y >= floeTop) return y < floeTop + 2 ? "#ffffff" : y > h - 6 ? "#1c4a8a" : (x + y) % 7 === 0 ? "#b8d4f0" : "#e4f0fc";
    if ((x - w * 0.75) ** 2 + (y - 14) ** 2 <= 36) return (x - w * 0.75 + 2) ** 2 + (y - 13) ** 2 <= 30 ? "#0a1a44" : "#fff4c0";
    if (hash2(x, y, 3) < 0.025) return "#ffffff";
    return y < h * 0.3 ? "#0a1a44" : y < h * 0.6 ? ((x + y) % 2 ? "#0a1a44" : "#16306a") : "#16306a";
  }
  if (design === "aurora") {
    const band = (k, phase) => Math.abs(y - (h * k + Math.sin(x / 7 + phase) * 6 + Math.sin(x / 3 + phase) * 2));
    if (band(0.32, 0) < 3) return (x + y) % 2 ? "#40e0a0" : "#20b080";
    if (band(0.5, 2) < 2) return (x + y) % 2 ? "#b070f0" : "#8050c0";
    if (band(0.66, 4) < 2) return "#30c090";
    return hash2(x, y, 5) < 0.02 ? "#ffffff" : "#081830";
  }
  if (design === "scales") {
    const row = Math.floor(y / 6), sx = (x + (row % 2) * 4) % 8, sy = y % 6;
    const d = Math.hypot(sx - 4, sy - 0.5);
    if (d > 3.2 && d < 4.4) return "#0e5a60";
    return row % 2 ? "#f08a30" : "#e06a20";
  }
  if (design === "argyle") {
    const ax = Math.abs((x % 16) - 8), ay = Math.abs((y % 16) - 8);
    if ((x + y) % 16 === 0 || (x - y + 1600) % 16 === 0) return "#ffe0a0";
    return ax + ay < 8 ? "#c01c28" : "#7a0e18";
  }
  throw new Error(`No card back named ${design}`);
}

/**
 * Pure function. A card back as a sprite: the blank card with the design inside a white margin.
 *
 * Examples:
 *   backSprite("aurora").h // 96
 *   backSprite("lattice").pixels[CARD_W * 10 + 11] // "#1848a8"
 */
export function backSprite(design) {
  const rows = blankCard().map(row => row.join(""));
  const sprite = parseSprite(rows, CARD_PALETTE);
  const w = CARD_W - 2 * BACK_INSET, h = CARD_H - 2 * BACK_INSET;
  const pixels = sprite.pixels.map((color, i) => {
    const x = i % CARD_W - BACK_INSET, y = Math.floor(i / CARD_W) - BACK_INSET;
    return x >= 0 && y >= 0 && x < w && y < h ? backColor(design, x, y, w, h) : color;
  });
  return {...sprite, pixels};
}
