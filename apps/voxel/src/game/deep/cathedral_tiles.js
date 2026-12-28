/**
 * Tile painters of the Flooded Cathedral blocks (deep/biomes/cathedral_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps,
 * tiles wrap at 16 px. `cathedralTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, BANDS_FINE, cells, grain, tones} from "../textures/core.js";
import {HUES} from "./biomes/cathedral_blocks.js";

/** Stained glass: panes per tile side (k x k), the lead between them (cell distance gap under which a pixel is lead), the shade steps of a pane and its alpha, and the lead's colour and alpha. */
const PANES = 3, LEAD_GAP = 0.9, PANE_TONES = [-0.22, 0, 0.2], PANE_ALPHA = 175, LEAD = [34, 32, 38], LEAD_ALPHA = 255;
/** Organ pipes: the width of one pipe in texels, the shade steps (shadow side to lit side), the height of the mouth slit and where it sits (rows from the top). */
const PIPE_W = 5, PIPE_TONES = [-0.5, -0.15, 0.2, 0.45], MOUTH = {row: 9, rows: 2};
/** The crypt gate: the bar spacing (texels) and bar width, and the iron's colour. */
const BAR_EVERY = 4, BAR_W = 2, IRON = [58, 60, 68];

/**
 * Pure function (builds a painter). Stained glass: pieces of one colour in slightly different shades, set in dark lead, each translucent. The tile wraps, so a wall of them reads as one window.
 *
 * @returns {Function} painter (tile, colour, rng)
 */
const stainedGlass = () => (t, c, r) => {
  const cl = cells(r, PANES), sh = tones(c, PANE_TONES), shade = cl.pts.map(() => sh[Math.floor(r() * sh.length)]);
  t.each((x, y) => {
    const i = y * N + x;
    return cl.d2[i] - cl.d1[i] < LEAD_GAP ? [...LEAD, LEAD_ALPHA] : [...shade[cl.id[i]], PANE_ALPHA];
  });
};

/**
 * Command. Organ pipes: tall tin pipes side by side, each a column that is dark on one edge and lit on the other, with a dark slit for the mouth.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function organPipe(t, c, r) {
  const tn = tones(c, PIPE_TONES);
  t.each((x, y) => {
    const along = x % PIPE_W, edge = along === 0 ? 0 : along === 1 ? 1 : along === PIPE_W - 1 ? 3 : 2;
    if (y >= MOUTH.row && y < MOUTH.row + MOUTH.rows && along > 0 && along < PIPE_W) return tn[0];
    return tn[edge];
  });
}

/**
 * Pure function (builds a painter). The top of an organ key: ivory with a coloured band across its far end.
 *
 * @param {number[]} hue - rgb of the band @returns {Function}
 */
const keyTop = hue => (t, c, r) => {
  const ivory = tones([232, 224, 200], [-0.25, 0, 0.2]), band = tones(hue, [-0.2, 0.15]);
  t.each((x, y) => y < 5 ? band[x % 2] : x === 0 || x === N - 1 ? ivory[0] : ivory[1 + (r() < 0.1 ? 1 : 0)]);
};

/**
 * Command. The crypt gate: iron bars up and down, two crossbars, and a dark gap between them (a cutout: alpha 0 or 255).
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function cryptGate(t, c, r) {
  const tn = tones(IRON, [-0.4, 0, 0.3]);
  t.each((x, y) => {
    const bar = x % BAR_EVERY < BAR_W, cross = y % 8 < 2;
    return bar || cross ? [...tn[bar && x % BAR_EVERY === 0 ? 2 : 1], 255] : [0, 0, 0, 0];
  });
}

/** Pure function. A colour from "#rrggbb". @example hexRgb("#ff0000") // [255, 0, 0] */
const hexRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

/** Query. Tile name to painter for the Flooded Cathedral blocks. */
export const cathedralTileRecipes = () => ({
  ...Object.fromEntries(HUES.map(([hue]) => [`stained_${hue}`, stainedGlass()])),
  ...Object.fromEntries(HUES.map(([hue, color]) => [`organ_key_${hue}`, keyTop(hexRgb(color))])),
  organ_pipe: organPipe, crypt_gate: cryptGate,
});

/** The Cathedral tiles that are cutouts (alpha exactly 0 or 255): the crypt gate. */
export const CATHEDRAL_CUTOUT = ["crypt_gate"];
/** The Cathedral tiles that are alpha-blended: the stained glass. */
export const CATHEDRAL_BLEND = HUES.map(([hue]) => `stained_${hue}`);
