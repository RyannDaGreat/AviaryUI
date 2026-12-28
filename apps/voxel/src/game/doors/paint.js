/**
 * Painters of the door tiles. A door is drawn once as a tall picture (16 pixels wide, 16 per cell high) and cut into one tile per cell, so
 * boards, braces, bands and handles run through the cells like one object. The handle is on the right of the picture ("a"); the picture
 * turned over left to right gives the tile for the other hinge side ("b"). A painter is `(sheet, ctx) => void` with
 * ctx = {sh (five tones of the base colour, dark to light), rng, h (height in pixels), rows, color}.
 *
 * The same rules as the rest of the texture set apply (textures/families.js): calm fills, light from the top left, no painted shadows,
 * cutouts use alpha 0 or 255 only, blended panes may use any alpha.
 */
import {N, OPAQUE, Pixmap, TILE_BYTES, clamp, makeRng, hashString, shade, tones} from "../textures/core.js";

/** Tone offsets of the five shades every design uses (dark to light), like textures/built.js. */
const FIVE = [-0.65, -0.3, 0, 0.3, 0.55];
/** Iron, brass and steel ramps (dark to light). */
const IRON = tones([124, 123, 130], [-0.6, -0.25, 0, 0.3, 0.6]);
const BRASS = tones([218, 174, 80], [-0.5, 0, 0.5, 0.8]);
const STEEL = tones([150, 156, 166], [-0.6, -0.25, 0, 0.3, 0.55]);
/** Alpha of a glass pane and of a paper pane. */
const GLASS_ALPHA = 70, GLINT_ALPHA = 150, PAPER_ALPHA = 225;
/** Width of one board in pixels (the last pixel column of a board is its seam). */
const BOARD = 4;
/** Brace thickness (rows). */
const BRACE = 2;

/** A tall picture of rows * 16 pixels. Coordinates are from the top left; drawing outside is ignored. */
export class Sheet {
  /** @param {number} rows - height in cells */
  constructor(rows) {
    this.rows = rows; this.h = rows * N;
    /** @type {Pixmap[]} one clipped pixmap per cell, index 0 the bottom cell */
    this.maps = Array.from({length: rows}, () => new Pixmap(new Uint8ClampedArray(TILE_BYTES), false));
  }

  /** Command. One pixel. */
  set(x, y, c, a = OPAQUE) {
    if (x < 0 || x >= N || y < 0 || y >= this.h) return;
    this.maps[this.rows - 1 - (y >> 4)].set(x, y & 15, c, a);
  }

  /** Query. [r, g, b, a] of a pixel (transparent black outside). */
  get(x, y) {
    if (x < 0 || x >= N || y < 0 || y >= this.h) return [0, 0, 0, 0];
    return this.maps[this.rows - 1 - (y >> 4)].get(x, y & 15);
  }

  /** Command. Filled rectangle from (x, y) of w by h pixels. */
  rect(x, y, w, h, c, a = OPAQUE) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, a); }

  /** Command. One pixel line, ends included. */
  line(x0, y0, x1, y1, c, a = OPAQUE) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let k = 0; k <= steps; k++) this.set(Math.round(x0 + (x1 - x0) * k / (steps || 1)), Math.round(y0 + (y1 - y0) * k / (steps || 1)), c, a);
  }

  /** Command. Sets every pixel from fn(x, y) -> colour with optional alpha as 4th entry, or null to skip. */
  each(fn) { for (let y = 0; y < this.h; y++) for (let x = 0; x < N; x++) { const c = fn(x, y); if (c) this.set(x, y, c, c[3] ?? OPAQUE); } }

  /** Query. A copy turned over left to right. */
  mirrored() {
    const out = new Sheet(this.rows);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < N; x++) { const p = this.get(N - 1 - x, y); out.set(x, y, p, p[3]); }
    return out;
  }
}

/** Command. Wood boards running up, with a dark seam at the right of each board. */
function boards(s, {sh, rng}) {
  const tone = [0, -1, 1, 0];
  s.each((x, y) => {
    const board = x >> 2, col = x % BOARD;
    if (col === BOARD - 1) return sh[0];
    return sh[clamp(2 + tone[board] + (rng() > 0.82 ? 1 : 0) + (col === 0 ? 1 : 0), 1, 4)];
  });
}

/** Command. A horizontal brace across the whole width: light top row, dark bottom row. */
function brace(s, y, top, bottom) { s.rect(0, y, N, 1, top); s.rect(0, y + 1, N, BRACE - 1, bottom); }

/** Command. A round handle (brass knob on a plate) with its centre at (x, y). */
function knob(s, x, y, plate) {
  s.rect(x - 1, y - 2, 3, 5, plate);
  s.rect(x, y - 1, 2, 2, BRASS[2]); s.set(x, y - 1, BRASS[3]); s.set(x + 1, y, BRASS[0]);
}

/* ------------------------------------------------------------------------------------------------ wood doors */

/** Command. Plank door: vertical boards, two braces with a diagonal between them, iron hinges and a brass knob. */
function plankDoor(s, ctx) {
  const {sh, h} = ctx, upper = 4, lower = h - 6;
  boards(s, ctx);
  brace(s, upper, sh[3], sh[1]); brace(s, lower, sh[3], sh[1]);
  s.line(2, lower, N - 3, upper + 2, sh[1]); s.line(2, lower - 1, N - 3, upper + 1, sh[3]);
  for (const y of [upper - 1, lower - 1]) s.rect(0, y, 4, 3, IRON[1]), s.set(0, y, IRON[3]);
  for (const x of [2, N - 3]) { s.set(x, upper, sh[0]); s.set(x, lower, sh[0]); }
  knob(s, N - 5, h - 15, sh[0]);
}

/** Command. Framed door: stiles and rails round two recessed panels, a knob on the middle rail. */
function panelDoor(s, ctx) {
  const {sh, rng, h} = ctx, edge = 3, mid = h / 2;
  s.each((x, y) => sh[clamp(2 + (x === 0 ? 1 : x === N - 1 ? -1 : 0) + (rng() > 0.86 ? 1 : 0) - (x % 5 === 4 ? 1 : 0), 1, 4)]);
  const panels = [[edge, edge, N - 2 * edge, mid - edge - 3], [edge, mid + 3, N - 2 * edge, mid - edge - 3]];
  for (const [x, y, w, ph] of panels) {
    s.rect(x, y, w, ph, sh[2]);
    s.rect(x, y, w, 1, sh[1]); s.rect(x, y, 1, ph, sh[1]);
    s.rect(x, y + ph - 1, w, 1, sh[3]); s.rect(x + w - 1, y, 1, ph, sh[3]);
    s.rect(x + 2, y + 2, w - 4, ph - 4, sh[3]); s.rect(x + 2, y + 2, w - 4, 1, sh[2]); s.rect(x + 2, y + 2, 1, ph - 4, sh[2]);
  }
  knob(s, N - 4, mid + 1, sh[0]);
}

/** Command. Castle door: dark boards, three iron bands with studs ending in strap hinges, an iron ring. */
function castleDoor(s, ctx) {
  const {sh, h} = ctx, bands = [5, Math.floor(h / 2) - 2, h - 9];
  boards(s, ctx);
  for (const y of bands) {
    s.rect(0, y, N, 1, IRON[3]); s.rect(0, y + 1, N, 1, IRON[2]); s.rect(0, y + 2, N, 1, IRON[0]);
    for (let x = 1; x < N; x += 4) s.set(x, y + 1, IRON[4]);
    s.rect(0, y - 1, 3, 1, IRON[2]); s.rect(0, y + 3, 3, 1, IRON[1]);
  }
  const ringY = Math.floor(h / 2) + 3;
  s.rect(N - 6, ringY - 3, 4, 6, sh[0]);
  for (const [dx, dy] of [[1, 0], [2, 0], [0, 1], [3, 1], [0, 2], [3, 2], [1, 3], [2, 3]]) s.set(N - 6 + dx, ringY - 2 + dy, IRON[3]);
}

/** Command. Barn door: red boards, white rails and a white diagonal. */
function barnDoor(s, ctx) {
  const {h} = ctx, white = [232, 226, 210], shadow = [186, 180, 166];
  boards(s, ctx);
  for (const y of [1, h - 4]) { s.rect(0, y, N, 2, white); s.rect(0, y + 2, N, 1, shadow); }
  s.rect(0, Math.floor(h / 2) - 1, N, 2, white); s.rect(0, Math.floor(h / 2) + 1, N, 1, shadow);
  for (let k = 0; k < 2; k++) s.line(1, h - 3, N - 2, Math.floor(h / 2) + 1 + k, white);
  s.rect(N - 5, Math.floor(h / 2) + 2, 3, 2, IRON[1]); s.set(N - 5, Math.floor(h / 2) + 2, IRON[3]);
}

/* ------------------------------------------------------------------------------------------------ metal doors */

/** Command. Brushed steel with fine vertical grain. */
function steelFill(s, {rng}) { s.each((x, y) => STEEL[clamp(2 + (rng() > 0.8 ? 1 : 0) - (rng() > 0.85 ? 1 : 0) + (x === 0 ? 1 : 0) - (x === N - 1 ? 1 : 0) + (y === 0 ? 1 : 0), 1, 4)]); }

/** Command. Iron door: two riveted plates, a seam between, a lever handle. */
function ironDoor(s, ctx) {
  const {h} = ctx, mid = h / 2;
  steelFill(s, ctx);
  for (const [y0, y1] of [[0, mid - 1], [mid, h - 1]]) {
    s.rect(0, y0, N, 1, STEEL[3]); s.rect(0, y1, N, 1, STEEL[0]);
    for (const x of [2, N - 3]) for (const y of [y0 + 3, y1 - 3]) { s.set(x, y, STEEL[4]); s.set(x + 1, y + 1, STEEL[0]); }
  }
  s.rect(N - 7, mid - 2, 5, 2, IRON[0]); s.rect(N - 7, mid - 2, 5, 1, IRON[3]);
  s.rect(N - 4, mid - 1, 2, 3, IRON[1]);
}

/** Command. Vault door: thick plate, rivets all round and a spoked wheel across the cell border. */
function vaultDoor(s, ctx) {
  const {h} = ctx, cx = 8, cy = Math.floor(h / 2) + 1, radius = 6;
  steelFill(s, ctx);
  s.rect(0, 0, N, 2, STEEL[3]); s.rect(0, h - 2, N, 2, STEEL[0]); s.rect(0, 0, 2, h, STEEL[3]); s.rect(N - 2, 0, 2, h, STEEL[0]);
  for (let k = 3; k < N - 2; k += 4) for (const y of [3, h - 4]) s.set(k, y, STEEL[4]);
  for (let y = 3; y < h - 2; y += 4) for (const x of [3, N - 4]) s.set(x, y, STEEL[4]);
  for (let a = 0; a < 360; a += 12) {
    const x = Math.round(cx + Math.cos(a * Math.PI / 180) * radius), y = Math.round(cy + Math.sin(a * Math.PI / 180) * radius);
    s.set(x, y, a < 180 ? IRON[0] : IRON[3]);
  }
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (let k = 1; k < radius - 1; k++) s.set(cx + dx * k, cy + dy * k, IRON[1]);
  s.rect(cx - 1, cy - 1, 2, 2, BRASS[2]); s.set(cx - 1, cy - 1, BRASS[3]);
}

/** Command. Ornate brass door: a beaded border, two panels with a diamond in each, a lever handle. */
function brassDoor(s, ctx) {
  const {h} = ctx, mid = h / 2;
  s.each((x, y) => BRASS[1 + ((x + y) % 7 === 0 ? 1 : 0)]);
  s.rect(0, 0, N, 1, BRASS[3]); s.rect(0, h - 1, N, 1, BRASS[0]); s.rect(0, 0, 1, h, BRASS[3]); s.rect(N - 1, 0, 1, h, BRASS[0]);
  for (const [y0, y1] of [[2, mid - 3], [mid + 2, h - 3]]) {
    s.rect(2, y0, N - 4, y1 - y0 + 1, BRASS[0]);
    s.rect(3, y0 + 1, N - 6, y1 - y0 - 1, BRASS[1]);
    const cy = Math.floor((y0 + y1) / 2), reach = Math.floor((y1 - y0) / 2) - 1;
    s.line(8, cy - reach, 8 + reach, cy, BRASS[3]); s.line(8 + reach, cy, 8, cy + reach, BRASS[0]);
    s.line(8, cy + reach, 8 - reach, cy, BRASS[0]); s.line(8 - reach, cy, 8, cy - reach, BRASS[3]);
    s.set(8, cy, BRASS[3]);
  }
  s.rect(N - 5, mid - 1, 3, 2, IRON[0]); s.set(N - 5, mid - 1, IRON[3]);
}

/* ------------------------------------------------------------------------------------------------ glass and paper */

/** Command. Glass door: a frame round one pane with a middle rail, a vertical pull bar. `ctx.color` is the frame. */
function glassDoor(s, ctx) {
  const {sh, h} = ctx, mid = Math.floor(h / 2), frame = ctx.color, pane = [200, 224, 234];
  s.each((x, y) => [...pane, GLASS_ALPHA]);
  for (let k = 0; k < 5; k++) s.set(3 + k * 2, 3 + k * 3, [...shade(pane, 0.5), GLINT_ALPHA]);
  s.rect(0, 0, N, 2, shade(frame, 0.2)); s.rect(0, h - 2, N, 2, shade(frame, -0.2));
  s.rect(0, 0, 2, h, sh[3]); s.rect(N - 2, 0, 2, h, sh[1]);
  s.rect(0, mid - 1, N, 2, sh[2]);
  s.rect(N - 5, mid - 5, 2, 10, STEEL[3]); s.rect(N - 4, mid - 5, 1, 10, STEEL[1]);
}

/** Command. Shoji door: paper in a grid of thin dark bars, a solid kick board at the foot, a finger recess. */
function shojiDoor(s, ctx) {
  const {sh, rng, h} = ctx, paper = [238, 230, 208], bar = shade(sh[1], -0.2), kick = 6;
  s.each(() => { const v = rng() > 0.9 ? -8 : 0; return [paper[0] + v, paper[1] + v, paper[2] + v, PAPER_ALPHA]; });
  s.rect(0, 0, N, 1, bar); s.rect(0, 0, 1, h, bar); s.rect(N - 1, 0, 1, h, bar); s.rect(7, 0, 2, h, bar);
  for (let y = 8; y < h - kick; y += 8) s.rect(0, y, N, 1, bar);
  s.rect(0, h - kick - 1, N, 1, bar);
  s.rect(0, h - kick, N, kick, sh[2]); s.rect(0, h - kick, N, 1, sh[3]); s.rect(0, h - 1, N, 1, sh[0]);
  s.rect(N - 4, Math.floor(h / 2) - 1, 2, 3, shade(bar, -0.3));
}

/** Command. Jail door: iron bars and three rails, clear between (cutout), a lock box in the middle. */
function jailDoor(s, ctx) {
  const {h} = ctx, mid = Math.floor(h / 2);
  for (const x of [1, 7, 13]) for (let y = 0; y < h; y++) { s.set(x, y, IRON[3]); s.set(x + 1, y, IRON[1]); }
  for (const y of [3, mid - 1, h - 5]) for (let x = 0; x < N; x++) { s.set(x, y, IRON[3]); s.set(x, y + 1, IRON[1]); }
  s.rect(5, mid - 3, 6, 5, IRON[0]); s.rect(5, mid - 3, 6, 1, IRON[2]); s.set(7, mid - 1, [30, 30, 36]); s.set(8, mid - 1, [30, 30, 36]);
}

/* ------------------------------------------------------------------------------------------------ gates */

/** Command. Wooden gate: two posts, rails every eight pixels, a diagonal brace, an iron latch (cutout). */
function woodGate(s, ctx) {
  const {sh, h} = ctx, post = 3, rails = [];
  for (let y = 2; y < h - 2; y += h > N ? 8 : 5) rails.push(y);
  for (let y = 0; y < h; y++) for (let x = 0; x < post; x++) { const v = x === 0 ? 3 : x === post - 1 ? 1 : 2; s.set(x, y, sh[v]); s.set(N - 1 - x, y, sh[v]); }
  for (const y of rails) { s.rect(post, y, N - 2 * post, 2, sh[2]); s.rect(post, y, N - 2 * post, 1, sh[3]); }
  s.line(post, rails[rails.length - 1], N - post - 1, rails[0] + 1, sh[1]);
  s.rect(N - 5, Math.floor(h / 2), 2, 2, IRON[1]);
}

/** Command. Iron gate: bars topped with spear heads, three rails, round-capped posts (cutout). */
function ironGate(s, ctx) {
  const {h} = ctx, mid = Math.floor(h / 2);
  for (const x of [0, N - 2]) for (let y = 2; y < h; y++) { s.set(x, y, IRON[3]); s.set(x + 1, y, IRON[1]); }
  for (const x of [0, N - 2]) s.rect(x, 0, 2, 2, IRON[2]);
  for (const x of [3, 6, 9, 12]) {
    for (let y = 3; y < h; y++) { s.set(x, y, IRON[3]); s.set(x + 1, y, IRON[1]); }
    s.set(x, 0, IRON[3]); s.set(x + 1, 0, IRON[3]); s.set(x - 1, 2, IRON[2]); s.set(x + 2, 2, IRON[1]); s.set(x, 1, IRON[3]); s.set(x + 1, 1, IRON[1]);
  }
  for (const y of [6, mid, h - 5]) { s.rect(0, y, N, 1, IRON[3]); s.rect(0, y + 1, N, 1, IRON[0]); }
}

/** Command. Portcullis: heavy dark bars on an eight pixel grid (cutout); one tile for every cell, so it can roll up. */
function portcullis(s) {
  const bar = tones([70, 70, 78], [-0.5, -0.2, 0.2, 0.5]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const upright = x % 8 >= 2 && x % 8 <= 4, cross = y % 8 >= 2 && y % 8 <= 4;
    if (upright) s.set(x, y, bar[x % 8 === 2 ? 3 : x % 8 === 3 ? 2 : 0]);
    if (cross) s.set(x, y, bar[y % 8 === 2 ? 3 : y % 8 === 3 ? 2 : 0]);
  }
  for (const x of [3, 11]) for (const y of [3, 11]) s.set(x, y, bar[3]);
}

/* ------------------------------------------------------------------------------------------------ roll up doors and shop glass */

/** Command. Sectional garage panels: four raised sections per cell, a groove between (one tile for every cell). */
function garage(s, {sh}) {
  for (let y = 0; y < N; y++) {
    const row = y % 8;
    for (let x = 0; x < N; x++) s.set(x, y, row === 0 ? sh[3] : row === 7 ? sh[0] : row === 1 ? sh[2] : sh[x === 0 ? 3 : x === N - 1 ? 1 : 2]);
  }
  for (const y of [3, 11]) for (let x = 2; x < N - 2; x++) { s.set(x, y, sh[x % 2 ? 3 : 2]); }
}

/** Command. Rolling shutter: slats four pixels high with a light top row and a dark bottom row (one tile for every cell). */
function shutter(s, {sh}) {
  for (let y = 0; y < N; y++) {
    const row = y % 4;
    for (let x = 0; x < N; x++) s.set(x, y, row === 0 ? sh[3] : row === 3 ? sh[0] : sh[2]);
  }
  for (const y of [1, 5, 9, 13]) for (let x = 0; x < N; x += 4) s.set(x + 1, y + 1, sh[1]);
}

/** Command. Shop glass: a thin metal frame round a big pane, a vertical pull bar on the handle side. `ctx.color` is the frame colour. */
function shopGlass(s, ctx, handle = true) {
  const {h} = ctx, pane = [196, 222, 232], frame = ctx.color;
  s.each(() => [...pane, GLASS_ALPHA]);
  for (let k = 0; k < 6; k++) s.set(2 + k * 2, 2 + k * 4, [...shade(pane, 0.5), GLINT_ALPHA]);
  s.rect(0, 0, N, 1, shade(frame, 0.2)); s.rect(0, 1, N, 1, frame); s.rect(0, h - 2, N, 1, frame); s.rect(0, h - 1, N, 1, shade(frame, -0.3));
  s.rect(0, 0, 1, h, shade(frame, 0.2)); s.rect(N - 1, 0, 1, h, shade(frame, -0.3));
  if (handle) { s.rect(N - 4, Math.floor(h / 2) - 5, 1, 10, STEEL[4]); s.rect(N - 3, Math.floor(h / 2) - 5, 1, 10, STEEL[1]); }
}

/** Command. Fixed shop pane without a handle. */
function shopPane(s, ctx) { shopGlass(s, ctx, false); }

/** Command. Revolving door wing: glass with a bright metal edge on both long sides (symmetric). */
function wing(s, ctx) {
  const {h} = ctx, pane = [196, 222, 232];
  s.each(() => [...pane, GLASS_ALPHA]);
  for (let k = 0; k < 5; k++) s.set(3 + k * 2, 2 + k * 3, [...shade(pane, 0.5), GLINT_ALPHA]);
  s.rect(0, 0, N, 1, BRASS[3]); s.rect(0, h - 1, N, 1, BRASS[0]); s.rect(0, 0, 1, h, BRASS[2]); s.rect(N - 1, 0, 1, h, BRASS[1]);
  s.rect(0, Math.floor(h / 2), N, 1, BRASS[1]);
}

/** Command. Revolving door casing: brushed brass plate. */
function casing(s, ctx) { s.each((x, y) => BRASS[1 + (ctx.rng() > 0.85 ? 1 : 0) - (ctx.rng() > 0.9 ? 1 : 0)]); s.rect(0, 0, N, 1, BRASS[3]); s.rect(0, s.h - 1, N, 1, BRASS[0]); }

/** Command. Trapdoor face: boards running front to back, two cross rails, an iron ring near the front edge. */
function trapdoor(s, ctx) {
  const {sh} = ctx;
  boards(s, ctx);
  for (const y of [2, N - 4]) { s.rect(0, y, N, 1, sh[3]); s.rect(0, y + 1, N, 1, sh[1]); }
  s.rect(6, 4, 4, 1, IRON[3]); s.rect(6, 7, 4, 1, IRON[1]); s.rect(6, 5, 1, 2, IRON[2]); s.rect(9, 5, 1, 2, IRON[2]);
}

/** Command. Iron trapdoor face: a riveted plate with a ring. */
function ironTrapdoor(s, ctx) {
  steelFill(s, ctx);
  for (const [x, y] of [[2, 2], [N - 3, 2], [2, N - 3], [N - 3, N - 3]]) s.set(x, y, STEEL[4]);
  s.rect(0, 0, N, 1, STEEL[3]); s.rect(0, N - 1, N, 1, STEEL[0]);
  s.rect(6, 4, 4, 1, IRON[3]); s.rect(6, 7, 4, 1, IRON[0]); s.rect(6, 5, 1, 2, IRON[1]); s.rect(9, 5, 1, 2, IRON[1]);
}

/** Painters by kind of design. */
export const DRAWERS = {
  plank: plankDoor, panel: panelDoor, castle: castleDoor, barn: barnDoor, iron: ironDoor, vault: vaultDoor, brass: brassDoor, glass: glassDoor,
  shoji: shojiDoor, jail: jailDoor, woodGate, ironGate, portcullis, garage, shutter, shopGlass, shopPane, wing, casing, trapdoor, ironTrapdoor,
};

const sheets = new Map();

/**
 * Query (memoised). The picture of a design for one hinge side. Same design and side give the same picture, so the cells of one door agree.
 *
 * @param {{key: string, rows: number, color: number[], draw: string}} design
 * @param {"a"|"b"} side - "a" handle on the right, "b" handle on the left
 * @returns {Sheet}
 */
export function sheetOf(design, side) {
  const key = `${design.key}:${side}`;
  if (!sheets.has(key)) {
    if (side === "b") sheets.set(key, sheetOf(design, "a").mirrored());
    else {
      const s = new Sheet(design.rows), draw = DRAWERS[design.draw];
      if (!draw) throw new Error(`doors/paint.js: no drawer ${design.draw}`);
      draw(s, {sh: tones(design.color, FIVE), rng: makeRng(hashString(design.key)), h: s.h, rows: design.rows, color: design.color});
      sheets.set(key, s);
    }
  }
  return sheets.get(key);
}

/** Command. Copies one cell of a design into a tile. j = 0 is the bottom cell. */
export function paintCell(t, design, side, j) { t.d.set(sheetOf(design, side).maps[j].d); }
