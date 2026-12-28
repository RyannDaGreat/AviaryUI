/*
  Toboggan pixel art, as character rows (see pixels.js) with one shared palette. Hand-drawn sprites (penguin, fish,
  flags, walrus) plus generated ones (trees, rocks, drifts, holes, ramps), so the slope stays consistent. The penguin's
  turning frames are its straight-down sprite rotated pixel by pixel (rotateRows).
*/
import {patchRows} from "./pixels.js";

export const PALETTE = {
  k: "#101820", K: "#000000", w: "#ffffff", o: "#ff9a1a", O: "#c86a00", y: "#ffe040",
  g: "#3c9a4a", G: "#1d5a2c", t: "#8a5a2c", T: "#5a3818",
  s: "#ffffff", c: "#d2e2f4", C: "#a8c4e4", b: "#5a7eae",
  r: "#9aa2ac", R: "#5c646e", h: "#2a6aaa", H: "#123c6c", i: "#cfeeff",
  f: "#a8c0d8", F: "#5a7890", e: "#e02828", u: "#2850e0",
  m: "#9a6440", M: "#5c3a22", n: "#d8b088", N: "#b08660", v: "#fff4d8", p: "#ff8aa0",
};


// Tumbled over after a crash: on its back, white belly up, flippers and feet in the air.
export const PENGUIN_CRASH = [
  "....................",
  "........y...........",
  "...y.........y......",
  "......kkkkkk........",
  "....kkwwwwwwkk...y..",
  "k..kwwwwwwwwwwk..k..",
  ".kkkwwwwwwwwwwkkk...",
  "...kwwwwwwwwwwwk....",
  "...kwwwwwwwwwwwko...",
  "..okkwwwwwwwwwkk.o..",
  "...o.kkwwwwwwkk.....",
  "......kkkkkkkk......",
  ".......kkwwkk.......",
  "........kooK........",
  "....................",
  "....................",
];

// Fell into an ice hole: just the head above the water, inside a splash ring.
export const PENGUIN_SWIM = [
  "....i..........i....",
  ".i...iiiiiiiiii...i.",
  "...iihhhhhhhhhhii...",
  "..ihhhhhkkkkhhhhhi..",
  ".ihhhhhkkkkkkhhhhhi.",
  ".ihhhhhkwkkwkhhhhhi.",
  ".ihhhhhkkookkhhhhhi.",
  "..ihhhhhHkkHhhhhhi..",
  "...iiHHHHHHHHHHii...",
  ".i...iiiiiiiiii...i.",
  "....................",
];

// Stuck head first in the snow after the walrus burps it out: feet kicking in the air.
export const PENGUIN_STUCK = [
  "....o......o....",
  "....oo....oo....",
  ".....ok..ko.....",
  "......kkkk......",
  "......kkkk......",
  ".....wkkkkw.....",
  ".....wkkkkw.....",
  "...ccsssssscc...",
  "..cssssssssssc..",
  ".Cccccccccccccc.",
];

export const FISH = [
  "...ffff...f.",
  "..fffFff.ff.",
  ".fKfffFffff.",
  "..fffFff.ff.",
  "...ffff...f.",
];

const FLAG_ROWS = [
  "kxxx..",
  "kxxxxx",
  "kxxx..",
  "k.....",
  "k.....",
  "k.....",
  "k.....",
  "k.....",
  "k.....",
  "k.....",
  "k.....",
  "kk....",
];
export const FLAG_RED = FLAG_ROWS.map(row => row.replace(/x/g, "e"));
export const FLAG_BLUE = FLAG_ROWS.map(row => row.replace(/x/g, "u"));

export const WALRUS = [
  "........MMMMMMMM........",
  "......MMmmmmmmmmMM......",
  ".....MmmmmmmmmmmmmM.....",
  "....MmmKKmmmmmmKKmmM....",
  "....MmmKKmmmmmmKKmmM....",
  "...MmmmmmmmmmmmmmmmmM...",
  "...MmmnnnnnnnnnnnnmmM...",
  "..MmmnnknnnKKnnnknnmmM..",
  "..MmmnnnknnKKnnknnnmmM..",
  "..MmmmnnnnnnnnnnnnmmmM..",
  "..MmmmmvvnnnnnnvvmmmmM..",
  ".MmmmmmvvmmmmmmvvmmmmmM.",
  "MmmmmmmvvmmmmmmvvmmmmmmM",
  "MmmMmmmvvmmmmmmvvmmmMmmM",
  "MmMMmmmmmmmmmmmmmmmmMMmM",
  ".MM.MmmmmmmmmmmmmmmM.MM.",
  "....MmmmmmmmmmmmmmmM....",
  "...MMmmmmmmmmmmmmmmMM...",
  "..MMMMMMMMMMMMMMMMMMMM..",
  "........................",
];
// Second running frame: flippers swung up.
export const WALRUS_RUN = patchRows(WALRUS, [
  [0, 11, ".M"], [22, 11, "M."], [0, 12, "MM"], [22, 12, "MM"],
  [0, 13, ".MmM"], [20, 13, "MmM."], [0, 14, "..MM"], [20, 14, "MM.."], [0, 15, "...."], [20, 15, "...."],
]);
// Mouth wide open, penguin feet sticking out.
export const WALRUS_CHOMP = patchRows(WALRUS, [
  [6, 9, "nnKKKKKKKKnn"], [6, 10, "mvKKKKKKKKvm"], [6, 11, "mvKKKoKKoKvm"], [6, 12, "mvKKKoKKoKvm"], [7, 13, "vmmmmmmmmv"],
]);
// Chewing: mouth shut, cheeks puffed.
export const WALRUS_CHEW = patchRows(WALRUS, [[2, 9, "MmmmnnnnNNNNnnnnmmmM"], [1, 10, "MmmmmmvvnNNNNnvvmmmmmM"], [3, 3, "MmmmmmmmmmmmmmmmmM"], [3, 4, "MmmMMmmmmmmmmMMmmM"]]);
// The burp: eyes shut, round mouth.
export const WALRUS_BURP = patchRows(WALRUS, [[3, 3, "MmmmmmmmmmmmmmmmmM"], [3, 4, "MmMMMmmmmmmmMMMmmM"], [8, 9, "nnKKKKnn"], [8, 10, "vvKKKKvv"], [8, 11, "vvmKKmvv"]]);

/**
 * Pure function. Rows built from [x, text] runs placed one per row on a blank w-wide grid (so hand-drawn art needs
 * no padding by hand).
 *
 * Examples:
 *   placedRows(5, [[2, "a"], [1, "bcd"]]) // ["..a..", ".bcd."]
 */
export function placedRows(w, runs) {
  return runs.map(([x, text]) => ".".repeat(x) + text + ".".repeat(w - x - text.length));
}

// A snowy pine, lit from the left: tiers of branches with snow-laden tips, on a short trunk.
export const TREE = placedRows(16, [
  [7, "s"], [6, "sgs"], [6, "gGG"], [5, "sgGGs"], [5, "ggGGG"], [4, "sggGGGs"], [4, "gggGGGG"], [3, "sssgGGsss"],
  [4, "sggGGGs"], [3, "sggggGGGs"], [3, "ggggGGGGG"], [2, "sgggGGGGGGs"], [2, "ssssgGGssss"], [3, "sgggGGGGs"],
  [2, "sggggGGGGGs"], [2, "gggggGGGGGG"], [1, "sggggGGGGGGGs"], [1, "gggggGGGGGGGG"], [0, "sssggggGGGGGsss"],
  [1, "ssgggGGGGGGss"], [3, "sssssssss"], [6, "TtT"], [6, "TtT"], [5, "cTtTc"],
]);

/**
 * Pure function. An ellipse filled by a shading rule: shade(dx, dy) -> character, where (dx, dy) is the
 * position relative to the centre scaled to the unit circle.
 *
 * Examples:
 *   ellipseRows(5, 3, () => "r") // [".rrr.", "rrrrr", ".rrr."]
 */
export function ellipseRows(w, h, shade) {
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  return Array.from({length: h}, (_, y) => Array.from({length: w}, (_, x) => {
    const dx = (x - cx) / (w / 2), dy = (y - cy) / (h / 2);
    return dx * dx + dy * dy <= 1 ? shade(dx, dy) : ".";
  }).join(""));
}

/**
 * Pure function. A boulder: lit on its upper left, dark on its lower right, a cap of snow on top.
 *
 * Examples:
 *   rockRows()[0].includes("s") // true
 */
export function rockRows() {
  return ellipseRows(14, 9, (dx, dy) => (dy < -0.45 && dx < 0.4 ? "s" : dx + dy > 0.55 ? "R" : dx + dy < -0.5 ? "c" : "r"));
}

/**
 * Pure function. A snow drift: a soft white heap with blue shade underneath.
 *
 * Examples:
 *   driftRows().length // 7
 */
export function driftRows() {
  return ellipseRows(22, 7, (dx, dy) => (dy > 0.45 ? "C" : dy > 0.05 && dx > -0.2 ? "c" : "s"));
}

/**
 * Pure function. A hole in the ice: dark water inside a ring of lit ice.
 *
 * Examples:
 *   holeRows()[4][10] // "H"
 */
export function holeRows() {
  return ellipseRows(20, 9, (dx, dy) => {
    const r = dx * dx + dy * dy;
    if (r > 0.62) return dy < 0 ? "b" : "i";
    return r < 0.2 ? "H" : dy < -0.1 ? "H" : "h";
  });
}

/**
 * Pure function. A snow ramp (kicker) seen from above: a trapezoid of packed snow, its rising face shaded and its
 * lip a dark line on the downhill edge.
 *
 * Examples:
 *   rampRows().length // 10
 *   rampRows()[9] // "..bbbbbbbbbbbbbbbbbb.."
 */
export function rampRows() {
  const w = 22, h = 10;
  return Array.from({length: h}, (_, y) => Array.from({length: w}, (_, x) => {
    const inset = Math.floor((h - 1 - y) / 2) + 2;
    if (x < inset || x >= w - inset) return ".";
    if (y === h - 1) return "b";
    return y > h - 4 ? "C" : (x + y) % 6 === 0 ? "c" : "s";
  }).join(""));
}

/**
 * Pure function. Character rows turned by `angle` radians (clockwise on screen, y pointing down) about their
 * centre, on a square canvas big enough for any angle. Each output pixel takes the most common source character
 * among samples x samples points inside it (a majority vote keeps thin lines whole better than one sample does).
 *
 * Examples:
 *   rotateRows(["ab", "cd"], 0) // ["ab", "cd"]
 *   rotateRows(["ab", "cd"], Math.PI / 2) // ["ca", "db"]
 */
export function rotateRows(rows, angle, samples = 4) {
  const h = rows.length, w = rows[0].length, size = Math.max(w, h);
  const cos = Math.cos(angle), sin = Math.sin(angle), half = (size - 1) / 2;
  const source = (px, py) => {
    const sx = Math.round(cos * px + sin * py + (w - 1) / 2), sy = Math.round(-sin * px + cos * py + (h - 1) / 2);
    return sx >= 0 && sy >= 0 && sx < w && sy < h ? rows[sy][sx] : ".";
  };
  return Array.from({length: size}, (_, y) => Array.from({length: size}, (_, x) => {
    const votes = new Map();
    for (let j = 0; j < samples; j++) for (let i = 0; i < samples; i++) {
      const ch = source(x - half + (i + 0.5) / samples - 0.5, y - half + (j + 0.5) / samples - 0.5);
      votes.set(ch, (votes.get(ch) ?? 0) + (ch === "." ? 0.9 : 1));  // ties go to the ink, so outlines survive
    }
    return [...votes].sort((a, b) => b[1] - a[1])[0][0];
  }).join(""));
}

// A 3x5 pixel font for the floating score texts and the burp.
const FONT = {
  0: ["###", "#.#", "#.#", "#.#", "###"], 1: [".#.", "##.", ".#.", ".#.", "###"], 2: ["###", "..#", "###", "#..", "###"],
  3: ["###", "..#", ".##", "..#", "###"], 4: ["#.#", "#.#", "###", "..#", "..#"], 5: ["###", "#..", "###", "..#", "###"],
  6: ["###", "#..", "###", "#.#", "###"], 7: ["###", "..#", ".#.", ".#.", ".#."], 8: ["###", "#.#", "###", "#.#", "###"],
  9: ["###", "#.#", "###", "..#", "###"], "+": ["...", ".#.", "###", ".#.", "..."], "!": [".#.", ".#.", ".#.", "...", ".#."],
  B: ["##.", "#.#", "##.", "#.#", "##."], U: ["#.#", "#.#", "#.#", "#.#", "###"], R: ["##.", "#.#", "##.", "#.#", "#.#"],
  P: ["##.", "#.#", "##.", "#..", "#.."], " ": ["...", "...", "...", "...", "..."], x: ["...", "#.#", ".#.", "#.#", "..."],
};

/**
 * Pure function. Text in the 3x5 pixel font as rows ("#" ink), one blank column between letters.
 *
 * Examples:
 *   textRows("+1")[2] // "###..#."
 *   textRows("1")[0] // ".#."
 */
export function textRows(text) {
  const glyphs = [...text].map(ch => {
    const glyph = FONT[ch];
    if (!glyph) throw new Error(`No pixel-font glyph for "${ch}"`);
    return glyph;
  });
  return Array.from({length: 5}, (_, y) => glyphs.map(g => g[y]).join("."));
}

export const SPRITES = {
  crash: PENGUIN_CRASH, swim: PENGUIN_SWIM, stuck: PENGUIN_STUCK,
  fish: FISH, flagRed: FLAG_RED, flagBlue: FLAG_BLUE,
  walrus: WALRUS, walrusRun: WALRUS_RUN, walrusChomp: WALRUS_CHOMP, walrusChew: WALRUS_CHEW, walrusBurp: WALRUS_BURP,
  tree: TREE, rock: rockRows(), drift: driftRows(), hole: holeRows(), ramp: rampRows(),
};

const PENGUIN_SIZE = 20;
// The belly-sliding penguin seen from above, as ellipses in its own frame: u forward (head first), v across.
// First match wins. [char, u, v, radius along u, radius across v]
const PENGUIN_PARTS = [
  ["o", 7.8, 0, 1.4, 1.0],                         // beak
  ["w", 5.4, 1.35, 0.7, 0.7], ["w", 5.4, -1.35, 0.7, 0.7],  // eye patches
  ["k", 4.9, 0, 2.7, 2.6],                         // head
  ["flippers"],
  ["body", -1.0, 0, 5.6, 4.0],
  ["o", -7.4, 1.5, 1.2, 0.8], ["o", -7.4, -1.5, 1.2, 0.8],  // feet
];
const FLIPPERS = {spread: [0.4, 5.2, 1.1, 2.2], tuck: [-0.4, 3.8, 2.8, 1.0]};  // [u, |v|, radius u, radius v]
const BELLY_RIM = 0.72;  // beyond this share of the body's half-width, the white belly shows at the sides

/**
 * Pure function. The penguin sprite heading at `angle` radians (0 straight downhill, positive to the right),
 * rasterized from PENGUIN_PARTS with 3x3 samples per pixel. tuck: flippers pressed in (turbo).
 *
 * Examples:
 *   penguinRows(0).length // 20
 *   penguinRows(0).every(r => r === [...r].reverse().join("")) // true
 *   penguinRows(0).join("").includes("o") // true
 */
export function penguinRows(angle, tuck = false) {
  const hx = Math.sin(angle), hy = Math.cos(angle), half = PENGUIN_SIZE / 2, samples = 3;
  const [fu, fv, fru, frv] = tuck ? FLIPPERS.tuck : FLIPPERS.spread;
  const inside = (u, v, cu, cv, ru, rv) => ((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2 <= 1;
  const partAt = (px, py) => {
    const u = px * hx + py * hy, v = px * hy - py * hx;
    for (const [ch, cu, cv, ru, rv] of PENGUIN_PARTS) {
      if (ch === "flippers") { if (inside(u, Math.abs(v), fu, fv, fru, frv)) return "k"; continue; }
      if (!inside(u, v, cu, cv, ru, rv)) continue;
      return ch !== "body" ? ch : Math.abs(v - cv) / rv > BELLY_RIM ? "w" : "k";
    }
    return ".";
  };
  return Array.from({length: PENGUIN_SIZE}, (_, y) => Array.from({length: PENGUIN_SIZE}, (_, x) => {
    const votes = new Map();
    for (let j = 0; j < samples; j++) for (let i = 0; i < samples; i++) {
      const ch = partAt(x - half + (i + 0.5) / samples, y - half + (j + 0.5) / samples);
      votes.set(ch, (votes.get(ch) ?? 0) + (ch === "." ? 0.9 : 1));
    }
    return [...votes].sort((a, b) => b[1] - a[1])[0][0];
  }).join(""));
}

/**
 * Pure function. The penguin's turning frames: TURN_FRAMES sprites from straight down (index 0) to fully across to
 * the right (the last); left turns are drawn mirrored.
 *
 * Examples:
 *   penguinFrames().length // 5
 *   penguinFrames(true)[4][0].length // 20
 */
export function penguinFrames(tuck = false) {
  return Array.from({length: TURN_FRAMES}, (_, i) => penguinRows((i / (TURN_FRAMES - 1)) * Math.PI / 2, tuck));
}
export const TURN_FRAMES = 5;

