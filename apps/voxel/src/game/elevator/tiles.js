/**
 * Tile art of the elevator blocks, 16 by 16 pixels each. Real lift references used: brushed stainless cab panels with a kick plate and a handrail,
 * a mirror strip, a lit ceiling panel, a car operating panel (display, round lit buttons), bi-parting doors with a rubber edge and a polished frame,
 * a grooved aluminium door sill, a painted guide rail with fishplate bolts, quilted service-lift pads, walnut and brass of an old building lift.
 * `elevatorTileRecipes()` plugs into textures/recipes.js. Every painter is `(tile, colour, rng)`; the colour argument is ignored (the art owns its palette).
 */
import {N, tones} from "../textures/core.js";
import {shade, mix} from "../textures/color.js";

/** Tone steps of a metal: dark edge, shadow, base, light, highlight. */
const FIVE = [-0.65, -0.3, 0, 0.3, 0.55];
/** The palette of the family. */
export const STEEL = [158, 164, 174], DARK_STEEL = [70, 78, 92], RAIL_STEEL = [96, 106, 122], RUBBER = [50, 52, 58], BRASS = [201, 162, 74], WALNUT = [96, 60, 36], AMBER = [236, 170, 52], PANEL = [30, 34, 42];
const PAD = [78, 94, 118], MIRROR = [128, 152, 172], GLASS = [172, 214, 232], LAMP_WHITE = [238, 228, 190], RED = [214, 52, 44], DISPLAY = [18, 22, 20];
/** Button arrow, 5 wide, rows from the tip down (`#` lit pixel). The down arrow is this turned over. */
const ARROW = ["..#..", ".###.", "#####"];
/** Tile rows of the centres of the raised up and down buttons (their boxes are [5, 8, 13, 11, 13, 14] and [5, 2, 13, 11, 7, 14]: y 8 to 13 is rows 3 to 8, y 2 to 7 is rows 9 to 14). */
export const BUTTON_UP_ROW = 5.5, BUTTON_DOWN_ROW = 11.5;
/** Alpha of the glass of the glass lift's walls and doors, and of the steel frame around it. */
const GLASS_ALPHA = 78, FRAME_ALPHA = 255;

/** Command. Brushed metal: each line (a row, or a column when `vertical`) is a little lighter or darker than its neighbours, with grain along the line. */
function brushed(t, base, r, vertical = false, amp = 0.08) {
  const lines = Array.from({length: N}, () => (r() - 0.5) * 2 * amp);
  t.each((x, y) => shade(base, lines[vertical ? x : y] + (r() - 0.5) * amp * 0.7));
}

/** Command. A one pixel bevel around the whole tile: light top and left, dark bottom and right. */
function bevel(t, base, a = 3, b = 1) {
  const s = tones(base, FIVE);
  t.rect(0, 0, N, 1, s[a + 1]); t.rect(0, 0, 1, N, s[a]); t.rect(0, N - 1, N, 1, s[b - 1]); t.rect(N - 1, 0, 1, N, s[b]);
}

/** Command. A round-headed bolt: a lit pixel with a shadow pixel below and right of it. */
function bolt(t, x, y, base = STEEL) {
  t.set(x, y, shade(base, 0.55)); t.set(x + 1, y + 1, shade(base, -0.6));
}

/** Command. Random light and dark scuffs, `n` of each, in the lower part of the tile (rows from `from`). */
function scuffs(t, r, base, n, from = 0) {
  for (let i = 0; i < n; i++) {
    t.set(Math.floor(r() * N), from + Math.floor(r() * (N - from)), shade(base, 0.35));
    t.set(Math.floor(r() * N), from + Math.floor(r() * (N - from)), shade(base, -0.35));
  }
}

/** Command. A bevelled steel plate: brushed, an inset panel line, four rivets, a few scuffs. The side of the car and the cap of every block of the family. */
function steelPlate(t, c, r) {
  brushed(t, STEEL, r);
  const s = tones(STEEL, FIVE);
  bevel(t, STEEL);
  for (let i = 2; i <= 13; i++) { t.set(i, 2, s[1]); t.set(2, i, s[1]); t.set(i, 13, s[3]); t.set(13, i, s[3]); }
  for (const [x, y] of [[4, 4], [10, 4], [4, 10], [10, 10]]) bolt(t, x, y);
  scuffs(t, r, STEEL, 3, 3);
}

/** Command. The face of a rail block: dark painted steel, stiffening edges, two fishplates with four bolts each, rust and grease drips under them. */
function railFace(t, c, r) {
  brushed(t, RAIL_STEEL, r, true, 0.06);
  const s = tones(RAIL_STEEL, FIVE), plate = tones([126, 136, 152], FIVE);
  t.rect(0, 0, 2, N, s[3]); t.rect(N - 2, 0, 2, N, s[1]); t.rect(0, 0, N, 1, s[0]); t.rect(0, N - 1, N, 1, s[0]);
  for (const y0 of [2, 10]) {
    t.rect(3, y0, 10, 4, plate[2]); t.rect(3, y0, 10, 1, plate[4]); t.rect(3, y0 + 3, 10, 1, plate[0]);
    for (const x of [4, 11]) { bolt(t, x, y0 + 1, plate[2]); }
  }
  for (const [x, y, len] of [[5, 6, 3], [11, 14, 2]]) for (let i = 0; i < len; i++) t.set(x, y + i, mix(s[1], [120, 74, 46], 0.55 - i * 0.12));
}

/** Command. The guide rib of a rail block, seen from the side: machined steel with a polished running surface down the middle and a fishplate every eight rows. */
function guideRib(t, c, r) {
  const base = [112, 120, 134], s = tones(base, FIVE);
  brushed(t, base, r, true, 0.05);
  t.rect(0, 0, 2, N, s[1]); t.rect(N - 2, 0, 2, N, s[1]);
  t.rect(7, 0, 2, N, shade(base, 0.6)); t.rect(6, 0, 1, N, s[3]); t.rect(9, 0, 1, N, s[3]);
  for (const y of [0, 8]) { t.rect(0, y, N, 1, s[0]); t.rect(0, y + 1, N, 1, s[4]); bolt(t, 2, y + 3, base); bolt(t, 12, y + 3, base); }
  for (let i = 0; i < 6; i++) t.set(Math.floor(r() * 6) + 5, Math.floor(r() * N), shade(base, -0.45)); // oil on the running surface
}

/** Command. The cab floor seen from above: grey studded rubber with a darker border, a worn path in the middle, a few scuffs. */
function floorMat(t, c, r) {
  const base = [86, 88, 94];
  t.each((x, y) => {
    const stud = (x % 4 === 1 || x % 4 === 2) && (y % 4 === 1 || y % 4 === 2);
    return shade(base, (stud ? 0.18 : -0.14) + (r() - 0.5) * 0.08);
  });
  t.rect(0, 0, N, 1, shade(base, -0.5)); t.rect(0, N - 1, N, 1, shade(base, -0.5)); t.rect(0, 0, 1, N, shade(base, -0.5)); t.rect(N - 1, 0, 1, N, shade(base, -0.5));
  for (let i = 0; i < 14; i++) t.set(4 + Math.floor(r() * 8), 3 + Math.floor(r() * 10), shade(base, 0.45)); // feet wear the studs bright
}

/** Command. One landing door leaf pair: two brushed leaves with a rubber edge each side of a dark gap, a polished edge, a dent line, a scuffed kick. */
function leafPair(t, c, r) {
  brushed(t, STEEL, r, true, 0.05);
  const s = tones(STEEL, FIVE);
  t.rect(7, 0, 2, N, [14, 16, 20]); t.rect(6, 0, 1, N, RUBBER); t.rect(9, 0, 1, N, RUBBER);
  t.rect(5, 0, 1, N, s[4]); t.rect(10, 0, 1, N, s[4]); t.rect(0, 0, 1, N, s[0]); t.rect(N - 1, 0, 1, N, s[0]);
  t.rect(0, 0, N, 1, s[0]);
  for (const x0 of [1, 10]) { t.rect(x0, 8, 4, 1, s[1]); t.rect(x0, 9, 4, 1, s[4]); } // a shallow crease across each leaf
  t.rect(1, 13, 4, 3, shade(STEEL, -0.28)); t.rect(10, 13, 5, 3, shade(STEEL, -0.28)); t.rect(0, 13, N, 1, s[1]);
  scuffs(t, r, STEEL, 4, 11);
}

/** Command. The old lift's brass folding gate: a diamond lattice of brass bars (the gaps are open), a solid brass kick, a heavy centre post. Cutout. */
function brassGrille(t) {
  const s = tones(BRASS, FIVE);
  for (let y = 0; y < 13; y++) for (let x = 0; x < N; x++) {
    if ((x + y) % 4 === 0 || (x - y + 64) % 4 === 0) t.set(x, y, (x + y) % 8 < 4 ? s[3] : s[2]);
  }
  for (let y = 0; y < 13; y += 4) for (let x = 0; x < N; x += 4) t.set(x, y, s[4]); // pivots
  t.rect(0, 0, N, 1, s[3]); t.rect(0, 0, 1, N, s[2]); t.rect(N - 1, 0, 1, N, s[2]);
  t.rect(7, 0, 2, N, s[1]); t.rect(7, 0, 1, N, s[3]);
  t.rect(0, 13, N, 3, s[2]); t.rect(0, 13, N, 1, s[4]); t.rect(0, 15, N, 1, s[0]); t.rect(7, 13, 2, 3, s[1]);
}

/** Command. The glass lift's door leaf: steel stiles and rails round two panes with a diagonal sheen; the panes are see-through. Blend. */
function glassLeaf(t, c, r) {
  const s = tones(STEEL, FIVE);
  t.each((x, y) => {
    const frame = x < 1 || x > 14 || y < 1 || (x >= 7 && x <= 8) || y >= 13;
    if (frame) return [...shade(STEEL, (r() - 0.5) * 0.12 + (x === 0 || x === 7 ? 0.2 : x === 15 || x === 8 ? -0.25 : 0)), FRAME_ALPHA];
    const sheen = (x - y + 32) % 11 < 2;
    return [...(sheen ? [226, 242, 248] : GLASS), sheen ? GLASS_ALPHA + 70 : GLASS_ALPHA];
  });
  t.rect(0, 13, N, 1, s[4]);
}

/** Command. The polished frame of a door: a mirror-finish stainless strip with a bright and a dark edge. */
function jamb(t, c, r) {
  const base = [196, 202, 212];
  t.each((x, y) => shade(base, (x === 0 ? -0.5 : x === 1 ? 0.55 : x === 14 ? 0.35 : x === 15 ? -0.6 : 0.05 + 0.1 * Math.sin(y * 0.5 + x)) + (r() - 0.5) * 0.04));
}

/** Command. The door sill seen from above (running along x): brushed aluminium with two grooves for the leaves. `turned` swaps x and y for east and west doors. */
function sillPaint(t, c, r, turned) {
  const base = [172, 174, 180], s = tones(base, FIVE);
  t.each((x, y) => {
    const v = turned ? x : y, u = turned ? y : x;
    const groove = v === 5 || v === 6 || v === 10 || v === 11;
    if (groove) return v === 5 || v === 10 ? s[0] : [26, 28, 32];
    return shade(base, (v === 0 ? -0.3 : v === 1 ? 0.3 : v === 15 ? -0.4 : (Math.sin(u * 2.3 + v) * 0.05)) + (r() - 0.5) * 0.06);
  });
}

/** Command. The lower wall panel of a steel cab: brushed panels, a dark rubber kick plate, a seam on the left, the shadow the handrail throws, wear at hand height. */
function panelLow(t, c, r) {
  brushed(t, STEEL, r, true, 0.05);
  const s = tones(STEEL, FIVE);
  t.rect(0, 0, 1, N, s[0]); t.rect(1, 0, 1, N, s[4]);
  t.rect(0, 12, N, 4, RUBBER); t.rect(0, 12, N, 1, shade(RUBBER, 0.55)); t.rect(0, 15, N, 1, shade(RUBBER, -0.4));
  t.rect(0, 10, N, 1, shade(STEEL, -0.3)); // under the handrail
  for (const x of [2, 13]) t.set(x, 6, shade(STEEL, -0.4)); // the bolts of the rail brackets
  for (let i = 0; i < 5; i++) t.set(Math.floor(r() * N), 4 + Math.floor(r() * 6), shade(STEEL, 0.45)); // fingerprints and wear
}

/** Command. The upper wall panel of a steel cab: brushed panels, a seam on the left, a dark gap under the ceiling, a faint long reflection. */
function panelHigh(t, c, r) {
  brushed(t, STEEL, r, true, 0.05);
  const s = tones(STEEL, FIVE);
  t.rect(0, 0, 1, N, s[0]); t.rect(1, 0, 1, N, s[4]);
  t.rect(0, 0, N, 2, shade(STEEL, -0.45)); t.rect(0, 2, N, 1, shade(STEEL, -0.2));
  for (let i = 0; i < N; i++) { const x = i + 1, y = 14 - i; if (x < N && y > 3) t.set(x, y, shade(STEEL, 0.28)); }
}

/** Command. A mirror strip: cool blue reflection with two bright diagonal streaks, a silver edge, a darker corner. */
function mirrorTile(t, c, r) {
  t.each((x, y) => {
    const g = 0.18 - (x + y) / 64, streak = ((x - y + 40) % 12 < 2) ? 0.3 : ((x - y + 40) % 12 === 2 ? 0.14 : 0);
    return shade(MIRROR, g + streak + (r() - 0.5) * 0.03);
  });
  bevel(t, [196, 202, 212], 3, 1);
  for (let i = 0; i < 3; i++) t.set(3 + Math.floor(r() * 10), 3 + Math.floor(r() * 10), shade(MIRROR, 0.4));
}

/** Command. A quilted blue pad of a service lift: diamond stitching, grommets along the top, a strap with a hook, scuffed at the bottom. `low` has the strap near the floor. */
function padTile(t, c, r, low) {
  t.each((x, y) => {
    const stitch = (x + y) % 6 === 0 || (x - y + 96) % 6 === 0, puff = ((x + y) % 6 + (x - y + 96) % 6) % 6 < 3;
    return shade(PAD, (stitch ? -0.4 : puff ? 0.1 : -0.04) + (r() - 0.5) * 0.06);
  });
  const strap = low ? 11 : 4;
  t.rect(0, strap, N, 2, [150, 146, 128]); t.rect(0, strap, N, 1, [186, 182, 160]);
  t.rect(6, strap - 1, 4, 4, shade(STEEL, -0.1)); t.rect(7, strap, 2, 2, [40, 42, 48]);
  if (!low) for (const x of [2, 7, 12]) { t.set(x, 0, shade(STEEL, 0.5)); t.set(x, 1, [24, 26, 30]); }
  if (low) scuffs(t, r, PAD, 5, 8);
  t.rect(0, 0, 1, N, shade(PAD, -0.55));
}

/** Command. Walnut wainscot of an old building lift: a raised panel in a lighter frame, a brass strip at the foot. `low` is the lower wall (a taller panel with the brass kick). */
function woodPanel(t, c, r, low) {
  const frame = shade(WALNUT, 0.2);
  t.each((x, y) => shade(WALNUT, Math.sin(y * 0.9 + (x % 5) * 0.4) * 0.07 + (r() - 0.5) * 0.08));
  const y0 = 2, y1 = low ? 11 : 14;
  t.rect(1, y0, 14, y1 - y0 + 1, frame);
  t.rect(3, y0 + 2, 10, y1 - y0 - 3, shade(WALNUT, -0.12));
  t.rect(3, y0 + 2, 10, 1, shade(WALNUT, -0.4)); t.rect(3, y0 + 2, 1, y1 - y0 - 3, shade(WALNUT, -0.4));
  t.rect(3, y1 - 2, 10, 1, shade(WALNUT, 0.35)); t.rect(12, y0 + 2, 1, y1 - y0 - 3, shade(WALNUT, 0.35));
  if (low) { t.rect(0, 13, N, 3, BRASS); t.rect(0, 13, N, 1, shade(BRASS, 0.5)); t.rect(0, 15, N, 1, shade(BRASS, -0.5)); for (const x of [2, 13]) t.set(x, 14, shade(BRASS, 0.7)); }
  else { t.rect(0, 0, N, 2, shade(BRASS, -0.15)); t.rect(0, 0, N, 1, shade(BRASS, 0.5)); }
}

/** Command. A glass wall of the glass lift: a steel post at the left, a rail top and bottom, a clear pane with a sheen. Blend. */
function glassPanel(t, c, r) {
  t.each((x, y) => {
    const frame = x < 2 || y < 1 || y > 14;
    if (frame) return [...shade(STEEL, (x === 0 ? 0.3 : x === 1 ? -0.1 : 0) + (r() - 0.5) * 0.1), FRAME_ALPHA];
    const sheen = (x - y + 40) % 13 < 2;
    return [...(sheen ? [230, 244, 250] : GLASS), sheen ? GLASS_ALPHA + 60 : GLASS_ALPHA];
  });
}

/** Command. The underside of a ceiling cell: a steel border round a warm white diffuser, a cross of fine bars, corners a little darker. */
function ceilingPanel(t, c, r) {
  t.each((x, y) => {
    const edge = x < 2 || y < 2 || x > 13 || y > 13;
    if (edge) return shade(STEEL, (x === 1 || y === 1 ? 0.15 : -0.35) + (r() - 0.5) * 0.06);
    const d = Math.hypot(x - 7.5, y - 7.5) / 9;
    return shade(LAMP_WHITE, -0.22 * d + (r() - 0.5) * 0.02);
  });
  t.rect(7, 2, 2, 12, [206, 198, 168]); t.rect(2, 7, 12, 2, [206, 198, 168]);
}

/**
 * Command. The plate of a wall button panel, for the box [3, 0, 14, 13, 16, 16] (10 wide, 16 high): brushed steel in a bevelled frame, a dark ring recessed round
 * the place of each raised button (the up button over the down button, `elev_btn_up` and `elev_btn_dn` on their own boxes), four bolts. The car operating panel
 * (`cop`) adds a dark display slit with amber marks at the top, a red alarm dot and a key slot at the bottom.
 */
function buttonPlate(t, c, r, cop) {
  brushed(t, [172, 178, 188], r, false, 0.04);
  const s = tones(STEEL, FIVE);
  t.rect(3, 0, 10, 1, s[4]); t.rect(3, 15, 10, 1, s[0]); t.rect(3, 0, 1, N, s[3]); t.rect(12, 0, 1, N, s[1]);
  for (const cy of [BUTTON_UP_ROW, BUTTON_DOWN_ROW]) t.ellipse(8, cy, 4.3, 4.3, () => [26, 28, 34]);
  for (const [x, y] of [[4, 1], [11, 1], [4, 14], [11, 14]]) bolt(t, x, y, STEEL);
  if (cop) {
    t.rect(5, 1, 6, 2, DISPLAY);
    for (const [x, y] of [[6, 2], [7, 1], [7, 2], [8, 2], [9, 1], [9, 2]]) t.set(x, y, AMBER);
    t.set(5, 14, RED); t.rect(9, 14, 2, 1, s[0]);
  }
}

/** Command. A raised round button: a steel bezel round a lit amber disc with a dark arrow on it. `up` is the up button (centred on row BUTTON_UP_ROW), else the down button. */
function raisedButton(t, up) {
  const cy = up ? BUTTON_UP_ROW : BUTTON_DOWN_ROW;
  t.each((x, y) => {
    const dx = x + 0.5 - 8, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
    if (d < 3.1) return shade(AMBER, 0.28 - d * 0.1 - (dx + dy) * 0.02);
    return d < 4.4 ? shade(STEEL, 0.2 - (dx + dy) * 0.1) : shade(STEEL, -0.2);
  });
  [".#.", "###"].forEach((row, j) => { for (let i = 0; i < 3; i++) if (row[i] === "#") t.set(7 + i, up ? Math.floor(cy) - 1 + j : Math.floor(cy) + 1 - j, PANEL); });
}

/** Command. The face of the old pillar block (saved worlds keep it, shown by the box [3, 0, 3, 13, 13, 13]: tile columns 3 to 12, rows 3 to 15): a display, a lit up button over a lit down button. */
function pillarFace(t, c, r) {
  brushed(t, STEEL, r, true, 0.04);
  const s = tones(STEEL, FIVE);
  t.rect(3, 3, 10, 1, s[4]); t.rect(3, 15, 10, 1, s[0]); t.rect(3, 3, 1, 13, s[3]); t.rect(12, 3, 1, 13, s[1]);
  t.rect(5, 4, 6, 2, DISPLAY); for (const [x, y] of [[6, 5], [7, 4], [7, 5], [8, 5], [9, 4], [9, 5]]) t.set(x, y, AMBER);
  for (const [top, down] of [[7, false], [11, true]]) {
    t.rect(4, top, 8, 3, shade(STEEL, -0.5)); t.rect(5, top, 6, 3, shade(AMBER, down ? -0.2 : 0));
    t.rect(5, top, 6, 1, shade(AMBER, 0.4));
    ARROW.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === "#") t.set(5 + i, down ? top + 2 - j : top + j, PANEL); });
  }
  t.set(5, 14, RED);
}

/** Command. The hall lantern over a landing door: dark glass with a faint up arrow on the left and down arrow on the right, in a steel frame. `lit` is the arrival state. */
function lanternTile(t, c, r, lit) {
  t.each((x, y) => (x < 1 || y < 1 || x > 14 || y > 14 ? shade(STEEL, x + y < 15 ? 0.3 : -0.5) : shade(lit ? [70, 46, 18] : [24, 26, 30], (r() - 0.5) * 0.06)));
  const on = lit ? AMBER : [86, 62, 34];
  ARROW.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === "#") { t.set(2 + i, 4 + j, on); t.set(9 + i, 11 - j, on); } });
  t.rect(7, 2, 2, 12, shade(STEEL, -0.45));
  if (lit) for (const [x, y] of [[1, 2], [14, 2], [1, 13], [14, 13]]) t.set(x, y, shade(AMBER, 0.5));
}

/** Command. The door of the old cube block (saved worlds keep it): the leaf pair in a polished frame. */
function cubeDoor(t, c, r) {
  leafPair(t, c, r);
  const base = [196, 202, 212];
  t.rect(0, 0, 1, N, shade(base, -0.4)); t.rect(N - 1, 0, 1, N, shade(base, -0.5));
  t.rect(0, 0, N, 2, shade(base, 0.1)); t.rect(0, 1, N, 1, shade(base, -0.3));
  t.rect(7, 2, 2, 1, AMBER);
}

/** The pillar block of saved worlds shows the new panel face (same painter as the car operating panel). */
const cubeConsole = pillarFace;

/** Tiles that are partly clear: the brass folding gate is a cutout (each pixel solid or clear), the glass lift's leaf and wall are blended (textures.js reads both lists). */
export const ELEVATOR_CUTOUT = ["elev_leaf_brass"], ELEVATOR_BLEND = ["elev_leaf_glass", "elev_glass_pan"];

/**
 * Query. Painters for every tile of the elevator blocks: tile name -> (tile, colour, rng) painter.
 *
 * @returns {Record<string, Function>}
 */
export function elevatorTileRecipes() {
  return {
    elev_plate: steelPlate, elev_rail: railFace, elev_floor: floorMat,
    elev_door: cubeDoor, elev_console: cubeConsole,
    elev_guide: guideRib, elev_leaf: leafPair, elev_leaf_brass: brassGrille, elev_leaf_glass: glassLeaf, elev_jamb: jamb,
    elev_sill: (t, c, r) => sillPaint(t, c, r, false), elev_sill_r: (t, c, r) => sillPaint(t, c, r, true),
    elev_pan_lo: panelLow, elev_pan_hi: panelHigh, elev_mirror: mirrorTile,
    elev_pad_lo: (t, c, r) => padTile(t, c, r, true), elev_pad_hi: (t, c, r) => padTile(t, c, r, false),
    elev_wood_lo: (t, c, r) => woodPanel(t, c, r, true), elev_wood_hi: (t, c, r) => woodPanel(t, c, r, false), elev_glass_pan: glassPanel,
    elev_ceiling: ceilingPanel, elev_cop: (t, c, r) => buttonPlate(t, c, r, true), elev_call: (t, c, r) => buttonPlate(t, c, r, false),
    elev_btn_up: t => raisedButton(t, true), elev_btn_dn: t => raisedButton(t, false),
    elev_lamp_off: (t, c, r) => lanternTile(t, c, r, false), elev_lamp_on: (t, c, r) => lanternTile(t, c, r, true),
  };
}
