/**
 * Built blocks: furniture, stations, doors, lamps and fires. They are made of the same woods, bricks and iron as the
 * rest of the world, so each one starts from a family colour and only its details add colour (brass, flame, books).
 */
import {N, Pixmap, ROWS_BRICK, TILE_BYTES, brickWall, clamp, mix, noise, pick, ri, shade, surface, tones, wrap} from "./core.js";
import {hex} from "./color.js";
import {baseColor} from "./palette.js";
import {bark, planks} from "./wood.js";

const FIVE = [-0.65, -0.3, 0, 0.3, 0.55];
const IRON = tones([124, 123, 130], [-0.6, -0.25, 0, 0.3, 0.6]);
/** Warm grey metal for tools set on wood, closer to the plank hue than IRON so it does not read as a stray patch. */
const WARM_IRON = tones([128, 120, 114], [-0.4, -0.15, 0, 0.25, 0.5]);
const BRASS = tones([218, 174, 80], [-0.5, 0, 0.5]);
const BOOKS = ["#a65e50", "#667f9c", "#6e8c68", "#c4a462", "#7a6a8e"].map(hex);
const FLAME = [[170, 74, 36], [226, 118, 44], [246, 176, 70], [252, 220, 130]];

/** Spine colours of a shelf of books: lively but not neon, so a lit room shows rows of different books. */
export const SPINES = ["#b8493c", "#3f6fa8", "#4f9a5e", "#d4a93f", "#8a58a8", "#c9784a", "#2f8f8f", "#d9d0b0", "#6e3b3b", "#35507a"].map(hex);
/** The two special books of a shelf (a linking book on its shelf): cover colours, each banded in gold. */
const LINKING_COVERS = ["#2fb7b0", "#c2323f"].map(hex), GOLD = hex("#f0c850");
const SPINE_WIDTHS = 3, GAP_CHANCE = 0.1, LEAN_CHANCE = 0.5, SHORT_CHANCE = 0.45, BAND_CHANCE = 0.4, LEAN_LENGTH = 4;

/**
 * Command. Paints one board of upright books into rows y0..y1 of a tile: spines 1 to 3 px wide in mixed colours and heights, a few short books,
 * pale label bands, now and then a gap or a leaning book, and (with `linking`) one tall gold-banded linking book. Flat paint only: no part stands out of the tile.
 *
 * @param {Pixmap} t - tile, 16 x 16 RGBA
 * @param {Function} r - seeded rng
 * @param {number} y0 @param {number} y1 - first and last pixel row of the board
 * @param {number[][]} spines - spine colours
 * @param {number[]|null} linking - cover colour of the linking book, or null for none
 */
export function paintBooks(t, r, y0, y1, spines, linking) {
  const linkAt = linking ? ri(r, N - SPINE_WIDTHS) : -1;
  let x = 0;
  while (x < N) {
    if (x === linkAt) {
      for (let dx = 0; dx < SPINE_WIDTHS; dx++) for (let y = y0; y <= y1; y++) t.set(x + dx, y, y === y0 || y === y1 || (y === (y0 + y1 >> 1) && dx === 1) ? GOLD : dx === 0 ? shade(linking, 0.3) : dx === 2 ? shade(linking, -0.35) : linking);
      x += SPINE_WIDTHS; continue;
    }
    if (r() < GAP_CHANCE && (linkAt < x || x + 2 <= linkAt)) { // a gap steps over 2 px, never over the linking book
      const col = pick(r, spines);
      if (r() < LEAN_CHANCE) for (let k = 0; k < LEAN_LENGTH; k++) t.set(Math.min(x + (k >> 1), N - 1), y1 - k, shade(col, k === 0 ? -0.3 : 0));
      x += 2; continue;
    }
    const w = Math.min(1 + ri(r, SPINE_WIDTHS), linkAt > x ? linkAt - x : N - x), col = pick(r, spines), top = y0 + (r() < SHORT_CHANCE ? 1 + ri(r, 2) : 0);
    for (let dx = 0; dx < w; dx++) for (let y = top; y <= y1; y++) t.set(x + dx, y, w === 1 ? col : dx === 0 ? shade(col, 0.3) : dx === w - 1 ? shade(col, -0.35) : col);
    if (w > 1 && r() < BAND_CHANCE) for (let dx = 0; dx < w; dx++) t.set(x + dx, Math.min(y1, top + 1 + ri(r, 2)), shade(col, 0.55));
    x += w;
  }
}

/** Command. Bookshelf side: two boards of upright books between plank boards, each board with a gold-banded linking book among them. */
export function bookshelf(t, c, r) {
  const wood = tones(c, FIVE), back = shade(c, -0.65);
  t.each((x, y) => y < 2 || (y > 6 && y < 9) || y > 13 ? wood[y === 0 || y === 7 ? 3 : y === 8 || y === 15 ? 1 : 2] : back);
  LINKING_COVERS.forEach((cover, i) => paintBooks(t, r, i ? 9 : 2, i ? 13 : 6, SPINES, cover));
}

/** Command. Barrel side: staves and two iron hoops. */
export function barrelSide(t, c, r) {
  const sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => {
    const stave = x & 3, hoop = y === 3 || y === 4 || y === 11 || y === 12;
    if (hoop) return y === 3 || y === 11 ? IRON[3] : IRON[1];
    return stave === 3 ? sh[0] : sh[clamp([3, 2, 2][stave] + (g[y * N + x] > 0.85 ? 1 : 0), 0, 4)];
  });
}

/** Command. Barrel or keg lid: round lid with an iron hoop. */
export function barrelTop(t, c, r, hoop = IRON) {
  const sh = tones(c, FIVE);
  t.each((x, y) => {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d > 8.2) return shade(c, -0.9);
    if (d > 7) return sh[0];
    if (d > 5.6) return d > 6.3 ? hoop[3] : hoop[1];
    return sh[(x >> 2) & 1 ? 3 : 2];
  });
}

/** Command. Crate: frame boards, diagonal brace, nails. `braced` false gives the lid. */
export function crate(t, c, r, braced) {
  planks(t, c, r);
  const frame = tones(c, FIVE);
  t.each((x, y) => {
    const edge = Math.min(x, y, 15 - x, 15 - y);
    if (edge < 2) return frame[edge === 0 ? (x === 0 || y === 0 ? 4 : 1) : 2];
    if (braced && Math.abs(x - y) < 2) return frame[x === y ? 3 : 2];
    return null;
  });
  for (const [x, y] of [[1, 1], [14, 1], [1, 14], [14, 14]]) t.set(x, y, frame[0]);
}

/** Command. Workbench top: plank bed in a frame with a ruler and a hammer laid out. */
export function workbenchTop(t, c, r) {
  planks(t, c, r);
  const frame = tones(shade(c, -0.55), FIVE);
  for (let i = 0; i < N; i++) for (const k of [0, 1, 14, 15]) { const col = k === 0 || k === 14 ? frame[3] : frame[2]; t.set(i, k, col); t.set(k, i, col); }
  t.rect(3, 3, 10, 2, [214, 198, 156]); for (let x = 3; x < 13; x += 2) t.set(x, 5, [138, 118, 88]);
  t.rect(5, 8, 6, 2, WARM_IRON[2]); t.rect(7, 10, 2, 4, [150, 108, 68]); t.set(5, 8, WARM_IRON[3]);
}

/** Command. Workbench side: plank apron over a rack of hanging tools. */
export function workbenchSide(t, c, r) {
  planks(t, c, r);
  const dark = tones(shade(c, -0.6), FIVE);
  t.rect(0, 0, N, 3, dark[2]); t.rect(0, 3, N, 1, dark[0]);
  t.rect(3, 6, 2, 7, [150, 108, 68]); t.rect(2, 5, 4, 2, WARM_IRON[3]);
  t.rect(10, 6, 2, 7, [150, 108, 68]); t.rect(9, 12, 4, 2, WARM_IRON[2]);
}

/** Command. Vertical boards with grain (door body). */
function planksVertical(t, c, r) {
  const sh = tones(c, FIVE), tone = [0, -1, 1, 0], g = noise(r, 8);
  t.each((x, y) => {
    const b = x >> 2, col = x & 3, brace = (y >= 3 && y <= 4) || (y >= 11 && y <= 12);
    if (col === 3) return sh[0];
    return sh[clamp(2 + tone[b] + (g[y * N + x] > 0.8 ? 1 : 0) + (col === 0 ? 1 : 0) + (brace ? (y === 3 || y === 11 ? 1 : -1) : 0), 1, 4)];
  });
}

/** Command. Door: vertical boards, braces, hinges and a brass knob. */
export function door(t, c, r) {
  planksVertical(t, c, r);
  const hinge = tones(shade(c, -0.7), [-0.2, 0.3]);
  for (const y of [2, 12]) { t.rect(0, y, 4, 2, hinge[0]); t.set(0, y, hinge[1]); }
  for (const x of [11, 12]) { t.set(x, 7, BRASS[1]); t.set(x, 8, BRASS[0]); }
  t.set(11, 7, BRASS[2]);
}

/** Command. Ladder: two rails and rungs, clear between (cutout). */
export function ladder(t, c) {
  const sh = tones(c, FIVE);
  for (let y = 0; y < N; y++) for (const x0 of [1, 12]) { t.set(x0, y, sh[3]); t.set(x0 + 1, y, sh[2]); t.set(x0 + 2, y, sh[1]); }
  for (const y0 of [2, 10]) for (let x = 4; x < 12; x++) { t.set(x, y0, sh[3]); t.set(x, y0 + 1, sh[2]); t.set(x, y0 + 2, sh[1]); }
}

/** Command. Rope: a twisted cord filling the whole tile. */
export function rope(t, c) {
  const sh = tones(c, [-0.7, -0.45, -0.2, 0, 0.25, 0.5, 0.75]);
  t.each((x, y) => sh[[5, 6, 4, 3, 2, 1, 1, 2][wrap(x + 2 * y, 8)]]);
}

/** Command. Cage bars: iron bars and rails with clear gaps (cutout), a period-8 grid. */
export function cageBars(t) {
  // bars at columns 7-8 (and 15-0 across the block edge): the lone post of a cage bar block spans columns 6..9, so its middle bar shows
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const bx = (x + 1) % 8, bar = bx === 0 || bx === 1, rail = y % 8 === 3 || y % 8 === 4;
    if (bar) t.set(x, y, bx === 0 ? IRON[3] : IRON[1]);
    if (rail) t.set(x, y, y % 8 === 3 ? IRON[3] : IRON[1]);
  }
}

/** Command. Kiln side: clay bricks around an arched fire mouth. */
export function kilnSide(t, c, r) {
  brickWall(t, r, c, {rows: ROWS_BRICK, mortar: shade(c, -0.75), amp: 0.55});
  for (let y = 6; y < N; y++) {
    const [x0, x1] = y === 6 ? [6, 9] : y === 7 ? [5, 10] : [4, 11];
    for (let x = x0 - 1; x <= x1 + 1; x++) t.set(x, y, x < x0 || x > x1 ? shade(c, 0.4) : shade(c, -0.95));
    for (let x = x0; x <= x1 && y >= 11; x++) t.set(x, y, FLAME[clamp(Math.round((y - 11) * 0.7 + (x % 2 ? 0 : -0.6)), 0, 3)]);
  }
}

/** Command. Kiln top: bricks with a round chimney hole. */
export function kilnTop(t, c, r) {
  brickWall(t, r, c, {rows: ROWS_BRICK, mortar: shade(c, -0.75), amp: 0.55});
  t.ellipse(7.5, 7.5, 4.8, 4.8, (nd, dx, dy) => nd > 0.72 ? shade(c, 0.4) : mix(shade(c, -0.95), FLAME[1], Math.max(0, dy / 5) * 0.6 + (nd < 0.2 ? 0.2 : 0)));
}

/** Command. Forge side: iron plate, rivets, a glowing slot. */
export function forgeSide(t, c, r) {
  const s = surface(t, r, c, {oct: [[2, 8, 1], [8, 8, 0.4]], amp: 0.8});
  for (const [x, y] of [[1, 1], [13, 1], [1, 13], [13, 13]]) { t.rect(x, y, 2, 2, s.sh[2]); t.set(x + 1, y + 1, s.sh[0]); }
  for (let y = 6; y < 10; y++) for (let x = 3; x < 13; x++) t.set(x, y, FLAME[y === 6 ? 0 : y === 9 ? 1 : Math.abs(x - 7.5) < 3 ? 3 : 2]);
  for (let x = 3; x < 13; x++) { t.set(x, 5, s.sh[0]); t.set(x, 10, s.sh[2]); }
}

/** Command. Forge top: iron frame around a pit of glowing coals. */
export function forgeTop(t, c, r) {
  const s = surface(t, r, c, {oct: [[2, 8, 1], [8, 8, 0.4]], amp: 0.8}), g = noise(r, 4);
  for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) t.set(x, y, g[y * N + x] > 0.55 ? FLAME[2] : g[y * N + x] > 0.3 ? FLAME[1] : FLAME[0]);
  for (let i = 2; i < 14; i++) { t.set(i, 2, s.sh[0]); t.set(2, i, s.sh[0]); t.set(i, 13, s.sh[2]); t.set(13, i, s.sh[2]); }
}

/** Command. Cot top: blanket with a stripe and a pale pillow. */
export function cotTop(t, c, r) {
  const s = surface(t, r, c, {oct: [[2, 2, 1], [4, 4, 0.5]], amp: 0.6});
  for (let x = 1; x < 15; x++) { t.set(x, 9, s.sh[2]); t.set(x, 10, s.sh[0]); }
  t.rect(2, 1, 12, 4, [222, 218, 210]); t.rect(2, 4, 12, 1, [190, 186, 182]);
}

/** Command. Cot side: blanket edge over a plank rim. */
export function cotSide(t, c, r) {
  planks(t, baseColor("oak_planks"), r);
  const f = new Pixmap(new Uint8ClampedArray(TILE_BYTES), true); surface(f, r, c, {oct: [[2, 2, 1]], amp: 0.3});
  for (let y = 0; y < 8; y++) for (let x = 0; x < N; x++) { const p = f.get(x, y).slice(0, 3); t.set(x, y, y === 7 ? shade(p, -0.5) : p); }
}

/** Command. Spring pad top: yellow plate around a metal coil. */
export function springTop(t, c) {
  const sh = tones(c, FIVE);
  t.each((x, y) => {
    const d = Math.hypot(x - 7.5, y - 7.5), edge = Math.min(x, y, 15 - x, 15 - y);
    if (edge === 0) return sh[0];
    if (edge === 1) return sh[3];
    if (d < 5.5 && d > 1.5) return Math.floor(d - 1.5) % 2 === 0 ? IRON[3] : IRON[1];
    return d <= 1.5 ? sh[3] : sh[2];
  });
}

/** Command. Spring pad side: plate, zigzag coil, foot. */
export function springSide(t, c) {
  const sh = tones(c, FIVE);
  t.each((x, y) => {
    if (y < 2) return y === 0 ? sh[3] : sh[2];
    if (y > 12) return sh[y === 15 ? 0 : 1];
    const zig = Math.abs(((x + y) % 6) - 3);
    return zig < 1 ? IRON[3] : zig < 2 ? IRON[2] : IRON[1];
  });
}

/** Command. Zip post side: timber with an iron bracket and a pulley hole. */
export function zipSide(t, c, r) {
  bark(t, c, r, "oak");
  t.rect(0, 5, N, 6, IRON[1]); t.rect(0, 5, N, 1, IRON[3]); t.rect(0, 10, N, 1, IRON[0]);
  t.ellipse(7.5, 7.5, 2.6, 2.6, (nd) => nd > 0.55 ? IRON[4] : IRON[0]);
}

/** Command. Zip post top: round timber end with an iron ring and a pulley hole. */
export function zipTop(t, c, r) { barrelTop(t, c, r); t.ellipse(7.5, 7.5, 1.8, 1.8, (nd) => nd > 0.5 ? IRON[4] : IRON[0]); }

/** Command. Blast keg side: red staves, dark bands, a cream spark label. */
export function kegSide(t, c, r) {
  barrelSide(t, c, r);
  const dark = tones([86, 82, 92], [-0.5, 0.3]);
  t.each((x, y) => y === 3 || y === 4 || y === 11 || y === 12 ? (y === 3 || y === 11 ? dark[1] : dark[0]) : null);
  t.rect(6, 6, 4, 4, [226, 212, 182]);
  t.rect(7, 7, 2, 2, [196, 84, 62]);
}

/** Command. Blast keg top: red lid with a fuse and a spark. */
export function kegTop(t, c, r) {
  barrelTop(t, c, r, tones([86, 82, 92], [-0.5, -0.2, 0, 0.3, 0.6]));
  t.rect(7, 7, 2, 2, shade(c, -0.9)); t.line(8, 7, 11, 3, [214, 202, 172]); t.set(12, 2, [246, 200, 90]);
}

/** Command. Bridge plank: weathered boards with rope lashings at both ends. */
export function bridgePlank(t, c, r) {
  planks(t, c, r);
  const cord = tones(baseColor("rope"), [-0.3, 0.25]);
  for (const x of [1, 13]) for (let y = 0; y < N; y++) { t.set(x, y, cord[(y >> 1) % 2]); t.set(x + 1, y, cord[(y >> 1) % 2]); }
}

/** Command. Lamp block: 8 px cells of soft radial glow in a lattice of the same hue. */
export function lamp(t, c, r, latticeTone) {
  const sh = tones(c, [-0.55, -0.2, 0, 0.3, 0.6]), lattice = mix(shade(c, -0.5), latticeTone, 0.5);
  t.each((x, y) => {
    if (x % 8 === 0 || y % 8 === 0) return lattice;
    const d = Math.hypot((x % 8) - 4, (y % 8) - 4);
    return sh[clamp(Math.floor((1 - d / 5.6) * 4 + 1), 0, 4)];
  });
}

/** Command. Lantern, wrapped around a small box: iron cap and foot, bars, glowing glass with a flame. */
export function lantern(t, c) {
  const sh = tones(c, [-0.5, -0.25, 0, 0.3, 0.6]);
  t.each((x, y) => {
    if (y < 3) return IRON[y === 0 ? 3 : y === 1 ? 2 : 1];
    if (y > 12) return IRON[y === 13 ? 3 : y === 15 ? 0 : 1];
    if (x % 8 === 0) return IRON[2];
    if (x % 8 === 7) return IRON[1];
    const d = Math.hypot((x % 8) - 3.5, y - 8);
    return sh[clamp(Math.floor((1 - d / 6) * 3 + 1), 1, 3)];
  });
  const flame = shade(c, 1.2);
  for (let k = 0; k < 3; k++) { t.set(3, 8 + k, flame); t.set(11, 8 + k, flame); }
}

/** Query. Flame colour at row y (0 top) and column x for a torch flame of colour base. */
const flameAt = (y, x, base) => {
  const rows = [shade(base, -0.3), base, shade(base, 0.5), shade(base, 0.9)], d = Math.abs(x - 7.5) / 8, body = rows[clamp(y, 0, 3)];
  return d > 0.55 && y > 0 ? mix(body, rows[0], d - 0.4) : body;
};

/** Rows of a torch tile (from the top) where the flame starts and its height: the torch boxes are 12/16 tall, so row 3 is their top (blocks.js TORCH_H). */
const TORCH_FLAME_ROW = 3, TORCH_FLAME_H = 4;

/** Command. Torch side: a brown stick, a charred band, and the flame in the four rows that the top of a torch box shows (rows 3 to 6). */
export function torchSide(t, c, r, stickColor = [82, 56, 34]) {
  const sh = tones(stickColor, FIVE), g = noise(r, 8);
  t.each((x, y) => {
    const fy = y - TORCH_FLAME_ROW;
    if (fy >= 0 && fy < TORCH_FLAME_H) return flameAt(fy, x + (fy === 0 && x % 3 === 0 ? 1 : 0), c);
    if (fy === TORCH_FLAME_H) return sh[0];
    return sh[clamp(2 + (x % 5 === 0 ? -1 : 0) + (g[y * N + x] > 0.8 ? 1 : 0) + (x < 3 ? 1 : x > 12 ? -1 : 0), 0, 4)];
  });
}

/** Command. Torch top: the flame seen from above, hot in the middle. */
export function torchTop(t, c) {
  const rows = [shade(c, -0.4), c, shade(c, 0.5), shade(c, 0.9)];
  t.each((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5) / 8; return rows[d < 0.3 ? 3 : d < 0.55 ? 2 : d < 0.85 ? 1 : 0]; });
}

/** Command. Campfire top: ash bed, two crossed logs, flames in the middle. */
export function campfireTop(t, c, r) {
  surface(t, r, [94, 90, 94], {amp: 0.9});
  const log = tones([128, 90, 56], [-0.6, 0, 0.5]);
  for (let k = 0; k < 3; k++) { t.line(1, 3 + k, 14, 10 + k, log[2 - k]); t.line(1, 12 - k, 14, 5 - k, log[2 - k]); }
  t.ellipse(7.5, 7.5, 4.6, 4.6, (nd) => nd < 0.15 ? FLAME[3] : nd < 0.45 ? FLAME[2] : nd < 0.8 ? FLAME[1] : FLAME[0]);
}

/** Command. Campfire side: stacked log ends with glowing gaps and flame tips on top. */
export function campfireSide(t, c) {
  const log = tones([128, 90, 56], [-0.6, -0.2, 0.2, 0.5]);
  t.fill(FLAME[0]);
  for (let x = 0; x < N; x++) for (let y = 0; y < 5; y++) t.set(x, y, flameAt(Math.min(3, 3 - y + (x % 2 ? 0 : 1)), x, c));
  for (const y0 of [6, 9, 12]) for (let x = 0; x < N; x++) { t.set(x, y0, log[3]); t.set(x, y0 + 1, log[2]); t.set(x, y0 + 2, (x + y0) % 7 === 0 ? log[1] : log[0]); }
}
