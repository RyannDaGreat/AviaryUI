// FLOE-8 graphics: a 160x120 framebuffer of colour indices and the drawing primitives the Lua API calls. No DOM.
import {SCREEN_W, SCREEN_H, COLOURS, PALETTE, SHEET_W, SHEET_H, TILE, SHEET_TILES_X, MAP_W, MAP_H} from "./spec.js";
import {drawText, textWidth} from "./font.js";

const DITHER_BITS = 16;  // a dither pattern is 4 x 4 bits
const DITHER_SIDE = 4;

export class Gfx {
  /**
   * Command. A framebuffer bound to a cart's live sprite sheet, map and flags (spr, map, sset and mset read and write them).
   *
   * @param {{gfx: Uint8Array, map: Uint8Array, flags: Uint8Array}} memory
   */
  constructor(memory) {
    this.memory = memory;
    this.screen = new Uint8Array(SCREEN_W * SCREEN_H);
    this.reset();
  }

  /** Command. Resets the draw state: camera, clip, palettes, transparency, dither. */
  reset() {
    this.camX = 0; this.camY = 0;
    this.clipX0 = 0; this.clipY0 = 0; this.clipX1 = SCREEN_W; this.clipY1 = SCREEN_H;
    this.drawPal = Uint8Array.from({length: COLOURS}, (_, i) => i);
    this.screenPal = Uint8Array.from({length: COLOURS}, (_, i) => i);
    this.transparent = new Uint8Array(COLOURS); this.transparent[0] = 1;
    this.pattern = 0; this.patternAlt = -1;
  }

  /** Command. Plots one pixel in camera space, through clip, draw palette and dither. */
  pix(x, y, c) {
    x = Math.floor(x) - this.camX; y = Math.floor(y) - this.camY;
    if (x < this.clipX0 || y < this.clipY0 || x >= this.clipX1 || y >= this.clipY1) return;
    if (this.pattern && (this.pattern >> ((y % DITHER_SIDE) * DITHER_SIDE + (x % DITHER_SIDE))) & 1) {
      if (this.patternAlt < 0) return;
      c = this.patternAlt;
    }
    this.screen[y * SCREEN_W + x] = this.drawPal[c & 15];
  }

  /** Query. Colour index at a screen pixel (camera space), 0 outside the screen. */
  pget(x, y) {
    x = Math.floor(x) - this.camX; y = Math.floor(y) - this.camY;
    if (x < 0 || y < 0 || x >= SCREEN_W || y >= SCREEN_H) return 0;
    return this.screen[y * SCREEN_W + x];
  }

  /** Command. Fills the whole screen (ignores camera and clip). */
  cls(c = 0) { this.screen.fill(c & 15); }

  /** Command. Horizontal span from x0 to x1 inclusive (camera space). */
  hspan(x0, x1, y, c) {
    if (x1 < x0) [x0, x1] = [x1, x0];
    for (let x = Math.ceil(x0); x <= x1; x++) this.pix(x, y, c);
  }

  /** Command. Line by Bresenham. */
  line(x0, y0, x1, y1, c) {
    x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.floor(x1); y1 = Math.floor(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.pix(x0, y0, c);
      if (x0 === x1 && y0 === y1) return;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** Command. Rectangle outline of w x h pixels at (x, y). */
  rect(x, y, w, h, c) {
    if (w <= 0 || h <= 0) return;
    x = Math.floor(x); y = Math.floor(y); w = Math.floor(w); h = Math.floor(h);
    this.hspan(x, x + w - 1, y, c); if (h > 1) this.hspan(x, x + w - 1, y + h - 1, c);
    for (let j = y + 1; j < y + h - 1; j++) { this.pix(x, j, c); if (w > 1) this.pix(x + w - 1, j, c); }
  }

  /** Command. Filled rectangle of w x h pixels at (x, y). */
  rectf(x, y, w, h, c) {
    x = Math.floor(x); y = Math.floor(y); w = Math.floor(w); h = Math.floor(h);
    for (let j = y; j < y + h; j++) this.hspan(x, x + w - 1, j, c);
  }

  /** Command. Ellipse with radii rx, ry centred on (cx, cy), outline or filled (midpoint algorithm). */
  oval(cx, cy, rx, ry, c, filled = false) {
    cx = Math.floor(cx); cy = Math.floor(cy); rx = Math.max(0, Math.floor(rx)); ry = Math.max(0, Math.floor(ry));
    // Half-width of each row; the 0.5 widens the radius to pixel edges so small circles look round.
    const half = y => (ry === 0 ? rx : Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.5) * (ry + 0.5))))));
    for (let y = -ry; y <= ry; y++) {
      const width = half(y);
      if (filled) { this.hspan(cx - width, cx + width, cy + y, c); continue; }
      // An outline row runs from just past the next row outwards (so the edge has no gaps) to its own half-width.
      const inner = Math.abs(y) === ry ? 0 : Math.min(width, half(Math.abs(y) + 1) + 1);
      for (let x = inner; x <= width; x++) { this.pix(cx - x, cy + y, c); if (x) this.pix(cx + x, cy + y, c); }
    }
  }

  /** Command. Circle of radius r. */
  circ(x, y, r, c) { this.oval(x, y, r, r, c, false); }
  /** Command. Filled circle of radius r. */
  circf(x, y, r, c) { this.oval(x, y, r, r, c, true); }

  /** Command. Triangle outline. */
  tri(x0, y0, x1, y1, x2, y2, c) { this.line(x0, y0, x1, y1, c); this.line(x1, y1, x2, y2, c); this.line(x2, y2, x0, y0, c); }

  /** Command. Filled triangle by scanlines (pixel centres inside the edges). */
  trif(x0, y0, x1, y1, x2, y2, c) {
    const points = [[x0, y0], [x1, y1], [x2, y2]].sort((a, b) => a[1] - b[1]);
    const [[ax, ay], [bx, by], [cx, cy]] = points;
    const at = (px, py, qx, qy, y) => (qy === py ? px : px + ((qx - px) * (y - py)) / (qy - py));
    for (let y = Math.ceil(ay - 0.5); y <= Math.floor(cy - 0.5); y++) {
      const sy = y + 0.5;
      const xa = at(ax, ay, cx, cy, sy);
      const xb = sy < by ? at(ax, ay, bx, by, sy) : at(bx, by, cx, cy, sy);
      this.hspan(Math.ceil(Math.min(xa, xb) - 0.5), Math.ceil(Math.max(xa, xb) - 0.5) - 1, y, c);
    }
  }

  /** Command. Draws text in the built-in font; returns its width in pixels. */
  text(str, x, y, c = 7, scale = 1) {
    scale = Math.max(1, Math.floor(scale));
    const plot = scale === 1 ? (px, py, colour) => this.pix(px, py, colour)
      : (px, py, colour) => this.rectf(x + (px - x) * scale, y + (py - y) * scale, scale, scale, colour);
    return drawText(plot, String(str), Math.floor(x), Math.floor(y), c) * scale;
  }

  /** Pure function (reads the font only). Width of text in pixels at a scale. */
  textWidth(str, scale = 1) { return textWidth(String(str)) * Math.max(1, Math.floor(scale)); }

  /** Command. Copies a sheet region to the screen, scaled, with flips; transparent colours are skipped. */
  sspr(sx, sy, sw, sh, dx, dy, dw = sw, dh = sh, flipX = false, flipY = false) {
    sx = Math.floor(sx); sy = Math.floor(sy); dx = Math.floor(dx); dy = Math.floor(dy); dw = Math.floor(dw); dh = Math.floor(dh);
    if (dw <= 0 || dh <= 0) return;
    const sheet = this.memory.gfx;
    for (let j = 0; j < dh; j++) {
      const v = Math.floor(((flipY ? dh - 1 - j : j) * sh) / dh) + sy;
      if (v < 0 || v >= SHEET_H) continue;
      for (let i = 0; i < dw; i++) {
        const u = Math.floor(((flipX ? dw - 1 - i : i) * sw) / dw) + sx;
        if (u < 0 || u >= SHEET_W) continue;
        const colour = sheet[v * SHEET_W + u];
        if (!this.transparent[colour]) this.pixSolid(dx + i, dy + j, colour);
      }
    }
  }

  /** Command. Plots like pix but without dither (sprites and map tiles are never dithered). */
  pixSolid(x, y, c) {
    x -= this.camX; y -= this.camY;
    if (x < this.clipX0 || y < this.clipY0 || x >= this.clipX1 || y >= this.clipY1) return;
    this.screen[y * SCREEN_W + x] = this.drawPal[c];
  }

  /** Command. Draws tile n (and w x h tiles from it) at (x, y), with flips and an optional scale. */
  spr(n, x, y, w = 1, h = 1, flipX = false, flipY = false, scale = 1) {
    n = Math.floor(n);
    const sx = (n % SHEET_TILES_X) * TILE, sy = Math.floor(n / SHEET_TILES_X) * TILE;
    this.sspr(sx, sy, w * TILE, h * TILE, x, y, w * TILE * scale, h * TILE * scale, flipX, flipY);
  }

  /**
   * Command. Draws map cells [cx, cx+cw) x [cy, cy+ch) with the top-left cell at screen (sx, sy). Tile 0 is empty.
   * With layer > 0, only tiles whose flags share a bit with layer are drawn.
   */
  map(cx = 0, cy = 0, sx = 0, sy = 0, cw = MAP_W, ch = MAP_H, layer = 0) {
    cx = Math.floor(cx); cy = Math.floor(cy); sx = Math.floor(sx); sy = Math.floor(sy);
    // Only the cells that can reach the clip rectangle: a full 128x64 map call stays cheap.
    const first = Math.max(0, Math.floor((this.clipX0 + this.camX - sx) / TILE)), last = Math.min(cw, Math.ceil((this.clipX1 + this.camX - sx) / TILE));
    const top = Math.max(0, Math.floor((this.clipY0 + this.camY - sy) / TILE)), bottom = Math.min(ch, Math.ceil((this.clipY1 + this.camY - sy) / TILE));
    for (let j = top; j < bottom; j++) {
      const my = cy + j;
      if (my < 0 || my >= MAP_H) continue;
      for (let i = first; i < last; i++) {
        const mx = cx + i;
        if (mx < 0 || mx >= MAP_W) continue;
        const tile = this.memory.map[my * MAP_W + mx];
        if (!tile || (layer && !(this.memory.flags[tile] & layer))) continue;
        this.spr(tile, sx + i * TILE, sy + j * TILE);
      }
    }
  }

  /** Query. Tile number at a map cell (0 outside the map). */
  mget(x, y) { x = Math.floor(x); y = Math.floor(y); return x < 0 || y < 0 || x >= MAP_W || y >= MAP_H ? 0 : this.memory.map[y * MAP_W + x]; }
  /** Command. Sets a map cell. */
  mset(x, y, tile) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) this.memory.map[y * MAP_W + x] = tile & 255; }
  /** Query. Sprite sheet pixel. */
  sget(x, y) { x = Math.floor(x); y = Math.floor(y); return x < 0 || y < 0 || x >= SHEET_W || y >= SHEET_H ? 0 : this.memory.gfx[y * SHEET_W + x]; }
  /** Command. Sets a sprite sheet pixel. */
  sset(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < SHEET_W && y < SHEET_H) this.memory.gfx[y * SHEET_W + x] = c & 15; }
  /** Query. Tile flags, or one flag bit (0-7) as a boolean. */
  fget(n, bit) { const flags = this.memory.flags[n & 255]; return bit === undefined ? flags : Boolean((flags >> bit) & 1); }
  /** Command. Sets all flags of a tile, or one bit. */
  fset(n, bitOrValue, value) {
    n &= 255;
    if (value === undefined) this.memory.flags[n] = bitOrValue & 255;
    else this.memory.flags[n] = value ? this.memory.flags[n] | (1 << bitOrValue) : this.memory.flags[n] & ~(1 << bitOrValue);
  }

  /** Command. Sets the camera offset subtracted from every draw position. */
  camera(x = 0, y = 0) { this.camX = Math.floor(x); this.camY = Math.floor(y); }

  /** Command. Restricts drawing to a screen rectangle; no arguments resets it. */
  clip(x, y, w, h) {
    if (x === undefined) { this.clipX0 = 0; this.clipY0 = 0; this.clipX1 = SCREEN_W; this.clipY1 = SCREEN_H; return; }
    this.clipX0 = Math.max(0, Math.floor(x)); this.clipY0 = Math.max(0, Math.floor(y));
    this.clipX1 = Math.min(SCREEN_W, Math.floor(x + w)); this.clipY1 = Math.min(SCREEN_H, Math.floor(y + h));
  }

  /** Command. Draw palette: colour a draws as b. No arguments resets both palettes and transparency. */
  pal(a, b) {
    if (a === undefined) { this.drawPal.forEach((_, i) => { this.drawPal[i] = i; this.screenPal[i] = i; }); this.transparent.fill(0); this.transparent[0] = 1; return; }
    this.drawPal[a & 15] = b & 15;
  }

  /** Command. Screen palette: colour a shows as b on the display (applies to the whole frame, for fades and flashes). */
  swap(a, b) {
    if (a === undefined) { this.screenPal.forEach((_, i) => { this.screenPal[i] = i; }); return; }
    this.screenPal[a & 15] = b & 15;
  }

  /** Command. Marks a colour transparent (or not) for spr, sspr and map. */
  palt(c, transparent = true) {
    if (c === undefined) { this.transparent.fill(0); this.transparent[0] = 1; return; }
    this.transparent[c & 15] = transparent ? 1 : 0;
  }

  /** Command. Dither pattern for shapes: 16 bits for a 4x4 cell (bit 0 = top-left); set bits draw alt, or nothing when alt < 0. */
  dither(pattern = 0, alt = -1) { this.pattern = pattern & ((1 << DITHER_BITS) - 1); this.patternAlt = alt; }

  /**
   * Command. Writes the frame as RGBA bytes through the screen palette.
   *
   * @param {Uint8ClampedArray|Uint8Array} out - SCREEN_W * SCREEN_H * 4 bytes
   */
  toRGBA(out) {
    for (let i = 0; i < this.screen.length; i++) {
      const [r, g, b] = PALETTE[this.screenPal[this.screen[i]]].rgb;
      out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = 255;
    }
  }
}
