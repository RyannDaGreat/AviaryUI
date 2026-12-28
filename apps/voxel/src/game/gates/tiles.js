/**
 * Tile art of the gate blocks: a ring block is dark old steel with a pale blue inlay running round its edge and a lit chevron on its two faces; the
 * dialer is a steel pedestal whose top is a dark panel of three rows of glyph keys. `gateTileRecipes()` plugs into textures/recipes.js.
 */
import {N, tones, noise} from "../textures/core.js";

/** The steel of the ring and the pale blue of its inlay and chevron. */
export const STEEL = [74, 80, 92], INLAY = [150, 214, 250], PANEL = [22, 27, 38];
/** The inlay line along the plate edge, the shade under the chevron, and a key that is off (all darker blues of the inlay). */
const INLAY_LINE = [66, 112, 150], CHEVRON_SHADE = [60, 104, 140], KEY_OFF = [32, 58, 82];
/** Tone steps of a steel plate: dark edge, shadow, base, light, highlight. */
const FIVE = [-0.6, -0.3, 0, 0.25, 0.5];
/** Chevron on the ring's face: rows from the tip down, `#` lit. A V pointing down, 9 wide. */
const CHEVRON = ["#.......#", ".#.....#.", "..#...#..", "...#.#...", "....#...."];
/** Where the chevron starts (column of its left pixel, row of its top). */
const CHEVRON_AT = [3, 4];
/** Glyph keys of the dialer: 3 columns by 3 rows of 3 by 3 pixel keys, 1 pixel apart, starting here. */
const KEY_SIZE = 3, KEY_GAP = 1, KEYS_FROM = 2, KEY_COUNT = 3;
/** One key in this many is lit (the dialer's keys are not all the same). */
const LIT_ONE_IN = 3;

/** Command. A worn steel plate with a pale inlay line one pixel in from the edge. */
function plate(t, c, r) {
  const sh = tones(c, FIVE), g = noise(r, 16, 2);
  t.each((x, y) => (x === 0 || y === 0) ? sh[3] : (x === N - 1 || y === N - 1) ? sh[0] : g[y * N + x] > 0.64 ? sh[3] : g[y * N + x] < 0.3 ? sh[1] : sh[2]);
  for (let i = 2; i < N - 2; i++) for (const [x, y] of [[i, 2], [i, N - 3], [2, i], [N - 3, i]]) t.set(x, y, INLAY_LINE);
}

/** Command. The ring's face: the plate with a lit chevron in the middle. */
function ringFace(t, c, r) {
  plate(t, c, r);
  const [x0, y0] = CHEVRON_AT;
  CHEVRON.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === "#") { t.set(x0 + i, y0 + j, INLAY); t.set(x0 + i, y0 + j + 1, CHEVRON_SHADE); } });
}

/** Command. The dialer's top: a dark panel with three rows of three keys, some of them lit. */
function dialerTop(t, c, r) {
  t.each((x, y) => (x === 0 || y === 0 || x === N - 1 || y === N - 1) ? tones(STEEL, FIVE)[2] : PANEL);
  for (let j = 0; j < KEY_COUNT; j++) for (let i = 0; i < KEY_COUNT; i++) {
    const lit = Math.floor(r() * LIT_ONE_IN) === 0, x = KEYS_FROM + i * (KEY_SIZE + KEY_GAP), y = KEYS_FROM + j * (KEY_SIZE + KEY_GAP);
    t.rect(x, y, KEY_SIZE, KEY_SIZE, lit ? INLAY : KEY_OFF);
  }
}

/** Query. Painters for every tile of the gate blocks: tile name -> (tile, colour, rng) painter. @returns {Record<string, Function>} */
export function gateTileRecipes() {
  return {gate_ring_side: plate, gate_ring_face: ringFace, gate_dialer_top: dialerTop, gate_dialer_side: plate};
}
