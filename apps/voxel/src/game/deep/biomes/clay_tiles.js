/**
 * Tile painters of the Clay Beds blocks (clay_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * No white speckles (owner msg 295): clay is smooth with thin layer lines and a few soft pebbles; fired blocks are whole shapes (tiles, a glaze edge); the pot is a round belly.
 * `clayTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, OCT_SOFT, ri, surface, tones, lighten, darken} from "../../textures/core.js";

/** Clay: layer lines per tile, their shade step, pebbles per tile and their shade step. */
const LAYERS = 3, LAYER_D = -0.14, PEBBLES = 3, PEBBLE_D = -0.2;
/** Fired tile: the size of a tile (texels) in the squares pattern, and the shade steps of the grout and the lit edge. */
const SQUARE = 8, GROUT_D = -0.3, EDGE_D = 0.14;
/** Glaze: how far its highlight leans toward white (a soft diagonal band, not a point). */
const GLAZE = 0.28;
/** The pot: the mouth's radius (texels), the band's rows (from, to) on its side, and the belly's shade steps (shadow, body, lit). */
const MOUTH_R = 5.5, BAND = [5, 7], BELLY_D = [-0.3, 0, 0.16];

/**
 * Command. Soft clay: calm smooth colour, a few thin darker layer lines and some soft pebbles (a darker two by one patch). Never a bright speck.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function clay(t, c, r) {
  surface(t, r, c, {oct: OCT_SOFT, amp: 0.3});
  const [layer] = tones(c, [LAYER_D]), [pebble] = tones(c, [PEBBLE_D]);
  for (let i = 0; i < LAYERS; i++) { const y = ri(r, N); for (let x = 0; x < N; x++) if ((x + i) % 5 !== 0) t.set(x, y, layer); }
  for (let i = 0; i < PEBBLES; i++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, pebble); t.set(x + 1, y, pebble); }
}

/**
 * Command. Fired tile: squares of SQUARE texels with a dark grout line on two sides and a lit edge on the other two.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function squares(t, c, r) {
  surface(t, r, c, {oct: OCT_SOFT, amp: 0.2});
  const [grout, edge] = tones(c, [GROUT_D, EDGE_D]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = x % SQUARE, j = y % SQUARE;
    if (i === SQUARE - 1 || j === SQUARE - 1) t.set(x, y, grout); else if (i === 0 || j === 0) t.set(x, y, edge);
  }
}

/**
 * Command. Glaze tile: fired squares under a glassy glaze: a soft lighter diagonal band across each square.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function glaze(t, c, r) {
  squares(t, c, r);
  const shine = lighten(c, GLAZE);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = x % SQUARE, j = y % SQUARE; if (i > 0 && j > 0 && i < SQUARE - 1 && j < SQUARE - 1 && (i + j === SQUARE - 3 || i + j === SQUARE - 2)) t.set(x, y, shine); }
}

/**
 * Command. Big pot side: a round belly (darker at the sides, lit in the middle) with a painted band in a lighter colour.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function potSide(t, c) {
  const [shadow, body, lit] = tones(c, BELLY_D), band = lighten(c, 0.35);
  t.each((x, y) => (y >= BAND[0] && y <= BAND[1] ? band : Math.abs(x - (N - 1) / 2) > 5 ? shadow : Math.abs(x - (N - 1) / 2) < 2 ? lit : body));
}

/**
 * Command. Big pot top: the rim in the pot's colour round a dark mouth.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function potTop(t, c) {
  const [shadow, body] = tones(c, BELLY_D), dark = darken(c, 0.7);
  t.each((x, y) => (Math.hypot(x - (N - 1) / 2, y - (N - 1) / 2) < MOUTH_R ? dark : Math.hypot(x - (N - 1) / 2, y - (N - 1) / 2) < MOUTH_R + 1 ? shadow : body));
}

/** Query. Tile name to painter for the Clay Beds blocks. */
export const clayTileRecipes = () => ({red_clay: clay, ochre_clay: clay, white_clay: clay, blue_clay: clay, terracotta: squares, ochre_tile: squares, porcelain: squares, blue_glaze: glaze, big_pot_side: potSide, big_pot_top: potTop});
