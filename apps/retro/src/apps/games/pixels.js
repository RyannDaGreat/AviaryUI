/*
  Pixel art for the games. A sprite is written as rows of characters, one per pixel, and a palette that maps each
  character to a CSS hex colour ("." is always transparent):

    parseSprite([".kk.", "kwwk"], {k: "#000000", w: "#ffffff"})  ->  {w: 4, h: 2, pixels: [null, "#000000", ...]}

  Pebble (the classic-Mac-style system) shows the games in one bit: monoColor turns every colour into black or white
  with ordered (Bayer) dithering, so greys become the period's dot patterns.
*/

const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];  // 4x4 ordered-dither thresholds, in sixteenths

/**
 * Pure function. Parses character rows and a palette into a sprite. Throws on ragged rows or a character missing
 * from the palette (a typo in the art).
 *
 * Examples:
 *   parseSprite(["k.", ".w"], {k: "#000000", w: "#ffffff"}) // {w: 2, h: 2, pixels: ["#000000", null, null, "#ffffff"]}
 */
export function parseSprite(rows, palette) {
  const w = rows[0].length;
  const pixels = rows.flatMap((row, y) => {
    if (row.length !== w) throw new Error(`Sprite row ${y} is ${row.length} wide, not ${w}: "${row}"`);
    return [...row].map(ch => {
      if (ch === ".") return null;
      if (!(ch in palette)) throw new Error(`Sprite character "${ch}" is not in the palette`);
      return palette[ch];
    });
  });
  return {w, h: rows.length, pixels};
}

/**
 * Pure function. Character rows with some pixels replaced: patches are [x, y, characters] written left to right.
 *
 * Examples:
 *   patchRows(["....", "...."], [[1, 0, "ab"], [3, 1, "c"]]) // [".ab.", "...c"]
 */
export function patchRows(rows, patches) {
  const out = rows.map(row => [...row]);
  for (const [x, y, text] of patches) [...text].forEach((ch, i) => { out[y][x + i] = ch; });
  return out.map(chars => chars.join(""));
}

/**
 * Pure function. Character rows mirrored left to right.
 *
 * Examples:
 *   mirrorRows(["ab.", "c.."]) // [".ba", "..c"]
 */
export function mirrorRows(rows) {
  return rows.map(row => [...row].reverse().join(""));
}

/**
 * Pure function. Character rows with a one-pixel outline of `ink` around every shape (the grid grows by one pixel on
 * each side). One-bit art needs it: a pale shape dithered to white would vanish on white snow.
 *
 * Examples:
 *   outlineRows(["a"], "K") // [".K.", "KaK", ".K."]
 *   outlineRows([".a"], "K") // ["..K.", ".KaK", "..K."]
 */
export function outlineRows(rows, ink) {
  const h = rows.length, w = rows[0].length, at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? rows[y][x] : ".");
  return Array.from({length: h + 2}, (_, y) => Array.from({length: w + 2}, (_, x) => {
    const ch = at(x - 1, y - 1);
    if (ch !== ".") return ch;
    return [[-2, -1], [0, -1], [-1, -2], [-1, 0]].some(([dx, dy]) => at(x + dx, y + dy) !== ".") ? ink : ".";
  }).join(""));
}

/**
 * Pure function. A blank w x h grid of transparent rows, to draw into with patchRows.
 *
 * Examples:
 *   blankRows(3, 2) // ["...", "..."]
 */
export function blankRows(w, h) {
  return Array.from({length: h}, () => ".".repeat(w));
}

/**
 * Pure function. The pixels of a straight line from (x0, y0) to (x1, y1), both ends included (Bresenham).
 *
 * Examples:
 *   linePixels(0, 0, 3, 1) // [[0, 0], [1, 0], [2, 1], [3, 1]]
 */
export function linePixels(x0, y0, x1, y1) {
  const out = [], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) {
    out.push([x, y]);
    if (x === x1 && y === y1) return out;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

/**
 * Pure function. "#rrggbb" to [r, g, b] (0..255).
 *
 * Examples:
 *   hexRgb("#ff8000") // [255, 128, 0]
 *   hexRgb("#fff") // [255, 255, 255]
 */
export function hexRgb(hex) {
  const h = hex.trim().replace("#", "");
  const full = h.length === 3 ? [...h].map(c => c + c).join("") : h;
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
}

/**
 * Pure function. Perceived brightness of a hex colour, 0 (black) to 1 (white).
 *
 * Examples:
 *   luminance("#ffffff") // 1
 *   luminance("#000000") // 0
 */
export function luminance(hex) {
  const [r, g, b] = hexRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/**
 * Pure function. The one-bit colour of a pixel at (x, y): white where the colour is brighter than the 4x4 Bayer
 * threshold there, so a grey becomes an even dot pattern.
 *
 * Examples:
 *   monoColor("#ffffff", 0, 0) // "#ffffff"
 *   monoColor("#000000", 3, 3) // "#000000"
 *   [0, 1].map(x => monoColor("#808080", x, 0)) // ["#ffffff", "#000000"]
 */
export function monoColor(color, x, y) {
  const threshold = (BAYER_4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  return luminance(color) > threshold ? "#ffffff" : "#000000";
}

/**
 * Pure function. A sprite as SVG paths, one per colour (for crisp inline SVG glyphs). mono: one-bit dithered colours.
 *
 * Examples:
 *   spritePaths(parseSprite(["kk", ".w"], {k: "#000000", w: "#ffffff"})) // [{color: "#000000", d: "M0 0h1v1h-1zM1 0h1v1h-1z"}, {color: "#ffffff", d: "M1 1h1v1h-1z"}]
 */
export function spritePaths(sprite, mono = false) {
  const byColor = new Map();
  sprite.pixels.forEach((color, i) => {
    if (!color) return;
    const x = i % sprite.w, y = Math.floor(i / sprite.w), c = mono ? monoColor(color, x, y) : color;
    byColor.set(c, (byColor.get(c) ?? "") + `M${x} ${y}h1v1h-1z`);
  });
  return [...byColor].map(([color, d]) => ({color, d}));
}

/**
 * Command. Paints a sprite onto a 2D context at (x, y), one rectangle per run of equal pixels in a row.
 * mono: dither every colour to black or white (Pebble). flipY: draw upside down (the lower half of a court card).
 */
export function drawSprite(ctx, sprite, x, y, {mono = false, flipX = false, flipY = false} = {}) {
  for (let row = 0; row < sprite.h; row++) {
    const py = y + (flipY ? sprite.h - 1 - row : row);
    for (let col = 0; col < sprite.w; col++) {
      const color = sprite.pixels[row * sprite.w + col];
      if (!color) continue;
      const px = x + (flipX ? sprite.w - 1 - col : col);
      ctx.fillStyle = mono ? monoColor(color, px, py) : color;
      ctx.fillRect(px, py, 1, 1);
    }
  }
}

/**
 * Near-pure function (creates a canvas). A sprite rendered once to its own canvas, for fast drawImage later.
 */
export function spriteCanvas(sprite, options = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = sprite.w; canvas.height = sprite.h;
  drawSprite(canvas.getContext("2d"), sprite, 0, 0, options);
  return canvas;
}

/**
 * Command. Fills a rectangle with a colour, dithered to one bit when mono (dither follows absolute pixel positions,
 * so neighbouring fills join with no gap).
 */
export function fillRect(ctx, x, y, w, h, color, mono = false) {
  if (!mono) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); return; }
  for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) {
    ctx.fillStyle = monoColor(color, px, py);
    ctx.fillRect(px, py, 1, 1);
  }
}

let colorProbe = null;

/**
 * Query. A colour token (a --r-* custom property) of an element as "#rrggbb", whatever CSS colour syntax set it.
 * Throws when the token is not set: the games are drawn inside the simulated screen, which always sets them.
 */
export function tokenColor(element, name) {
  const value = getComputedStyle(element).getPropertyValue(name).trim();
  if (!value) throw new Error(`Colour token ${name} is not set here`);
  colorProbe ??= document.createElement("canvas").getContext("2d");
  colorProbe.fillStyle = "#000000";
  colorProbe.fillStyle = value;  // the canvas normalises any opaque CSS colour to #rrggbb
  return colorProbe.fillStyle;
}
