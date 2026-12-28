/*
  Pixel-art engine for the Floe 95/98 and Pebble icons. An icon is a pixel map: equal-length strings, one character per
  pixel, each character a colour of PALETTE ("." is transparent). Builders draw a map on a PixelGrid with the shapes
  period icon artists used (bevelled boxes, lines, discs, polygons) and stamp hand-drawn text sprites on top; the map is
  rendered to a PNG data URL once (icons/index.js memoizes it) and shown with `image-rendering: pixelated`.
*/

/** The period 16-colour set plus a few extra tones of the 256-colour era (ice blues, paper, browns, platinum). */
export const PALETTE = {
  k: "#000000", d: "#404040", g: "#808080", s: "#c0c0c0", l: "#e0e0e0", w: "#ffffff",
  r: "#800000", R: "#ff0000", o: "#ff8000", y: "#808000", Y: "#ffff00", h: "#ffffc0",
  n: "#008000", N: "#00ff00", t: "#008080", T: "#00ffff", b: "#000080", B: "#0000ff",
  p: "#800080", P: "#ff00ff", c: "#a6caf0", e: "#dcf0ff", i: "#4080c0",
  u: "#804000", U: "#c08040", v: "#ccccff", V: "#9999ff", q: "#666699", m: "#dddddd", a: "#ffe0b0",
  j: "#f8e070", z: "#c8a000", x: "#ff8080",
};

const BAYER_4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];  // ordered-dither thresholds /16
const LIGHT = normalize([-0.55, -0.65, 0.55]);  // the period light: from the top left, a little in front

/** Pure function. A vector scaled to length 1. Example: normalize([3, 0, 4]) // [0.6, 0, 0.8] */
function normalize(v) {
  const length = Math.hypot(...v);
  return v.map(x => x / length);
}

/**
 * Pure function. Parses a text sprite: trims the indentation and blank edge lines of a template literal and checks that
 * every row has the same length (a typo in hand-drawn art must fail loudly, not shift a row).
 *
 * Examples:
 *   sprite(`
 *     .k.
 *     kwk
 *   `) // [".k.", "kwk"]
 */
export function sprite(text) {
  const rows = text.split("\n").map(row => row.trim()).filter(Boolean);
  const width = rows[0].length;
  const bad = rows.findIndex(row => row.length !== width);
  if (bad >= 0) throw new Error(`Sprite row ${bad} is ${rows[bad].length} wide, expected ${width}: "${rows[bad]}"`);
  for (const row of rows) for (const ch of row) if (ch !== "." && !PALETTE[ch]) throw new Error(`Sprite colour "${ch}" is not in PALETTE`);
  return rows;
}

/**
 * A pixel map being drawn. Every drawing method clips at the edges (like a canvas) and returns the grid, so calls chain.
 * `toRows()` gives the finished map.
 */
export class PixelGrid {
  constructor(width, height = width) {
    this.width = width; this.height = height;
    this.cells = Array.from({length: height}, () => Array(width).fill("."));
  }

  /** Pure function. Colour at (x, y), "." outside. Example: new PixelGrid(2).get(5, 5) // "." */
  get(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height ? this.cells[y][x] : ".";
  }

  /** Command. Sets one pixel (ignored outside the grid). */
  px(x, y, c) {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height) this.cells[y][x] = c;
    return this;
  }

  /** Command. Sets a list of [x, y] pixels to one colour. */
  pixels(c, points) {
    for (const [x, y] of points) this.px(x, y, c);
    return this;
  }

  /** Command. Fills a w x h rectangle at (x, y). */
  rect(x, y, w, h, c) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.px(i, j, c);
    return this;
  }

  /** Command. Horizontal line from x0 to x1 inclusive. */
  hline(x0, x1, y, c) { return this.rect(Math.min(x0, x1), y, Math.abs(x1 - x0) + 1, 1, c); }

  /** Command. Vertical line from y0 to y1 inclusive. */
  vline(x, y0, y1, c) { return this.rect(x, Math.min(y0, y1), 1, Math.abs(y1 - y0) + 1, c); }

  /** Command. A 1px rectangle outline. */
  frame(x, y, w, h, c) {
    return this.hline(x, x + w - 1, y, c).hline(x, x + w - 1, y + h - 1, c).vline(x, y, y + h - 1, c).vline(x + w - 1, y, y + h - 1, c);
  }

  /** Command. A 1px bevel: top and left edges `light`, bottom and right edges `shade`. */
  bevel(x, y, w, h, light, shade) {
    return this.hline(x, x + w - 1, y, light).vline(x, y, y + h - 1, light)
      .hline(x, x + w - 1, y + h - 1, shade).vline(x + w - 1, y, y + h - 1, shade);
  }

  /** Command. A raised panel: black outline, a light top-left and a shaded bottom-right edge, filled. */
  box(x, y, w, h, fill, {light = "w", shade = "g", line = "k"} = {}) {
    this.rect(x, y, w, h, fill).bevel(x + 1, y + 1, w - 2, h - 2, light, shade);
    return line ? this.frame(x, y, w, h, line) : this;
  }

  /** Command. A line between two pixels (Bresenham). */
  line(x0, y0, x1, y1, c) {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.px(x0, y0, c);
      if (x0 === x1 && y0 === y1) return this;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** Command. Fills a polygon of [x, y] corners (pixel centres inside it, even-odd rule; coordinates are pixel edges). */
  poly(points, c) {
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
      if (insidePolygon(points, x + 0.5, y + 0.5)) this.px(x, y, c);
    }
    return this;
  }

  /** Command. Fills an ellipse centred at (cx, cy) (pixel-edge coordinates: 16, 16 is the middle of a 32 grid). */
  ellipse(cx, cy, rx, ry, c) {
    return this.shape((x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1, c);
  }

  /** Command. Fills a disc. */
  disc(cx, cy, r, c) { return this.ellipse(cx, cy, r, r, c); }

  /** Command. A ring one pixel thick: the edge of a disc of radius r. */
  ring(cx, cy, r, c) {
    const inside = (x, y, radius) => (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= radius ** 2;
    return this.shape((x, y) => inside(x, y, r) && !(inside(x - 1, y, r) && inside(x + 1, y, r) && inside(x, y - 1, r) && inside(x, y + 1, r)), c);
  }

  /** Command. Sets every pixel where test(x, y) is true. */
  shape(test, c) {
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) if (test(x, y)) this.px(x, y, c);
    return this;
  }

  /**
   * Command. A shaded sphere: each pixel takes a tone of `ramp` (dark to light) by how much it faces the top-left light,
   * ordered-dithered between tones as 16- and 256-colour art was. `ry` makes it an ellipsoid.
   */
  ball(cx, cy, r, ramp, {dither = true, ry = r} = {}) {
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
      const nx = (x + 0.5 - cx) / r, ny = (y + 0.5 - cy) / ry, d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      const lit = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + Math.sqrt(1 - d2) * LIGHT[2]);
      const level = lit * (ramp.length - 1), base = Math.floor(level);
      const up = dither && level - base > (BAYER_4[y % 4][x % 4] + 0.5) / 16;
      this.px(x, y, ramp[Math.min(ramp.length - 1, base + (up ? 1 : 0))]);
    }
    return this;
  }

  /** Command. Copies a text sprite (see sprite()) with its top-left at (x, y); "." pixels leave the grid as it was. */
  stamp(rows, x, y) {
    rows.forEach((row, j) => { [...row].forEach((ch, i) => { if (ch !== ".") this.px(x + i, y + j, ch); }); });
    return this;
  }

  /** Command. Replaces one colour with another inside a rectangle (the whole grid by default). */
  recolor(from, to, x = 0, y = 0, w = this.width, h = this.height) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (this.get(i, j) === from) this.px(i, j, to);
    return this;
  }

  /** Command. Draws a `c` outline around everything drawn so far: every empty pixel touching a drawn one (4-neighbours). */
  outline(c = "k") {
    const edge = [];
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
      if (this.get(x, y) !== ".") continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.get(x + dx, y + dy) !== ".")) edge.push([x, y]);
    }
    return this.pixels(c, edge);
  }

  /** Pure function. The finished pixel map. Example: new PixelGrid(2).px(0, 0, "k").toRows() // ["k.", ".."] */
  toRows() {
    return this.cells.map(row => row.join(""));
  }
}

/**
 * Pure function. True if the point is inside the polygon (even-odd rule).
 *
 * Examples:
 *   insidePolygon([[0, 0], [4, 0], [4, 4], [0, 4]], 2, 2) // true
 *   insidePolygon([[0, 0], [4, 0], [0, 4]], 3.5, 3.5)     // false
 */
export function insidePolygon(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i], [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Pure function. Draws an icon: runs a builder on a fresh size x size grid and returns the pixel map.
 *
 * Examples:
 *   drawMap(g => g.rect(0, 0, 1, 1, "k"), 2) // ["k.", ".."]
 */
export function drawMap(builder, size) {
  const grid = new PixelGrid(size);
  builder(grid);
  return grid.toRows();
}

/**
 * Near-pure function (creates a canvas element). Renders a pixel map to a PNG data URL on a box x box canvas, centred
 * (a 32 map on a 48 box keeps its pixels whole instead of being scaled 1.5x).
 *
 * Examples:
 *   // mapToPng(["k."], 2) // "data:image/png;base64,..." (needs a DOM)
 */
export function mapToPng(rows, box = rows.length) {
  return mapToCanvas(rows, box).toDataURL("image/png");
}

/**
 * Near-pure function (creates a canvas element). A pixel map drawn on a new canvas of boxW x boxH (centred), each map
 * pixel `scale` canvas pixels.
 *
 * Examples:
 *   // mapToCanvas(["k."], 4, 4, 2).width // 4 (needs a DOM)
 */
export function mapToCanvas(rows, boxW = rows[0].length, boxH = boxW === rows[0].length ? rows.length : boxW, scale = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = boxW; canvas.height = boxH;
  const ctx = canvas.getContext("2d"), w = rows[0].length * scale, h = rows.length * scale;
  const image = ctx.createImageData(w, h);
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === ".") return;
    const hex = PALETTE[ch], rgba = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 255];
    for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) image.data.set(rgba, ((y * scale + j) * w + x * scale + i) * 4);
  }));
  ctx.putImageData(image, Math.floor((boxW - w) / 2), Math.floor((boxH - h) / 2));
  return canvas;
}
