/* All tile and sprite art, generated in code. Sprites are character-grid pixel maps (one char per pixel, "." is
   transparent) with a palette per sprite; tiles are built from small maps plus a few procedural passes (autotile edges,
   texture, waves). Everything is rasterized once by createArt() into atlas canvases and drawn with drawImage.
   SEMANTIC BINDING: tile-codes (every code in tiles.js has art in every theme)
   SEMANTIC BINDING: entity-types (sprite names used by render.js)
   SEMANTIC BINDING: theme-list (THEME_PALETTES has one entry per THEMES name) */

import {TILE, THEMES} from "./constants.js";
import {TILES} from "./tiles.js";

const ATLAS_SIZE = 1024;  // atlas page side: holds a few thousand small images and fits every GPU's texture limit
const BACK_MIX = 0.45;  // back-layer tiles move this far toward the theme's shade colour so they read as background
const SPRITE_OUTLINE = "#1a1424";  // the dark outline every sprite gets (near-black plum reads on light and dark skies)
const PIP_VARIANTS = ["normal", "frost", "star0", "star1", "star2", "star3"];

/* ---------------------------------------------------------------- colours ---------------------------------------- */

/**
 * Pure function. Parses "#rrggbb" or "#rrggbbaa" into [r, g, b, a] (0-255).
 *
 * @param {string} hex
 * @returns {number[]}
 *
 * @example parseHex("#ff8000") // [255, 128, 0, 255]
 * @example parseHex("#00000080") // [0, 0, 0, 128]
 */
function parseHex(hex) {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex);
  if (!m) throw new Error(`Bad colour "${hex}" (expected #rrggbb or #rrggbbaa)`);
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255, m[2] ? parseInt(m[2], 16) : 255];
}

/**
 * Pure function. Linear mix of two [r, g, b, a] colours; alpha is kept from the first.
 *
 * @example mixRgba([0, 0, 0, 255], [255, 255, 255, 255], 0.5) // [128, 128, 128, 255]
 */
function mixRgba(a, b, t) {
  return [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)).concat(a[3]);
}

/**
 * Pure function. A hex colour moved toward another hex colour, as hex.
 *
 * @example mixHex("#000000", "#ffffff", 0.5) // "#808080"
 */
function mixHex(a, b, t) {
  return "#" + mixRgba(parseHex(a), parseHex(b), t).slice(0, 3).map(v => v.toString(16).padStart(2, "0")).join("");
}

/* ---------------------------------------------------------------- bitmaps ---------------------------------------- */
/* A bitmap is {w, h, data: Uint8ClampedArray RGBA}. Functions return new bitmaps unless named as commands. */

/** Pure function. A transparent w x h bitmap. @example makeBitmap(2, 1).data.length // 8 */
function makeBitmap(w, h) {
  return {w, h, data: new Uint8ClampedArray(w * h * 4)};
}

/** Pure function. A copy of a bitmap. @example copyBitmap(makeBitmap(1, 1)).w // 1 */
function copyBitmap(bmp) {
  return {w: bmp.w, h: bmp.h, data: new Uint8ClampedArray(bmp.data)};
}

/** Query. The [r, g, b, a] at (x, y), or null outside. @example getPx(makeBitmap(1, 1), 0, 0) // [0, 0, 0, 0] */
function getPx(bmp, x, y) {
  if (x < 0 || y < 0 || x >= bmp.w || y >= bmp.h) return null;
  const i = (y * bmp.w + x) * 4;
  return [bmp.data[i], bmp.data[i + 1], bmp.data[i + 2], bmp.data[i + 3]];
}

/** Command (mutates bmp). Sets (x, y) to an [r, g, b, a] colour; outside is ignored so shapes may overhang. */
function setPx(bmp, x, y, rgba) {
  if (x < 0 || y < 0 || x >= bmp.w || y >= bmp.h) return;
  bmp.data.set(rgba, (y * bmp.w + x) * 4);
}

/** Query. True when (x, y) is inside and not transparent. */
function opaqueAt(bmp, x, y) {
  return x >= 0 && y >= 0 && x < bmp.w && y < bmp.h && bmp.data[(y * bmp.w + x) * 4 + 3] > 0;
}

/**
 * Pure function. Rasterizes a character map with a palette {char: "#hex"}; "." is transparent.
 * Throws on ragged rows or chars missing from the palette, so a typo in a map fails loudly.
 *
 * @param {string[]} rows - Equal-length strings, one char per pixel
 * @param {object} palette
 * @returns {object} bitmap (w = row length, h = rows)
 *
 * @example rowsToBitmap(["a.", ".a"], {a: "#ff0000"}).data[0] // 255
 */
function rowsToBitmap(rows, palette) {
  const w = rows[0].length;
  const bmp = makeBitmap(w, rows.length);
  const cache = {};
  rows.forEach((row, y) => {
    if (row.length !== w) throw new Error(`Ragged pixel map: row ${y} has ${row.length} chars, expected ${w}: "${row}"`);
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === ".") continue;
      if (!(ch in palette)) throw new Error(`Pixel map char "${ch}" has no palette colour (row ${y}: "${row}")`);
      setPx(bmp, x, y, cache[ch] ??= parseHex(palette[ch]));
    }
  });
  return bmp;
}

/**
 * Pure function. Adds a 1 px outline: every transparent pixel next to an opaque one (4-neighbourhood) gets the colour.
 *
 * @example opaqueAt(outlined(rowsToBitmap(["...", ".a.", "..."], {a: "#fff"}), [0, 0, 0, 255]), 0, 1) // true
 */
function outlined(bmp, rgba) {
  const out = copyBitmap(bmp);
  for (let y = 0; y < bmp.h; y++) for (let x = 0; x < bmp.w; x++) {
    if (opaqueAt(bmp, x, y)) continue;
    if (opaqueAt(bmp, x - 1, y) || opaqueAt(bmp, x + 1, y) || opaqueAt(bmp, x, y - 1) || opaqueAt(bmp, x, y + 1)) setPx(out, x, y, rgba);
  }
  return out;
}

/** Pure function. Every opaque pixel moved toward an [r, g, b, a] colour by t (used for back-layer tiles). */
function tinted(bmp, rgba, t) {
  const out = copyBitmap(bmp);
  for (let i = 0; i < out.data.length; i += 4) {
    if (!out.data[i + 3]) continue;
    for (let c = 0; c < 3; c++) out.data[i + c] = Math.round(out.data[i + c] + (rgba[c] - out.data[i + c]) * t);
  }
  return out;
}

/** Pure function. A bitmap mirrored vertically. */
function flippedY(bmp) {
  const out = makeBitmap(bmp.w, bmp.h);
  for (let y = 0; y < bmp.h; y++) out.data.set(bmp.data.subarray(y * bmp.w * 4, (y + 1) * bmp.w * 4), (bmp.h - 1 - y) * bmp.w * 4);
  return out;
}

/** Command (mutates dst). Draws src onto dst at (dx, dy), opaque pixels only. */
function stamp(dst, src, dx, dy) {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const p = getPx(src, x, y);
    if (p[3]) setPx(dst, x + dx, y + dy, p);
  }
}

/* ---------------------------------------------------------------- pixel-map helpers ------------------------------ */

/**
 * Pure function. Pads every row with transparent columns.
 *
 * @example padRows(["ab"], 1, 2) // [".ab.."]
 */
function padRows(rows, left, right) {
  return rows.map(row => ".".repeat(left) + row + ".".repeat(right));
}

/**
 * Pure function. Replaces chars by a map {from: to}.
 *
 * @example swapChars(["aEb"], {E: "w"}) // ["awb"]
 */
function swapChars(rows, map) {
  return rows.map(row => [...row].map(ch => map[ch] ?? ch).join(""));
}

/**
 * Pure function. Mirrors rows left-right.
 *
 * @example mirrorRows(["ab."]) // [".ba"]
 */
function mirrorRows(rows) {
  return rows.map(row => [...row].reverse().join(""));
}

/**
 * Pure function. Builds a w x h map from a function (x, y) -> char.
 *
 * @example rowsFromFn(3, 1, x => (x === 1 ? "a" : ".")) // [".a."]
 */
function rowsFromFn(w, h, fn) {
  return Array.from({length: h}, (_, y) => Array.from({length: w}, (_, x) => fn(x, y)).join(""));
}

/**
 * Pure function. Lays a part over rows at (dx, dy): its "." keep the base, "_" erases to transparent.
 *
 * @example overlayRows(["....", "...."], ["ab", "_c"], 1, 0) // [".ab.", "..c."]
 */
function overlayRows(base, part, dx, dy) {
  const out = base.map(row => [...row]);
  part.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch !== "." && out[y + dy] && x + dx >= 0 && x + dx < out[0].length) out[y + dy][x + dx] = ch === "_" ? "." : ch;
  }));
  return out.map(row => row.join(""));
}

/* ---------------------------------------------------------------- atlas ------------------------------------------ */

/**
 * Pure function. An empty shelf-packing atlas (pages are created on demand).
 *
 * @example createAtlas().pages // []
 */
function createAtlas() {
  return {pages: [], x: 0, y: 0, rowH: 0};
}

/** Command (mutates atlas, creates canvases). Packs a bitmap and returns where it went: {canvas, sx, sy, w, h}. */
function placeBitmap(atlas, bmp) {
  const GAP = 1;  // a transparent pixel between images so nothing bleeds into a neighbour
  if (bmp.w > ATLAS_SIZE || bmp.h > ATLAS_SIZE) throw new Error(`Image ${bmp.w}x${bmp.h} is bigger than an atlas page`);
  if (atlas.x + bmp.w > ATLAS_SIZE) { atlas.x = 0; atlas.y += atlas.rowH + GAP; atlas.rowH = 0; }
  if (!atlas.pages.length || atlas.y + bmp.h > ATLAS_SIZE) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = ATLAS_SIZE;
    atlas.pages.push({canvas, ctx: canvas.getContext("2d")});
    atlas.x = atlas.y = atlas.rowH = 0;
  }
  const page = atlas.pages[atlas.pages.length - 1];
  page.ctx.putImageData(new ImageData(bmp.data, bmp.w, bmp.h), atlas.x, atlas.y);
  const placed = {canvas: page.canvas, sx: atlas.x, sy: atlas.y, w: bmp.w, h: bmp.h};
  atlas.x += bmp.w + GAP;
  atlas.rowH = Math.max(atlas.rowH, bmp.h);
  return placed;
}

/* ---------------------------------------------------------------- theme palettes --------------------------------- */
/* One palette per theme. Keys are roles used by the tile builders below. Light comes from the top-left. */

const THEME_PALETTES = {
  glacier: {
    sky: ["#9fd3f5", "#e4f4ff"], accent: "#3c7fd0", text: "#1d2a44",
    outline: "#22304d", shade: "#8fb0d6",
    earth: {base: "#8c5d45", dark: "#6a4234", light: "#a8775a", peb: "#b48a6c", pebHi: "#d2ab8a", accent: "#5a362c"},
    cap: {hi: "#ffffff", mid: "#e6f0ff", shade: "#b4caec", deep: "#87a7d6"},
    ice: {hi: "#f4fcff", light: "#c4ecff", mid: "#93d3f6", dark: "#5f9fdb", edge: "#3e6eb0"},
    stone: {hi: "#d0d8ea", mid: "#9aa4c2", dark: "#68739a"},
    brick: {hi: "#e9937a", mid: "#c4634a", dark: "#8f3f32", mortar: "#4a2a2c"},
    wood: {hi: "#d29a62", mid: "#a86b3c", dark: "#74462a"},
    wall: {hi: "#b7c6e0", mid: "#9aaad0", dark: "#7a8bb8"},
    liquid: {foam: "#f2fbff", hi: "#9fdcff", mid: "#4aa0e6", deep: "#2f78c8", streak: "#78c0f5", alpha: "e8"},
    spike: {hi: "#ffffff", mid: "#b6e4ff", dark: "#6aa6e0"},
    leaf: {hi: "#5aa889", mid: "#2f7a69", dark: "#1f5450"},
    trunk: {mid: "#8a5a3c", dark: "#5e3a28"},
    glow: {hi: "#fff4b0", mid: "#ffc94d", dark: "#e8862a"},
    crystal: {hi: "#ffffff", light: "#c8f0ff", mid: "#82c8f5", dark: "#4a86d6"},
    metal: {hi: "#c9d4e6", mid: "#8590aa", dark: "#545c78"},
  },
  aurora: {
    sky: ["#0d1238", "#28377a"], accent: "#5ef2c4", text: "#e8fffb",
    outline: "#0a0f24", shade: "#1c2654",
    earth: {base: "#3e3a70", dark: "#2b2853", light: "#55519a", peb: "#4d4a88", pebHi: "#6a67ae", accent: "#7ff6e0"},
    cap: {hi: "#ecfffd", mid: "#b6f0f4", shade: "#6fbad4", deep: "#47809e"},
    ice: {hi: "#e8fffb", light: "#a4f0e8", mid: "#5ec7d0", dark: "#3a89a8", edge: "#255c84"},
    stone: {hi: "#8f9ad0", mid: "#5e68a0", dark: "#3d4478"},
    brick: {hi: "#7080cc", mid: "#4c5aa2", dark: "#343f7a", mortar: "#141a3a"},
    wood: {hi: "#a08084", mid: "#7a5a62", dark: "#523c48"},
    wall: {hi: "#4a5492", mid: "#3a4280", dark: "#2c3268"},
    liquid: {foam: "#c8fff4", hi: "#5fe8d8", mid: "#1f7896", deep: "#155074", streak: "#3cb4c0", alpha: "e8"},
    spike: {hi: "#f0fffd", mid: "#9ff0ea", dark: "#4aa6c0"},
    leaf: {hi: "#3a7a86", mid: "#22505e", dark: "#163846"},
    trunk: {mid: "#5a4250", dark: "#3c2c3a"},
    glow: {hi: "#fff4c0", mid: "#ffcf5a", dark: "#e8902e"},
    crystal: {hi: "#eafff4", light: "#a6ffd2", mid: "#4fe0a8", dark: "#2a9c86"},
    metal: {hi: "#a8b4dc", mid: "#6a76a8", dark: "#424a7c"},
  },
  cavern: {
    sky: ["#120d1c", "#2a2038"], accent: "#b48cff", text: "#efe6ff",
    outline: "#100a18", shade: "#1e1628",
    earth: {base: "#4a4057", dark: "#342c40", light: "#62567a", peb: "#574b68", pebHi: "#74678a", accent: "#c69cff"},
    cap: {hi: "#9ff8dc", mid: "#3ecfa8", shade: "#23927c", deep: "#1a6658"},
    ice: {hi: "#f4ecff", light: "#cfbcff", mid: "#9e86f0", dark: "#6e5ac8", edge: "#4a3a96"},
    stone: {hi: "#8e84a2", mid: "#665c78", dark: "#463e56"},
    brick: {hi: "#8a7aa8", mid: "#6a5a86", dark: "#4a3e62", mortar: "#1e1828"},
    wood: {hi: "#9c7a62", mid: "#6e5242", dark: "#4a352c"},
    wall: {hi: "#3e3550", mid: "#322a42", dark: "#261f34"},
    liquid: {foam: "#e2d8ff", hi: "#a896ff", mid: "#4c40ac", deep: "#30287a", streak: "#7a6ae6", alpha: "e8"},
    spike: {hi: "#fae8ff", mid: "#cc96ff", dark: "#8a52d8"},
    leaf: {hi: "#7ff7da", mid: "#2fb8a0", dark: "#1a7a70"},
    trunk: {mid: "#d4cae6", dark: "#9c8eb8"},
    glow: {hi: "#e4fff8", mid: "#6ff0d6", dark: "#2aa89a"},
    crystal: {hi: "#fff4ff", light: "#e4b8ff", mid: "#b47aff", dark: "#7a48d0"},
    metal: {hi: "#a89cbc", mid: "#76698c", dark: "#4c4260"},
  },
  ember: {
    sky: ["#2a0f1e", "#b8492a"], accent: "#ff9a2e", text: "#fff0d8",
    outline: "#1c0a08", shade: "#3c1a1a",
    earth: {base: "#6b3a30", dark: "#4c2522", light: "#8a4e3a", peb: "#7a4636", pebHi: "#9c624a", accent: "#ff8a2a"},
    cap: {hi: "#e2d6ca", mid: "#b8a89a", shade: "#8a786c", deep: "#5e4c46"},
    ice: {hi: "#eefffb", light: "#b8efe6", mid: "#7ccfd0", dark: "#4f9aa8", edge: "#356c7c"},
    stone: {hi: "#a8847a", mid: "#765a50", dark: "#4e3a34"},
    brick: {hi: "#cc6a50", mid: "#a2443a", dark: "#702a26", mortar: "#2a1210"},
    wood: {hi: "#8a6050", mid: "#5e3c30", dark: "#3c2420"},
    wall: {hi: "#5e342e", mid: "#4c2a26", dark: "#3a201e"},
    liquid: {foam: "#fff6b0", hi: "#ffd448", mid: "#ff861e", deep: "#d4441a", streak: "#ffb03a", alpha: "ff"},
    spike: {hi: "#9a8aa2", mid: "#5e4c64", dark: "#382a3c"},
    leaf: {hi: "#ffb84a", mid: "#ff7a1e", dark: "#a8341a"},
    trunk: {mid: "#4a302a", dark: "#2e1c1a"},
    glow: {hi: "#fff2a0", mid: "#ffb43a", dark: "#e0581a"},
    crystal: {hi: "#fff8d0", light: "#ffd480", mid: "#ff9a3a", dark: "#d0521e"},
    metal: {hi: "#9a8a8a", mid: "#5e5254", dark: "#3a3034"},
  },
};
for (const theme of THEMES) if (!THEME_PALETTES[theme]) throw new Error(`art.js has no palette for theme "${theme}"`);

/* ---------------------------------------------------------------- autotile --------------------------------------- */

const N = 1, E = 2, S = 4, W = 8, NE = 16, SE = 32, SW = 64, NW = 128;  // neighbour bits of an autotile mask

/**
 * Pure function. Drops corner bits whose two sides are not both set (they cannot change the picture), so 256 masks
 * collapse to the 47 distinct autotile shapes.
 *
 * @example canonicalMask(N | NE) // 1 (NE needs N and E)
 * @example canonicalMask(N | E | NE) // 19
 */
function canonicalMask(mask) {
  let m = mask & (N | E | S | W);
  if ((mask & NE) && (m & N) && (m & E)) m |= NE;
  if ((mask & SE) && (m & S) && (m & E)) m |= SE;
  if ((mask & SW) && (m & S) && (m & W)) m |= SW;
  if ((mask & NW) && (m & N) && (m & W)) m |= NW;
  return m;
}

const CANONICAL = Array.from({length: 256}, (_, m) => canonicalMask(m));
const CANONICAL_MASKS = [...new Set(CANONICAL)];

/** Query (calls same). The canonical neighbour mask around a cell from the engine's same(dx, dy) callback. */
function maskFromSame(same) {
  let m = 0;
  if (same(0, -1)) m |= N;
  if (same(1, 0)) m |= E;
  if (same(0, 1)) m |= S;
  if (same(-1, 0)) m |= W;
  if ((m & N) && (m & E) && same(1, -1)) m |= NE;
  if ((m & S) && (m & E) && same(1, 1)) m |= SE;
  if ((m & S) && (m & W) && same(-1, 1)) m |= SW;
  if ((m & N) && (m & W) && same(-1, -1)) m |= NW;
  return m;
}

/**
 * Pure function. Draws the edges of an autotiled block onto a copy of its fill: outline where a neighbour is missing,
 * a lit band on the left, a shadow band on the right and bottom, rounded outer corners and inner-corner dots.
 *
 * @param {object} fill - 16x16 bitmap of the block's inside
 * @param {number} mask - canonical neighbour mask
 * @param {object} c - {outline, hi, dark} [r, g, b, a] colours
 * @returns {object} bitmap
 */
function edgedTile(fill, mask, c) {
  const out = copyBitmap(fill);
  const last = TILE - 1;
  for (let i = 0; i < TILE; i++) {
    if (!(mask & W)) { setPx(out, 0, i, c.outline); setPx(out, 1, i, c.hi); }
    if (!(mask & E)) { setPx(out, last, i, c.outline); setPx(out, last - 1, i, c.dark); }
    if (!(mask & S)) { setPx(out, i, last, c.outline); setPx(out, i, last - 1, c.dark); }
    if (!(mask & N)) { setPx(out, i, 0, c.outline); setPx(out, i, 1, c.hi); }
  }
  const corner = (bitA, bitB, diag, x, y, ix, iy) => {
    if (!(mask & bitA) && !(mask & bitB)) { setPx(out, x, y, [0, 0, 0, 0]); setPx(out, ix, iy, c.outline); }
    else if ((mask & bitA) && (mask & bitB) && !(mask & diag)) setPx(out, x, y, c.outline);
  };
  corner(N, W, NW, 0, 0, 1, 1);
  corner(N, E, NE, last, 0, last - 1, 1);
  corner(S, W, SW, 0, last, 1, last - 1);
  corner(S, E, SE, last, last, last - 1, last - 1);
  return out;
}

/* ---------------------------------------------------------------- terrain fills ---------------------------------- */

/* Ground texture: "." base, b dark speck, p pebble, P pebble highlight, x theme accent (frost glint, crystal fleck,
   lava crack). Tiles seamlessly; edges are drawn over it. */
const GROUND_TEXTURE = [
  "................",
  "..........Pp....",
  "..Ppp.....pb....",
  "..ppb...........",
  "...bb.......x...",
  "............Ppp.",
  ".x..........ppb.",
  ".....Pp......b..",
  ".....pb.........",
  "..........x.....",
  "........Ppp.....",
  ".Pp.....ppb.....",
  ".pb......b....x.",
  "..b.x...........",
  ".............Pp.",
  "......x......pb.",
];
const EMBER_CRACKS = [[3, 9], [4, 9], [4, 10], [5, 10], [5, 11], [11, 3], [12, 3], [12, 4]];  // glowing seams in ember rock

/* Snow-cap depth per column (rows from the top). Equal at both ends so caps join seamlessly between tiles. */
const CAP_DEPTH = [5, 5, 6, 6, 5, 4, 4, 5, 6, 7, 6, 5, 4, 4, 5, 5];

/** Pure function. The 16x16 inside of a ground tile for a theme (texture only, no edges). */
function groundFill(theme) {
  const p = THEME_PALETTES[theme];
  const e = p.earth;
  const palette = {".": e.base, b: e.dark, p: e.peb, P: e.pebHi, x: theme === "glacier" ? e.dark : e.accent};
  const bmp = rowsToBitmap(swapChars(GROUND_TEXTURE, {".": "_"}).map(r => r.replaceAll("_", "f")), {...palette, f: e.base});
  if (theme === "ember") for (const [x, y] of EMBER_CRACKS) setPx(bmp, x, y, parseHex(e.accent));
  return bmp;
}

/**
 * Pure function. A ground tile for a mask: earth fill, edges, and a snow/moss/ash cap where nothing is above.
 * Inner corners under a cap get a small cap wedge, so caps of a lower step tuck under the wall above.
 */
function groundTile(theme, mask) {
  const p = THEME_PALETTES[theme];
  const col = k => parseHex(k);
  const c = {outline: col(p.outline), hi: col(p.earth.light), dark: col(p.earth.dark)};
  const out = edgedTile(groundFill(theme), mask, c);
  if (!(mask & N)) {
    const cap = p.cap;
    for (let x = 0; x < TILE; x++) {
      const depth = CAP_DEPTH[x];
      for (let y = 1; y < depth; y++) setPx(out, x, y, col(y === 1 ? cap.hi : y === depth - 1 ? cap.shade : y === 2 ? cap.hi : cap.mid));
      setPx(out, x, depth, col(p.earth.dark));  // the cap's shadow on the earth below
      setPx(out, x, 0, col(p.outline));
    }
    if (!(mask & W)) for (let y = 0; y < CAP_DEPTH[0] + 1; y++) setPx(out, 0, y, col(p.outline));
    if (!(mask & E)) for (let y = 0; y < CAP_DEPTH[TILE - 1] + 1; y++) setPx(out, TILE - 1, y, col(p.outline));
    if (!(mask & W)) { setPx(out, 0, 0, [0, 0, 0, 0]); setPx(out, 1, 1, col(p.outline)); }
    if (!(mask & E)) { setPx(out, TILE - 1, 0, [0, 0, 0, 0]); setPx(out, TILE - 2, 1, col(p.outline)); }
  }
  return out;
}

/** Pure function. The inside of an ice tile: pale blue with diagonal shine streaks and a few bubbles. */
function iceFill(theme) {
  const ice = THEME_PALETTES[theme].ice;
  return rowsToBitmap(rowsFromFn(TILE, TILE, (x, y) => {
    const d = (x + y) % TILE;
    if (d === 3 || d === 4 || d === 11) return "l";  // shine streaks, repeating every tile so neighbours line up
    if ((x === 12 && y === 10) || (x === 5 && y === 13) || (x === 9 && y === 6)) return "h";  // trapped bubbles
    return y > 11 ? "d" : "m";
  }), {l: ice.light, h: ice.hi, m: ice.mid, d: mixHex(ice.mid, ice.dark, 0.5)});
}

/** Pure function. An ice tile for a mask, with a frosty white rim where nothing is above. */
function iceTile(theme, mask) {
  const ice = THEME_PALETTES[theme].ice;
  const out = edgedTile(iceFill(theme), mask, {outline: parseHex(ice.edge), hi: parseHex(ice.light), dark: parseHex(ice.dark)});
  if (!(mask & N)) for (let x = 1; x < TILE - 1; x++) setPx(out, x, 1, parseHex(ice.hi));
  return out;
}

/** Pure function. A back-wall tile for a mask: staggered stone blocks in the theme's dim wall colours. */
function wallTile(theme, mask) {
  const p = THEME_PALETTES[theme];
  const wl = p.wall;
  const fill = rowsToBitmap(rowsFromFn(TILE, TILE, (x, y) => {
    const half = TILE / 2;
    const bx = (x + (y >= half ? half / 2 : 0)) % half;  // lower course is offset by half a block
    const by = y % half;
    if (by === half - 1 || bx === half - 1) return "d";
    if (by === 0 || bx === 0) return "h";
    return "m";
  }), {h: wl.hi, m: wl.mid, d: wl.dark});
  return edgedTile(fill, mask, {outline: parseHex(p.outline), hi: parseHex(wl.hi), dark: parseHex(wl.dark)});
}

/* ---------------------------------------------------------------- block tiles ------------------------------------ */
/* Full 16x16 maps with their own outline "o". Chars map to theme roles in blockPalette(). */

const STONE_MAP = [
  "oooooooooooooooo",
  "ohhhhhhhhhhhhhmo",
  "ohmmmmmmmmmmmmdo",
  "ohmmmmmmmmhmmmdo",
  "ohmmmmmmmmmdmmdo",
  "ohmmdmmmmmmmmmdo",
  "ohmmmmmmmmmmmmdo",
  "ohmmmmmmmmmmmmdo",
  "ohmmmmmmhmmmmmdo",
  "ohmmmmmmmdmmmmdo",
  "ohmhmmmmmmmmmmdo",
  "ohmmdmmmmmmmhmdo",
  "ohmmmmmmmmmmmddo",
  "ohmmmmmmmmmmmmdo",
  "omddddddddddddddo".slice(0, 16),
  "oooooooooooooooo",
];

const BRICK_MAP = [
  "oooooooooooooooo",
  "ohhhhhhoohhhhhho",
  "ohmmmmmoohmmmmdo",
  "ohmmmmmoohmmmmdo",
  "ohmmmmmoohmmmmdo",
  "ohmmmmdoohmmmmdo",
  "odddddooodddddoo",
  "oooooooooooooooo",
  "ohhhooohhhhhhooo",
  "ohmdoohmmmmmdooh",
  "ohmdoohmmmmmdooh",
  "ohmdoohmmmmmdooh",
  "ohmdoohmmmmmdooh",
  "oddoooddddddoooo",
  "oooooooooooooooo",
  "oooooooooooooooo",
];

/* Crates: the "?" block holds a coin emblem, the "!" block a fish emblem. f frame, F frame light, g frame dark,
   n panel, N panel dark, e emblem, E emblem light, r rivet. */
const COIN_CRATE_MAP = [
  "oooooooooooooooo",
  "oFFFFFFFFFFFFFfo",
  "oFrffffffffffrgo",
  "oFfoooooooooofgo",
  "oFfonnnnnnnnNofgo".slice(0, 16),
  "oFfonnneeenNNfgo",
  "oFfonneEEeeNNfgo",
  "oFfonneEeeeNNfgo",
  "oFfonneeeeeNNfgo",
  "oFfonnneeeNNNfgo",
  "oFfonnnnnnNNNfgo",
  "oFfoNNNNNNNNNfgo",
  "oFfoooooooooofgo",
  "oFrggggggggggrgo",
  "ofgggggggggggggo",
  "oooooooooooooooo",
];
const FISH_CRATE_MAP = [
  "oooooooooooooooo",
  "oFFFFFFFFFFFFFfo",
  "oFrffffffffffrgo",
  "oFfoooooooooofgo",
  "oFfonnnnnnnnNfgo",
  "oFfonnnnnnnNNfgo",
  "oFfoeennEEeNNfgo",
  "oFfoneeEEeeeNfgo",
  "oFfoneeeeeoeNfgo",
  "oFfoeenneeeNNfgo",
  "oFfonnnnnnnNNfgo",
  "oFfoNNNNNNNNNfgo",
  "oFfoooooooooofgo",
  "oFrggggggggggrgo",
  "ofgggggggggggggo",
  "oooooooooooooooo",
];
const USED_MAP = [
  "oooooooooooooooo",
  "ohhhhhhhhhhhhhmo",
  "ohrmmmmmmmmmmrdo",
  "ohmmmmmmmmmmmmdo",
  "ohmmmddddddmmmdo",
  "ohmmdmmmmmmhmmdo",
  "ohmmdmmmmmmhmmdo",
  "ohmmdmmmmmmhmmdo",
  "ohmmdmmmmmmhmmdo",
  "ohmmdmmmmmmhmmdo",
  "ohmmmhhhhhhmmmdo",
  "ohmmmmmmmmmmmmdo",
  "ohmmmmmmmmmmmmdo",
  "ohrmmmmmmmmmmrdo",
  "omdddddddddddddo",
  "oooooooooooooooo",
];
const CRUMBLE_MAP = [
  ".oooooooo.oooooo",
  "ohhhhhhhoohhhhmo",
  "ohmmmmmmohmmmmdo",
  "ohmmmmmohmmmmmdo",
  "ohmmmmohmmmmmmdo",
  "ohmmmmmoooomhmdo",
  "ohmmmmmmmmmoodo.",
  "oooommmmmmmmmo..",
  "ohmmoommmmmmmmo.",
  "ohmmmmoommmmmdo.",
  "ohmmmmmmohhmmmdo",
  "ohmmmhmmmohmmmdo",
  "ohmmmmmmmohmmmdo",
  "ohmmmmmmmmohmmdo",
  "omdddddddddoddd.",
  "oooooooooo.oooo.",
];

/** Pure function. The palette of a block map in a theme ("o" is the theme outline). */
function blockPalette(theme, kind) {
  const p = THEME_PALETTES[theme];
  const gold = {f: "#f0a830", F: "#ffd860", g: "#b86a1e", n: "#8a4a2a", N: "#6a3420", e: "#ffd34d", E: "#fff6c0", r: "#fff0a0"};
  const pink = {f: "#e8588c", F: "#ff94b8", g: "#a83266", n: "#3e3070", N: "#2c2258", e: "#9ae8ff", E: "#ffffff", r: "#ffd0e0"};
  const roles = {
    stone: {h: p.stone.hi, m: p.stone.mid, d: p.stone.dark},
    brick: {h: p.brick.hi, m: p.brick.mid, d: p.brick.dark},
    coin: gold, power: pink,
    used: {h: mixHex(p.stone.hi, "#8a7060", 0.5), m: mixHex(p.stone.mid, "#6a5448", 0.6), d: mixHex(p.stone.dark, "#3a2c28", 0.5), r: p.stone.hi},
    crumble: {h: mixHex(p.cap.hi, "#e8d2a8", 0.6), m: mixHex(p.cap.mid, "#c8a878", 0.6), d: mixHex(p.cap.shade, "#8a6a48", 0.6)},
  }[kind];
  return {o: kind === "brick" ? p.brick.mortar : p.outline, ...roles};
}

/** Pure function. A brick tile with the theme's cap colour dusted on top. */
function brickTile(theme) {
  return rowsToBitmap(BRICK_MAP, blockPalette(theme, "brick"));
}

/**
 * Pure function. Shimmer frames of a crate: frame 0 plain, then a bright diagonal band sweeping across.
 *
 * @returns {object[]} bitmaps
 */
function shimmerFrames(base) {
  const BANDS = [6, 12, 18, 24];  // x + y positions of the light sweep, top-left to bottom-right
  return [base, ...BANDS.map(k => {
    const out = copyBitmap(base);
    for (let y = 1; y < TILE - 1; y++) for (let x = 1; x < TILE - 1; x++) {
      const d = x + y - k;
      if (d < 0 || d > 2) continue;
      const px = getPx(base, x, y);
      if (px[3]) setPx(out, x, y, mixRgba(px, [255, 255, 255, 255], d === 1 ? 0.55 : 0.3));
    }
    return out;
  })];
}

/* ---------------------------------------------------------------- hazards, ledge, liquid ------------------------- */

const SPIKE_MAP = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "...oo.......oo..",
  "..ohdo.....ohdo.",
  "..ohdo.....ohdo.",
  ".ohhddo...ohhddo",
  ".ohmddo...ohmddo",
  "ohhmmddo.ohhmmdd".slice(0, 16),
  "ohmmmddoohmmmddo",
  "ohmmmddoohmmmddo",
  "oooooooooooooooo",
  "obbbbbbbbbbbbbbo",
  "oooooooooooooooo",
];

/** Pure function. Up-pointing spikes: two tall teeth plus a small one between, on a base plate. */
function spikeTile(theme) {
  const p = THEME_PALETTES[theme];
  const map = overlayRows(SPIKE_MAP, ["oo", "hd", "hd"], 7, 10);
  return rowsToBitmap(map, {o: p.outline, h: p.spike.hi, m: p.spike.mid, d: p.spike.dark, b: p.metal.mid});
}

const LEDGE_MAP = [
  "cccccccccccccccc",
  "hhhhhhhhhhhhhhhh",
  "mmmmmmmmmmmmmmmm",
  "mmmdmmmmmmmmdmmm",
  "dddddddddddddddd",
  "oooooooooooooooo",
];

/** Pure function. A one-way ledge: a 6 px plank with a cap-coloured top; ends get an outline when alone on that side. */
function ledgeTile(theme, openLeft, openRight) {
  const p = THEME_PALETTES[theme];
  const bmp = makeBitmap(TILE, TILE);
  let map = LEDGE_MAP;
  if (openLeft) map = overlayRows(map, ["_", "o", "o", "o", "o", "_"], 0, 0);
  if (openRight) map = overlayRows(map, ["_", "o", "o", "o", "o", "_"], TILE - 1, 0);
  stamp(bmp, rowsToBitmap(map, {o: p.outline, c: p.cap.hi, h: p.wood.hi, m: p.wood.mid, d: p.wood.dark}), 0, 0);
  return bmp;
}

const LIQUID_FRAMES = 4;  // wave animation frames
const LIQUID_STEPS = 10;  // 60 Hz steps per wave frame

/**
 * Pure function. A liquid tile: surface (wavy top with foam) or body (streaks drifting with the frame).
 *
 * @param {boolean} surface - top row of a pool
 * @param {number} f - animation frame 0..LIQUID_FRAMES-1
 */
function liquidTile(theme, surface, f) {
  const l = THEME_PALETTES[theme].liquid;
  const a = l.alpha;
  const SURFACE_TOP = 3;  // rows of air above the mean water line, so the waves have room to rise
  const phase = (f * TILE) / LIQUID_FRAMES;
  const rows = rowsFromFn(TILE, TILE, (x, y) => {
    const streak = (y === 7 || y === 12) && (x + phase + y * 3) % TILE < 5;
    if (!surface) return streak ? "s" : y > 9 ? "d" : "m";
    const top = SURFACE_TOP + Math.round(Math.sin(((x + phase) / TILE) * 2 * Math.PI));
    if (y < top) return ".";
    if (y === top) return "f";
    if (y === top + 1) return "h";
    return streak ? "s" : y > 10 ? "d" : "m";
  });
  return rowsToBitmap(rows, {f: l.foam + a, h: l.hi + a, m: l.mid + a, d: l.deep + a, s: l.streak + a});
}

/* ---------------------------------------------------------------- decor ------------------------------------------ */
/* Decor maps are authored without outline; the outline is added on bake. Chars: h/m/d = hi/mid/dark of the decor's
   main colour, c/C = cap (snow) light/shade, t/T trunk mid/dark, g/G glow hi/mid, k/K/x = extra roles per map. */

const PINE_MAP = [
  "................",
  ".......cc.......",
  "......cmmc......",
  ".....ccmmmc.....",
  "......mmmd......",
  ".....cmmmmdc....",
  "....ccmmmmddc...",
  ".....hmmmmmd....",
  "....cmmmmmmddc..",
  "...ccmhmmmmmddc.",
  "....hmmmmmmmmd..",
  "...hmmmmmmmmmdd.",
  "..ccCmmmmmmmCdcc",
  "......tTTt......",
  "......tTTt......",
  "......tTTT......",
];
const MUSHROOM_MAP = [
  "................",
  "................",
  "....hhhhhhh.....",
  "..hhmmgmmmmmm...",
  ".hmmgGgmmmmgmd..",
  ".hmmmgmmmmgGgmd.",
  "hmmmmmmmmmmgmmdd",
  "hmmmmmmmmmmmmmdd",
  ".ddddddddddddd..",
  "......tTTt......",
  "......tTTt......",
  ".......tTt......",
  ".......tTt......",
  "......ttTTt.....",
  ".....ttTTTTt....",
  "....ttttTTTTt...",
];
const CHARRED_MAP = [
  "................",
  "...........T....",
  "..T........T....",
  "...T..t...T..T..",
  "...tT.t..tT.T...",
  "....tTt.tT.T....",
  "...g.tTtTTT.....",
  "......tTTT......",
  "......tTTT...g..",
  "..T...tTTg......",
  "...TT.tTTT......",
  ".....TtTTT......",
  "......tgTT......",
  "......tTTT......",
  ".....ttTTTT.....",
  "....tttTTTTT....",
];
const SHRUB_MAP = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  ".......cccc.....",
  "....cccmmmmcc...",
  "...cmmmhmmmmdc..",
  "..chmhmmmkmmddc.",
  "..hmmmmmmmmmmmd.",
  ".hmmkmmmmmmmkmdd",
  ".hmmmmmmhmmmmddd",
  ".hmmmmmmmmmmmddd",
  "..dddmmmmmmdddd.",
  "...ddddddddddd..",
];
const FUNGUS_MAP = [
  "................",
  "................",
  "................",
  "................",
  "..........ggg...",
  "..ggg....gGGGg..",
  ".gGGGg....gGg...",
  "..gGg.....tTt...",
  "...t...ggg.t....",
  "...tT.gGGGgt....",
  "...tT..gGg.tT...",
  "...tT...t..tT...",
  "...tT...tT.tT...",
  "..ttTT..tT.tTT..",
  ".tttTTTttTTtTTT.",
  "................",
];
const TUFT_MAP = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "........h.......",
  "...h....h...h...",
  "...hm..hm..hd...",
  "....m..hmd.md..h",
  ".h..hm.hmd.md.hd",
  "..h.hmdhmdhmd.md",
  "..hmhmdmmdmmdmd.",
  ".ccCCccccCCccCc.",
  "................",
];
const ROCK_MAP = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "......cccc......",
  "....cccccccc....",
  "...ccCCCCccCc...",
  "...hhmmmmCCmd...",
  "..hhmmmmmmmmdd..",
  "..hmmmmhmmmmmd..",
  ".hmmmmmmmmmmmdd.",
  ".hmmmmmmmmmmddd.",
  ".hmmmmmmmmmdddd.",
  "..dddddddddddd..",
];
const CRYSTAL_MAP = [
  "................",
  "................",
  "........k.......",
  ".......khm......",
  ".......khm......",
  "..k....khmd.....",
  ".khm...khmd.....",
  ".khmd..khmd..k..",
  ".khmd..khmd.khm.",
  "..hmd.khhmdkhmd.",
  "..hmmkhhhmmdhmd.",
  "..hmmhhhmmmdhmd.",
  "...hmhhmmmmdmd..",
  "...hmhmmmmmmdd..",
  "..ddddddddddddd.",
  ".ddddddddddddddd",
];
const FENCE_MAP = [
  "................",
  "................",
  "................",
  "................",
  "..cc.......cc...",
  ".ccCc.....ccCc..",
  ".hmmd.....hmmd..",
  "ccccccccccccccccc".slice(0, 16),
  "hhhhhhhhhhhhhhhh",
  "dhmmdddddddhmmdd",
  ".hmmd.....hmmd..",
  "ccccccccccccccccc".slice(0, 16),
  "hhhhhhhhhhhhhhhh",
  "dhmmdddddddhmmdd",
  ".hmmd.....hmmd..",
  ".hmmd.....hmmd..",
];
const LANTERN_MAP = [
  "................",
  "......cccc......",
  ".....kkkkkk.....",
  "......kggk......",
  "......gGGg......",
  "......gGGg......",
  "......kggk......",
  ".....kkkkkk.....",
  ".......tt.......",
  ".......tT.......",
  ".......tT.......",
  ".......tT.......",
  ".......tT.......",
  ".......tT.......",
  "......ttTT......",
  ".....tttTTT.....",
];
const ARROW_MAP = [
  "................",
  "................",
  "................",
  "..cccccccc......",
  ".hhhhhhhhhhh....",
  ".hmmmmmmkmmmm...",
  ".hmmkkkkkkmmmm..",
  ".hmmmmmmkmmmmd..",
  ".hmmmmmmmmmmd...",
  ".dddddddddddd...",
  "......tT........",
  "......tT........",
  "......tT........",
  "......tT........",
  "......tT........",
  ".....ttTT.......",
];
const ICICLES_MAP = [
  "ccccccccccccccccc".slice(0, 16),
  "hmmdhhmmdhhmmmdh",
  ".hmd.hmd..hmmd..",
  ".hmd.hmd..hmd...",
  ".hd...hd..hmd...",
  ".hd...hd...hd...",
  "..d...d....hd...",
  "..d........hd...",
  "............d...",
  "............d...",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
];

/** Pure function. The decor map and palette for a code in a theme; the theme picks variants (cavern pine = mushroom). */
function decorSpec(theme, code) {
  const p = THEME_PALETTES[theme];
  const cap = {c: p.cap.hi, C: p.cap.shade};
  const leaf = {h: p.leaf.hi, m: p.leaf.mid, d: p.leaf.dark};
  const trunk = {t: p.trunk.mid, T: p.trunk.dark};
  const glow = {g: p.glow.hi, G: p.glow.mid};
  const stone = {h: p.stone.hi, m: p.stone.mid, d: p.stone.dark};
  const wood = {h: p.wood.hi, m: p.wood.mid, d: p.wood.dark, t: p.wood.mid, T: p.wood.dark};
  const crystal = {k: p.crystal.hi, h: p.crystal.light, m: p.crystal.mid, d: p.crystal.dark};
  switch (code) {
    case "t":
      if (theme === "cavern") return {map: MUSHROOM_MAP, palette: {...leaf, ...trunk, g: p.glow.hi, G: "#ffffff"}};
      if (theme === "ember") return {map: CHARRED_MAP, palette: {...trunk, g: p.glow.mid}};
      return {map: PINE_MAP, palette: {...cap, ...leaf, ...trunk}};
    case "k":
      if (theme === "cavern") return {map: FUNGUS_MAP, palette: {g: p.crystal.light, G: p.crystal.mid, t: p.leaf.mid, T: p.leaf.dark}};
      return {map: SHRUB_MAP, palette: {...cap, ...leaf, k: theme === "ember" ? p.glow.hi : p.glow.mid}};
    case "g":
      return {map: TUFT_MAP, palette: {...leaf, ...cap, ...(theme === "cavern" ? {h: p.glow.hi, m: p.leaf.hi} : {})}};
    case "r":
      return {map: ROCK_MAP, palette: {...stone, ...cap}};
    case "c":
      return {map: CRYSTAL_MAP, palette: crystal};
    case "f":
      return {map: FENCE_MAP, palette: {...(theme === "ember" ? {h: p.metal.hi, m: p.metal.mid, d: p.metal.dark} : wood), ...cap}};
    case "a":
      return {map: ARROW_MAP, palette: {...wood, ...cap, k: p.outline}};
    case "i":
      return {map: ICICLES_MAP, palette: theme === "cavern" || theme === "ember"
        ? {...stone, c: p.stone.dark} : {h: p.ice.hi, m: p.ice.light, d: p.ice.mid, c: p.cap.hi}};
    default: throw new Error(`No decor art for tile code "${code}"`);
  }
}

/** Pure function. A decor tile bitmap with its outline. */
function decorTile(theme, code) {
  const {map, palette} = decorSpec(theme, code);
  return outlined(rowsToBitmap(map, palette), parseHex(THEME_PALETTES[theme].outline));
}

const LANTERN_SEQ = [0, 1, 0, 2, 1, 0, 0, 2];  // irregular flicker order
const LANTERN_STEPS = 6;

/** Pure function. Lantern flicker frames: the flame swaps between three brightness levels and its glow halo. */
function lanternFrames(theme) {
  const p = THEME_PALETTES[theme];
  const outline = parseHex(p.outline);
  const LEVELS = [[p.glow.mid, p.glow.hi], [p.glow.dark, p.glow.mid], [p.glow.hi, "#ffffff"]];
  return LEVELS.map(([g, G], i) => {
    const bmp = outlined(rowsToBitmap(LANTERN_MAP, {c: p.cap.hi, k: p.metal.mid, g, G, t: p.trunk.mid, T: p.trunk.dark}), outline);
    const halo = parseHex(p.glow.mid);
    const HALO = [[4, 4], [11, 4], [5, 2], [10, 7]];  // a few lit pixels in the air around the flame
    if (i !== 1) for (const [x, y] of HALO) setPx(bmp, x, y, [...halo.slice(0, 3), 110]);
    return bmp;
  });
}

/* ---------------------------------------------------------------- sprites ---------------------------------------- */
/* Each sprite: {frames: [rows...], palette, steps (60 Hz steps per frame), seq (optional frame order), pip (variants)}.
   Maps are authored without outline (it is added on bake) and with a transparent margin for it. */

const PIP_PALETTE = {
  k: "#2d3b66", K: "#4f66a8", d: "#1b2244", w: "#f8faff", W: "#c3cfe9", y: "#ffb23e", Y: "#d4701e",
  E: "#ffffff", e: "#16121f", q: "#16121f", p: "#ff98a8", s: "#e43b44", S: "#9e2235", z: "#ff8578", "*": "#f8faff",
};
const PIP_VARIANT_COLORS = {
  normal: {},
  frost: {s: "#7fd8ff", S: "#3a7fd0", z: "#e2fbff", "*": "#7fe4ff"},
  star0: {k: "#f0a020", K: "#ffe066", d: "#b0601a", s: "#ff4f8b", S: "#b02060", z: "#ffa8c8", W: "#ffe8a8"},
  star1: {k: "#e0408a", K: "#ff8cc0", d: "#9a2060", s: "#ffd23f", S: "#c08a10", z: "#fff0a0", W: "#ffc8e0"},
  star2: {k: "#20b8d8", K: "#8cf2ff", d: "#16709a", s: "#ff7a3a", S: "#c0401a", z: "#ffc8a0", W: "#b8f4ff"},
  star3: {k: "#6cc83a", K: "#c4f488", d: "#3a8020", s: "#a85cff", S: "#6a2ac0", z: "#dcc0ff", W: "#d8ffb8"},
};

/* Pip small: authored 16 wide, padded 2 px each side so the scarf tail and outline have room (20x16 canvas). */
const PIP_S_HEAD = [
  "................",
  "......kkkk......",
  "....kKKkkkkk....",
  "...kKKkkkwwwk...",
  "...kKkkkwwEewk..",
  "...kKkkkwwqqwyy.",
  "...kkkkkwpwwwY..",
];
const PIP_S_IDLE = [
  ...PIP_S_HEAD,
  "..zsssssssssss..",
  ".zsSSSSSSSSSSs..",
  ".sSkkkkkwwwwwk..",
  ".SskKkkdww*wwk..",
  "..SkKkkdwwwwwk..",
  "...kKkdwwww*Wk..",
  "....kkWWWWWWk...",
  "....yyy..yyy....",
  "................",
];
const PIP_S_RUN_A = [
  "................",
  "................",
  ".......kkkk.....",
  ".....kKKkkkkk...",
  "....kKKkkkwwwk..",
  "....kKkkkwwEewk.",
  "....kKkkkwwqqwyy",
  "....kkkkkwpwwwY.",
  "zz.zsssssssssss.",
  ".zsSSSSSSSSSSSs.",
  "...kKkkkww*wwwk.",
  "...kKKkdwwwwwwk.",
  "....kkKdwww*wWk.",
  "....kkkWWWWWWk..",
  "..yyy......yyy..",
  "................",
];
const PIP_S_RUN_B = [
  "................",
  ".......kkkk.....",
  ".....kKKkkkkk...",
  "....kKKkkkwwwk..",
  "....kKkkkwwEewk.",
  "....kKkkkwwqqwyy",
  "....kkkkkwpwwwY.",
  "...zsssssssssss.",
  "zzsSSSSSSSSSSSs.",
  "SS.kKkkkww*wwwk.",
  "...kKKkdwwwwwwk.",
  "....kkKdwww*wWk.",
  "....kkkdwwwwWk..",
  ".....kkWWWWWk...",
  "......yyyyy.....",
  "................",
];
const PIP_S_JUMP = [
  "................",
  "......kkkk......",
  "....kKKkkkkk....",
  "...kKKkkkwwwk...",
  "...kKkkkwwEewk..",
  "...kKkkkwwqqwyy.",
  "...kkkkkwpwwwY..",
  "KK.zsssssssssss.",
  ".KksSSSSSSSSSSs.",
  "..kkkkkkww*wwk..",
  "..s.kkkwwwwwwk..",
  ".sS.kkkwwww*Wk..",
  ".S...kkWWWWWk...",
  "......yy.yy.....",
  "................",
  "................",
];
const PIP_S_FALL = [
  "................",
  "K......kkkk.....",
  "Kk...kKKkkkkk.K.",
  ".kk.kKKkkkwwwkK.",
  "..kkKkkkwwEewkk.",
  "...kKkkkwwqqwyy.",
  "...kkkkkwpwwwY..",
  "..zsssssssssss..",
  "..sSSSSSSSSSSs..",
  "..zkkkkkww*wwk..",
  ".zs.kkkwwwwwwk..",
  ".s..kkkwwww*Wk..",
  ".....kkWWWWWk...",
  ".....y.....y....",
  ".....yy....yy...",
  "................",
];
const PIP_S_SKID = [
  "................",
  ".....kkkk.......",
  "...kKKkkkkk.....",
  "..kKKkkkkwwk....",
  "..kKkkkkwwEek...",
  "..kKkkkkwwqqwy..",
  "..kkkkkkwpwwYy..",
  "..zsssssssssss..",
  ".zsSSSSSSSSSSsK.",
  ".sSkkkkkww*wwkK.",
  "..SkKkkkwwwwwk..",
  "...kKkkwwww*Wk..",
  "....kkkWWWWWWk..",
  ".....kkkkkkk....",
  "......yyy.yyyy..",
  "................",
];
const PIP_S_HURT = [
  "................",
  "......kkkk......",
  "....kKKkkkkk....",
  "...kKKkkkwwwk...",
  "...kKkkkwqwqwk..",
  "...kKkkkwwqwwyy.",
  "...kkkkkwqwqwYy.",
  "KK.zsssssssssss.",
  ".KksSSSSSSSSSsKK",
  "..skkkkkwwwwwkK.",
  ".sS.kkkwwwwwwk..",
  "..S.kkkwwwwwWk..",
  ".....kkWWWWWk...",
  "....yy....yy....",
  "................",
  "................",
];
const PIP_S_WIN_A = [
  "................",
  "......kkkk......",
  "....kKKkkkkk....",
  "...kKKkkkwwwk...",
  "...kKkkkwwwwwk..",
  "...kKkkkwqqwwyy.",
  "K..kkkkkwpwwwYy.",
  "Kk.zsssssssssss.",
  ".kksSSSSSSSSSSs.",
  "..zkkkkkww*wwk..",
  ".zs.kkkwwwwwwk..",
  ".s..kkkwwww*Wk..",
  ".....kkWWWWWk...",
  ".....kkkkkkk....",
  "....yyy..yyy....",
  "................",
];
const PIP_S_WIN_B = overlayRows(PIP_S_WIN_A, ["_", "_", "..", "..", "..", "..", "..", "..", "..", "KK", ".Kk"], 0, 5);
const PIP_S_DUCK = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  ".......kkkk.....",
  ".....kKKkkkkk...",
  "....kKKkkkwwwk..",
  "....kKkkkwwEewk.",
  "....kKkkkwwqqwyy",
  "..zssssssssssY..",
  "zzsSSSSSSSSSSs..",
  "...kKkkkwwww*Wk.",
  "...kkkkWWWWWWk..",
  "...yyy....yyy...",
];
const PIP_S_IDLE_BLINK = swapChars(PIP_S_IDLE, {E: "w", e: "w"});

/* Pip big: an older, taller Pip (20x28 after padding). */
const PIP_B_HEAD = [
  "................",
  ".....kkkkk......",
  "....kKKkkkkk....",
  "...kKKkkkkwwk...",
  "...kKkkkkwwwwk..",
  "...kKkkkwwEewk..",
  "...kKkkkwwqqwyy.",
  "...kkkkkwpwwwYy.",
  "...kkkkkkwwwwk..",
];
const PIP_B_BODY = [
  "..zssssssssssss.",
  ".zsSSSSSSSSSSSs.",
  ".sSkkkkkwwwwwk..",
  ".SskKkkkwwwwwwk.",
  ".sSkKkkkww*wwwk.",
  "..SkKkkdwwwwwwk.",
  "..skKkkdwwwwwwk.",
  "..SkkKkdwwwwwwk.",
  "...kkKdwwwww*wk.",
  "...kkkdwwwwwwwk.",
  "...kkkwwwwwwwWk.",
  "...kkkwwwwwwwWk.",
  "...kkkwwww*wwWk.",
  "...kkkkwwwwwWk..",
  "....kkkWWWWWWk..",
  "....kkkkkkkkk...",
];
const PIP_B_IDLE = [...PIP_B_HEAD, ...PIP_B_BODY, ".....yyy..yyy...", "................", "................"];
const PIP_B_IDLE_BLINK = swapChars(PIP_B_IDLE, {E: "w", e: "w"});

/**
 * Pure function. A big-Pip frame from the shared head and body with a lean (head columns shift), a vertical bob,
 * replaced feet and an optional part laid over (flippers, scarf tail).
 *
 * @param {object} o - {lean, bob, feet: [row, row], part, partX, partY, eyes}
 */
function bigPose({lean = 0, bob = 0, feet = [".....yyy..yyy...", "................"], part = null, partX = 0, partY = 0, body = PIP_B_BODY, head = PIP_B_HEAD}) {
  const shift = (row, n) => (n > 0 ? ".".repeat(n) + row.slice(0, row.length - n) : row.slice(-n) + ".".repeat(-n));
  const rows = [...head.map(r => shift(r, lean)), ...body.slice(bob), ...feet];
  const padded = [...Array(28 - rows.length).fill("................"), ...rows].slice(-28);
  return part ? overlayRows(padded, part, partX, partY) : padded;
}

const PIP_B_RUN = [
  bigPose({lean: 1, bob: 1, feet: ["..yyy......yyy..", "................"], part: ["zz.", ".zz"], partX: 0, partY: 10}),
  bigPose({lean: 1, feet: ["......yyyy......", "................"], part: ["zzs", "SS."], partX: 0, partY: 10}),
  bigPose({lean: 1, bob: 1, feet: ["...yyy.....yyy..", "................"], part: ["...", "zzz"], partX: 0, partY: 10}),
  bigPose({lean: 1, feet: [".......yyyy.....", "................"], part: ["z..", "zss"], partX: 0, partY: 10}),
];
const PIP_B_JUMP = bigPose({feet: ["....yy..yy......", "................", "................"], part: ["KK.", ".Kk", "..k"], partX: 0, partY: 10});
const PIP_B_FALL = bigPose({feet: ["....y......y....", "....yy.....yy...", "................"], part: ["K.", "Kk", ".k"], partX: 0, partY: 2});
const PIP_B_SKID = bigPose({lean: -1, feet: ["......yyy.yyyy..", "................"], part: [".K", "KK"], partX: 14, partY: 12});
const PIP_B_HURT = bigPose({head: swapChars(PIP_B_HEAD, {E: "q", e: "w"}).map((r, i) => (i === 6 ? "...kKkkkwwwqwyy." : r)),
  feet: ["....yy....yy....", "................", "................"], part: ["KK.", ".Kk", "..k"], partX: 0, partY: 10});
const PIP_B_WIN_A = bigPose({head: swapChars(PIP_B_HEAD, {E: "w", e: "w"}), part: ["K..", "Kk.", ".kk"], partX: 0, partY: 8});
const PIP_B_WIN_B = bigPose({head: swapChars(PIP_B_HEAD, {E: "w", e: "w"}), part: ["...", "...", "Kkk", "K.."], partX: 0, partY: 10});
const PIP_B_THROW = bigPose({lean: 1, part: [".KK", "..K"], partX: 13, partY: 11});
const PIP_B_DUCK = [
  "................",
  ".......kkkkk....",
  "......kKKkkkkk..",
  ".....kKKkkkkwwk.",
  ".....kKkkkkwwwk.",
  ".....kKkkkwwEewk",
  ".....kKkkkwwqqwy",
  "...zsssssssssssY",
  "zzsSSSSSSSSSSSs.",
  "...kKkkkwwwwwwk.",
  "..kKkkkwww*wwwk.",
  "..kKkkkwwwwwwWk.",
  "..kkkkwwwwwwWk..",
  "..kkkkWWWWWWk...",
  "...kkkkkkkkk....",
  "...yyy....yyy...",
  "................",
  "................",
].map(r => r);

/* Flapping wings drawn behind Pip with the wing charm (14x10). */
const WINGS_UP = [
  "..............",
  ".hh........hh.",
  ".hmh......hmh.",
  "..hmh....hmh..",
  "..hmmh..hmmh..",
  "...hmm..mmh...",
  "....dm..md....",
  "..............",
  "..............",
  "..............",
];
const WINGS_DOWN = [
  "..............",
  "..............",
  "..............",
  "..............",
  "...hmh..hmh...",
  "..hmmm..mmmh..",
  ".hmmd....dmmh.",
  ".hmd......dmh.",
  ".hd........dh.",
  "..............",
];

/* Enemies. Seal pup (waddler). */
const SEAL_PALETTE = {b: "#eef3fa", B: "#aab8d0", h: "#ffffff", e: "#16121f", E: "#ffffff", n: "#3a2a3a", f: "#8a97b4", p: "#f4a2b8"};
const SEAL_A = [
  "................",
  "................",
  ".........hhbb...",
  "........hbbbbb..",
  ".......hbbbEeb..",
  "......hbbbbeebn.",
  ".....hbbbbbbpbb.",
  "...hhbbbbbbbbbB.",
  "..hbbbbbbbbbbbB.",
  ".bbbbbbbbbbbbBB.",
  "fbbBbbbbbbbbBBB.",
  "ffBBBBBBBBBBBB..",
  ".f..ff.....ff...",
  "................",
].map(r => r);
const SEAL_B = [
  "................",
  "................",
  "................",
  ".........hhbb...",
  "........hbbbbb..",
  ".......hbbbEeb..",
  ".....hhbbbbeebn.",
  "...hhbbbbbbbpbb.",
  "..hbbbbbbbbbbbB.",
  "fbbbbbbbbbbbbBB.",
  "ffbBbbbbbbbbBBB.",
  ".fBBBBBBBBBBBBB.",
  "....ff....ff....",
  "................",
];
const SEAL_SQUASH = [
  "................",
  "....hhbbbbbbb...",
  "..hbbbbbbbqbqb..",
  ".fbbbbbbbbbbbbB.",
  ".fBBBBBBBBBBBBB.",
  "................",
];

/* Spikeback urchin: violet body under pale spines with hot red tips. */
const URCHIN_PALETTE = {t: "#ff4a5a", s: "#f2e8ff", S: "#b9a6d8", b: "#7a4ab0", B: "#4e2c80", h: "#a879e0", e: "#ffffff", q: "#16121f", y: "#ffb23e"};
const URCHIN_A = [
  "................",
  "...t...t...t....",
  "...s...s...s....",
  ".t.sS..sS..sS.t.",
  "..sSS.sSS.sSSs..",
  ".tsShhbbbbbbSst.",
  "..sbhbbbbbbbbS..",
  ".tsbbbeqbeqbbst.",
  "..Sbbbqqbqqbbs..",
  "..SbbbbbbbbbbS..",
  "...BbbbbbbbbB...",
  "....BBBBBBBB....",
  "....yy....yy....",
  "................",
];
const URCHIN_B = overlayRows(URCHIN_A, ["....y......y....", "...yy.....yy...."], 0, 11).map((r, i) => (i === 12 ? "...yy.....yy...." : r));

/* Snow hare (hopper). */
const HARE_PALETTE = {b: "#f6f8ff", B: "#b8c4dc", h: "#ffffff", p: "#ff9ab0", e: "#16121f", E: "#ffffff", n: "#ff7a90"};
const HARE_IDLE = [
  "..............",
  "......bB......",
  "......bpB.....",
  "......bpB.....",
  "......bbB.bB..",
  ".......bbbpB..",
  "......hbbbbB..",
  ".....hbbbEebb.",
  ".....hbbbeebbn",
  "....hbbbbbbbB.",
  "...hbbbbbbbB..",
  "..hbbbbbbbbB..",
  "..bbbbbbbbbB..",
  ".bbBbbbbbbBB..",
  ".BBBBBBBBBB...",
  "..............",
];
const HARE_JUMP = [
  ".......bB.....",
  ".......bpB....",
  "........bpB...",
  "........bbB...",
  ".......hbbbbB.",
  "......hbbEebb.",
  ".....hbbbeebbn",
  "....hbbbbbbbB.",
  "...hbbbbbbbB..",
  "..bbbbbbbbB...",
  ".bbbbbbbbB....",
  "bbBBBbbBB.....",
  "BB...BBB......",
  ".......B......",
  "..............",
  "..............",
];

/* Puffin (flutter). */
const PUFFIN_PALETTE = {k: "#24233a", K: "#45446a", w: "#f6f8ff", W: "#c8d0e4", r: "#ff5a3a", y: "#ffc23a", g: "#4a4a6a", e: "#16121f", E: "#ffffff", o: "#ff8a2a"};
const PUFFIN_UP = [
  "................",
  "..KK............",
  "..kKK...........",
  "...kKK..kkkk....",
  "....kKkkkkkkk...",
  ".....kkkkwwEwk..",
  "....kkkkwwweeyr.",
  "...kkkkkwwwwyrr.",
  "..kkkkkkwwwwwr..",
  "..kkkkkkwwwwWk..",
  "...kkkkwwwwWk...",
  "....kkkWWWWk....",
  "......o..o......",
  "................",
];
const PUFFIN_DOWN = [
  "................",
  "................",
  "................",
  "........kkkk....",
  ".......kkkkkk...",
  ".....kkkkwwEwk..",
  "....kkkkwwweeyr.",
  "...KKkkkwwwwyrr.",
  "..kKKkkkwwwwwr..",
  ".kKKkkkkwwwwWk..",
  ".kKkkkkwwwwWk...",
  "..kk.kkWWWWk....",
  "......o..o......",
  "................",
];

/* Falling icicle (10x16, point down). */
const ICICLE_MAP = [
  "..........",
  ".cccccccc.",
  ".hhmmmmdd.",
  "..hmmmmd..",
  "..hmmmmd..",
  "..hmmmmd..",
  "...hmmd...",
  "...hmmd...",
  "...hmmd...",
  "...hmd....",
  "....hmd...",
  "....hd....",
  "....hd....",
  "....hd....",
  ".....d....",
  "..........",
];
const ICICLE_PALETTE = {c: "#ffffff", h: "#f2fcff", m: "#a8dcff", d: "#5c9ce0"};

/* Snow cannon: barrel facing right on a stout base. */
const CANNON_PALETTE = {m: "#6a7494", h: "#a2acc8", d: "#3e4562", c: "#ffffff", C: "#c8d8f0", b: "#8a5a3c", B: "#5e3a28", k: "#16121f", r: "#e43b44"};
const CANNON_MAP = [
  "................",
  "................",
  "................",
  "................",
  "....cccccc......",
  "...hhhhhhhhhhhh.",
  "..hmmmmmmmmmmmkk",
  "..hmmmmrmmmmmmkk",
  "..hmmmmmmmmmmmkk",
  "..dddddddddddd..",
  "...bbbbbbbbbb...",
  "..bbhbbbbbbhbB..",
  "..bbbbbbbbbbbB..",
  ".bbbbbbbbbbbbBB.",
  ".BBBBBBBBBBBBBB.",
  "................",
];
const CANNONBALL_MAP = [
  "........",
  "..hhhm..",
  ".hhmmmd.",
  ".hmkmkd.",
  ".hmmmmd.",
  ".mmmmdd.",
  "..dddd..",
  "........",
];
const SNOW_PALETTE = {h: "#ffffff", m: "#dce8fa", d: "#9ab2da", k: "#16121f"};

/* Walrus (charger), 32x22. */
const WALRUS_PALETTE = {b: "#9a6a52", B: "#6e4636", h: "#c08a6a", t: "#fff6e0", T: "#d8c8a8", e: "#16121f", E: "#ffffff", w: "#5a3a2c", n: "#3a2420", r: "#e43b44"};
const WALRUS_A = [
  "................................",
  "................................",
  "................................",
  "...................hhhhhh.......",
  ".................hhbbbbbbbb.....",
  "...........hhhhhhbbbbbbEebbb....",
  "........hhhbbbbbbbbbbbbeebbbb...",
  "......hhbbbbbbbbbbbbbbbbbbnnbb..",
  ".....hbbbbbbbbbbbbbbbbbbbbnnnbb.",
  "....hbbbbbbbbbbbbbbbbbbbbwwwwbb.",
  "...hbbbbbbbbbbbbbbbbbbbbwwwwwwB.",
  "...bbbbbbbbbbbbbbbbbbbbbBwtwwtB.",
  "..bbbbbbbbbbbbbbbbbbbbbbBBtBBtB.",
  "..bbbbbbbbbbbbbbbbbbbbbBB.tT.tT.",
  ".bbbbbbbbbbbbbbbbbbbbbBBB.tT.tT.",
  ".bbbbbbbbbbbbbbbbbbbbBBB..tT.tT.",
  "bbBbbbbbbbbbbbbbbbbBBBB...tT.tT.",
  "bBBBbbbbbbbbbbbbbbBBBB.....T..T.",
  ".BBBBBBBBBBBBBBBBBBBB...........",
  "..BBB..BBBB....BBBBB............",
  "................................",
  "................................",
];
const WALRUS_B = [
  "................................",
  "................................",
  "................................",
  "................................",
  "...................hhhhhh.......",
  ".................hhbbbbbbbb.....",
  "..........hhhhhhhbbbbbbEebbb....",
  ".......hhhbbbbbbbbbbbbbeebbbb...",
  ".....hhbbbbbbbbbbbbbbbbbbbnnbb..",
  "....hbbbbbbbbbbbbbbbbbbbbbnnnbb.",
  "...hbbbbbbbbbbbbbbbbbbbbwwwwwbb.",
  "...bbbbbbbbbbbbbbbbbbbbbwwwwwwB.",
  "..bbbbbbbbbbbbbbbbbbbbbbBwtwwtB.",
  "..bbbbbbbbbbbbbbbbbbbbbBBBtBBtB.",
  ".bbbbbbbbbbbbbbbbbbbbbBBB.tT.tT.",
  ".bbbbbbbbbbbbbbbbbbbbBBB..tT.tT.",
  "bbBbbbbbbbbbbbbbbbbBBBB...tT.tT.",
  "bBBBbbbbbbbbbbbbbbBBBB.....T..T.",
  ".BBBBBBBBBBBBBBBBBBBBB..........",
  "...BBBB..BBB...BBBB.............",
  "................................",
  "................................",
];
const WALRUS_CHARGE_A = [
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "..........hhhhhhhhh.............",
  ".......hhhbbbbbbbbbbhhhh........",
  ".....hhbbbbbbbbbbbbbbbbbbb......",
  "....hbbbbbbbbbbbbbbbbbbrEbb.....",
  "...hbbbbbbbbbbbbbbbbbbbbeebbb...",
  "...bbbbbbbbbbbbbbbbbbbbbbbnnbb..",
  "..bbbbbbbbbbbbbbbbbbbbbbbbnnnbb.",
  "..bbbbbbbbbbbbbbbbbbbbbbwwwwwwB.",
  ".bbbbbbbbbbbbbbbbbbbbbBBwtwwtwB.",
  ".bbbbbbbbbbbbbbbbbbbbBBBBtTBtTBt",
  "bbBbbbbbbbbbbbbbbbbBBBB..tTttTtT",
  "bBBBbbbbbbbbbbbbbbBBBB....TTTTT.",
  ".BBBBBBBBBBBBBBBBBBBB...........",
  "..BBB..BBBB....BBBBB............",
  "................................",
  "................................",
  "................................",
].map(r => r.slice(0, 31) + ".");
const WALRUS_CHARGE_B = WALRUS_CHARGE_A.map((r, i) => (i === 18 ? "....BBB...BBBB.....BBBB........." : r));

/* Items. */
const COIN_W = 12, COIN_H = 14;
const COIN_FACE_WIDTHS = [10, 7, 2, 7];  // apparent width of the spinning coin per frame
const COIN_PALETTE = {g: "#b8661a", G: "#e89a28", y: "#ffcf3e", Y: "#fff2a0", e: "#d88420"};

/**
 * Pure function. One coin spin frame: an ellipse of apparent width faceW with a lit rim and an embossed slot.
 *
 * @example coinRows(10).length // 14
 */
function coinRows(faceW, mirrored = false) {
  const cx = (COIN_W - 1) / 2, cy = (COIN_H - 1) / 2;
  const rx = faceW / 2, ry = (COIN_H - 2) / 2;
  return rowsFromFn(COIN_W, COIN_H, (x, y) => {
    const dx = (x - cx) / Math.max(rx, 0.5), dy = (y - cy) / ry;
    const d = dx * dx + dy * dy;
    if (d > 1.05) return ".";
    const lit = mirrored ? dx > 0 : dx < 0;
    if (faceW <= 2) return lit ? "Y" : "G";
    if (d > 0.6) return dy < -0.2 || lit ? "Y" : "g";
    if (Math.abs(x - cx) < 1 && Math.abs(dy) < 0.5) return "e";
    return lit && dy < 0 ? "Y" : "y";
  });
}

const HERRING_MAP = [
  "................",
  "..........hh....",
  "...h....hhmmmh..",
  "..hm..hhmmmmEeh.",
  "..hmmhmmmmmmeemh",
  "...mmmsssssssmmp",
  "..dmmdmmmmmmmmd.",
  "..dd..ddmmmmdd..",
  "........dddd....",
  "................",
];
const HERRING_PALETTE = {h: "#e8f4ff", m: "#9ab8d8", d: "#5a7aa8", s: "#6ad0e8", e: "#16121f", E: "#ffffff", p: "#ff9ab0"};

const FROST_MAP = [
  "..............",
  "......hh......",
  "..h...hh...h..",
  "...h..mm..h...",
  "....hhmmhh....",
  "....hmccmh....",
  ".hhmmccccmmhh.",
  ".hhmmccccmmhh.",
  "....hmccmh....",
  "....hhmmhh....",
  "...h..mm..h...",
  "..h...hh...h..",
  "......hh......",
  "..............",
];
const FROST_PALETTE = {h: "#ffffff", m: "#8fdcff", c: "#3a8ad8"};

const WING_MAP = [
  "................",
  ".........hhhh...",
  ".......hhmmmmh..",
  ".....hhmmhmmmh..",
  "....hmmhmmmmd...",
  "...hmhmmmmmd....",
  "..hmmmmmmdd.....",
  "..hmmmmdd.......",
  ".hmmddd.........",
  ".qdd............",
  "q...............",
  "................",
];
const WING_PALETTE = {h: "#ffffff", m: "#d8e6ff", d: "#8aa4d8", q: "#ffb23e"};

const SHARD_MAP = [
  "............",
  ".....h......",
  "....hhm.....",
  "....hmm.....",
  "...hhmmd....",
  "...hmmmd....",
  "..hhmmmmd...",
  "..hmmmmmd...",
  "..hmmmmdd...",
  "...hmmmd....",
  "...hmmdd....",
  "....hmd.....",
  ".....d......",
  "............",
];
const SHARD_COLORS = [  // aurora palette cycle: green, teal, violet, teal
  {h: "#eafff4", m: "#5ef2a8", d: "#1f9a7a"},
  {h: "#e8fffd", m: "#5ee0f0", d: "#1f7aa8"},
  {h: "#f8eaff", m: "#c08cff", d: "#6a3ac0"},
  {h: "#eafff8", m: "#6cf0d0", d: "#20908a"},
];

const GEM_MAP = [
  "..............",
  "......hh......",
  "......hm......",
  ".....hhmm.....",
  "hhhhhhhmmmmmdd",
  ".hhmmmmmmmmdd.",
  "..hhmmmmmmdd..",
  "...hmmmmmmd...",
  "...hmmmmmmd...",
  "..hmmmddmmmd..",
  "..hmmd..ddmd..",
  ".hmd......dd..",
  ".hd........d..",
  "..............",
];
const GEM_COLORS = [
  {h: "#fff8d0", m: "#ffd84a", d: "#d88a1a"},
  {h: "#ffffff", m: "#ffe880", d: "#e09a2a"},
  {h: "#fff8d0", m: "#ffd84a", d: "#d88a1a"},
  {h: "#fff0c0", m: "#ffc83a", d: "#c0701a"},
];

const KEY_MAP = [
  "..............",
  "..hhh.........",
  ".hmmmd........",
  ".hm.mdhhhhhhh.",
  ".hmmmdmmmmmmd.",
  "..ddd.....dmd.",
  "..........d.d.",
  "..............",
  "..............",
];
const KEY_COLOR_SETS = {
  gold: {h: "#fff2a0", m: "#ffc83a", d: "#b8701a"},
  teal: {h: "#c8fff4", m: "#3ad8c0", d: "#1a8080"},
  rose: {h: "#ffd8e4", m: "#ff6a98", d: "#b02a5a"},
  violet: {h: "#ecd8ff", m: "#a86aff", d: "#5a2ab0"},
};

const DOOR_MAP = [
  "................",
  "....oooooooo....",
  "...ohhhhhhhho...",
  "..ohmmmmmmmmdo..",
  "..ohmdddddddmdo.".slice(0, 16),
  "..ohmdmmmmmdmdo.".slice(0, 16),
  "..ohmdmmmmmdmo..",
  ".ohmmdmmmmmdmmo.",
  ".ohmmdmmmmmdmmo.",
  ".ohmmdddddddmmo.",
  ".ohmmmmmmmmmmmo.",
  ".ohmmmmmmmmmmmo.",
  ".ohmmdddddddmmo.",
  ".ohmmdmmmmmdmmo.",
  ".ohmmdmmmmmdmmo.",
  ".ohmmdmmmmmdmmo.",
  ".ohmmdmmmmmdmmo.",
  ".ohmmdmmmmmdmmo.",
  ".ohmmdddddddmmo.",
  ".ohmmmmmmmmmmmo.",
  ".ohmmmmmmmmmmmo.",
  ".ohmmdddddddmmo.",
  ".ohmmdmmmmmdmmo.",
  ".ohmmdmmmmmdmmo.",
  ".ohmmdmmmmmdmmo.",
  ".ohmmdmmmmmdmmo.",
  ".ohmmdmmmmmdmmo.",
  ".ohmmdddddddmmo.",
  ".ohmmmmmmmmmmmo.",
  ".ohmmmmmmmmmmmo.",
  "oooooooooooooooo",
  "................",
];
const DOOR_LOCK = [
  "..ooo..",
  ".oLLLo.",
  ".oL.Lo.",
  "olllllo",
  "olLkLlo",
  "olLkLlo",
  "olllllo",
  ".ooooo.",
];

/** Pure function. A 16x32 locked door with a coloured lock plate. */
function doorRows(withLock) {
  const rows = DOOR_MAP.map(r => r.padEnd(16, ".").slice(0, 16));
  return withLock ? overlayRows(rows, DOOR_LOCK, 5, 13) : rows;
}
const DOOR_OPEN_MAP = [
  "................",
  "....oooooooo....",
  "...ohhhhhhhho...",
  "..ohkkkkkkkkdo..",
  "..ohkkkkkkkkdo..",
  "..ohkKKKKKKKdo..",
  ".ohkKKKKKKKKKdo.",
  ...Array(22).fill(".ohkKKKKKKKKKdo."),
  ".ohkKKKKKKKKKdo.",
  "oooooooooooooooo",
  "................",
];

const SPRING_REST = [
  "................",
  "..hhhhhhhhhhhh..",
  ".hmmmmmmmmmmmmd.",
  ".dddddddddddddd.",
  "....ssssssss....",
  "...SSSSSSSS.....",
  ".....ssssssss...",
  "...SSSSSSSS.....",
  "....ssssssss....",
  "..bbbbbbbbbbbb..",
  ".bBBBBBBBBBBBBb.",
  "................",
];
const SPRING_DOWN = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "..hhhhhhhhhhhh..",
  ".hmmmmmmmmmmmmd.",
  ".dddddddddddddd.",
  "...SSSSSSSSSS...",
  "..bbbbbbbbbbbb..",
  ".bBBBBBBBBBBBBb.",
  "................",
];

const PLATFORM_MID = [
  "hhhhhhhhhhhhhhhh",
  "mmmmmmmmmmmmmmmm",
  "mmmrmmmmmmmmrmmm",
  "mmmmmmmmmmmmmmmm",
  "dddddddddddddddd",
  "kkkkkkkkkkkkkkkk",
  "..k..........k..",
  "................",
];

const BEACON_MAP = [
  "................",
  "......oooo......",
  ".....oLLLLo.....",
  ".....oLggLo.....",
  ".....oLggLo.....",
  ".....oLLLLo.....",
  "......oooo......",
  ".......ho.......",
  ".......ho.......",
  ".......hm.......",
  ...Array(18).fill(".......hm......."),
  ".....hmmmmd.....",
  "....hmmmmmmd....",
  "...hmmmmmmmmd...",
  "................",
].map(r => r);

const IGLOO_MAP = [
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "..........hhhhhhhhhhh...........",
  ".......hhhhcccccccccccc.........",
  ".....hhccccchccccchccccc........",
  "....hccccccchccccchcccccC.......",
  "...hcbbbbbbbbbbbbbbbbbbbbC......",
  "..hcccchccccchccccchccccCC......",
  "..hccccchcccccchcccccchcCCC.....",
  ".hbbbbbbbbbbbbbbbbbbbbbbbbbC....",
  ".hccchcccccchkkkkkhcccchcccC....",
  ".hccchccccchkKKKKKkhccchcccCC...",
  ".bbbbbbbbbbkKKKKKKKkbbbbbbbbC...",
  "hcchcccchcckKKKKKKKkcchcccchcC..",
  "hcchcccchcckKKKKKKKkcchcccchcC..",
  "hcchcccchcckKKKKKKKkcchcccchcC..",
  "bbbbbbbbbbbkKKKKKKKkbbbbbbbbbC..",
  "hccchccccchkKKKKKKKkhcccchcccCC.",
  "hccchccccchkKKKKKKKkhcccchcccCC.",
  "hccchccccchkKKKKKKKkhcccchcccCC.",
  "CCCCCCCCCCCkKKKKKKKkCCCCCCCCCCC.",
  "................................",
  "................................",
  "................................",
];
const FLAG_FRAMES = [
  ["rrrrrr", "rRRrrr", "rrrrr.", "rr...."],
  ["rrrrr.", "rRRrrr", "rrrrrr", ".rr..."],
  ["rrrr..", "rRRrrr", "rrrrrr", "..rrr."],
  ["rrrrr.", "rRRrr.", "rrrrrr", "rrr..."],
];

const START_MAP = [
  "................",
  "................",
  "..hhhhhhhhhhhh..",
  ".hmmmmmmmmmmmmd.",
  ".hmmmmkkkkmmmmd.",
  ".hmmmkkmmmmmmmd.",
  ".hmmmkkmmmmmmmd.",
  ".hmmmmkkkkmmmmd.",
  ".hmmmmmmmkkmmmd.",
  ".hmmmmmmmkkmmmd.",
  ".hmmmkkkkkmmmmd.",
  ".hmmmmmmmmmmmmd.",
  ".dddddddddddddd.",
  ".....tT..tT.....",
  ".....tT..tT.....",
  "................",
];
const SIGN_MAP = [
  "................",
  "................",
  ".hhhhhhhhhhhhhh.",
  ".hmmmmmmmmmmmmd.",
  ".hmkkkkkkkkkkmd.",
  ".hmmmmmmmmmmmmd.",
  ".hmkkkkkkkmmmmd.",
  ".hmmmmmmmmmmmmd.",
  ".hmkkkkkkkkkmmd.",
  ".hmmmmmmmmmmmmd.",
  ".dddddddddddddd.",
  "......tTT.......",
  "......tTT.......",
  "......tTT.......",
  ".....ttTTT......",
  "................",
];
const WOOD_PALETTE = {h: "#e0a868", m: "#b87a44", d: "#7a4a2a", k: "#5a3420", t: "#8a5a34", T: "#5e3a20"};

/** Pure function. A w x h map of a filled disc (radius r) drawn with fn(dx, dy, d) -> char inside. */
function discRows(w, h, r, fn) {
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  return rowsFromFn(w, h, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const d = Math.sqrt(dx * dx + dy * dy);
    return d <= r ? fn(dx, dy, d) : ".";
  });
}

const SNOWBALL_FRAMES = [
  ["........", "..hhm...", ".hhmmm..", ".hmmmd..", ".mmmdd..", "..dd....", "........", "........"].map(r => r),
  ["........", "..mhh...", ".mmmhh..", ".dmmmh..", ".ddmmm..", "..dd....", "........", "........"].map(r => r),
].map(f => padRows(f.map(r => r.slice(0, 7)), 0, 1));

const BRICKBIT_MAP = ["........", ".hhh....", ".hmmd...", ".hmmmd..", "..mmdd..", "...dd...", "........", "........"];

const PUFF_FRAMES = [
  ["............", "............", "............", "............", ".....hh.....", "....hmmd....", "....mmdd....", ".....dd.....", "............", "............"],
  ["............", "............", "....hh......", "...hmmh.hh..", "..hmmmmhmmd.", "..mmmmmmmdd.", "...mmddmdd..", "....dd.dd...", "............", "............"],
  ["............", "...hh...hh..", "..hmmh.hmmd.", ".hmmmmhmmmd.", ".mmmd.mmmdd.", "..mdd..ddd..", "............", "............", "............", "............"],
  ["..h......h..", ".hm.......d.", "............", "..m......m..", "............", "............", "............", "............", "............", "............"],
];
const PUFF_PALETTE = {h: "#ffffff", m: "#e4ecf8", d: "#a8b8d4"};

/** Pure function. Twinkle frames (8x8): a plus that grows into a star and shrinks. */
const SPARKLE_FRAMES = [
  ["........", "........", "........", "...h....", "........", "........", "........", "........"],
  ["........", "........", "...h....", "..hHh...", "...h....", "........", "........", "........"],
  ["...h....", "...h....", "..hHh...", "hhHHHhh.", "..hHh...", "...h....", "...h....", "........"],
  ["........", "...h....", "........", ".h...h..", "........", "...h....", "........", "........"],
];
const SPARKLE_PALETTE = {h: "#fff4b0", H: "#ffffff"};

/** Pure function. Expanding-ring frames (16x16): thin circles of growing radius. */
const RING_FRAMES = [2.5, 4.5, 6, 7].map((r, i) => rowsFromFn(16, 16, (x, y) => {
  const d = Math.hypot(x - 7.5, y - 7.5);
  if (Math.abs(d - r) < 0.75) return i < 2 ? "H" : "h";
  return ".";
}));

/* ---------------------------------------------------------------- sprite table ----------------------------------- */

const pip = rows => padRows(rows, 2, 2);  // small and big Pip maps are authored 16 wide, centred in a 20-wide canvas

/** Pure function. The full sprite table: name -> {frames, palette, steps, seq?, pip?, outline?}. */
function spriteTable() {
  const one = (frames, palette, steps = 8, extra = {}) => ({frames, palette, steps, ...extra});
  const P = PIP_PALETTE;
  const table = {
    pip_small_idle: one([PIP_S_IDLE, PIP_S_IDLE_BLINK].map(pip), P, 12, {seq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], pip: true}),
    pip_small_run: one([PIP_S_RUN_A, PIP_S_RUN_B, swapChars(PIP_S_RUN_A, {}).map((r, i) => (i === 8 ? "...zsssssssssss." : i === 9 ? "zzsSSSSSSSSSSSs." : r)), PIP_S_RUN_B].map(pip), P, 6, {pip: true}),
    pip_small_jump: one([pip(PIP_S_JUMP)], P, 8, {pip: true}),
    pip_small_fall: one([pip(PIP_S_FALL)], P, 8, {pip: true}),
    pip_small_skid: one([pip(PIP_S_SKID)], P, 8, {pip: true}),
    pip_small_hurt: one([pip(PIP_S_HURT)], P, 8, {pip: true}),
    pip_small_win: one([pip(PIP_S_WIN_A), pip(PIP_S_WIN_B)], P, 8, {pip: true}),
    pip_small_duck: one([pip(PIP_S_DUCK)], P, 8, {pip: true}),
    pip_big_idle: one([PIP_B_IDLE, PIP_B_IDLE_BLINK].map(pip), P, 12, {seq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], pip: true}),
    pip_big_run: one(PIP_B_RUN.map(pip), P, 6, {pip: true}),
    pip_big_jump: one([pip(PIP_B_JUMP)], P, 8, {pip: true}),
    pip_big_fall: one([pip(PIP_B_FALL)], P, 8, {pip: true}),
    pip_big_skid: one([pip(PIP_B_SKID)], P, 8, {pip: true}),
    pip_big_hurt: one([pip(PIP_B_HURT)], P, 8, {pip: true}),
    pip_big_win: one([pip(PIP_B_WIN_A), pip(PIP_B_WIN_B)], P, 8, {pip: true}),
    pip_big_duck: one([pip(PIP_B_DUCK)], P, 8, {pip: true}),
    pip_big_throw: one([pip(PIP_B_THROW)], P, 8, {pip: true}),
    wings: one([WINGS_UP, WINGS_DOWN], {h: "#ffffff", m: "#d8e6ff", d: "#8aa4d8"}, 6),

    waddler_walk: one([SEAL_A, SEAL_B], SEAL_PALETTE, 12),
    waddler_squash: one([SEAL_SQUASH], {...SEAL_PALETTE, q: "#16121f"}),
    spikeback_walk: one([URCHIN_A, URCHIN_B], URCHIN_PALETTE, 14),
    hopper_idle: one([HARE_IDLE], HARE_PALETTE),
    hopper_jump: one([HARE_JUMP], HARE_PALETTE),
    flutter_fly: one([PUFFIN_UP, PUFFIN_DOWN], PUFFIN_PALETTE, 7),
    icicle: one([ICICLE_MAP], ICICLE_PALETTE),
    cannon: one([CANNON_MAP], CANNON_PALETTE),
    cannonball: one([CANNONBALL_MAP], SNOW_PALETTE),
    charger_walk: one([WALRUS_A, WALRUS_B], WALRUS_PALETTE, 14),
    charger_charge: one([WALRUS_CHARGE_A, WALRUS_CHARGE_B], WALRUS_PALETTE, 5),

    coin: one(COIN_FACE_WIDTHS.map((w, i) => coinRows(w, i === 3)), COIN_PALETTE, 8),
    herring: one([HERRING_MAP], HERRING_PALETTE),
    frost: one([FROST_MAP], FROST_PALETTE),
    wing: one([WING_MAP], WING_PALETTE),
    shard: {frames: SHARD_COLORS.map(() => SHARD_MAP), palettes: SHARD_COLORS, steps: 6},
    gem: {frames: GEM_COLORS.map((_, i) => (i === 1 ? overlayRows(GEM_MAP, ["H"], 6, 1) : GEM_MAP)), palettes: GEM_COLORS.map(c => ({...c, H: "#ffffff"})), steps: 8},
    ...Object.fromEntries(Object.entries(KEY_COLOR_SETS).map(([color, c]) => [`key_${color}`, one([KEY_MAP], c)])),
    ...Object.fromEntries(Object.entries(KEY_COLOR_SETS).map(([color, c]) => [`door_${color}`,
      one([doorRows(true)], {o: "#2a1a14", h: "#b88454", m: "#8a5a34", d: "#5e3a20", l: c.m, L: c.h, k: "#16121f"}, 8, {outline: false})])),
    door_open: one([DOOR_OPEN_MAP], {o: "#2a1a14", h: "#b88454", d: "#5e3a20", k: "#120c10", K: "#24181c"}, 8, {outline: false}),
    spring: one([SPRING_REST, SPRING_DOWN], {h: "#ff8a7a", m: "#e43b44", d: "#9e2235", s: "#c8d0e0", S: "#7a849c", b: "#6a7494", B: "#3e4562"}),
    spring_super: one([SPRING_REST, SPRING_DOWN], {h: "#9af0ff", m: "#3ac0e8", d: "#1f7aa8", s: "#fff0a0", S: "#d0a040", b: "#6a7494", B: "#3e4562"}),
    platform_left: one([overlayRows(PLATFORM_MID, ["_", "h", "h", "h", "d", "k"], 0, 0)], {h: "#d8e4f4", m: "#9aaac8", d: "#5e6a8a", r: "#ffffff", k: "#3e4562"}),
    platform_mid: one([PLATFORM_MID], {h: "#d8e4f4", m: "#9aaac8", d: "#5e6a8a", r: "#ffffff", k: "#3e4562"}),
    platform_right: one([overlayRows(PLATFORM_MID, ["_", "d", "d", "d", "d", "k"], 15, 0)], {h: "#d8e4f4", m: "#9aaac8", d: "#5e6a8a", r: "#ffffff", k: "#3e4562"}),
    checkpoint_off: one([BEACON_MAP], {o: "#3a3448", L: "#6a6680", g: "#4a4660", h: "#c8d0e0", m: "#8a94b0", d: "#545c78"}),
    checkpoint_on: {frames: [BEACON_MAP, BEACON_MAP, BEACON_MAP], steps: 8,
      palettes: [["#7fffd4", "#e8fff8"], ["#5ef0c0", "#c8fff0"], ["#a0fff0", "#ffffff"]].map(([L, g]) => ({o: "#1a5a50", L, g, h: "#c8d0e0", m: "#8a94b0", d: "#545c78"}))},
    goal: one(FLAG_FRAMES.map(f => overlayRows(overlayRows(IGLOO_MAP, Array(9).fill("t"), 15, 1), f, 16, 1)),
      {h: "#ffffff", c: "#e4eefc", C: "#a8bce0", b: "#b8cae8", k: "#2a3a5c", K: "#16203a", t: "#8a5a3c", r: "#e43b44", R: "#ff8578"}, 10),
    start: one([START_MAP], {h: "#9af0c8", m: "#3ac08a", d: "#1f7a5a", k: "#ffffff", t: "#8a5a34", T: "#5e3a20"}),
    sign: one([SIGN_MAP], WOOD_PALETTE),
    snowball: one(SNOWBALL_FRAMES, SNOW_PALETTE, 4),
    brickbit: one([BRICKBIT_MAP], {h: "#e9937a", m: "#c4634a", d: "#8f3f32"}),
    puff: one(PUFF_FRAMES, PUFF_PALETTE, 6),
    sparkle: one(SPARKLE_FRAMES, SPARKLE_PALETTE, 6, {outline: false}),
    ring: one(RING_FRAMES, {h: "#fff4b0", H: "#ffffff"}, 5, {outline: false}),
  };
  return table;
}

/* ---------------------------------------------------------------- bake ------------------------------------------- */

/** Pure function. The palette of a Pip variant. @example pipPalette("frost").s // "#7fd8ff" */
function pipPalette(variant) {
  if (!PIP_VARIANT_COLORS[variant]) throw new Error(`Unknown Pip variant "${variant}"`);
  return {...PIP_PALETTE, ...PIP_VARIANT_COLORS[variant]};
}

/** Pure function. The bitmaps of a sprite def for one variant, outlined unless the def opts out. */
function spriteBitmaps(def, variant) {
  const outline = parseHex(SPRITE_OUTLINE);
  return def.frames.map((rows, i) => {
    const palette = def.palettes ? def.palettes[i] : def.pip ? pipPalette(variant) : def.palette;
    const bmp = rowsToBitmap(rows, palette);
    return def.outline === false ? bmp : outlined(bmp, outline);
  });
}

/**
 * Pure function. The art for every tile code in one theme, as bitmaps:
 * {code: {kind: "auto"|"liquid"|"anim"|"ledge"|"static", ...}}.
 */
function themeTileBitmaps(theme) {
  const auto = builder => Object.fromEntries(CANONICAL_MASKS.map(m => [m, builder(theme, m)]));
  const coinFrames = COIN_FACE_WIDTHS.map((w, i) => {
    const bmp = makeBitmap(TILE, TILE);
    stamp(bmp, outlined(rowsToBitmap(coinRows(w, i === 3), COIN_PALETTE), parseHex(SPRITE_OUTLINE)), 2, 1);
    return bmp;
  });
  const spikes = spikeTile(theme);
  const art = {
    "#": {kind: "auto", masks: auto(groundTile)},
    "I": {kind: "auto", masks: auto(iceTile)},
    "w": {kind: "auto", masks: auto(wallTile)},
    "S": {kind: "static", image: rowsToBitmap(STONE_MAP, blockPalette(theme, "stone"))},
    "B": {kind: "static", image: brickTile(theme)},
    "?": {kind: "anim", frames: shimmerFrames(rowsToBitmap(COIN_CRATE_MAP, blockPalette(theme, "coin"))), steps: 6, seq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4]},
    "!": {kind: "anim", frames: shimmerFrames(rowsToBitmap(FISH_CRATE_MAP, blockPalette(theme, "power"))), steps: 6, seq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4]},
    "U": {kind: "static", image: rowsToBitmap(USED_MAP, blockPalette(theme, "used"))},
    "X": {kind: "static", image: rowsToBitmap(CRUMBLE_MAP, blockPalette(theme, "crumble"))},
    "=": {kind: "ledge", images: [[false, false], [true, false], [false, true], [true, true]].map(([l, r]) => ledgeTile(theme, l, r))},
    "o": {kind: "anim", frames: coinFrames, steps: 8},
    "^": {kind: "static", image: spikes},
    "v": {kind: "static", image: flippedY(spikes)},
    "~": {kind: "liquid", surface: [0, 1, 2, 3].map(f => liquidTile(theme, true, f)), body: [0, 1, 2, 3].map(f => liquidTile(theme, false, f))},
    "l": {kind: "anim", frames: lanternFrames(theme), steps: LANTERN_STEPS, seq: LANTERN_SEQ},
  };
  for (const code of ["t", "k", "g", "r", "c", "f", "a", "i"]) art[code] = {kind: "static", image: decorTile(theme, code)};
  for (const tile of TILES) if (!art[tile.code]) throw new Error(`art.js has no art for tile code "${tile.code}"`);
  return art;
}

/** Command (packs into the atlas). Places every bitmap of a theme's tile art, returning the same shape with placements. */
function placeTileArt(atlas, tileArt, transform) {
  const place = bmp => placeBitmap(atlas, transform(bmp));
  return Object.fromEntries(Object.entries(tileArt).map(([code, a]) => {
    switch (a.kind) {
      case "auto": return [code, {...a, masks: Object.fromEntries(Object.entries(a.masks).map(([m, b]) => [m, place(b)]))}];
      case "liquid": return [code, {...a, surface: a.surface.map(place), body: a.body.map(place)}];
      case "anim": return [code, {...a, frames: a.frames.map(place)}];
      case "ledge": return [code, {...a, images: a.images.map(place)}];
      default: return [code, {...a, image: place(a.image)}];
    }
  }));
}

/** Command (draws). Draws a placed image with its top-left at (x, y). */
function blit(ctx, img, x, y) {
  ctx.drawImage(img.canvas, img.sx, img.sy, img.w, img.h, x, y, img.w, img.h);
}

/** Pure function. The frame index for an animation counter: steps per frame, optional frame order. */
function pickFrame(frame, count, steps, seq) {
  const i = Math.floor(frame / steps);
  return seq ? seq[((i % seq.length) + seq.length) % seq.length] : ((i % count) + count) % count;
}

/**
 * Command (creates canvases). Builds every tile and sprite into atlas canvases and returns the drawing API.
 *
 * @returns {object} art: drawTile, drawSprite, spriteSize, frameCount, spriteInfo, themeColors, names
 */
export function createArt() {
  const atlas = createAtlas();
  const tiles = {};
  for (const theme of THEMES) {
    const bitmaps = themeTileBitmaps(theme);
    const shade = parseHex(THEME_PALETTES[theme].shade);
    const main = placeTileArt(atlas, bitmaps, b => b);
    tiles[theme] = {main, front: main, back: placeTileArt(atlas, bitmaps, b => tinted(b, shade, BACK_MIX))};
  }
  const table = spriteTable();
  const sprites = {};
  for (const [name, def] of Object.entries(table)) {
    const variants = def.pip ? PIP_VARIANTS : ["normal"];
    const baked = Object.fromEntries(variants.map(v => [v, spriteBitmaps(def, v).map(b => placeBitmap(atlas, b))]));
    sprites[name] = {baked, steps: def.steps, seq: def.seq ?? null, count: def.frames.length, variants};
  }

  /** Query. The placed frame of a sprite for draw options. */
  const spriteFrame = (name, {frame = 0, index = null, variant = "normal"} = {}) => {
    const s = sprites[name];
    if (!s) throw new Error(`Unknown sprite "${name}"`);
    const frames = s.baked[variant] ?? s.baked.normal;
    const i = index !== null && index !== undefined ? ((index % s.count) + s.count) % s.count : pickFrame(frame, s.count, s.steps, s.seq);
    return frames[i];
  };

  return {
    names: Object.keys(sprites),
    atlasPages: atlas.pages.map(p => p.canvas),

    /** Command (draws). One tile at world pixel (px, py) = its top-left. See file header for the codes. */
    drawTile(ctx, code, theme, layer, px, py, same, frame = 0) {
      const set = tiles[theme]?.[layer];
      if (!set) throw new Error(`No tile art for theme "${theme}" layer "${layer}"`);
      const a = set[code];
      if (!a) throw new Error(`No tile art for code "${code}"`);
      let img;
      switch (a.kind) {
        case "auto": img = a.masks[maskFromSame(same)]; break;
        case "liquid": img = (same(0, -1) ? a.body : a.surface)[pickFrame(frame, LIQUID_FRAMES, LIQUID_STEPS)]; break;
        case "anim": img = a.frames[pickFrame(frame, a.frames.length, a.steps, a.seq)]; break;
        case "ledge": img = a.images[(same(-1, 0) ? 0 : 1) + (same(1, 0) ? 0 : 2)]; break;
        default: img = a.image;
      }
      blit(ctx, img, px, py);
    },

    /** Command (draws). A sprite with its bottom-centre at (x, y); opts {frame, index, flip, flipY, alpha, variant}. */
    drawSprite(ctx, name, x, y, opts = {}) {
      const {flip = false, flipY = false, alpha = 1} = opts;
      const img = spriteFrame(name, opts);
      const dx = Math.round(x - img.w / 2), dy = Math.round(y - img.h);
      const restore = alpha !== 1 || flip || flipY;
      if (restore) { ctx.save(); ctx.globalAlpha *= alpha; }
      if (flip || flipY) {
        ctx.translate(dx + (flip ? img.w : 0), dy + (flipY ? img.h : 0));
        ctx.scale(flip ? -1 : 1, flipY ? -1 : 1);
        blit(ctx, img, 0, 0);
      } else blit(ctx, img, dx, dy);
      if (restore) ctx.restore();
    },

    /** Query. A sprite's size in pixels (frame 0). */
    spriteSize(name) {
      const img = spriteFrame(name, {index: 0});
      return {w: img.w, h: img.h};
    },

    /** Query. How many distinct frames a sprite has (what `index` selects among). */
    frameCount(name) {
      if (!sprites[name]) throw new Error(`Unknown sprite "${name}"`);
      return sprites[name].count;
    },

    /** Query. {w, h, count, steps, seq, variants} for tools like the art sheet. */
    spriteInfo(name) {
      const s = sprites[name];
      if (!s) throw new Error(`Unknown sprite "${name}"`);
      return {...this.spriteSize(name), count: s.count, steps: s.steps, seq: s.seq, variants: s.variants};
    },

    /** Pure function. CSS colours of a theme for minimaps and UI previews. */
    themeColors(theme) {
      const p = THEME_PALETTES[theme];
      if (!p) throw new Error(`Unknown theme "${theme}"`);
      return {skyTop: p.sky[0], skyBottom: p.sky[1], ground: p.earth.base, accent: p.accent, text: p.text};
    },
  };
}
